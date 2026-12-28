import "server-only";
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { MAX_TOTAL_DEVIS_CENTS } from "@/lib/devis-structure";
import type { EntrepriseTrouvee, Travaux } from "@/domaines/08-artisans/choix";
import { compteConnecte } from "../droits-bail";
import { habitantActuel, verifierBailleurLot } from "../droits-intervention";
import { artisanEligible, consultation } from "../consultations-artisans";
import type { Dossier } from "../signalements";
import { reprendreBot } from "./bot";
import { dansTransaction } from "../transaction";

export type Espace = { role: "locataire" | "bailleur"; organisationId: string } | { role: "artisan" };

// Les seules références proposées viennent du compte connecté. Le choix d’un
// espace ne vaut jamais autorisation, y compris si on appelle le serveur à la main.
export async function mesLogements(pool: Pool, espace: Exclude<Espace,{role:"artisan"}>) {
  const { organisationId, role } = espace;
  const compte = await compteConnecte();
  if (role !== "bailleur" && role !== "locataire") throw new Error("Accès refusé.");
  return dansTransaction(pool, async db => {
    const { rows } = await db.query<{ lot: string; nom: string; bail: string | null }>(
      `select distinct l.id lot,l.nom,case when $3='locataire' then b.id end bail
         from public.persons p
         join public.lots l on l.organization_id=p.organization_id
         join public.biens i on i.organization_id=l.organization_id and i.id=l.bien_id
         left join public.baux b on b.organization_id=l.organization_id and b.lot_id=l.id
        where p.account_id=$1 and p.organization_id=$2 and p.archived_at is null and i.archived_at is null
          and (($3='bailleur' and exists (
            select 1 from public.detentions d where d.organization_id=l.organization_id and d.person_id=p.id
             and d.lot_id=l.id and d.date_debut<=public.aujourdhui_paris()
             and (d.date_fin is null or d.date_fin>=public.aujourdhui_paris())))
            or ($3='locataire' and b.etat in ('actif','preavis') and (b.locataire_principal=p.id or exists (
              select 1 from public.bail_personnes bp where bp.organization_id=p.organization_id and bp.bail_id=b.id
               and bp.person_id=p.id and bp.role='colocataire' and bp.date_depart is null))))
        order by l.nom,l.id`, [compte,organisationId,role]);
    const logements = [];
    for (const { lot,nom,bail } of rows) {
      const logement = { organisationId, lotId: lot, bailId: bail };
      if (role === "bailleur") await verifierBailleurLot(db,compte,logement);
      else if (!await habitantActuel(db,compte,logement)) continue;
      const dossiers = await db.query<{ id: string }>(
        `select id from socle.signalements where organization_id=$1 and lot_id=$2
           and ($3::uuid is null or bail_id=$3) order by cree_le desc,id`,[organisationId,lot,bail]);
      const reprise = role === "locataire" ? await reprendreBot(db,compte,logement) : null;
      logements.push({ nom, logement, reprise, cle: reprise?.cle ?? randomUUID(), dossiers: dossiers.rows.map(d => d.id) });
    }
    return logements;
  });
}

// Q30 distingue la visibilité du profil et le droit d’envoyer une nouvelle demande.
export async function chercherArtisans(pool: Pool, dossier: Dossier, travaux: Travaux) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const c = await consultation(db,dossier,compte);
    if (c.metier && (c.metier !== travaux.metier || c.nature !== travaux.nature)) throw new Error("Travaux incompatibles.");
    const { rows } = await db.query<EntrepriseTrouvee>(
      `select a.id,a.raison_sociale nom,
              (select to_char(max(ab.au),'DD/MM/YYYY') from public.artisan_absences ab
               where ab.artisan_id=a.id and public.aujourdhui_paris() between ab.du and ab.au) as "absentJusquAu"
         from public.artisans a
         join public.accounts u on u.id=a.account_id and u.efface_le is null
         join public.lots l on l.organization_id=$1 and l.id=$2
         join public.biens b on b.organization_id=l.organization_id and b.id=l.bien_id
        where a.account_id<>$3 and b.postal_code is not null
          and public.artisan_affectable(a.id,$1,$4,$5,b.postal_code)
          and not exists (select 1 from socle.devis_artisans d
           where d.organization_id=$1 and d.incident_id=$6 and d.artisan_id=a.id)
        order by a.raison_sociale,a.id`,
      [dossier.organisationId,c.lotId,compte,travaux.metier,travaux.nature,dossier.incidentId]);
    return rows;
  });
}

// Le seul prix comparable dans le registre est le forfait TTC de la demande.
// La clé unique (organisation, devis) compte chaque devis une fois, même si
// deux artisans ont proposé le même montant. La clé primaire des consultations
// (organisation, incident) garantit une seule ligne jointe pour chaque devis.
// Voir 20261221160232_socle_choix_artisan.sql, lignes 9 et 32.
// Seul le résultat agrégé sort de PostgreSQL, jamais un échantillon de prix.
async function medianeForfait(db: PoolClient, dossier: Dossier, travaux: Travaux) {
  const { rows: [resultat] } = await db.query<{ mediane: string | null }>(
    `with prix as (
       select d.montant_centimes, row_number() over (order by d.montant_centimes) rang,
              count(*) over () taille
         from socle.devis_artisans d
         join socle.consultations_artisans c using (organization_id, incident_id)
        where d.organization_id=$1 and d.incident_id<>$2
          and c.metier=$3 and c.nature=$4 and d.devis_id is not null
          and d.montant_centimes between 1 and $5
     )
     select round(avg(montant_centimes)) as mediane from prix
      where taille>=5 and rang between (taille+1)/2 and (taille+2)/2`,
    [dossier.organisationId, dossier.incidentId, travaux.metier, travaux.nature, MAX_TOTAL_DEVIS_CENTS]);
  return resultat.mediane === null ? null : Number(resultat.mediane);
}

// L’artisan n’a pas à connaître le bail, le téléphone ni la photo d’origine.
export async function mesDemandes(pool: Pool) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { rows } = await db.query<Travaux & { organisation: string; dossier: string; demande: string;
      artisan: string; devis: boolean; jour: string; mission: string | null }>(
      `select d.organization_id organisation,d.incident_id dossier,d.demande_id demande,d.artisan_id artisan,
              d.devis_id is not null devis,c.metier,c.nature,public.aujourdhui_paris()::text jour,m.id mission
         from socle.devis_artisans d join public.artisans a on a.id=d.artisan_id
         join socle.consultations_artisans c using(organization_id,incident_id)
         left join socle.missions_artisans m on m.organization_id=d.organization_id and m.devis_id=d.devis_id
        where a.account_id=$1 and (d.depose_par is null or d.depose_par=$1)
        order by d.demande_le desc,d.demande_id`,[compte]);
    const demandes = [];
    for (const ligne of rows) {
      const dossier = { organisationId: ligne.organisation, incidentId: ligne.dossier };
      if ((await artisanEligible(db,dossier,ligne.artisan,ligne.mission))?.compte !== compte) continue;
      // Aucun prix proposé pour une offre déjà déposée. Le contrôle
      // d’éligibilité ci-dessus précède même la consultation du repère.
      const medianeCentimes = ligne.devis ? null : await medianeForfait(db, dossier, ligne);
      demandes.push({ dossier, demande: ligne.demande, devis: ligne.devis, jour: ligne.jour, medianeCentimes,
        metier: ligne.metier, nature: ligne.nature, mission: ligne.mission });
    }
    return demandes;
  });
}
