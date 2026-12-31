import "server-only";
import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { deciderFacture, type DecisionFacture } from "@/domaines/08-artisans/facture";
import { estDocumentPdfComplet } from "@/lib/file-type";
import { compteConnecte } from "./droits-bail";
import { verifierBailleurLot } from "./droits-intervention";
import { referenceMission, type Mission } from "./confirmation-intervention";
import { missionArtisan } from "./missions";
import { verifierPhotoTravaux, type PhotoTravaux } from "./rapport-mission";
import { dansTransaction } from "./transaction";
import { traiterLivre } from "./livraison-livre";

// Le montant provient du document vérifié par le service de dépôt de 00.
// La preuve est fournie au serveur par le banc, jamais par le formulaire.
export type Justificatifs = {
  photo: PhotoTravaux;
  facture: (db: PoolClient, id: string) => Promise<(Mission & {
    auteurId: string; documentId: string; centimes: number;
    contenu: Uint8Array; prive: boolean; verifie: boolean;
  }) | null>;
};

async function documentPrive(
  db: PoolClient, m: Mission, auteur: string, documentId: string, pieces: Justificatifs,
) {
  const d = await pieces.facture(db, documentId);
  if (!d || d.organisationId !== m.organisationId || d.interventionId !== m.interventionId
    || d.auteurId !== auteur || d.documentId !== documentId || !d.prive || !d.verifie
    || !Number.isSafeInteger(d.centimes) || d.centimes <= 0
    || !estDocumentPdfComplet(d.contenu)) {
    throw new Error("Facture privée vérifiée requise.");
  }
  const contenu = Buffer.from(d.contenu);
  return { contenu, centimes: d.centimes, empreinte: createHash("sha256").update(contenu).digest("hex") };
}

async function finVerifiee(db: PoolClient, m: Mission) {
  const { rows: [s] } = await db.query(
    `select s.photo_id,s.repondu_par,s.montant_centimes,c.lot_id,s.a_revoir from socle.suivi_missions s
       join socle.missions_artisans m on m.organization_id=s.organization_id and m.id=s.intervention_id
       join socle.consultations_artisans c on c.organization_id=m.organization_id and c.incident_id=m.incident_id
      where s.organization_id=$1 and s.intervention_id=$2 and s.fin is not null and m.reponse='acceptee'
        and s.travaux is not null and s.cause is not null and s.photo_id is not null for update of s`, referenceMission(m));
  if (!s) throw new Error("Mission terminée requise.");
  return { photoId: String(s.photo_id), auteur: String(s.repondu_par), lotId: String(s.lot_id),
    montantFinal: Number(s.montant_centimes), aRevoir: Boolean(s.a_revoir) };
}

export async function deposerFacture(pool: Pool, mission: Mission, documentId: string, pieces: Justificatifs) {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await missionArtisan(db, m, compte);
    const fin = await finVerifiee(db, m);
    if (compte !== fin.auteur) throw new Error("Accès refusé.");
    await verifierPhotoTravaux(db, m, compte, fin.photoId, pieces.photo);
    const doc = await documentPrive(db, m, compte, documentId, pieces);
    const { rows } = await db.query(
      `select id,revision,statut,document_id,empreinte,centimes from socle.factures_missions
        where organization_id=$1 and intervention_id=$2 order by revision desc`, referenceMission(m));
    const deja = rows.find(d => d.document_id === documentId);
    if (deja) {
      if (deja.empreinte !== doc.empreinte || Number(deja.centimes) !== doc.centimes) throw new Error("Pièce modifiée.");
      return String(deja.id);
    }
    if (rows.length && rows[0].statut !== "refusee") throw new Error("Une facture est déjà en vigueur.");
    const ajout = await db.query(
      `insert into socle.factures_missions(organization_id,intervention_id,revision,depose_par,document_id,empreinte,centimes)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [...referenceMission(m),rows.length + 1,compte,documentId,doc.empreinte,doc.centimes]);
    return String(ajout.rows[0].id);
  });
}

// Seul le compte de l’artisan peut retrouver le motif pour rectifier son dépôt.
export async function etatDepot(pool: Pool, mission: Mission) {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await missionArtisan(db, m, compte);
    const fin = await finVerifiee(db, m);
    if (fin.auteur !== compte) throw new Error("Accès refusé.");
    const { rows: [v] } = await db.query(
      `select revision,statut,motif from socle.factures_missions
        where organization_id=$1 and intervention_id=$2 order by revision desc limit 1`, referenceMission(m));
    return { statut: String(v?.statut ?? "attendue"), revision: Number(v?.revision ?? 0),
      motif: v?.motif ? String(v.motif) : null };
  });
}

async function dossierBailleur(db: PoolClient, m: Mission, compte: string) {
  const fin = await finVerifiee(db, m);
  await verifierBailleurLot(db, compte, { organisationId: m.organisationId, lotId: fin.lotId });
  const { rows: [facture] } = await db.query(
    `select id,revision,centimes,statut,document_id,empreinte,decide_par,motif from socle.factures_missions
      where organization_id=$1 and intervention_id=$2 order by revision desc limit 1 for update`, referenceMission(m));
  if (!facture) throw new Error("Facture absente.");
  const version = { factureId: String(facture.id), revision: Number(facture.revision), centimes: Number(facture.centimes) };
  return { fin, facture, version };
}

async function relirePieces(
  db: PoolClient, m: Mission, dossier: Awaited<ReturnType<typeof dossierBailleur>>, pieces: Justificatifs,
) {
  const { fin, facture, version } = dossier;
  await verifierPhotoTravaux(db, m, fin.auteur, fin.photoId, pieces.photo);
  const doc = await documentPrive(db, m, fin.auteur, facture.document_id, pieces);
  if (doc.empreinte !== facture.empreinte || doc.centimes !== version.centimes) throw new Error("Pièce modifiée.");
  return doc.contenu;
}

export async function examinerFacture(pool: Pool, mission: Mission, pieces: Justificatifs) {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const dossier = await dossierBailleur(db, m, compte);
    const pdf = await relirePieces(db, m, dossier, pieces);
    return { ...dossier.version, montantFinal: dossier.fin.montantFinal, aRevoir: dossier.fin.aRevoir,
      statut: String(dossier.facture.statut), pdf: pdf.toString("base64") };
  });
}

export async function traiterFacture(pool: Pool, mission: Mission, decision: DecisionFacture, pieces: Justificatifs) {
  const m = { ...mission }, d = { ...decision }, compte = await compteConnecte();
  const statut = await dansTransaction(pool, async db => {
    const dossier = await dossierBailleur(db, m, compte);
    const { version, facture, fin } = dossier;
    const choix = deciderFacture(d, version, fin.montantFinal);
    if (facture.statut !== "deposee") {
      if (facture.statut === choix.statut && facture.decide_par === compte && facture.motif === choix.motif) return choix.statut;
      throw new Error("Facture déjà traitée.");
    }
    // Une pièce retirée bloque la validation. Le refus motivé reste possible.
    if (choix.statut === "validee") await relirePieces(db, m, dossier, pieces);
    await db.query(
      `update socle.factures_missions set statut=$4,decide_par=$5,decide_le=clock_timestamp(),motif=$6
        where organization_id=$1 and intervention_id=$2 and id=$3`,
      [...referenceMission(m),version.factureId,choix.statut,compte,choix.motif]);
    if (choix.statut === "validee") await db.query("select socle.emettre($1,'facture.validee',$2,$3)",
      [m.organisationId,version.factureId,{ facture_id: version.factureId, intervention_id: m.interventionId }]);
    return choix.statut;
  });
  if (statut === "validee") await traiterLivre(pool, m.organisationId);
  return statut;
}
