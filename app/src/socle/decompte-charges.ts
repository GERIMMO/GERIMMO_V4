import "server-only";
import type { Pool, PoolClient } from "pg";
import { projeterFacture, type ReferenceFacture } from "@/domaines/01-location/facture";
import { preparerDecompte, daterDecompte, type DonneesDecompte } from "@/domaines/01-location/decompte";
import { traiterUneLivraison } from "./evenements";
import { compteConnecte, verifierBail } from "./droits-bail";
import { dansTransaction } from "./transaction";

type Cible = { organisationId:string; bailId:string; exercice:number };
const parametres = (c: Cible) => [c.organisationId,c.bailId,c.exercice];

// Réservé au traitement interne, sans accès aux tables de 08.
async function retrouver(db: PoolClient, organisationId: string, factureId: string) {
  const { rows:[ref] } = await db.query<ReferenceFacture>(
    `select organization_id as "organisationId", facture_id as "factureId",
            intervention_id as "interventionId", evenement_id as "evenementId"
       from socle.references_facture where organization_id=$1 and facture_id=$2 for share`,
    [organisationId,factureId]);
  if (!ref) throw new Error("Référence de facture absente.");
  return ref;
}

export function livrerFacture(pool: Pool, organisationId: string) {
  return traiterUneLivraison(pool,organisationId,"01","facture.validee",async (db,fait) => {
    const { reference:r } = projeterFacture(organisationId,fait,null);
    // Le premier dépôt gagne, y compris si deux annonces arrivent ensemble.
    const ajout = await db.query(
      `insert into socle.references_facture(organization_id,facture_id,intervention_id,evenement_id)
       values ($1,$2,$3,$4) on conflict (organization_id,facture_id) do nothing`,
      [organisationId,r.factureId,r.interventionId,r.evenementId]);
    if (!ajout.rowCount) projeterFacture(organisationId,fait,await retrouver(db,organisationId,r.factureId));
  });
}

// Identités des parties encore rattachées. Le droit est revérifié à chaque
// consultation, y compris pour un justificatif demandé après l'affichage.
async function locataires(db: PoolClient, c: Cible) {
  const { rows } = await db.query<{ id:string }>(
    `select a.id from public.baux b join public.persons p on p.organization_id=b.organization_id
       join public.accounts a on a.id=p.account_id
       join public.memberships m on m.organization_id=b.organization_id and m.account_id=a.id
      where b.organization_id=$1 and b.id=$2 and b.etat in ('actif','preavis','termine')
        and p.archived_at is null and a.efface_le is null and m.status='active' and m.role='locataire'
        and (p.id=b.locataire_principal or exists (
          select 1 from public.bail_personnes l where l.organization_id=b.organization_id and l.bail_id=b.id
            and l.person_id=p.id and l.role='colocataire' and l.date_depart is null for share))
      for share of b,p,a,m`,[c.organisationId,c.bailId]);
  return rows.map(r => r.id);
}

type Archive = {
  detail: ReturnType<typeof preparerDecompte>["detail"];
  destinataires:string[];
  envoi:string;
  jour:string;
  texte:string | null;
};

async function archive(db: PoolClient, c: Cible, documentId?: string) {
  // Aucune copie ne sort avec la liste des postes.
  const { rows:[d] } = await db.query<Archive>(
    `select d.detail,d.destinataires,(d.envoye_le at time zone 'Europe/Paris')::date::text as envoi,
            public.aujourdhui_paris()::text as jour, d.pieces ->> $4::text as texte
       from socle.decomptes_charges d join public.baux b
         on b.organization_id=d.organization_id and b.id=d.bail_id and b.lot_id=d.lot_id
      where d.organization_id=$1 and d.bail_id=$2 and d.exercice=$3 for share of d`,
    [...parametres(c),documentId ?? null]);
  return d;
}

// Source interne fictive du banc. Elle apporte des montants validés et des
// documents communicables. Jamais de contenu fourni par le navigateur.
export type SourceCharges = (db: PoolClient, cible: Cible) => Promise<DonneesDecompte>;

export async function communiquerDecompte(pool: Pool, c: Cible, source: SourceCharges) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    // Le verrou du bail sérialise également deux clics et les reprises.
    const contexte = await verifierBail(db,compte,c);
    const precedent = await archive(db,c);
    if (precedent) return daterDecompte(precedent.detail,precedent.envoi,precedent.jour);
    const { rows:[b] } = await db.query(
      `select lot_id,charges_mode,date_debut::text as debut,date_sortie_reelle::text as sortie,
              public.aujourdhui_paris()::text as jour
         from public.baux where organization_id=$1 and id=$2`,[c.organisationId,c.bailId]);
    if (!b || b.charges_mode !== "provision" || !Number.isInteger(c.exercice) || c.exercice < 1000
      || c.exercice >= Number(b.jour.slice(0,4))) throw new Error("Exercice ou régime non régularisable.");
    const destinataires = await locataires(db,c);
    if (!destinataires.length) throw new Error("Destinataire indisponible.");
    const dossier = await source(db,c);
    if (dossier.organisationId !== c.organisationId || dossier.bailId !== c.bailId
      || dossier.lotId !== b.lot_id || dossier.exercice !== c.exercice || dossier.mode !== b.charges_mode) {
      throw new Error("Accès refusé.");
    }
    for (const p of dossier.occupations) {
      if (p.du < b.debut || (b.sortie && (!p.au || p.au > b.sortie))) throw new Error("Occupation hors bail.");
    }
    const refs = new Map<string,ReferenceFacture>();
    for (const { detail } of dossier.factures) {
      refs.set(detail.factureId,await retrouver(db,c.organisationId,detail.factureId));
    }
    const { detail,pieces } = preparerDecompte(contexte,dossier,refs);
    const { rows:[remise] } = await db.query(
      `insert into socle.decomptes_charges
         (organization_id,bail_id,exercice,lot_id,auteur_id,destinataires,detail,pieces)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       returning (envoye_le at time zone 'Europe/Paris')::date::text as envoi`,
      [...parametres(c),b.lot_id,compte,destinataires,detail,pieces]);
    return daterDecompte(detail,remise.envoi,remise.envoi);
  });
}

async function consulter(pool: Pool, c: Cible, documentId?: string) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    if (!(await locataires(db,c)).includes(compte)) throw new Error("Accès refusé.");
    const d = await archive(db,c,documentId);
    if (!d) return null;
    if (!d.destinataires.includes(compte)) throw new Error("Accès refusé.");
    const vue = daterDecompte(d.detail,d.envoi,d.jour);
    if (documentId !== undefined && (!vue.piecesDisponibles || !d.texte
      || !vue.lignes.some(l => l.documentId === documentId))) throw new Error("Justificatif indisponible.");
    return { vue, texte:d.texte };
  });
}

export async function voirMonDecompte(pool: Pool, c: Cible) {
  return (await consulter(pool,c))?.vue ?? null;
}

export async function lireMonJustificatif(pool: Pool, c: Cible, documentId: string) {
  const resultat = await consulter(pool,c,documentId);
  if (!resultat?.texte) throw new Error("Justificatif indisponible.");
  return resultat.texte;
}
