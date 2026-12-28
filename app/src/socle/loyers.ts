import "server-only";
import type { Pool, PoolClient } from "pg";
import { loyersBailleur, saisirPaiement, type Saisie } from "@/domaines/01-location/loyers";
import { mesLoyers, telechargerPiece, type DossierLocataire } from "@/domaines/01-location/mes-loyers";
import { compteConnecte, enregistrerEncaissement, verifierBail } from "./encaissements";
import { dansTransaction } from "./transaction";

type Bail = { organisationId: string; bailId: string };

// Sur le serveur de recette, les appels viennent du même calcul que le
// producteur. Toujours vérifier la session et le lien au bail avant cet accès.
async function echeancier(db: PoolClient, bail: Bail) {
  const valeurs = [bail.organisationId, bail.bailId];
  const { rows: [lot] } = await db.query(
    `select l.nom, public.aujourdhui_paris()::text as jour from public.baux b
     join public.lots l on l.organization_id = b.organization_id and l.id = b.lot_id
     where b.organization_id = $1 and b.id = $2`, valeurs,
  );
  if (!lot) throw new Error("Accès refusé.");
  const { rows } = await db.query(
    `select a.id, a.periode::text, a.date_echeance::text,
            (100 * e.montant_du)::bigint as du, (100 * e.montant_couvert)::bigint as couvert
     from public.etat_loyers_bail_brut($2) e join public.appels_loyer a on a.id = e.appel_id
     where a.organization_id = $1 and a.bail_id = $2 order by a.periode desc`, valeurs,
  );
  return {
    ...bail, logement: String(lot.nom), aujourdhui: String(lot.jour),
    appels: rows.map((r) => ({
      ...bail, appelId: String(r.id), periode: String(r.periode), dateEcheance: String(r.date_echeance),
      du: Number(r.du), couvert: Number(r.couvert),
    })),
  };
}

async function espaceBailleur(pool: Pool, bail: Bail, encaissementId?: string) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async (db) => {
    const contexte = await verifierBail(db, compte, bail);
    const dossier = await echeancier(db, bail);
    const { rows } = encaissementId ? await db.query(
      `select a.periode::text, i.montant_centimes from socle.imputations_loyer i
       left join public.appels_loyer a on a.id = i.appel_id and a.organization_id = i.organization_id
         and a.bail_id = i.bail_id
       where i.organization_id = $1 and i.bail_id = $2 and i.encaissement_id = $3 order by a.periode`,
      [bail.organisationId, bail.bailId, encaissementId],
    ) : { rows: [] };
    const repartition = rows.map((r) => ({ ...bail, periode: r.periode, montantCentimes: Number(r.montant_centimes) }));
    return { contexte, dossier, repartition };
  });
}

export async function voirLoyers(pool: Pool, bail: Bail) {
  const { contexte, dossier } = await espaceBailleur(pool, bail);
  return loyersBailleur(contexte, dossier);
}

export async function payerLoyer(pool: Pool, bail: Bail, saisie: Saisie) {
  const { contexte, dossier } = await espaceBailleur(pool, bail);
  return saisirPaiement(contexte, dossier, saisie, async (commande) => {
    // Le producteur revérifie les droits pendant l'écriture et émet le fait.
    const paiement = await enregistrerEncaissement(pool, commande);
    return espaceBailleur(pool, bail, paiement.encaissementId);
  });
}

// Ici les pièces sont adressées au locataire principal. La session, le lien
// et le destinataire sont revérifiés dans chaque transaction de téléchargement.
async function espaceLocataire(pool: Pool, bail: Bail, documentId?: string) {
  const compteId = await compteConnecte();
  return dansTransaction(pool, async (db) => {
    const { rows: [personne] } = await db.query(
      `select p.id, p.email, public.quittance_envoi_autorise(b.organization_id,b.id,p.email) as accord,
              c.quittances_modifie_le, b.etat
       from public.baux b join public.organizations o on o.id = b.organization_id
       join public.persons p on p.organization_id = o.id and p.id = b.locataire_principal
       join public.accounts a on a.id = p.account_id
       join public.memberships m on m.organization_id = o.id and m.account_id = a.id
       left join public.consentements_documents_locataire c on c.organization_id = o.id and c.person_id = p.id
       where o.id = $1 and b.id = $2 and a.id = $3 and a.efface_le is null and p.archived_at is null
         and o.type = 'proprietaire_direct' and m.status = 'active' and m.role = 'locataire'
         and b.etat in ('actif','preavis','termine')
       for share of o,b,p,a,m`, [bail.organisationId, bail.bailId, compteId],
    );
    if (!personne) throw new Error("Accès refusé.");
    const identite = { compteId, organisationId: bail.organisationId, role: "locataire" as const };
    const contexte = {
      compteId, adhesion: { ...identite, statut: "active" as const }, lien: { ...identite, bailId: bail.bailId },
    };
    const { logement, appels } = await echeancier(db, bail);
    const { rows } = await db.query(
      `select i.appel_id, i.encaissement_id, i.montant_centimes, i.date_paiement::text, j.numero,
              i.nature, d.document_id, (d.cree_le at time zone 'Europe/Paris')::date::text as emission,
              case when d.document_id::text = $4 then d.contenu end as texte
       from socle.imputations_loyer i join socle.journal j
         on j.evenement_id = i.evenement_id and j.organization_id = i.organization_id
           and j.domaine = '01' and j.etat = 'attente'
       left join socle.archives_loyer d on d.organization_id = i.organization_id and d.document_id = i.id
         and d.destinataire_id = $3
       where i.organization_id = $1 and i.bail_id = $2 and i.appel_id is not null order by j.numero`,
      [bail.organisationId, bail.bailId, personne.id, documentId ?? null],
    );
    const dossier: DossierLocataire = {
      ...bail, compteId, personneId: personne.id, logement, adresse: personne.email,
      peutAccepter: personne.etat !== "termine",
      reception: { numerique: personne.accord, modifieLe: personne.quittances_modifie_le?.toISOString() ?? null },
      termes: appels.map(({ appelId, periode, du, couvert }) => {
        const lignes = rows.filter((r) => r.appel_id === appelId);
        return {
          ...bail, appelId, periode, montantDuCentimes: du, resteCentimes: du - couvert,
          versements: lignes.map((r) => ({
            ...bail, appelId, encaissementId: r.encaissement_id, ordre: Number(r.numero),
            datePaiement: r.date_paiement, montantCentimes: Number(r.montant_centimes),
          })),
          pieces: lignes.filter((r) => r.document_id).map((r) => ({
            ...bail, appelId, personneId: personne.id, documentId: r.document_id, nature: r.nature,
            montantCentimes: r.nature === "quittance" ? du : Number(r.montant_centimes),
            date: r.nature === "quittance" ? r.emission : r.date_paiement, texte: r.texte ?? "",
          })),
        };
      }),
    };
    return { contexte, dossier };
  });
}

export async function voirMesLoyers(pool: Pool, bail: Bail) {
  const { contexte, dossier } = await espaceLocataire(pool, bail);
  return mesLoyers(contexte, dossier);
}

export async function lireMaPiece(pool: Pool, bail: Bail, documentId: string) {
  const { contexte, dossier } = await espaceLocataire(pool, bail, documentId);
  return telechargerPiece(contexte, dossier, documentId);
}
