import "server-only";
import type { Pool, PoolClient } from "pg";
import { calculerDevis, type LigneDevis, type LigneDevisCalculee } from "@/lib/devis-structure";
import { compteConnecte } from "./droits-bail";
import { referenceMission, type Mission } from "./confirmation-intervention";
import { missionArtisan } from "./missions";
import { verifierPhotoTravaux, type PhotoTravaux } from "./rapport-mission";
import { dansTransaction } from "./transaction";

// Le coffre serveur atteste les lignes de la version signée et relit le mandat
// en vigueur dans la transaction. Aucun de ces justificatifs ne vient du client.
export type ArchiveDevis = Mission & {
  devisId: string; artisanId: string; version: number; empreinte: string;
  prive: boolean; signatureVerifiee: boolean; lignes: LigneDevis[];
};
export type MandatFacturation = {
  id: string; organisationId: string; artisanId: string; acceptePar: string; actif: boolean;
};
export type SourcesBrouillon = {
  photo: PhotoTravaux;
  archive: (db: PoolClient, devisId: string) => Promise<ArchiveDevis | null>;
  mandat: (db: PoolClient, organisationId: string, artisanId: string) => Promise<MandatFacturation | null>;
};

export type BrouillonFacture = {
  id: string; version: number; lignes: LigneDevisCalculee[];
  devisCentimes: number; finalCentimes: number; mandatId: string | null;
  confirme: boolean; justification: string | null;
};
export type VisaArtisan = {
  id: string; version: number; finalCentimes: number; mandatId: string;
  confirme: true; justification: string;
};

// Même ordre de verrouillage que pour un dépôt externe. La fin est celle
// du compte rendu de l’artisan, indépendamment de la réception par 07.
async function relire(db: PoolClient, m: Mission, auteur: string, sources: SourcesBrouillon) {
  const mission = await missionArtisan(db, m, auteur);
  const { rows: [fin] } = await db.query(
    `select s.photo_id, s.montant_centimes, d.devis_id, d.montant_centimes as devis
       from socle.suivi_missions s
       join socle.missions_artisans m on m.organization_id=s.organization_id and m.id=s.intervention_id
       join socle.devis_artisans d on d.organization_id=m.organization_id and d.devis_id=m.devis_id
      where s.organization_id=$1 and s.intervention_id=$2 and s.repondu_par=$3
        and s.fin is not null and m.reponse='acceptee' for update of s`,
    [...referenceMission(m), auteur]);
  if (!fin) throw new Error("Compte rendu terminé requis.");
  await verifierPhotoTravaux(db, m, auteur, fin.photo_id, sources.photo);
  const archive = await sources.archive(db, fin.devis_id);
  if (!archive || archive.prive !== true || archive.signatureVerifiee !== true
    || archive.organisationId !== m.organisationId || archive.interventionId !== m.interventionId
    || archive.artisanId !== mission.artisanId || archive.devisId !== fin.devis_id
    || !Number.isSafeInteger(archive.version) || archive.version < 1
    || !/^[0-9a-f]{64}$/.test(archive.empreinte)) throw new Error("Devis signé vérifié requis.");
  const calcul = calculerDevis(archive.lignes);
  if (calcul.montant_ttc_cents !== Number(fin.devis)) throw new Error("Total du devis signé incohérent.");
  const mandat = await sources.mandat(db, m.organisationId, mission.artisanId);
  const mandatId = mandat?.actif === true && mandat.organisationId === m.organisationId
    && mandat.artisanId === mission.artisanId && mandat.acceptePar === auteur ? mandat.id : null;
  return { archive, calcul, mandatId, finalCentimes: Number(fin.montant_centimes) };
}

// L’ouverture est rejouable. Seule la toute première lecture crée la copie.
// Une confirmation ne crée jamais de brouillon et ne produit pas de facture.
export function registreBrouillons(pool: Pool, sources: SourcesBrouillon) {
  async function consulter(m: Mission, visa?: VisaArtisan): Promise<BrouillonFacture> {
    const auteur = await compteConnecte();
    return dansTransaction(pool, async db => {
      const { archive, calcul, mandatId, finalCentimes } = await relire(db, m, auteur, sources);
      const devisCentimes = calcul.montant_ttc_cents;
      const valeurs = [...referenceMission(m), auteur, archive.devisId, archive.version,
        archive.empreinte, JSON.stringify(calcul.lignes), devisCentimes, finalCentimes];
      const active = await db.query(
        `select 1 from socle.factures_missions
          where organization_id=$1 and intervention_id=$2 and statut<>'refusee'`, referenceMission(m));
      if (active.rowCount) throw new Error("Une facture est déjà en vigueur.");
      if (!visa) await db.query(
        `insert into socle.brouillons_factures
          (organization_id,intervention_id,auteur_id,devis_id,version_signee,empreinte,lignes,devis_centimes,final_centimes)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         on conflict (organization_id,intervention_id) do nothing`, valeurs);
      const { rows: [copie] } = await db.query(
        `select id, mandat_id, justification, confirme_le from socle.brouillons_factures
          where organization_id=$1 and intervention_id=$2 and auteur_id=$3 and devis_id=$4
            and version_signee=$5 and empreinte=$6 and lignes=$7::jsonb
            and devis_centimes=$8 and final_centimes=$9 for update`, valeurs);
      if (!copie) throw new Error("Brouillon absent ou devis modifié.");
      const brouillon: BrouillonFacture = {
        id: copie.id, version: archive.version, lignes: calcul.lignes, devisCentimes, finalCentimes,
        mandatId, confirme: copie.confirme_le !== null, justification: copie.justification,
      };
      // L’artisan habilité peut relire sa propre confirmation historique.
      // Un retrait ou un remplacement n’autorise pas à la confirmer de nouveau.
      if (brouillon.confirme && copie.mandat_id !== mandatId) {
        if (visa) throw new Error("Mandat modifié.");
        return { ...brouillon, mandatId: null };
      }
      if (!visa) return brouillon;
      if (visa.confirme !== true || visa.id !== copie.id || visa.version !== archive.version
        || visa.finalCentimes !== finalCentimes) throw new Error("Vérifiez la version et le montant.");
      if (!mandatId || visa.mandatId !== mandatId) throw new Error("Mandat actif requis.");
      const justification = typeof visa.justification === "string" ? visa.justification.trim() || null : null;
      if (Boolean(justification) !== (devisCentimes !== finalCentimes) || (justification?.length ?? 0) > 500) {
        throw new Error("Justifiez uniquement un écart de montant, en 500 caractères maximum.");
      }
      if (brouillon.confirme) {
        if (justification !== copie.justification) throw new Error("Brouillon déjà confirmé.");
        return brouillon;
      }
      await db.query(
        `update socle.brouillons_factures set mandat_id=$4, justification=$5, confirme_le=clock_timestamp()
          where organization_id=$1 and intervention_id=$2 and id=$3`,
        [...referenceMission(m), copie.id, mandatId, justification]);
      return { ...brouillon, confirme: true, justification };
    });
  }
  return {
    ouvrir: (mission: Mission) => consulter({ ...mission }),
    confirmer: (mission: Mission, visa: VisaArtisan) => consulter({ ...mission }, { ...visa }),
  };
}
