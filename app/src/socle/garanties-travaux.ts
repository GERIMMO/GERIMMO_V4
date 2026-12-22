import "server-only";
import type { Pool, PoolClient } from "pg";
import { situerRecidive, verifierGarantie, type DepotGarantie, type Famille,
  type ListeGaranties, type RepereGarantie, type SuiviGaranties } from "@/domaines/07-incidents/garanties";
import { compteConnecte } from "./droits-bail";
import { imagePrivee } from "./interventions/image";
import { repereIncident } from "./recidives";
import { verifierAccesIncident, type Dossier } from "./signalements";
import { dansTransaction } from "./transaction";

async function dossierTravaux(db: PoolClient, d: Dossier, compte: string) {
  await verifierAccesIncident(db,d,compte,"bailleur");
  const { rows: [fiche] } = await db.query<{ id: string | null; jour: string; aujourd_hui: string }>(
    `select r.evenement_id id,(s.cree_le at time zone 'Europe/Paris')::date::text jour,
       public.aujourdhui_paris()::text aujourd_hui
     from socle.signalements s left join socle.receptions_incidents r
       on r.organization_id=s.organization_id and r.incident_id=s.id and r.nature='compte_rendu'
     where s.organization_id=$1 and s.id=$2 for update of s`,[d.organisationId,d.incidentId]);
  if (!fiche) throw new Error("Accès refusé.");
  return fiche;
}

async function reperes(db: PoolClient, org: string, id: string): Promise<ListeGaranties> {
  const { rows } = await db.query<RepereGarantie | { famille: "aucune" }>(
    `select famille,reception::text,echeance::text from socle.reperes_garanties
     where organization_id=$1 and compte_rendu_id=$2 order by echeance,famille`,[org,id]);
  return { aucune: rows.some(r => r.famille === "aucune"),
    lignes: rows.filter((r): r is RepereGarantie => r.famille !== "aucune") };
}

// Le lien de récidive vient de la comparaison de 07, jamais d’un champ client.
// Aucune image n’est chargée dans la liste des dossiers.
export async function garantiesDuBailleur(pool: Pool, d: Dossier) {
  const repere = await repereIncident(pool,d,"bailleur");
  const compte = await compteConnecte();
  const garanties = await dansTransaction<SuiviGaranties>(pool,async db => {
    const { organisationId } = d;
    const { id, jour } = await dossierTravaux(db,d,compte);
    const dossier = id ? await reperes(db,organisationId,id) : null;
    const avant = repere.precedent;
    if (!avant?.recidive) return { dossier, precedent: null };
    const precedent = await dossierTravaux(db,{ organisationId, incidentId: avant.dossier },compte);
    const liste = precedent.id ? await reperes(db,organisationId,precedent.id) : null;
    return { dossier, precedent: liste ? situerRecidive(liste,jour) : null };
  });
  return { repere, garanties };
}

export async function enregistrerGarantie(pool: Pool, d: Dossier, depot: DepotGarantie) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const { id, aujourd_hui } = await dossierTravaux(db,d,compte);
    if (!id) throw new Error("Compte rendu attendu.");
    verifierGarantie(depot,aujourd_hui);
    const liste = await reperes(db,d.organisationId,id);
    if (depot.famille === "aucune" ? liste.lignes.length : liste.aucune ||
      liste.lignes.some(l => l.reception !== depot.reception)) throw new Error("Repères incompatibles.");
    const details = depot.famille === "aucune" ? [null,null,null]
      : [depot.reception,depot.echeance,await imagePrivee(depot.fichier)];
    const valeurs = [d.organisationId,id,depot.famille,compte,...details];
    const ajout = await db.query(
      `insert into socle.reperes_garanties(organization_id,compte_rendu_id,famille,auteur_id,reception,echeance,justificatif)
       values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing`,valeurs);
    if (ajout.rowCount) return;
    const meme = await db.query(
      `select 1 from socle.reperes_garanties where organization_id=$1 and compte_rendu_id=$2
       and famille=$3 and auteur_id=$4 and reception is not distinct from $5 and echeance is not distinct from $6
       and justificatif is not distinct from $7`,valeurs);
    if (!meme.rowCount) throw new Error("Repère déjà enregistré.");
  });
}

export async function lirePreuve(pool: Pool, d: Dossier, famille: Famille) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const { id } = await dossierTravaux(db,d,compte);
    const { rows: [preuve] } = await db.query(
      `select justificatif from socle.reperes_garanties where organization_id=$1 and compte_rendu_id=$2
       and famille=$3 and justificatif is not null`,[d.organisationId,id,famille]);
    if (!preuve) throw new Error("Pièce indisponible.");
    return "data:image/jpeg;base64,"+preuve.justificatif.toString("base64");
  });
}
