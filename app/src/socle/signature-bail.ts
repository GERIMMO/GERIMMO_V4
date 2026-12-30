import "server-only";
import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { exigerPouvoirSignature, type DossierBailleur } from "@/domaines/01-location/bailleur";
import { mentionCautionConforme } from "@/lib/mention-caution";
import { compteConnecte } from "./encaissements";
import { dansTransaction } from "./transaction";
import { traiterLivre } from "./livraison-livre";
import { traiterOffres } from "./livraison-offres";
import { finaliserBail, type Activation } from "./activation-bail";

type Cible = { organisationId: string; bailId: string };
type Role = "proprietaire_direct" | "locataire" | "garant";
type Partie = { compteId: string; personneId: string; role: Role };
type Piece = Cible & { documentId: string; pdf: Uint8Array };
type Acte = Piece & { garantId: string; locataireId: string; mention: string };
type Dossier = Cible & {
  revision: string;
  bail: Piece;
  actes: Acte[];
  blocages: string[];
};
type Retour = Cible & Partie & {
  invitationId: string;
  versionId: string;
  preuveId: string;
  empreinte: string;
  decision: "signature" | "refus";
  horodatage: string;
  identiteVerifiee: boolean;
  integriteVerifiee: boolean;
  consentement: boolean;
  mention?: string;
  attestation: Uint8Array;
};

// Adaptateurs privés de 00, jamais fournis par un formulaire. Les documents
// et les droits sont relus dans la transaction du bail. Le dernier adaptateur
// lit une attestation déjà authentifiée et conservée par le prestataire simulé.
export type SourceSignature = {
  dossier(db: PoolClient, cible: Cible): Promise<Dossier>;
  pouvoir(db: PoolClient, cible: Cible, compteId: string): Promise<DossierBailleur>;
  preuve(db: PoolClient, preuveId: string): Promise<Retour | null>;
};

const empreinte = (contenu: Uint8Array | string) => createHash("sha256").update(contenu).digest("hex");
const memeBail = (a: Cible, b: Cible) => a.bailId === b.bailId && a.organisationId === b.organisationId;

async function verrouiller(db: PoolClient, cible: Cible, compteId: string, avecReprise = false) {
  const { rows: [bail] } = await db.query<{
    role: Role; principal: string; lot: string; contenu: string; etat: string;
  }>(`select m.role, b.etat, b.locataire_principal as principal, b.lot_id as lot, to_jsonb(b)::text as contenu
    from public.baux b join public.organizations o on o.id = b.organization_id
    join public.memberships m on m.organization_id = b.organization_id
    join public.accounts a on a.id = m.account_id
    where b.organization_id=$1 and b.id=$2 and a.id=$3 and a.efface_le is null
      and o.type='proprietaire_direct' and public.org_ecriture_ouverte(o.id)
      and m.status='active' and m.role in ('proprietaire_direct','locataire','garant')
      and (b.etat='brouillon' or ($4 and b.etat='actif')) and b.locataire_principal is not null
    for update of b for share of o, m, a`, [cible.organisationId, cible.bailId, compteId, avecReprise]);
  if (!bail) throw new Error("Accès refusé");
  return bail;
}

// Chaque personne a son propre compte rattaché. Les autres locataires ne
// peuvent jamais emprunter l'invitation du principal, ni celle d'une caution.
async function parties(db: PoolClient, cible: Cible, principal: string) {
  const { rows } = await db.query<{ personne: string; role: "garant" | "colocataire"; couvert: string | null }>(
    `select person_id as personne, role, garant_de as couvert from public.bail_personnes
      where organization_id=$1 and bail_id=$2 and date_depart is null order by person_id for share`,
    [cible.organisationId, cible.bailId]);
  const attendus = [{ personne: principal, role: "colocataire", couvert: null }, ...rows];
  const liste: (Partie & { couvert: string | null })[] = [];
  for (const p of attendus) {
    const role = p.role === "garant" ? "garant" : "locataire";
    const { rows: [lien] } = await db.query<{ compte: string }>(
      `select a.id as compte from public.persons p
       join public.accounts a on a.id=p.account_id
       join public.memberships m on m.account_id=a.id and m.organization_id=p.organization_id
       where p.organization_id=$1 and p.id=$2 and p.archived_at is null and a.efface_le is null
         and m.status='active' and m.role=$3 for share of p,a,m`, [cible.organisationId, p.personne, role]);
    if (!lien || liste.some(s => s.compteId === lien.compte)) throw new Error("Signataire absent ou ambigu");
    liste.push({ personneId: p.personne, compteId: lien.compte, role, couvert: p.couvert });
  }
  return liste;
}

type Bail = Awaited<ReturnType<typeof verrouiller>>;

async function preparer(db: PoolClient, source: SourceSignature, cible: Cible, bail: Bail) {
  const d = await source.dossier(db, cible);
  if (!memeBail(d, cible) || !d.revision.trim() || d.blocages.length) throw new Error("Dossier incomplet");
  const personnes = await parties(db, cible, bail.principal);
  const documents = [d.bail, ...d.actes].map(p => {
    if (!memeBail(p, cible) || !p.documentId.trim() || !p.pdf.length) throw new Error("Document absent ou étranger");
    return { id: p.documentId, empreinte: empreinte(p.pdf), contenu: Buffer.from(p.pdf).toString("base64") };
  });
  const garants = personnes.filter(p => p.role === "garant");
  if (new Set(documents.map(p => p.id)).size !== documents.length || d.actes.length !== garants.length) {
    throw new Error("Vérifiez les pièces à signer");
  }
  for (const p of garants) {
    const acte = d.actes.find(a => a.garantId === p.personneId);
    if (!acte || !acte.mention.trim() || acte.locataireId !== p.couvert
      || !personnes.some(l => l.role === "locataire" && l.personneId === p.couvert)) {
      throw new Error("Vérifiez le cautionnement séparé");
    }
  }
  const actes = d.actes.map(({ garantId, locataireId, mention }) => ({ garantId, locataireId, mention }));
  // Le champ updated_at historique ne change pas pour toutes les écritures.
  // Inclure le contenu relu sous verrou, sans le copier dans le journal.
  const contenu = empreinte(JSON.stringify({
    bail: bail.contenu, revision: d.revision, personnes, actes,
    pieces: documents.map(p => [p.id, p.empreinte]),
  }));
  return { d, documents, personnes, contenu };
}

async function verifierPouvoir(db: PoolClient, source: SourceSignature, cible: Cible, compteId: string, revision: string) {
  const dossier = await source.pouvoir(db, cible, compteId);
  if (!memeBail(dossier, cible) || dossier.version !== revision) throw new Error("Pouvoir périmé");
  const { rows } = await db.query<{ id: string; account_id: string | null }>(
    `select p.id, p.account_id from public.detentions d join public.persons p
       on d.organization_id=p.organization_id and d.person_id=p.id
       join public.baux b on b.organization_id=d.organization_id and b.lot_id=d.lot_id
      where b.organization_id=$1 and b.id=$2 and p.archived_at is null
        and d.date_debut<=public.aujourdhui_paris()
        and (d.date_fin is null or d.date_fin>=public.aujourdhui_paris()) for share of d,p`,
    [cible.organisationId, cible.bailId]);
  if (!rows.length || rows.length !== dossier.titulaires.length
    || (dossier.qualite === "Personne physique" && rows[0].account_id !== compteId)
    || !rows.every(p => dossier.titulaires.some(t => t.personneId === p.id))) throw new Error("Signature bloquée");
  const identite = { compteId, organisationId: cible.organisationId, role: "proprietaire_direct" } as const;
  return exigerPouvoirSignature({
    compteId, adhesion: { ...identite, statut: "active" }, lien: { ...identite, bailId: cible.bailId },
  }, dossier);
}

export async function figerBail(pool: Pool, source: SourceSignature, cible: Cible) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const bail = await verrouiller(db, cible, compte);
    if (bail.role !== "proprietaire_direct") throw new Error("Accès refusé");
    const { d, documents, personnes, contenu } = await preparer(db, source, cible, bail);
    const pouvoir = await verifierPouvoir(db, source, cible, compte, d.revision);
    const cle = [cible.organisationId, cible.bailId];
    const { rows: [ancienne] } = await db.query<{ version_id: string; empreinte: string; invalidee_le: Date | null }>(
      `select version_id, empreinte, invalidee_le from socle.versions_bail
       where organization_id=$1 and bail_id=$2 and revision=$3`, [...cle, d.revision]);
    if (ancienne) {
      if (ancienne.invalidee_le || ancienne.empreinte !== contenu) throw new Error("Nouvelle version requise");
      return ancienne.version_id;
    }

    await db.query(`update socle.versions_bail set invalidee_le=clock_timestamp()
      where organization_id=$1 and bail_id=$2 and invalidee_le is null`, cle);
    const { rows: [version] } = await db.query<{ version_id: string }>(
      `insert into socle.versions_bail(organization_id,bail_id,revision,empreinte,documents)
       values ($1,$2,$3,$4,$5) returning version_id`, [...cle, d.revision, contenu, JSON.stringify(documents)]);
    for (const doc of documents) {
      const acte = d.actes.find(a => a.documentId === doc.id);
      const invites: Partie[] = personnes.filter(p => acte ? p.personneId === acte.garantId : p.role === "locataire");
      invites.push({ compteId: compte, personneId: pouvoir.signataireId, role: bail.role });
      for (const p of invites) {
        await db.query(`insert into socle.invitations_bail
          (organization_id,bail_id,version_id,document_id,personne_id,compte_id,qualite,empreinte)
          values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [...cle, version.version_id, doc.id, p.personneId, p.compteId, p.role, doc.empreinte]);
      }
    }
    return version.version_id;
  });
}

export type Invitation = Cible & { invitationId: string; versionId: string };

async function invitationsVerifiees(pool: Pool, source: SourceSignature, cible: Cible) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const bail = await verrouiller(db, cible, compte);
    const { rows } = await db.query<{ invitationId: string; versionId: string; documentId: string; empreinte: string }>(
      `select i.invitation_id as "invitationId", i.version_id as "versionId",
        i.document_id as "documentId", i.empreinte from socle.invitations_bail i
        join socle.versions_bail v using(organization_id,bail_id,version_id)
        where i.organization_id=$1 and i.bail_id=$2 and i.compte_id=$3 and i.qualite=$4
          and v.invalidee_le is null and not exists (
            select 1 from socle.preuves_bail p where p.organization_id=i.organization_id and p.bail_id=i.bail_id
            and p.version_id=i.version_id and (p.decision='refus' or p.invitation_id=i.invitation_id))`,
      [cible.organisationId, cible.bailId, compte, bail.role]);
    if (!rows.length) return [];
    const { contenu, documents } = await preparer(db, source, cible, bail);
    const version = await db.query(`select 1 from socle.versions_bail
      where organization_id=$1 and bail_id=$2 and version_id=$3 and empreinte=$4 and invalidee_le is null`,
    [cible.organisationId, cible.bailId, rows[0].versionId, contenu]);
    if (!version.rowCount) return [];
    return rows.map(invitation => {
      const piece = documents.find(p => p.id === invitation.documentId && p.empreinte === invitation.empreinte);
      if (!piece) throw new Error("Nouvelle version requise");
      return { invitation, piece };
    });
  });
}

export async function mesInvitations(pool: Pool, source: SourceSignature, cible: Cible) {
  return (await invitationsVerifiees(pool, source, cible)).map(i => i.invitation);
}

export async function lireAvantSignature(pool: Pool, source: SourceSignature, cible: Invitation) {
  const invitations = await invitationsVerifiees(pool, source, cible);
  const choix = invitations.find(({ invitation }) => invitation.invitationId === cible.invitationId
    && invitation.versionId === cible.versionId);
  if (!choix) throw new Error("Invitation indisponible");
  return Buffer.from(choix.piece.contenu, "base64");
}

// Code civil, articles 1366 et 1367. L'identité et l'intégrité sont vérifiées
// par l'adaptateur de preuve, jamais par un booléen transmis par la page.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032042456/
export async function repondreInvitation(
  pool: Pool, source: SourceSignature, cible: Invitation, preuveId: string, activation?: Activation,
) {
  const compte = await compteConnecte();
  const resultat = await dansTransaction(pool, async db => {
    const bail = await verrouiller(db, cible, compte, !!activation);
    const cle = [cible.organisationId, cible.bailId, cible.versionId];
    const { rows: [i] } = await db.query(
      `select i.personne_id, i.document_id, i.empreinte, v.cree_le, v.empreinte as contenu, p.preuve_id,
        clock_timestamp() as maintenant
       from socle.invitations_bail i join socle.versions_bail v using(organization_id,bail_id,version_id)
       left join socle.preuves_bail p using(organization_id,bail_id,version_id,invitation_id)
       where i.organization_id=$1 and i.bail_id=$2 and i.version_id=$3 and i.invitation_id=$4
         and i.compte_id=$5 and i.qualite=$6 and v.invalidee_le is null`,
      [...cle, cible.invitationId, compte, bail.role]);
    if (!i) throw new Error("Invitation indisponible");
    if (bail.etat === "actif") {
      const archive = await db.query(`select 1 from socle.archives_bail where organization_id=$1
        and bail_id=$2 and version_id=$3 and nature='bail'`, cle);
      if (!archive.rowCount || i.preuve_id !== preuveId) throw new Error("Invitation indisponible");
      return { etat: "actif", reprise: true };
    }
    const { d, contenu, documents } = await preparer(db, source, cible, bail);
    if (i.contenu !== contenu) throw new Error("Nouvelle version requise");

    if (!i.preuve_id) {
      const refus = await db.query(`select 1 from socle.preuves_bail where organization_id=$1
        and bail_id=$2 and version_id=$3 and decision='refus'`, cle);
      if (refus.rowCount) throw new Error("Invitation indisponible");
      const p = await source.preuve(db, preuveId);
      if (!p || !memeBail(p, cible) || p.invitationId !== cible.invitationId || p.versionId !== cible.versionId
        || p.preuveId !== preuveId || !preuveId.trim() || p.compteId !== compte || p.personneId !== i.personne_id
        || p.role !== bail.role || p.empreinte !== i.empreinte || p.identiteVerifiee !== true
        || p.integriteVerifiee !== true || !p.attestation?.length
        || (p.decision !== "signature" && p.decision !== "refus") || p.consentement !== (p.decision === "signature")
        || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(p.horodatage)
        || !Number.isFinite(Date.parse(p.horodatage)) || Date.parse(p.horodatage) < i.cree_le.getTime()
        || Date.parse(p.horodatage) > i.maintenant.getTime()) throw new Error("Preuve incomplète ou incohérente");

      let pouvoirId: string | null = null;
      if (p.decision === "signature" && bail.role === "proprietaire_direct") {
        const pouvoir = await verifierPouvoir(db, source, cible, compte, d.revision);
        if (pouvoir.signataireId !== i.personne_id) throw new Error("Signature bloquée");
        pouvoirId = pouvoir.preuveId;
      }
      if (p.decision === "signature" && bail.role === "garant") {
        const acte = d.actes.find(a => a.documentId === i.document_id && a.garantId === i.personne_id);
        if (!acte || !mentionCautionConforme(acte.mention, p.mention)) throw new Error("Mention incomplète");
      }
      await db.query(`insert into socle.preuves_bail
        (organization_id,bail_id,version_id,invitation_id,preuve_id,decision,horodatage,pouvoir_id,attestation)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [...cle, cible.invitationId, preuveId, p.decision,
        p.horodatage, pouvoirId, p.attestation]);
    } else if (i.preuve_id !== preuveId) throw new Error("Décision déjà reçue");

    const { rows: [etat] } = await db.query(
      `select bool_or(p.decision='refus') as refuse,
        count(*)=count(*) filter (where p.decision='signature') as complet
       from socle.invitations_bail i left join socle.preuves_bail p using(organization_id,bail_id,version_id,invitation_id)
       where i.organization_id=$1 and i.bail_id=$2 and i.version_id=$3`, cle);
    if (activation && etat.complet && !etat.refuse) {
      const { rows: [titulaire] } = await db.query(
        `select compte_id, personne_id from socle.invitations_bail where organization_id=$1 and bail_id=$2
          and version_id=$3 and document_id=$4 and qualite='proprietaire_direct'`, [...cle,d.bail.documentId]);
      const pouvoir = await verifierPouvoir(db, source, cible, titulaire.compte_id, d.revision);
      if (pouvoir.signataireId !== titulaire.personne_id) throw new Error("Signature bloquée");
      await finaliserBail(db, activation, cible, bail.lot, titulaire.compte_id, documents);
      return { etat: "actif", reprise: !!i.preuve_id };
    }
    return { etat: etat.refuse ? "refuse" : etat.complet ? "complet" : "en_attente", reprise: !!i.preuve_id };
  });
  if (resultat.etat === "actif") {
    await traiterLivre(pool, cible.organisationId);
    await traiterOffres(pool, cible.organisationId);
  }
  return resultat;
}
