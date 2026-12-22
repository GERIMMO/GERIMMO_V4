import "server-only";
import type { Pool, PoolClient } from "pg";
import type { Travaux } from "@/domaines/08-artisans/choix";
import { traiterUneLivraison } from "./evenements";
import { compteConnecte } from "./droits-bail";
import { verifierBailleurLot } from "./droits-intervention";
import { dansTransaction } from "./transaction";

export type Consultation = { organisationId: string; incidentId: string };
export const cible = (c: Consultation) => [c.organisationId, c.incidentId];

export function livrerConsultation(pool: Pool, organisationId: string, type: "incident.signale" | "incident.qualifie") {
  if (type !== "incident.signale" && type !== "incident.qualifie") throw new Error("Événement non suivi.");
  return traiterUneLivraison(pool, organisationId, "08", type, async (db, fait) => {
    const d = fait.donnees;
    if (type === "incident.signale") {
      const ajout = await db.query(
        `insert into socle.consultations_artisans(organization_id,incident_id,lot_id)
         values ($1,$2,$3) on conflict (organization_id,incident_id) do nothing`, [organisationId,d.incident_id,d.lot_id]);
      if (ajout.rowCount) return;
      const meme = await db.query(
        "select 1 from socle.consultations_artisans where organization_id=$1 and incident_id=$2 and lot_id=$3",
        [organisationId,d.incident_id,d.lot_id]);
      if (!meme.rowCount) throw new Error("Lot incompatible.");
      return;
    }
    const resultat = await db.query(
      `update socle.consultations_artisans set qualification_id=$3 where organization_id=$1 and incident_id=$2
        and (qualification_id is null or qualification_id=$3)`, [organisationId,d.incident_id,d.qualification_id]);
    if (!resultat.rowCount) throw new Error("Signalement attendu.");
  });
}

// Toutes les décisions sur un incident passent par le même verrou.
export async function consultation(db: PoolClient, c: Consultation, bailleur?: string) {
  const { rows: [fiche] } = await db.query(
    `select lot_id,qualification_id,metier,nature,public.aujourdhui_paris()::text as jour
       from socle.consultations_artisans where organization_id=$1 and incident_id=$2 for update`, cible(c));
  if (!fiche?.qualification_id) throw new Error("Accès refusé.");
  if (bailleur !== undefined) await verifierBailleurLot(db, bailleur, { organisationId: c.organisationId, lotId: fiche.lot_id });
  return { lotId: String(fiche.lot_id), qualificationId: String(fiche.qualification_id),
    jour: String(fiche.jour), metier: fiche.metier as Travaux["metier"] | null, nature: fiche.nature as Travaux["nature"] | null };
}

// La vérification existante tient compte de la zone, des exclusions, du métier,
// du profil et des justificatifs requis selon la nature des travaux.
// Une mission déjà acceptée conserve les droits nécessaires à son exécution.
// La dérogation concerne uniquement la décennale et cette mission précise.
export async function artisanEligible(db: PoolClient, c: Consultation, artisanId: string, mission?: string | null) {
  const { rows: [artisan] } = await db.query<{ compte: string; entreprise: string }>(
    `select a.account_id as compte,a.raison_sociale as entreprise
       from socle.consultations_artisans c
       join public.lots l on l.organization_id=c.organization_id and l.id=c.lot_id
       join public.biens b on b.organization_id=l.organization_id and b.id=l.bien_id
       join public.artisans a on a.id=$3 join public.accounts u on u.id=a.account_id
      where c.organization_id=$1 and c.incident_id=$2 and b.archived_at is null and u.efface_le is null
        and c.metier is not null and c.nature is not null and b.postal_code is not null
        and public.org_ecriture_ouverte(c.organization_id)
        and case when exists (
          select 1 from socle.missions_artisans m
           where m.organization_id=c.organization_id and m.incident_id=c.incident_id
             and m.artisan_id=a.id and m.id=$4 and m.reponse='acceptee'
        ) then socle.profil_affectable(a.id,c.organization_id,c.metier,b.postal_code)
          else public.artisan_affectable(a.id,c.organization_id,c.metier,c.nature,b.postal_code)
        end
      for share of a,u,l,b`, [...cible(c), artisanId, mission ?? null]);
  return artisan;
}

export async function solliciterArtisan(pool: Pool, dossier: Consultation, artisanId: string, travaux: Travaux) {
  const c = { ...dossier }, { metier, nature } = travaux;
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const fiche = await consultation(db, c, compte);
    if (!metier || !nature || (fiche.metier && (fiche.metier !== metier || fiche.nature !== nature))) {
      throw new Error("Travaux incompatibles.");
    }
    if (!fiche.metier) await db.query(
      "update socle.consultations_artisans set metier=$3,nature=$4 where organization_id=$1 and incident_id=$2",
      [...cible(c),metier,nature]);
    const artisan = await artisanEligible(db, c, artisanId);
    if (!artisan || artisan.compte === compte) throw new Error("Artisan indisponible.");
    const { rows } = await db.query(
      `select d.artisan_id,d.demande_id,m.id as mission,m.reponse,
              (d.valable_jusqu_au is null or d.valable_jusqu_au >= $3::date) as valable
         from socle.devis_artisans d left join socle.missions_artisans m
           on m.organization_id=d.organization_id and m.devis_id=d.devis_id
        where d.organization_id=$1 and d.incident_id=$2`, [...cible(c),fiche.jour]);
    const deja = rows.find(d => d.artisan_id === artisanId);
    if (deja) return String(deja.demande_id);
    if (rows.some(d => d.mission && d.reponse !== "refusee")) throw new Error("Mission déjà attribuée.");
    if (rows.filter(d => d.valable && d.reponse !== "refusee").length >= 2) throw new Error("Deux demandes sont déjà en cours.");
    const ajout = await db.query(
      `insert into socle.devis_artisans(organization_id,incident_id,artisan_id,demande_par,demande_le)
       values ($1,$2,$3,$4,$5) returning demande_id`, [...cible(c),artisanId,compte,fiche.jour]);
    return String(ajout.rows[0].demande_id);
  });
}
