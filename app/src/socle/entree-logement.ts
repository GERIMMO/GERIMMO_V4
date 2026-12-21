import "server-only";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Pool, PoolClient } from "pg";
import { dateCivile } from "@/domaines/01-location/calendrier";
import { verifierEntree, verifierComplement } from "@/domaines/01-location/entree";
import type { VisitePrivee } from "@/domaines/01-location/visite";
import { compteConnecte, verifierBail } from "./droits-bail";
import { dansTransaction } from "./transaction";

type Cible = { organisationId: string; bailId: string };
type Partie = { compte: string; personne: string; nom: string; role: "bailleur" | "locataire" };
type Dossier = {
  visite: VisitePrivee;
  lotId: string;
  domicileBailleur: string;
  etablieLe: string;
  contradictoireSurPlace: boolean;
  remiseClesLe: string;
  releves: string[];
  chauffage: string[];
};
type Preuve = Cible & {
  compteId: string;
  preuveId: string;
  empreinte: string;
  consentement: boolean;
  identiteVerifiee: boolean;
  integriteVerifiee: boolean;
  horodatage: string;
  attestation: Uint8Array;
};

// Adaptateurs internes du banc. Le formulaire ne fournit jamais le contenu
// de la visite, les preuves, une identité ou les bornes de la chauffe.
export type SourceEntree = {
  dossier(db: PoolClient, cible: Cible): Promise<Dossier>;
  preuve(db: PoolClient, id: string): Promise<Preuve | null>;
  premierMois(db: PoolClient, lot: string, organisation: string): Promise<{ du: string; au: string } | null>;
};
type Original = Cible & Pick<Dossier, "lotId" | "domicileBailleur" | "etablieLe" | "chauffage"> & {
  parties: Partie[];
  adresse: string;
  saisie: VisitePrivee["saisie"];
};

const parametres = (c: Cible) => [c.organisationId, c.bailId];
const empreinte = (texte: string) => createHash("sha256").update(texte).digest("hex");

// Périmètre du banc, bailleur en nom propre et locataires rattachés.
// La ligne de bail sérialise les signatures concurrentes et les reprises.
async function logement(db: PoolClient, c: Cible) {
  const { rows: [b] } = await db.query(
    `select b.lot_id, b.locataire_principal, b.etat, b.date_debut::text as debut,
            i.address_line1, i.postal_code, i.city
       from public.baux b join public.organizations o on o.id=b.organization_id
       join public.lots l on l.organization_id=b.organization_id and l.id=b.lot_id
       join public.biens i on i.organization_id=l.organization_id and i.id=l.bien_id
      where b.organization_id=$1 and b.id=$2 and o.type='proprietaire_direct'
        and public.org_ecriture_ouverte(o.id) and b.etat in ('actif','preavis','termine')
      for update of b for share of o,l,i`, parametres(c));
  if (!b) throw new Error("Accès refusé.");
  const { rows: [heure] } = await db.query(
    "select instant, (instant at time zone 'Europe/Paris')::date::text as jour from clock_timestamp() as instant");
  return { ...b, jour: heure.jour as string, instant: heure.instant as Date };
}

async function parties(db: PoolClient, c: Cible, principal: string, auteur: string) {
  await verifierBail(db, auteur, c);
  const { rows: autres } = await db.query(
    `select person_id from public.bail_personnes where organization_id=$1 and bail_id=$2
      and role='colocataire' and date_depart is null order by person_id for share`, parametres(c));
  const resultats: Partie[] = [];
  for (const personne of [null, principal, ...autres.map(r => r.person_id)]) {
    const role = personne ? "locataire" : "bailleur";
    const { rows } = await db.query(
      `select p.id as personne, a.id as compte, trim(concat_ws(' ',p.prenom,p.nom)) as nom
         from public.persons p join public.accounts a on a.id=p.account_id
         join public.memberships m on m.account_id=a.id and m.organization_id=p.organization_id
        where p.organization_id=$1 and p.archived_at is null and a.efface_le is null and m.status='active'
          and (($2::uuid is not null and p.id=$2 and m.role='locataire')
            or ($2 is null and a.id=$3 and m.role='proprietaire_direct' and exists (
              select 1 from public.detentions d join public.baux b
                on b.organization_id=d.organization_id and b.lot_id=d.lot_id
               where d.person_id=p.id and d.organization_id=p.organization_id and b.id=$4 and d.quote_part=100
                 and d.date_debut <= public.aujourdhui_paris()
                 and (d.date_fin is null or d.date_fin>=public.aujourdhui_paris()) for share of d)))
        for share of p,a,m`, [c.organisationId, personne, auteur, c.bailId]);
    if (rows.length !== 1 || !rows[0].nom || resultats.some(p => p.compte === rows[0].compte)) {
      throw new Error("Parties à vérifier.");
    }
    resultats.push({ ...rows[0], role });
  }
  return resultats;
}

export async function figerEntree(pool: Pool, c: Cible, source: SourceEntree) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const b = await logement(db, c);
    const liste = await parties(db, c, b.locataire_principal, compte);
    const d = await source.dossier(db, c);
    const v = d.visite;
    if (v.organisationId !== c.organisationId || v.bailId !== c.bailId || v.auteurId !== compte
      || v.visiteId !== v.saisie.visiteId || v.type !== "entree" || v.signee !== false || d.lotId !== b.lot_id) {
      throw new Error("Accès refusé.");
    }
    if (b.etat !== "actif" || d.contradictoireSurPlace !== true || d.remiseClesLe !== d.etablieLe
      || dateCivile(d.etablieLe) > dateCivile(b.jour) || d.etablieLe < b.debut
      || ![b.address_line1, b.postal_code, b.city, d.domicileBailleur].every(s => s?.trim())) {
      throw new Error("Vérifiez les adresses, la présence et la remise des clés.");
    }
    verifierEntree(v.saisie.grille, v.equipements, d.releves, d.chauffage);
    const original: Original = {
      organisationId: c.organisationId, bailId: c.bailId, lotId: d.lotId, parties: liste,
      adresse: [b.address_line1, b.postal_code, b.city].join(" "), domicileBailleur: d.domicileBailleur,
      etablieLe: d.etablieLe, chauffage: d.chauffage, saisie: v.saisie,
    };
    const texte = JSON.stringify(original);
    const sha = empreinte(texte);
    const ajout = await db.query(
      `insert into socle.constats_entree(organization_id,bail_id,lot_id,visite_id,empreinte,original)
       values ($1,$2,$3,$4,$5,$6) on conflict (organization_id,bail_id) do nothing`,
      [...parametres(c), d.lotId, v.visiteId, sha, texte]);
    if (!ajout.rowCount) {
      const { rows: [avant] } = await db.query(
        "select empreinte from socle.constats_entree where organization_id=$1 and bail_id=$2", parametres(c));
      if (avant.empreinte !== sha) throw new Error("Constat déjà figé.");
    }
    return sha;
  });
}

async function relire(db: PoolClient, c: Cible, compte: string) {
  const b = await logement(db, c);
  const { rows: [r] } = await db.query(
    `select original, empreinte, cree_le from socle.constats_entree
      where organization_id=$1 and bail_id=$2 and lot_id=$3 for share`, [...parametres(c), b.lot_id]);
  if (!r || empreinte(r.original) !== r.empreinte) throw new Error("Constat indisponible.");
  const original: Original = JSON.parse(r.original);
  const moi = original.parties.find(p => p.compte === compte);
  if (!moi || original.organisationId !== c.organisationId || original.bailId !== c.bailId) {
    throw new Error("Accès refusé.");
  }
  const actuelles = await parties(db, c, b.locataire_principal, original.parties[0].compte);
  if (!isDeepStrictEqual(actuelles, original.parties)) throw new Error("Parties à vérifier.");
  const { rows: signatures } = await db.query<{
    compte_id: string; preuve_id: string; signe_le: Date; remis_le: Date | null;
  }>(`select compte_id,preuve_id,signe_le,remis_le from socle.signatures_entree
       where organization_id=$1 and bail_id=$2`, parametres(c));
  return { b, moi, original, signatures, sha: r.empreinte as string, creation: r.cree_le as Date };
}

export async function signerEntree(pool: Pool, c: Cible, source: SourceEntree, preuveId: string) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { b, original, signatures, sha, creation } = await relire(db, c, compte);
    const avant = signatures.find(s => s.compte_id === compte);
    if (avant?.preuve_id === preuveId) return;
    if (avant || b.etat !== "actif") throw new Error("Signature indisponible.");
    const p = await source.preuve(db, preuveId);
    if (!p || p.preuveId !== preuveId || p.compteId !== compte || p.organisationId !== c.organisationId
      || p.bailId !== c.bailId || p.empreinte !== sha || p.identiteVerifiee !== true
      || p.integriteVerifiee !== true || p.consentement !== true || !p.attestation?.length
      || !Number.isFinite(Date.parse(p.horodatage)) || new Date(p.horodatage) < creation
      || new Date(p.horodatage) > b.instant) throw new Error("Preuve invalide.");
    await db.query(
      `insert into socle.signatures_entree(organization_id,bail_id,compte_id,preuve_id,attestation,signe_le)
       values ($1,$2,$3,$4,$5,$6)`, [...parametres(c), compte, p.preuveId, p.attestation, p.horodatage]);
    // Les destinataires sont tous servis dans la transaction de la dernière
    // preuve, sans émettre le fait réservé à la sortie.
    if (signatures.length + 1 === original.parties.length) {
      await db.query(`update socle.signatures_entree set remis_le=$3
        where organization_id=$1 and bail_id=$2`, [...parametres(c), b.instant]);
    }
  });
}

export async function lireEntree(pool: Pool, c: Cible) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { original, signatures, moi, sha } = await relire(db, c, compte);
    const maSignature = signatures.find(s => s.compte_id === compte);
    const { rows: demandes } = await db.query<{ element: string; observation: string; date: Date }>(
      `select element_id as element,observation,demande_le as date from socle.complements_entree
        where organization_id=$1 and bail_id=$2 order by demande_le,demande_id`, parametres(c));
    return {
      empreinte: sha, etablieLe: original.etablieLe, adresse: original.adresse, domicile: original.domicileBailleur,
      grille: original.saisie.grille, role: moi.role, signe: !!maSignature,
      remisLe: maSignature?.remis_le?.toISOString() ?? null,
      parties: original.parties.map(p => ({
        nom: p.nom, role: p.role,
        signeLe: signatures.find(s => s.compte_id === p.compte)?.signe_le.toISOString() ?? null,
      })),
      demandes: demandes.map(d => ({ element: d.element, observation: d.observation, date: d.date.toISOString() })),
    };
  });
}

export type VueEntree = Awaited<ReturnType<typeof lireEntree>>;
export type DemandeEntree = { id: string; element: string; observation: string };

export async function demanderComplement(pool: Pool, c: Cible, source: SourceEntree, d: DemandeEntree) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { original, signatures, moi, b } = await relire(db, c, compte);
    if (moi.role !== "locataire" || !signatures.some(s => s.compte_id === compte && s.remis_le)) {
      throw new Error("Demande réservée au locataire après signature.");
    }
    const observation = d.observation.trim();
    const { rows: [avant] } = await db.query(
      `select compte_id,element_id,observation from socle.complements_entree
        where organization_id=$1 and bail_id=$2 and demande_id=$3`, [...parametres(c), d.id]);
    if (avant) {
      if (avant.compte_id !== compte || avant.element_id !== d.element || avant.observation !== observation) {
        throw new Error("Demande contradictoire.");
      }
      return;
    }
    const grille = original.saisie.grille;
    const reperes = [...grille.pieces.flatMap(p => p.elements), ...grille.compteurs, ...grille.cles];
    if (!observation || observation.length > 2000
      || (d.element !== "ensemble" && !reperes.some(e => e.id === d.element))) {
      throw new Error("Précisez l’élément et votre observation.");
    }
    const chauffage = original.chauffage.includes(d.element);
    const periode = chauffage ? await source.premierMois(db, original.lotId, c.organisationId) : null;
    verifierComplement(original.etablieLe, b.jour, chauffage, periode);
    await db.query(
      `insert into socle.complements_entree(organization_id,bail_id,compte_id,demande_id,element_id,observation,demande_le)
        values ($1,$2,$3,$4,$5,$6,$7)`, [...parametres(c), compte, d.id, d.element, observation, b.instant]);
  });
}
