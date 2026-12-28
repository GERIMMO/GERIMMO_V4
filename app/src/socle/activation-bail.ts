import "server-only";
import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { construireEcheancier } from "@/domaines/01-location/echeancier";
import { compteConnecte } from "./encaissements";
import { dansTransaction } from "./transaction";
import type { Invitation } from "./signature-bail";

type Cible = Pick<Invitation, "organisationId" | "bailId">;
type Version = Cible & { versionId: string };
type Piece = { documentId: string; empreinte: string };
type Copie = Version & Piece & { pdf: Uint8Array; signatureVerifiee: boolean };

// Le prestataire vérifie les signatures et le lien avec l'original figé.
// L'adaptateur d'activation applique le circuit historique autorisé dans la
// même transaction. Il ne reçoit aucun droit du locataire pour agir en bailleur.
export type Activation = {
  copieSignee(db: PoolClient, piece: Version & Piece): Promise<Copie>;
  activer(db: PoolClient, version: Version, bailSigne: Uint8Array): Promise<void>;
};

const empreinte = (pdf: Uint8Array) => createHash("sha256").update(pdf).digest("hex");

async function premierAppel(db: PoolClient, cible: Cible, lot: string, pdf: Uint8Array, compteId: string) {
  const { organisationId, bailId } = cible;
  const { rows: [b] } = await db.query(
    `select b.date_debut::text as debut, b.date_fin::text as fin, (100*b.loyer_hc)::bigint as loyer,
       (100*coalesce(b.charges,0))::bigint as charges, coalesce(b.jour_echeance,1) as jour,
       coalesce(b.paiement_echeance,'echoir') as paiement,
       greatest(date_trunc('month',b.date_debut::timestamp)::date,b.loyers_suivis_depuis)::text as periode
     from public.baux b join public.lots l on l.id=b.lot_id and l.organization_id=b.organization_id
     join public.documents d on d.id=b.document_signe and d.organization_id=b.organization_id
     where b.organization_id=$1 and b.id=$2 and b.lot_id=$3 and b.etat='actif' and l.etat='loue'
       and d.type='bail' and d.mime_type='application/pdf' and d.purged_at is null and d.empreinte=$4
     for share of d,l`, [organisationId,bailId,lot,empreinte(pdf)]);
  if (!b) throw new Error("Activation ou dépôt du bail signé incomplet");
  const identite = { compteId, organisationId, role: "proprietaire_direct" as const };
  const { appels: [appel] } = construireEcheancier({
    compteId, adhesion: { ...identite, statut: "active" }, lien: { ...identite, bailId },
  }, {
    organisationId, bailId, premierJourDu: b.debut, dernierJourDu: b.fin, jourEcheance: b.jour,
    paiementEcheance: b.paiement, loyerHcCentimes: Number(b.loyer), chargesCentimes: Number(b.charges),
  }, {
    organisationId, bailId, premierePeriode: b.periode, dernierePeriode: b.periode, soldeAnterieurCentimes: 0,
  });
  if (!appel) throw new Error("Première période non couverte");
  const valeurs = [organisationId, bailId, appel.periode, appel.dateEcheance,
    appel.loyerHcCentimes, appel.chargesCentimes, appel.montantDuCentimes, appel.joursDus < appel.joursMois];
  await db.query(`insert into public.appels_loyer
    (organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du,prorata)
    values ($1,$2,$3,$4,$5::numeric/100,$6::numeric/100,$7::numeric/100,$8)
    on conflict (bail_id,periode) do nothing`, valeurs);
  // Un appel préexistant doit correspondre au bail. Ne jamais le réécrire.
  const conforme = await db.query(`select 1 from public.appels_loyer where organization_id=$1
    and bail_id=$2 and periode=$3 and date_echeance=$4 and loyer_hc*100=$5 and charges*100=$6
    and montant_du*100=$7 and prorata=$8 for share`, valeurs);
  if (conforme.rowCount !== 1) throw new Error("Appel existant différent");
}

// Appel interne sous le verrou du bail pris par repondreInvitation. Toute
// erreur annule la dernière écriture et ses effets. La preuve reste rejouable
// depuis l'adaptateur, y compris si la réponse du serveur a été perdue.
export async function finaliserBail(
  db: PoolClient, source: Activation, version: Version, lot: string, bailleur: string,
  pieces: { id: string; empreinte: string }[],
) {
  const { organisationId, bailId, versionId } = version;
  const cle = [organisationId,bailId,versionId];
  const { rows: [droit] } = await db.query(
    `select i.compte_id from socle.invitations_bail i
       join public.memberships m on m.account_id=i.compte_id and m.organization_id=i.organization_id
       join public.accounts a on a.id=m.account_id
       join socle.versions_bail v on v.organization_id=i.organization_id and v.bail_id=i.bail_id and v.version_id=i.version_id
      where i.organization_id=$1 and i.bail_id=$2 and i.version_id=$3 and i.compte_id=$4
        and v.invalidee_le is null and i.qualite='proprietaire_direct' and m.role=i.qualite::public.membership_role
        and m.status='active' and a.efface_le is null and i.document_id=$5 and not exists (
          select 1 from socle.invitations_bail s left join socle.preuves_bail p
            using(organization_id,bail_id,version_id,invitation_id)
          where s.organization_id=$1 and s.bail_id=$2 and s.version_id=$3
            and p.decision is distinct from 'signature')
      for share of m,a`, [...cle,bailleur,pieces[0].id]);
  if (!droit) throw new Error("Signature incomplète ou droit retiré");
  const copies = [];
  for (const original of pieces) {
    const copie = await source.copieSignee(db, { organisationId,bailId,versionId,
      documentId: original.id, empreinte: original.empreinte });
    if (copie.organisationId !== organisationId || copie.bailId !== bailId || copie.versionId !== versionId
      || copie.documentId !== original.id || copie.empreinte !== original.empreinte
      || copie.signatureVerifiee !== true || Buffer.from(copie.pdf).subarray(0,5).toString() !== "%PDF-") {
      throw new Error("Copie signée indisponible");
    }
    copies.push({ id: original.id, pdf: Buffer.from(copie.pdf) });
  }
  await source.activer(db, { organisationId,bailId,versionId }, Buffer.from(copies[0].pdf));
  await premierAppel(db, version, lot, copies[0].pdf, droit.compte_id);
  const { rows: [e] } = await db.query("select socle.emettre($1,'bail.signe',$2,$3) as id",
    [organisationId,bailId,{ bail_id: bailId, lot_id: lot }]);
  for (const [indice, doc] of copies.entries()) {
    await db.query(`insert into socle.archives_bail(organization_id,bail_id,version_id,document_id,
      evenement_id,nature,empreinte,pdf) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [...cle,doc.id,e.id,indice === 0 ? "bail" : "caution",empreinte(doc.pdf),doc.pdf]);
  }
}

// L'original commun est accessible à chaque partie. Une caution ne reçoit
// que son propre acte. Une personne de la même organisation sans invitation
// ne reçoit rien, même si elle connaît les identifiants du bail.
export async function mesExemplaires(pool: Pool, cible: Cible) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { rows } = await db.query<{ nature: "bail" | "caution"; pdf: Buffer; empreinte: string }>(
      `select d.nature,d.pdf,d.empreinte from socle.archives_bail d
       where d.organization_id=$1 and d.bail_id=$2 and exists (
         select 1 from socle.invitations_bail i
           join public.memberships m on m.organization_id=i.organization_id and m.account_id=i.compte_id
           join public.accounts a on a.id=m.account_id
           join public.persons p on p.organization_id=i.organization_id and p.id=i.personne_id
          where i.organization_id=d.organization_id and i.bail_id=d.bail_id and i.version_id=d.version_id
            and i.compte_id=$3 and a.efface_le is null and m.status='active' and m.role::text=i.qualite
            and p.archived_at is null and (i.qualite='proprietaire_direct' or p.account_id=i.compte_id)
            and (d.nature='bail' or d.document_id=i.document_id))
       order by d.nature,d.document_id`, [cible.organisationId,cible.bailId,compte]);
    return rows.map(({ nature,pdf,empreinte: attendue }) => {
      if (empreinte(pdf) !== attendue) throw new Error("Exemplaire altéré");
      return { nature, pdf };
    });
  });
}
