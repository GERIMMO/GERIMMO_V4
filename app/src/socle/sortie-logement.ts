import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { Pool, PoolClient } from "pg";
import { dateCivile } from "@/domaines/01-location/calendrier";
import { verifierConstat } from "@/domaines/01-location/entree";
import { comparerConstats } from "@/domaines/01-location/sortie";
import type { Original, SourceEntree } from "./entree-logement";
import { compteConnecte } from "./droits-bail";
import { dansTransaction } from "./transaction";
import {
  empreinte, logement, parametres, parties, verifierPreuve, type Cible, type Partie,
} from "./constat-logement";

type Adresse = { compteId: string; adresse: string };
type Dossier = Omit<Awaited<ReturnType<SourceEntree["dossier"]>>, "remiseClesLe"> & {
  restitutionLe: string;
  adresses: Adresse[];
  absenceEntreeConfirmee: boolean;
};
export type SourceSortie = {
  dossier(db: PoolClient, cible: Cible): Promise<Dossier>;
  preuve: SourceEntree["preuve"];
};
type Sortie = Cible & {
  visiteId: string;
  lotId: string;
  etablieLe: string;
  adresse: string;
  domicile: string;
  parties: Partie[];
  adresses: Adresse[];
  entree: { date: string; empreinte: string } | null;
  comparaison: ReturnType<typeof comparerConstats>;
};

// Reprendre l'entrée signée du même bail. Pas de noms ou signatures
// des anciens locataires dans la comparaison. Une demande de complément
// n'est pas une modification acceptée de la grille initiale.
async function entreeSignee(db: PoolClient, c: Cible, d: Dossier, liste: Partie[]) {
  const { rows: [r] } = await db.query(
    `select original, empreinte, visite_id from socle.constats_entree
      where organization_id=$1 and bail_id=$2 for share`, parametres(c));
  if (!r && d.absenceEntreeConfirmee === true) return null;
  if (!r || d.absenceEntreeConfirmee !== false || r.empreinte !== empreinte(r.original)
    || r.visite_id === d.visite.visiteId) throw new Error("Entrée à vérifier.");
  const originale: Original = JSON.parse(r.original);
  const { rows } = await db.query(
    `select compte_id from socle.signatures_entree where organization_id=$1 and bail_id=$2
      and remis_le is not null for share`, parametres(c));
  if (originale.organisationId !== c.organisationId || originale.bailId !== c.bailId
    || originale.lotId !== d.lotId || originale.etablieLe > d.etablieLe
    || originale.parties.some(p => !rows.some(s => s.compte_id === p.compte))
    || liste.some(p => !originale.parties.some(a => a.compte === p.compte && a.personne === p.personne))) {
    throw new Error("Entrée ou destinataires à vérifier.");
  }
  return { date: originale.etablieLe, empreinte: r.empreinte as string, grille: originale.saisie.grille };
}

// Décret 2016-382, articles 2 et 3. Constat contradictoire du banc,
// en présence des parties, sans mandat ni signature à distance.
// https://www.legifrance.gouv.fr/loda/id/JORFTEXT000032320564
export async function figerSortie(pool: Pool, c: Cible, source: SourceSortie) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const b = await logement(db, c);
    const liste = await parties(db, c, b.locataire_principal, compte);
    const d = await source.dossier(db, c);
    const v = d.visite;
    if (v.organisationId !== c.organisationId || v.bailId !== c.bailId || v.auteurId !== compte
      || v.visiteId !== v.saisie.visiteId || v.type !== "sortie" || v.signee !== false || d.lotId !== b.lot_id) {
      throw new Error("Accès refusé.");
    }
    if (d.contradictoireSurPlace !== true || d.restitutionLe !== d.etablieLe
      || dateCivile(d.etablieLe) > dateCivile(b.jour) || d.etablieLe < b.debut
      || ![b.address_line1, b.postal_code, b.city, d.domicileBailleur].every(s => s?.trim())) {
      throw new Error("Vérifiez les adresses, la présence et la restitution sur place.");
    }
    const locataires = liste.filter(p => p.role === "locataire");
    if (d.adresses.length !== locataires.length) throw new Error("Adresses de départ à vérifier.");
    const adresses = locataires.map(({ compte }) => {
      const adresse = d.adresses.find(a => a.compteId === compte)?.adresse.trim();
      if (!adresse || adresse.length > 500) throw new Error("Adresse de départ à vérifier.");
      return { compteId: compte, adresse };
    });
    verifierConstat("sortie", v.saisie.grille, v.equipements, d.releves, d.chauffage);
    const e = await entreeSignee(db, c, d, liste);
    const sortie: Sortie = {
      organisationId: c.organisationId, bailId: c.bailId, lotId: d.lotId, visiteId: v.visiteId,
      adresse: [b.address_line1, b.postal_code, b.city].join(" "), domicile: d.domicileBailleur,
      etablieLe: d.etablieLe, parties: liste, adresses,
      entree: e && { date: e.date, empreinte: e.empreinte },
      comparaison: comparerConstats(e?.grille ?? null, v.saisie.grille),
    };
    const texte = JSON.stringify(sortie);
    const sha = empreinte(texte);
    const ajout = await db.query(
      `insert into socle.constats_sortie(organization_id,bail_id,lot_id,visite_id,empreinte,original)
       values ($1,$2,$3,$4,$5,$6) on conflict (organization_id,bail_id) do nothing`,
      [...parametres(c), d.lotId, v.visiteId, sha, texte]);
    if (!ajout.rowCount) {
      const { rows: [avant] } = await db.query(
        "select empreinte from socle.constats_sortie where organization_id=$1 and bail_id=$2", parametres(c));
      if (avant.empreinte !== sha) throw new Error("Sortie déjà figée.");
    }
    return sha;
  });
}

export async function relireSortie(db: PoolClient, c: Cible, compte: string) {
  const b = await logement(db, c);
  const { rows: [r] } = await db.query(
    `select original, visite_id, empreinte, cree_le, evenement_id from socle.constats_sortie
      where organization_id=$1 and bail_id=$2 and lot_id=$3 for update`, [...parametres(c), b.lot_id]);
  if (!r || empreinte(r.original) !== r.empreinte) throw new Error("Sortie indisponible.");
  const sortie: Sortie = JSON.parse(r.original);
  const moi = sortie.parties.find(p => p.compte === compte);
  if (!moi || sortie.organisationId !== c.organisationId || sortie.bailId !== c.bailId
    || sortie.lotId !== b.lot_id || sortie.visiteId !== r.visite_id) throw new Error("Accès refusé.");
  const actuelles = await parties(db, c, b.locataire_principal, sortie.parties[0].compte);
  if (!isDeepStrictEqual(actuelles, sortie.parties)) throw new Error("Parties à vérifier.");
  const { rows: signatures } = await db.query<{
    compte_id: string; preuve_id: string; signe_le: Date; remis_le: Date | null;
  }>(`select compte_id,preuve_id,signe_le,remis_le from socle.signatures_sortie
       where organization_id=$1 and bail_id=$2`, parametres(c));
  return { b, moi, sortie, signatures, sha: r.empreinte as string, creation: r.cree_le as Date,
    evenement: r.evenement_id as string | null };
}

export async function signerSortie(pool: Pool, c: Cible, source: SourceSortie, preuveId: string) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { b, sortie, signatures, sha, creation, evenement } = await relireSortie(db, c, compte);
    const avant = signatures.find(s => s.compte_id === compte);
    if (avant?.preuve_id === preuveId) return evenement;
    if (avant || evenement) throw new Error("Signature indisponible.");
    const p = await source.preuve(db, preuveId);
    verifierPreuve(p, c, compte, preuveId, sha, creation, b.instant);
    await db.query(
      `insert into socle.signatures_sortie(organization_id,bail_id,compte_id,preuve_id,attestation,signe_le)
       values ($1,$2,$3,$4,$5,$6)`, [...parametres(c), compte, p.preuveId, p.attestation, p.horodatage]);
    if (!sortie.parties.every(partie => partie.compte === compte
      || signatures.some(s => s.compte_id === partie.compte))) return null;

    // Indivisibles, y compris si la dernière réponse se perd. Le dépôt,
    // les clés et l'occupation restent des faits distincts.
    const { rows: [fait] } = await db.query(
      "select socle.emettre($1,'edl_sortie.signe',$2,$3) as id",
      [c.organisationId, sortie.visiteId, { edl_id: sortie.visiteId, bail_id: c.bailId }]);
    await db.query(`update socle.constats_sortie set evenement_id=$3
      where organization_id=$1 and bail_id=$2`, [...parametres(c), fait.id]);
    await db.query(`update socle.signatures_sortie set remis_le=$3
      where organization_id=$1 and bail_id=$2`, [...parametres(c), b.instant]);
    return fait.id as string;
  });
}

export async function lireSortie(pool: Pool, c: Cible) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { sortie, signatures, moi, sha } = await relireSortie(db, c, compte);
    const maSignature = signatures.find(s => s.compte_id === compte);
    return {
      empreinte: sha, etablieLe: sortie.etablieLe, adresse: sortie.adresse, domicile: sortie.domicile,
      entree: sortie.entree, comparaison: sortie.comparaison, signe: !!maSignature,
      remisLe: maSignature?.remis_le?.toISOString() ?? null,
      parties: sortie.parties.map(p => ({
        nom: p.nom, role: p.role,
        nouvelleAdresse: moi.role === "bailleur" || moi.compte === p.compte
          ? sortie.adresses.find(a => a.compteId === p.compte)?.adresse ?? null : null,
        signeLe: signatures.find(s => s.compte_id === p.compte)?.signe_le.toISOString() ?? null,
      })),
    };
  });
}

export type VueSortie = Awaited<ReturnType<typeof lireSortie>>;
