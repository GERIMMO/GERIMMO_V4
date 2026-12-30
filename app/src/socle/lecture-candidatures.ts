import "server-only";
import type { Pool, PoolClient } from "pg";
import { voirChoix, voirJustificatifs, type LectureChoix, type ReferenceChoix } from "@/domaines/03-mise-en-location/choix";
import type { LectureDepot } from "@/domaines/03-mise-en-location/dossier";
import { verifierBancVisites, type AnnonceVisite } from "./demande-visite";
import { compteConnecte } from "./droits-bail";
import { verifierBailleurLot } from "./droits-intervention";
import { dansTransaction } from "./transaction";

export type CibleDossiers = AnnonceVisite & { lotId: string; evenementVacanceId: string };

// Le dossier précédent disparaît dès l'enregistrement d'une révision,
// même en cas d'échec du consommateur. La lecture prend le verrou du lot
// avant celui de l'offre, comme lors d'une correction de sa fiche.
export async function verrouillerDossiers(db: PoolClient, compte: string, cible: CibleDossiers)
  : Promise<LectureChoix | { retenue: true; revisionOffre: number }> {
  await verifierBancVisites(db);
  await verifierBailleurLot(db,compte,cible);
  const { organisationId, offreId, lotId, evenementVacanceId } = cible;
  const { rows: [offre] } = await db.query(
    `select version,annonce,etat from socle.offres_location where organization_id=$1 and id=$2
       and lot_id=$3 and evenement_vacance_id=$4 and etat in ('ouverte','retenue') for update`,
    [organisationId,offreId,lotId,evenementVacanceId]);
  if (!offre) throw new Error("Annonce indisponible.");
  if (offre.etat === "retenue") return { retenue:true, revisionOffre:Number(offre.version) };
  const { rows } = await db.query(
    `select s.numero,p.id,p.candidature_id,p.candidat_id,p.revision_source,p.partage_id,
         p.ressources_mensuelles_centimes,p.rubriques_applicables,p.rubriques_satisfaites
       from socle.selections_location s
       join socle.projections_candidatures p using (organization_id,offre_id,candidature_id,revision_source)
       join socle.acces_visites v on v.organization_id=p.organization_id
         and v.offre_id=p.offre_id and v.candidat_id=p.candidat_id
       join public.accounts c on c.id=v.compte_id
       where s.organization_id=$1 and s.offre_id=$2 and s.etat='active' and p.etat<>'retiree'
         and v.revoque_le is null and c.efface_le is null
         and p.purgee_le is null and (p.purger_le is null or p.purger_le>clock_timestamp())
         and not exists(select from socle.projections_candidatures r
           where r.organization_id=s.organization_id and r.offre_id=s.offre_id
             and r.candidature_id=s.candidature_id and r.revision_source>s.revision_source)
       order by s.numero for share of s,p,v,c`,[organisationId,offreId]);
  return {
    organisationId,offreId,lotId,evenementVacanceId,usage:"essai",proprietaireAutorise:true,ouverte:true,
    logement:offre.annonce.logement,revisionOffre:Number(offre.version),
    totalChargesComprisesCentimes:offre.annonce.totalCentimes,
    candidatures:rows.map(p => ({
      organisationId,offreId,candidatureId:p.candidature_id,candidatId:p.candidat_id,
      revision:Number(p.revision_source),numero:p.numero,etat:"active",partageId:p.partage_id,
      // 12 a déjà éliminé les doublons. 03 ne reçoit que le total justifié.
      ressourcesJustifiees:p.ressources_mensuelles_centimes === null ? null
        : [{ id:p.id, mensuelCentimes:Number(p.ressources_mensuelles_centimes) }],
      necessaires:p.rubriques_applicables,satisfaites:p.rubriques_satisfaites,
    })),
  };
}

export async function relireCandidatures(db: PoolClient, compte: string, cible: CibleDossiers): Promise<LectureChoix> {
  const source = await verrouillerDossiers(db,compte,cible);
  if ("retenue" in source) throw new Error("Annonce indisponible.");
  return source;
}

export async function comparerDossiers(pool: Pool, cible: CibleDossiers) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const source = await relireCandidatures(db,compte,cible);
    return voirChoix({ ...cible, usage:"essai" },source);
  });
}

// Un accès ne donne aucune URL. Le service de 12 relit le partage exact
// dans la transaction avant toute consultation par le propriétaire.
export async function verifierJustificatifs(pool: Pool, cible: CibleDossiers, reference: ReferenceChoix,
  lire: (db: PoolClient, candidatId: string) => Promise<LectureDepot | null>,
  ouvrir: (db: PoolClient, partageId: string, version: number) => Promise<void>) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const source = await relireCandidatures(db,compte,cible);
    return voirJustificatifs({ ...cible, usage:"essai" },reference,async () => source,
      id => lire(db,id),async (id,version) => {
        // La lecture du partage peut avoir pris du temps. Vérifier de
        // nouveau l'échéance au moment de donner accès aux pièces.
        const valide = await db.query(
          `select 1 from socle.projections_candidatures
             where organization_id=$1 and offre_id=$2 and candidature_id=$3
               and partage_id=$4 and revision_source=$5 and purgee_le is null
               and (purger_le is null or purger_le>clock_timestamp())`,
          [cible.organisationId,cible.offreId,reference.candidatureId,id,version]);
        if (!valide.rowCount) throw new Error("Partage indisponible.");
        await ouvrir(db,id,version);
      });
  });
}
