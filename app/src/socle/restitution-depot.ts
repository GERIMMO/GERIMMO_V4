import "server-only";
import type { Pool, PoolClient } from "pg";
import {
  bilanDepot, memeSortie, verifierArchive, verifierReglement, verifierSuite,
  type ArchiveDepot, type DepotPrive, type PreuveDepot, type Reglement,
} from "@/domaines/01-location/restitution";
import { parametres, type Cible } from "./constat-logement";
import { compteConnecte, verifierBail } from "./droits-bail";
import { traiterUneLivraison } from "./evenements";
import { relireSortie } from "./sortie-logement";
import { dansTransaction } from "./transaction";
import { traiterLivre } from "./livraison-livre";

export type SourceRestitution = {
  dossier(db: PoolClient, cible: DepotPrive): Promise<ArchiveDepot>;
  preuve(db: PoolClient, id: string): Promise<PreuveDepot | null>;
};

// Le fait ne transporte aucune adresse ni aucun montant. Retrouver
// impérativement la sortie liée à cette émission dans la même organisation.
export function livrerSortie(pool: Pool, organisationId: string) {
  return traiterUneLivraison(pool, organisationId, "01", "edl_sortie.signe", async (db, fait) => {
    const { bail_id, edl_id } = fait.donnees;
    const valeurs = [organisationId, bail_id, edl_id, fait.id];
    const signe = await db.query(
      `select 1 from socle.constats_sortie where organization_id=$1 and bail_id=$2
        and visite_id=$3 and evenement_id=$4 for share`, valeurs);
    if (!signe.rowCount) throw new Error("Sortie indisponible.");
    const ajout = await db.query(
      `insert into socle.restitutions_depot(organization_id,bail_id,edl_id,sortie_id)
       values ($1,$2,$3,$4) on conflict (organization_id,bail_id) do nothing`, valeurs);
    if (!ajout.rowCount && !(await db.query(
      `select 1 from socle.restitutions_depot where organization_id=$1 and bail_id=$2
        and edl_id=$3 and sortie_id=$4`, valeurs)).rowCount) throw new Error("Sortie contradictoire.");
  });
}

type Dossier = {
  id: string; auteur_id: string | null; decompte: ArchiveDepot | null;
  emis_le: Date | null; evenement_id: string | null;
};

async function charger(db: PoolClient, c: Cible, compte: string, ecriture = false) {
  // La relecture sous verrou vérifie les parties actuelles, la signature
  // et l'empreinte, y compris pour un téléchargement après affichage.
  const { b, moi, sortie, evenement } = await relireSortie(db, c, compte);
  if (!evenement || (ecriture && moi.role !== "bailleur")) throw new Error("Accès refusé.");
  const bailleur = sortie.parties.find(p => p.role === "bailleur")!;
  const contexte = await verifierBail(db, bailleur.compte, c);
  const { rows: [d] } = await db.query<Dossier>(
    `select id,auteur_id,decompte,emis_le,evenement_id from socle.restitutions_depot
      where organization_id=$1 and bail_id=$2 and edl_id=$3 and sortie_id=$4 for update`,
    [...parametres(c), sortie.visiteId, evenement]);
  if (!d || (d.auteur_id && d.auteur_id !== bailleur.compte)) throw new Error("Dossier indisponible.");
  const cible = { organisationId: c.organisationId, bailId: c.bailId, edlId: sortie.visiteId,
    lotId: sortie.lotId, restitutionId: d.id };
  const beneficiaires = sortie.parties.filter(p => p.role === "locataire").map(p => p.personne);
  const { rows: paiements } = await db.query<Reglement>(
    `select terme,preuve_id as "preuveId",regle_le::text as le,
       principal_centimes::float8 as "principalCentimes",majoration_centimes::float8 as "majorationCentimes"
       from socle.reglements_depot where organization_id=$1 and restitution_id=$2 order by terme`,
    [c.organisationId, d.id]);
  return { d, cible, beneficiaires, contexte, sortie, paiements, jour: b.jour as string, role: moi.role };
}
type Lecture = Awaited<ReturnType<typeof charger>>;

async function notifierSiSolde(db: PoolClient, lecture: Lecture, archive: ArchiveDepot) {
  const { cible, d, contexte, paiements, jour } = lecture;
  const { termine } = bilanDepot(contexte, archive, paiements, jour);
  if (!termine || !paiements.length || d.evenement_id) return d.evenement_id;
  const { rows: [fait] } = await db.query(
    "select socle.emettre($1,'depot.restitue',$2,$3) as id",
    [cible.organisationId, d.id, { restitution_id: d.id, bail_id: cible.bailId }]);
  await db.query(`update socle.restitutions_depot set evenement_id=$3
    where organization_id=$1 and id=$2`, [cible.organisationId, d.id, fait.id]);
  return fait.id as string;
}

export async function etablirRestitution(pool: Pool, c: Cible, source: SourceRestitution) {
  const compte = await compteConnecte();
  const id = await dansTransaction(pool, async db => {
    const lecture = await charger(db, c, compte, true);
    const { d, cible, contexte, sortie, jour } = lecture;
    const archive = await source.dossier(db, cible);
    const suivi = archive.suivi;
    const { dossier } = suivi;
    const { rows: [bail] } = await db.query(
      `select (b.loyer_hc*100)::bigint as loyer, e.visite_id as entree
       from public.baux b left join socle.constats_entree e
         on e.organization_id=b.organization_id and e.bail_id=b.id and e.empreinte=$3
       where b.organization_id=$1 and b.id=$2`, [...parametres(c), sortie.entree?.empreinte ?? null]);
    if (!memeSortie(cible, dossier) || dossier.entreeId !== bail.entree || (!!sortie.entree !== !!bail.entree)
      || suivi.loyerHcCentimes !== Number(bail.loyer)
      || dossier.ecarts.some(id => !sortie.comparaison.some(l => l.id === id && l.evolution !== "Inchangé"))) {
      throw new Error("Vérifiez les constats et le bail.");
    }
    verifierArchive(contexte, archive, jour);
    if (d.decompte) verifierSuite(d.decompte, archive);
    await db.query(
      `update socle.restitutions_depot set auteur_id=$3,decompte=$4,emis_le=coalesce(emis_le,clock_timestamp())
        where organization_id=$1 and id=$2`, [c.organisationId, d.id, compte, archive]);
    await notifierSiSolde(db, lecture, archive);
    return d.id;
  });
  await traiterLivre(pool, c.organisationId);
  return id;
}

// Preuve du versement effectué hors application. Ni ordre de virement
// ni effet de bord extérieur dans la transaction.
export async function constaterReglement(pool: Pool, c: Cible, source: SourceRestitution, preuveId: string) {
  const compte = await compteConnecte();
  const fait = await dansTransaction(pool, async db => {
    const lecture = await charger(db, c, compte, true);
    const { d, cible, beneficiaires, paiements } = lecture;
    if (!d.decompte) throw new Error("Décompte indisponible.");
    if (paiements.some(p => p.preuveId === preuveId)) return d.evenement_id;
    if (d.evenement_id) throw new Error("Dépôt déjà soldé.");
    const p = verifierReglement(cible, await source.preuve(db, preuveId), preuveId, beneficiaires);
    if (paiements.some(r => r.terme === p.terme)) throw new Error("Terme déjà réglé.");
    await db.query(
      `insert into socle.reglements_depot(organization_id,restitution_id,terme,preuve_id,
         regle_le,principal_centimes,majoration_centimes,enregistre_par) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [c.organisationId, d.id, p.terme, p.preuveId, p.le, p.principalCentimes, p.majorationCentimes, compte]);
    paiements.push(p);
    return notifierSiSolde(db, lecture, d.decompte);
  });
  if (fait) await traiterLivre(pool, c.organisationId);
  return fait;
}

export async function lireRestitution(pool: Pool, c: Cible) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { d, contexte, paiements, jour, role } = await charger(db, c, compte);
    if (!d.decompte || !d.emis_le) return null;
    const { calcul, termine } = bilanDepot(contexte, d.decompte, paiements, jour);
    return {
      role, emisLe: d.emis_le.toISOString(), calcul, termine, paye: !!d.evenement_id,
      documents: d.decompte.pieces.map(p => p.documentId),
    };
  });
}
export type VueRestitution = Awaited<ReturnType<typeof lireRestitution>>;

export async function justificatifRestitution(pool: Pool, c: Cible, documentId: string) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { d } = await charger(db, c, compte);
    const piece = d.decompte?.pieces.find(p => p.documentId === documentId && p.communicable);
    if (!piece) throw new Error("Justificatif indisponible.");
    return piece.texte;
  });
}

// Copie textuelle du banc, indépendante des paiements et sans référence
// à la preuve privée du versement. Relire les droits à chaque demande.
export async function exemplaireRestitution(pool: Pool, c: Cible) {
  const vue = await lireRestitution(pool, c);
  if (!vue) throw new Error("Décompte indisponible.");
  const euros = (n: number) => (n / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  const { decompte, premier, second, majorationCentimes, provisionCentimes } = vue.calcul;
  const lignes = ["Décompte de restitution du dépôt de garantie", "Émis le " + vue.emisLe,
    "Clés rendues le " + decompte.remiseLe, "Dépôt reçu " + euros(decompte.depotRecuCentimes)];
  for (const l of decompte.lignes.filter(l => l.etat === "validee")) {
    lignes.push(l.libelle + " · Coût " + euros(l.coutCentimes)
      + (l.decoteCentimes === null ? "" : " · Vétusté " + euros(l.decoteCentimes))
      + " · Retenue " + euros(l.retenuCentimes) + " · Justificatif " + (vue.documents.indexOf(l.documentId!) + 1));
  }
  if (provisionCentimes) lignes.push("Provision sur charges " + euros(provisionCentimes));
  if (decompte.solde?.excedentCentimes) lignes.push("Excédent à examiner " + euros(decompte.solde.excedentCentimes));
  for (const t of [premier, second]) {
    if (!t) continue;
    lignes.push((t === premier ? "Solde initial " : "Régularisation ")
      + (t.duCentimes === null ? "à déterminer" : euros(t.duCentimes))
      + " · Échéance " + (t.echeance ?? "à vérifier")
      + (t.regleLe ? " · Règlement constaté le " + t.regleLe : ""));
  }
  lignes.push("Majoration " + (majorationCentimes === null ? "à vérifier" : euros(majorationCentimes)));
  return lignes.join("\n");
}
