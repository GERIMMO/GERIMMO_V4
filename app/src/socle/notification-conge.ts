import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { Pool, PoolClient } from "pg";
import {
  dernierJourDu, verifierNotification, type CibleConge, type DetailNotification,
  type NotificationConge, type OccupationConge,
} from "@/domaines/01-location/notification";
import { dansTransaction } from "./transaction";
import { compteConnecte, verifierBail } from "./droits-bail";

export type SourceConge = (db: PoolClient, cible: CibleConge) => Promise<NotificationConge>;
export type SourceOccupation = (db: PoolClient, cible: CibleConge, lotId: string) => Promise<OccupationConge>;
type Archive = {
  bail_id: string;
  lot_id: string;
  acte_id: string;
  auteur: NotificationConge["auteur"];
  sortant_id: string | null;
  evenement_id: string | null;
  detail: { notification: DetailNotification; occupation: OccupationConge | null };
};

function memesReferences(c: CibleConge, d: CibleConge) {
  return c.organisationId === d.organisationId && c.bailId === d.bailId && c.congeId === d.congeId;
}

async function verrouiller(db: PoolClient, c: CibleConge, compte: string) {
  const contexte = await verifierBail(db, compte, c);
  const { rows: [bail] } = await db.query(
    `select lot_id, etat, type, locataire_principal, date_debut::text as debut,
            public.aujourdhui_paris()::text as jour from public.baux where organization_id=$1 and id=$2`,
    [c.organisationId, c.bailId]);
  const { rows: [archive] } = await db.query<Archive>(
    "select * from socle.notifications_conge where organization_id=$1 and conge_id=$2 for update",
    [c.organisationId, c.congeId]);
  if (archive && (archive.bail_id !== c.bailId || archive.lot_id !== bail.lot_id)) throw new Error("Accès refusé.");
  return { contexte, bail, archive };
}

// Les parties du banc sont identifiées en base, jamais par un libellé.
// Le congé d'un seul colocataire ne clôture pas le bail commun.
async function verifierParties(
  db: PoolClient, n: NotificationConge, principal: string, compte: string,
) {
  const { rows } = await db.query(
    `select person_id from public.bail_personnes where organization_id=$1 and bail_id=$2
      and role='colocataire' and date_depart is null for share`, [n.organisationId, n.bailId]);
  const titulaires = new Set([principal, ...rows.map(l => l.person_id)]);
  const parties = n.auteur === "locataire"
    ? [{ personneId: n.sortantId, compteId: n.auteurId }, ...n.receptions] : n.receptions;
  if (n.auteur === "bailleur" && [...titulaires].some(id => !parties.some(p => p.personneId === id))) {
    throw new Error("Titulaire absent du congé.");
  }
  for (const p of parties) {
    const bailleur = p.compteId === compte;
    if (bailleur !== (n.auteur === "locataire" && p.personneId !== n.sortantId)
      || (!bailleur && !titulaires.has(p.personneId))) throw new Error("Accès refusé.");
    const droit = await db.query(
      `select 1 from public.persons p join public.accounts a on a.id=p.account_id
         join public.memberships m on m.account_id=a.id and m.organization_id=p.organization_id
        where p.organization_id=$1 and p.id=$2 and a.id=$3 and a.efface_le is null
          and p.archived_at is null and m.status='active' and m.role=$4
          and ($4 <> 'proprietaire_direct' or exists (
            select 1 from public.detentions d where d.organization_id=p.organization_id
              and d.person_id=p.id and d.lot_id=$5 and d.date_debut<=public.aujourdhui_paris()
              and (d.date_fin is null or d.date_fin>=public.aujourdhui_paris()) for share))
        for share of p,a,m`, [n.organisationId, p.personneId, p.compteId,
      bailleur ? "proprietaire_direct" : "locataire", n.lotId]);
    if (!droit.rowCount) throw new Error("Accès refusé.");
  }
}

function verifierSuite(avant: DetailNotification, suite: DetailNotification) {
  const { destinataires, terme, ...fixe } = avant;
  const { destinataires: nouveaux, terme: fin, ...champs } = suite;
  if (!isDeepStrictEqual(fixe, champs) || (terme && terme !== fin) || destinataires.length !== nouveaux.length) {
    throw new Error("Congé contradictoire.");
  }
  for (const [i, r] of destinataires.entries()) {
    const n = nouveaux[i];
    if (r.personneId !== n.personneId || r.compteId !== n.compteId || r.mode !== n.mode
      || (r.presentation && r.presentation !== n.presentation)
      || (r.preuveId && (r.preuveId !== n.preuveId || r.recueLe !== n.recueLe))) {
      throw new Error("Preuves contradictoires.");
    }
  }
}

export async function enregistrerNotification(pool: Pool, c: CibleConge, source: SourceConge) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { bail, archive, contexte } = await verrouiller(db, c, compte);
    const n = await source(db, c);
    if (!memesReferences(c, n) || n.lotId !== bail.lot_id || (!archive && bail.etat === "termine")) {
      throw new Error("Accès refusé.");
    }
    const regime = n.auteur === "bailleur" ? n.projet.regime : n.regime;
    if (bail.type !== "colocation" && bail.type !== (regime === "meuble_etudiant" ? "meuble" : regime)) {
      throw new Error("Régime incohérent.");
    }
    const notification = verifierNotification(contexte, n, bail.jour);
    await verifierParties(db, n, bail.locataire_principal, compte);
    const sortant = n.auteur === "locataire" ? n.sortantId : null;
    if (archive) {
      if (archive.acte_id !== n.acteId || archive.auteur !== n.auteur || archive.sortant_id !== sortant) {
        throw new Error("Congé contradictoire.");
      }
      verifierSuite(archive.detail.notification, notification);
      if (isDeepStrictEqual(archive.detail.notification, notification)) return archive.evenement_id;
      if (archive.evenement_id) throw new Error("Congé déjà notifié.");
    }

    // Conserver les présentations et les remises partielles sans notifier
    // les autres domaines. L'événement et la dernière pièce sont atomiques.
    const params = [c.organisationId, c.congeId];
    let evenement: string | null = null;
    if (notification.terme) {
      const { rows: [fait] } = await db.query(
        "select socle.emettre($1,'conge.enregistre',$2,$3) as id",
        [...params, { conge_id: c.congeId, bail_id: c.bailId }]);
      evenement = fait.id;
    }
    const detail = { notification, occupation: null };
    if (archive) {
      await db.query(`update socle.notifications_conge set detail=$3, evenement_id=$4,
        modifie_le=clock_timestamp(), enregistre_par=$5 where organization_id=$1 and conge_id=$2`,
        [...params, detail, evenement, compte]);
    } else {
      await db.query(`insert into socle.notifications_conge
        (organization_id,conge_id,bail_id,acte_id,lot_id,enregistre_par,auteur,sortant_id,detail,evenement_id)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [...params, c.bailId, n.acteId, n.lotId, compte, n.auteur, sortant, detail, evenement]);
    }
    return evenement;
  });
}

// Le remplacement attesté arrive parfois après le congé. Conserver ce fait
// séparément sans réémettre la notification ni solder automatiquement le bail.
export async function suivreOccupation(pool: Pool, c: CibleConge, source: SourceOccupation) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { archive, bail } = await verrouiller(db, c, compte);
    const terme = archive?.detail.notification.terme;
    if (!terme || !archive.evenement_id) throw new Error("Notification incomplète.");
    const o = await source(db, c, archive.lot_id);
    if (!memesReferences(c, o) || (o.dernierJourOccupe && o.dernierJourOccupe < bail.debut)
      || (o.remplacement && (o.remplacement.organisationId !== c.organisationId
        || o.remplacement.lotId !== archive.lot_id || o.remplacement.personneId === archive.sortant_id))) throw new Error("Occupation incohérente.");
    const avant = archive.detail.occupation;
    if ((avant?.dernierJourOccupe && avant.dernierJourOccupe !== o.dernierJourOccupe)
      || (avant?.remplacement && !isDeepStrictEqual(avant.remplacement, o.remplacement))) {
      throw new Error("Occupation déjà constatée.");
    }
    const fin = dernierJourDu(archive.auteur, terme, o, bail.jour);
    if (!isDeepStrictEqual(avant, o)) {
      await db.query(`update socle.notifications_conge set detail=$3,modifie_le=clock_timestamp()
        where organization_id=$1 and conge_id=$2`,
        [c.organisationId, c.congeId, { ...archive.detail, occupation: o }]);
    }
    return { terme, dernierJourDu: fin };
  });
}
