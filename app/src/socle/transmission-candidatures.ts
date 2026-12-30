import "server-only";
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { estUuid } from "@/lib/identifiants";
import { GROUPES_DECRET } from "@/lib/pieces-decret-2015";
import type { ModeDepot } from "@/domaines/03-mise-en-location/dossier";
import { accesVisite, verifierBancVisites, type AnnonceVisite } from "./demande-visite";
import { compteConnecte } from "./droits-bail";
import { dansTransaction } from "./transaction";
import { livrerCandidature } from "./livraison-candidatures";

type Portee = AnnonceVisite & { candidatId: string };
export type SourceCandidature = Portee & {
  candidatureId: string; revision: number; visiteId: string; visiteEffectuee: boolean;
} & (
  | { etat: "active"; partageId: string; accord: boolean; mode: ModeDepot;
      ressourcesMensuellesCentimes: number | null;
      applicables: readonly string[] | null; satisfaites: readonly string[] | null }
  | { etat: "revoquee" | "retiree" }
);
// Le lecteur qualifié de 12 est fourni par 00. Les essais utilisent un
// substitut local. Aucun montant ni statut de partage ne vient du client.
type LireSource = (db: PoolClient, cible: Portee) => Promise<SourceCandidature | null>;

function rubriques(liste: readonly string[] | null) {
  if (liste === null) return null;
  if (!Array.isArray(liste) || liste.some(r => typeof r !== "string" || !Object.hasOwn(GROUPES_DECRET.I,r))) {
    throw new Error("Rubrique inconnue.");
  }
  return [...new Set(liste)].sort();
}

function valeurs(s: SourceCandidature) {
  if (s.etat === "retiree" || s.etat === "revoquee") return [s.etat,null,null,null,null,null];
  if (s.etat !== "active" || s.accord !== true || !estUuid(s.partageId)
      || !["dossierfacile","classique"].includes(s.mode)) throw new Error("Partage non autorisé.");
  const montant = s.ressourcesMensuellesCentimes;
  if (montant !== null && (!Number.isSafeInteger(montant) || montant < 0)) throw new Error("Montant à vérifier.");
  const requises = rubriques(s.applicables), acquises = rubriques(s.satisfaites);
  if (acquises && (!requises || acquises.some(r => !requises.includes(r)))) throw new Error("Rubriques à vérifier.");
  return [s.etat,s.mode,s.partageId,montant,requises,acquises];
}

// Chaque publication reçoit sa propre référence. Le retrait est définitif.
// Une révocation met fin au partage sans refuser la personne.
export async function transmettreCandidature(pool: Pool, a: AnnonceVisite, lire: LireSource) {
  const compte = await compteConnecte();
  const id = await dansTransaction(pool, async db => {
    await verifierBancVisites(db); // Q127
    const { organisationId: org, offreId } = a;
    const { rows: [offre] } = await db.query(
      "select etat from socle.offres_location where organization_id=$1 and id=$2 for update",[org,offreId]);
    if (!offre) throw new Error("Accès refusé.");
    const candidatId = await accesVisite(db,a,compte);
    const { rows: [courante] } = await db.query(
      `select candidature_id,visite_id,revision_source,etat,purger_le,
          (purger_le<=clock_timestamp() or purgee_le is not null) expiree from socle.projections_candidatures
         where organization_id=$1 and offre_id=$2 and candidat_id=$3 order by revision_source desc limit 1`,
      [org,offreId,candidatId]);
    if (courante?.expiree) throw new Error("Dossier arrivé à échéance.");
    const s = await lire(db,{ organisationId:org, offreId, candidatId });
    if (!s || s.organisationId !== org || s.offreId !== offreId || s.candidatId !== candidatId
        || !estUuid(s.candidatureId) || !estUuid(s.visiteId) || !Number.isSafeInteger(s.revision)
        || s.revision < 1 || s.visiteEffectuee !== true) throw new Error("Dossier incompatible.");
    const visite = await db.query(
      `select 1 from socle.demandes_visites d join socle.plages_visites p
         on p.organization_id=d.organization_id and p.id=d.creneau_id
        where d.organization_id=$1 and d.offre_id=$2 and d.candidat_id=$3 and d.visite_id=$4
          and d.annulee_le is null and p.fin<=clock_timestamp() for share of d,p`,
      [org,offreId,candidatId,s.visiteId]);
    if (!visite.rowCount) throw new Error("Visite non vérifiée.");

    const contenu = [org,offreId,candidatId,s.candidatureId,s.visiteId,s.revision,...valeurs(s)];
    const { rows: [ancienne] } = await db.query(
      `select evenement_id, (etat,mode,partage_id,ressources_mensuelles_centimes,rubriques_applicables,rubriques_satisfaites)
          is not distinct from ($7::text,$8::text,$9::uuid,$10::bigint,$11::text[],$12::text[]) identique
        from socle.projections_candidatures where organization_id=$1 and offre_id=$2 and candidat_id=$3
          and candidature_id=$4 and visite_id=$5 and revision_source=$6`,contenu);
    if (ancienne) {
      if (!ancienne.identique) throw new Error("Révision contradictoire.");
      return ancienne.evenement_id as string;
    }
    if ((!courante && (s.revision !== 1 || s.etat !== "active"))
        || (courante && (courante.candidature_id !== s.candidatureId || courante.visite_id !== s.visiteId
          || courante.etat === "retiree" || Number(courante.revision_source) >= s.revision))
        || (s.etat === "active" && offre.etat !== "ouverte")) {
      throw new Error("Actualisez le dossier.");
    }
    const projection = randomUUID();
    const { rows: [fait] } = await db.query<{ id: string }>(
      "select socle.emettre($1,'candidature.actualisee',$2,$3) id",
      [org,projection,{ projection_id:projection, candidature_id:s.candidatureId, offre_id:offreId }]);
    await db.query(
      `insert into socle.projections_candidatures(organization_id,offre_id,candidat_id,candidature_id,
         visite_id,revision_source,etat,mode,partage_id,ressources_mensuelles_centimes,
         rubriques_applicables,rubriques_satisfaites,id,evenement_id,purger_le)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,[...contenu,projection,fait.id,courante?.purger_le ?? null]);
    return fait.id;
  });
  await livrerCandidature(pool,a.organisationId,"candidature.actualisee",id);
  return id;
}
