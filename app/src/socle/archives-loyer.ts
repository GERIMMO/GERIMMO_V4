import "server-only";
import type { Pool } from "pg";
import { preparerQuittance, euros } from "@/domaines/01-location/quittance";
import { preparerRecus, type Imputation } from "@/domaines/01-location/recu";
import { bornesTerme } from "@/lib/documents/modeles/communs";
import { dansTransaction } from "./transaction";

// Traitement interne de 00. Aucun texte nominatif ne sort de la transaction.
// L'archive est identifiée par la répartition originale, même après une reprise.
export function archiverPiece(pool: Pool, organisationId: string, documentId: string) {
  return dansTransaction(pool, async (db) => {
    const { rows: [part] } = await db.query(
      `select i.* from socle.imputations_loyer i
       where i.organization_id = $1 and i.id = $2 and i.nature in ('recu','quittance')
       for update`, [organisationId, documentId],
    );
    if (!part) return "vide";
    const archive = await db.query(
      "select 1 from socle.archives_loyer where organization_id = $1 and document_id = $2",
      [organisationId, documentId],
    );
    if (archive.rowCount) return "deja_archive";

    const { rows: [d] } = await db.query(
      `select a.periode::text, a.prorata, (a.loyer_hc*100)::bigint loyer, (a.charges*100)::bigint charges,
          (a.montant_du*100)::bigint total, b.date_debut::text, b.date_fin::text, b.locataire_principal,
          q.id as quittance_id, m.account_id, public.aujourdhui_paris()::text as emission,
          case when nullif(btrim(o.address_line1),'') is not null and nullif(btrim(o.postal_code),'') is not null
            and nullif(btrim(o.city),'') is not null
            then concat_ws(' ', o.address_line1, o.postal_code, o.city) end as adresse_bailleur,
          case when nullif(btrim(h.address_line1),'') is not null and nullif(btrim(h.postal_code),'') is not null
            and nullif(btrim(h.city),'') is not null
            then concat_ws(' ', h.address_line1, h.postal_code, h.city) end as adresse_logement,
          array(select case when p.archived_at is null and nullif(btrim(p.nom),'') is not null
                then btrim(concat_ws(' ', p.prenom, p.nom)) end
                from public.detentions t join public.persons p
                  on p.organization_id = t.organization_id and p.id = t.person_id
                where t.organization_id = b.organization_id and t.lot_id = b.lot_id
                  and t.date_debut <= public.aujourdhui_paris()
                  and (t.date_fin is null or t.date_fin >= public.aujourdhui_paris())
                order by p.id) bailleurs,
          array(select case when p.archived_at is null and nullif(btrim(p.nom),'') is not null
                then btrim(concat_ws(' ', p.prenom, p.nom)) end
                from public.persons p where p.organization_id = b.organization_id
                  and (p.id = b.locataire_principal or exists (
                    select from public.bail_personnes bp where bp.organization_id = b.organization_id
                    and bp.bail_id = b.id and bp.person_id = p.id and bp.role = 'colocataire'
                    and (bp.date_depart is null or bp.date_depart >= a.periode)))
                order by p.id) locataires,
          case when public.quittance_envoi_autorise(b.organization_id, b.id, loc.email)
            then c.quittances_modifie_le::text end as accord
       from public.appels_loyer a
       join public.baux b on b.id = a.bail_id and b.organization_id = a.organization_id
       join public.organizations o on o.id = b.organization_id and o.type = 'proprietaire_direct'
       join public.lots l on l.organization_id = o.id and l.id = b.lot_id
       join public.biens h on h.organization_id = o.id and h.id = l.bien_id
       join public.memberships m on m.organization_id = o.id and m.role = 'proprietaire_direct' and m.status = 'active'
       join public.accounts compte on compte.id = m.account_id and compte.efface_le is null
       join public.persons titulaire on titulaire.account_id = m.account_id and titulaire.organization_id = o.id
         and titulaire.archived_at is null
       join public.detentions droit on droit.organization_id = o.id and droit.person_id = titulaire.id
         and droit.lot_id = l.id and droit.date_debut <= public.aujourdhui_paris()
         and (droit.date_fin is null or droit.date_fin >= public.aujourdhui_paris())
       join public.persons loc on loc.id = b.locataire_principal and loc.organization_id = o.id
         and loc.archived_at is null
       left join public.consentements_documents_locataire c on c.organization_id = o.id and c.person_id = loc.id
       left join public.quittances q on q.appel_id = a.id and q.bail_id = b.id and q.organization_id = o.id
         and q.est_quittance and q.montant = a.montant_du
       where o.id = $1 and b.id = $2 and a.id = $3
       for share of a, b, m, droit, titulaire, loc, compte`,
      [organisationId, part.bail_id, part.appel_id],
    );
    if (!d || !d.locataires.length || !d.bailleurs.length || !d.adresse_bailleur || !d.adresse_logement
      || d.locataires.includes(null) || d.bailleurs.includes(null)) return "en_attente";

    const cible = { organisationId, bailId: part.bail_id };
    const identite = { compteId: d.account_id, organisationId, role: "proprietaire_direct" as const };
    const contexte = {
      compteId: d.account_id,
      adhesion: { ...identite, statut: "active" as const },
      lien: { ...identite, bailId: part.bail_id },
    };
    const appel = { ...cible, appelId: part.appel_id, periode: d.periode, montantDuCentimes: Number(d.total) };
    const { rows: versements } = await db.query<Imputation>(
      `select i.organization_id as "organisationId", i.bail_id as "bailId", i.appel_id as "appelId",
              i.encaissement_id as "encaissementId", i.date_paiement::text as "datePaiement",
              i.montant_centimes::float8 as "montantCentimes", j.numero::float8 as ordre
       from socle.imputations_loyer i join socle.journal j
         on j.organization_id = i.organization_id and j.evenement_id = i.evenement_id
         and j.domaine = '01' and j.etat = 'attente'
       where i.organization_id = $1 and i.bail_id = $2 and i.appel_id = $3`,
      [organisationId, part.bail_id, part.appel_id],
    );

    let texte: string;
    const finale = part.nature === "quittance";
    if (finale) {
      if (!d.quittance_id) return "en_attente";
      const resultat = preparerQuittance(contexte, {
        ...appel, ...bornesTerme(d.periode, d.prorata, d.date_debut, d.date_fin),
        loyerHcCentimes: Number(d.loyer), chargesCentimes: Number(d.charges),
      }, versements, {
        ...cible, bailleurs: d.bailleurs, adresseBailleur: d.adresse_bailleur,
        locataires: d.locataires, adresseLogement: d.adresse_logement,
      }, d.emission);
      if (!resultat.quittance) return "en_attente";
      texte = resultat.quittance.texte;
    } else {
      const { recus } = preparerRecus(contexte, appel, versements);
      const recu = recus.find((r) => r.encaissementId === part.encaissement_id);
      if (!recu || recu.resteCentimes !== Number(part.reste_centimes)) return "en_attente";
      const date = recu.datePaiement.split("-").reverse().join("/");
      texte = [
        "Reçu de paiement partiel", `Bailleur · ${d.bailleurs.join(", ")} · ${d.adresse_bailleur}`,
        `Locataires · ${d.locataires.join(", ")}`, `Logement · ${d.adresse_logement}`,
        `Période · ${d.periode.slice(5, 7)}/${d.periode.slice(0, 4)}`,
        `Reçu le ${date} · ${euros(recu.montantCentimes)}`,
        `Reste dû après ce versement · ${euros(recu.resteCentimes)}`,
      ].map((ligne) => ligne.replace(/\s+/gu, " ")).join("\n");
    }

    const etat = d.accord ? "attente" : "papier";
    await db.query(
      `insert into socle.archives_loyer
        (organization_id, document_id, quittance_id, destinataire_id, contenu, canal, accord_le, etat)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [organisationId, documentId, finale ? d.quittance_id : null, d.locataire_principal,
        texte, d.accord ? "numerique" : "papier", d.accord, etat],
    );
    await db.query(
      "insert into socle.journal_archives_loyer(organization_id,document_id,etat) values ($1,$2,$3)",
      [organisationId, documentId, etat],
    );
    if (finale) {
      await db.query("select socle.emettre($1,'quittance.emise',$2,$3)",
        [organisationId, d.quittance_id, { quittance_id: d.quittance_id, bail_id: part.bail_id }]);
    }
    return etat;
  });
}
