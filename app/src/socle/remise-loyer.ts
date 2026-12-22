import "server-only";
import type { Pool } from "pg";

export type FournisseurFictif = {
  // La même clé doit rendre la première remise sans l'effectuer une seconde fois.
  remettreUneFois: (cle: string, destinataire: string, texte: string) => Promise<void>;
};

// Aucun contenu, nom, adresse ou détail d'erreur dans le journal.
export async function remettrePiece(
  pool: Pool, organisationId: string, documentId: string, fournisseur: FournisseurFictif,
) {
  // Réservation et dernière vérification de l'accord pour l'adresse courante.
  const { rows: [prise] } = await pool.query(
    `with cible as (
       select a.organization_id, a.document_id, p.email,
         coalesce(b.locataire_principal = p.id and c.quittances_modifie_le = a.accord_le
           and p.archived_at is null
           and public.quittance_envoi_autorise(i.organization_id, i.bail_id, p.email), false) as autorise
       from socle.archives_loyer a
       join socle.imputations_loyer i on i.organization_id = a.organization_id and i.id = a.document_id
       left join public.baux b on b.organization_id = i.organization_id and b.id = i.bail_id
       left join public.persons p on p.organization_id = a.organization_id and p.id = a.destinataire_id
       left join public.consentements_documents_locataire c
         on c.organization_id = p.organization_id and c.person_id = p.id
       where a.organization_id = $1 and a.document_id = $2 and a.etat = 'attente'
       for update of a
     ), reservation as (
       update socle.archives_loyer a
       set etat = case when t.autorise then 'en_cours' else 'papier' end,
           canal = case when t.autorise then 'numerique' else 'papier' end,
           tentative = case when t.autorise then gen_random_uuid() end,
           tentative_le = case when t.autorise then clock_timestamp() end
       from cible t where a.organization_id = t.organization_id and a.document_id = t.document_id
       returning a.etat, a.tentative, a.contenu, t.email
     ), journal as (
       insert into socle.journal_archives_loyer(organization_id, document_id, etat)
       select $1, $2, etat from reservation
     ) select * from reservation`,
    [organisationId, documentId],
  );
  if (!prise) return "vide";
  if (prise.etat === "papier") return "papier";

  // Pas de transaction ouverte pendant l'appel. Une panne après acceptation
  // réutilisera la clé du document, jamais le numéro de tentative.
  let etat: "remis" | "echec" = "remis";
  try {
    await fournisseur.remettreUneFois(documentId, prise.email, prise.contenu);
  } catch {
    etat = "echec";
  }
  const resultat = await pool.query(
    `with fin as (
       update socle.archives_loyer set etat = $4, tentative = null, tentative_le = null
       where organization_id = $1 and document_id = $2 and tentative = $3 and etat = 'en_cours'
       returning organization_id, document_id, etat
     ) insert into socle.journal_archives_loyer(organization_id, document_id, etat) select * from fin`,
    [organisationId, documentId, prise.tentative, etat],
  );
  return resultat.rowCount === 1 ? etat : "tentative_expiree";
}

// Réservé à 00 sur banc isolé. Un arrêt brutal peut avoir laissé une tentative
// sans réponse. Son ancien jeton ne peut plus clôturer une nouvelle tentative.
export async function reprendreRemise(pool: Pool, organisationId: string, documentId: string, ticket: string) {
  if (!/^[A-Z][A-Z0-9]{0,15}-[0-9]{1,12}$/.test(ticket)) throw new Error("Ticket invalide.");
  const resultat = await pool.query(
    `with reprise as (
       update socle.archives_loyer set etat = 'attente', tentative = null, tentative_le = null
       where organization_id = $1 and document_id = $2
         and (etat = 'echec' or (etat = 'en_cours' and tentative_le < now() - interval '15 minutes'))
       returning organization_id, document_id
     ) insert into socle.journal_archives_loyer(organization_id, document_id, etat, ticket)
       select organization_id, document_id, 'reprise', $3 from reprise`,
    [organisationId, documentId, ticket],
  );
  if (resultat.rowCount !== 1) throw new Error("Reprise indisponible.");
}
