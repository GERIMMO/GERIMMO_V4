import "server-only";
import type { Pool, PoolClient } from "pg";
import {
  preparerQualification, preparerSignalement, type Qualification, type Signalement,
} from "@/domaines/07-incidents/signalement";
import type { ApercuIncident } from "@/domaines/07-incidents/signalement";
import { detecterMimeReel } from "@/lib/file-type";
import { compteConnecte } from "./droits-bail";
import { bailDuLot, verifierBailleurLot, verifierHabitant, type Logement } from "./droits-intervention";
import { dansTransaction } from "./transaction";

export type Dossier = { organisationId: string; incidentId: string };
// Adaptateur privé de 00. Seul un dépôt vérifié, privé et figé est recevable.
// La fonction est fournie au serveur par le banc, jamais par le formulaire.
export type DepotPrive = (db: PoolClient, id: string) => Promise<(Logement & {
  photoId: string; auteurId: string; prive: boolean; imageVerifiee: boolean; contenu: Uint8Array;
}) | null>;

async function controlerPhoto(db: PoolClient, s: Signalement, compte: string, depot: DepotPrive) {
  if (!s.photoId) return null;
  const piece = await depot(db, s.photoId);
  if (!piece || !piece.prive || !piece.imageVerifiee || piece.auteurId !== compte
    || piece.photoId !== s.photoId || piece.organisationId !== s.organisationId
    || piece.lotId !== s.lotId || piece.bailId !== s.bailId) throw new Error("Photo indisponible.");
  const mime = detecterMimeReel(piece.contenu);
  if (mime !== "image/jpeg" && mime !== "image/png") throw new Error("Photo indisponible.");
  return { mime, contenu: piece.contenu };
}

export async function declarerIncident(pool: Pool, saisie: Signalement, depot: DepotPrive) {
  const s = preparerSignalement(saisie);
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    if (s.auteur === "locataire") await verifierHabitant(db, compte, s);
    else await verifierBailleurLot(db, compte, s);
    const bail = s.auteur === "locataire" ? s.bailId : await bailDuLot(db, s);
    await controlerPhoto(db, s, compte, depot);
    const valeurs = [s.organisationId, compte, s.cle, s];
    const ajout = await db.query(
      `insert into socle.signalements (organization_id,auteur_id,cle,demande,lot_id,bail_id,photo_id,alerte_prete)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       on conflict (organization_id,auteur_id,cle) do nothing returning id`,
      [...valeurs, s.lotId, bail, s.photoId, s.urgent]);
    if (!ajout.rowCount) {
      // Ne jamais recalculer la visibilité d'un dossier existant lors d'un rejeu.
      const { rows: [deja] } = await db.query(
        `select id from socle.signalements where organization_id=$1 and auteur_id=$2 and cle=$3 and demande=$4`,
        valeurs);
      if (!deja) throw new Error("Signalement différent sous la même référence.");
      return { organisationId: s.organisationId, incidentId: String(deja.id) };
    }
    const incidentId = String(ajout.rows[0].id);
    await db.query("select socle.emettre($1,'incident.signale',$2,$3)",
      [s.organisationId, incidentId, { incident_id: incidentId, lot_id: s.lotId }]);
    if (bail) await db.query("select socle.emettre($1,'incident.rattache',$2,$3)",
      [s.organisationId, incidentId, { incident_id: incidentId, bail_id: bail }]);
    return { organisationId: s.organisationId, incidentId };
  });
}

export async function verifierAccesIncident(
  db: PoolClient, d: Dossier, compte: string, role: Signalement["auteur"],
) {
  const { rows: [fiche] } = await db.query<{ lot_id: string; bail_id: string | null }>(
    "select lot_id,bail_id from socle.signalements where organization_id=$1 and id=$2",
    [d.organisationId, d.incidentId]);
  if (!fiche) throw new Error("Accès refusé.");
  const logement = { organisationId: d.organisationId, lotId: fiche.lot_id, bailId: fiche.bail_id };
  if (role === "bailleur") await verifierBailleurLot(db, compte, logement);
  else if (role === "locataire") await verifierHabitant(db, compte, logement);
  else throw new Error("Accès refusé.");
}

export async function lireIncident(pool: Pool, dossier: Dossier, role: Signalement["auteur"]) {
  const d = { ...dossier };
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await verifierAccesIncident(db, d, compte, role);
    const { rows: [fiche] } = await db.query(
      `select demande->>'titre' as titre, demande->>'description' as description,
        alerte_prete as urgent, photo_id is not null as photo, qualification_id is not null as qualifie
       from socle.signalements where organization_id=$1 and id=$2`, [d.organisationId, d.incidentId]);
    return fiche;
  });
}

// Relire les droits et le dépôt au moment où le bailleur ouvre la pièce.
// Le navigateur n’obtient ni adresse de stockage ni lien réutilisable.
export async function apercuBailleur(pool: Pool, dossier: Dossier, depot: DepotPrive): Promise<ApercuIncident> {
  const d = { ...dossier };
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await verifierAccesIncident(db, d, compte, "bailleur");
    const { rows: [fiche] } = await db.query<{ demande: Signalement; auteur_id: string }>(
      "select demande,auteur_id from socle.signalements where organization_id=$1 and id=$2",
      [d.organisationId, d.incidentId]);
    const image = await controlerPhoto(db, fiche.demande, fiche.auteur_id, depot);
    const { titre, description, urgent } = fiche.demande;
    return {
      titre, description, urgent,
      photoPrivee: image ? "data:" + image.mime + ";base64," + Buffer.from(image.contenu).toString("base64") : null,
    };
  });
}

// Ni la qualification ni sa répétition ne choisissent un artisan.
export async function qualifierIncident(pool: Pool, dossier: Dossier, choix: Qualification) {
  const d = { ...dossier };
  const q = preparerQualification(choix);
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await verifierAccesIncident(db, d, compte, "bailleur");
    // Même verrou que la clôture pour empêcher une qualification tardive
    // d’ouvrir les consultations d’un dossier classé sans suite.
    await db.query("select id from socle.signalements where organization_id=$1 and id=$2 for update",
      [d.organisationId,d.incidentId]);
    const clos = await db.query(
      "select 1 from socle.clotures_incidents where organization_id=$1 and incident_id=$2 and rouvert_le is null",
      [d.organisationId,d.incidentId]);
    if (clos.rowCount) throw new Error("Dossier clos.");
    const valeurs = [d.organisationId, d.incidentId, compte, q.imputation, q.justification];
    const ajout = await db.query(
      `update socle.signalements set qualification_id=gen_random_uuid(), qualifie_par=$3,
         imputation=$4, justification=$5, qualifie_le=clock_timestamp()
       where organization_id=$1 and id=$2 and qualification_id is null returning qualification_id`, valeurs);
    if (!ajout.rowCount) {
      const { rows: [deja] } = await db.query(
        `select qualification_id from socle.signalements where organization_id=$1 and id=$2
         and qualifie_par=$3 and imputation=$4 and justification=$5`, valeurs);
      if (!deja) throw new Error("Dossier déjà qualifié.");
      return String(deja.qualification_id);
    }
    const id = String(ajout.rows[0].qualification_id);
    await db.query("select socle.emettre($1,'incident.qualifie',$2,$3)",
      [d.organisationId, id, { incident_id: d.incidentId, qualification_id: id }]);
    return id;
  });
}
