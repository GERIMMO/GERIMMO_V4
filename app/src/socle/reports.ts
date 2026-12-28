import "server-only";
import type { Pool, PoolClient } from "pg";
import {
  delais, lireDemande, motifValide, type DemandeReport, type DecisionReport, type EtatReport, type VueReport,
} from "@/domaines/09-rendez-vous/report";
import { compteConnecte } from "./droits-bail";
import { referenceMission, verrouillerConfirmation, type Mission } from "./confirmation-intervention";
import { ouvrirPlanning, type Agenda, type RolePlanning } from "./planning-missions";
import { creneau, disponible, lireCreneaux, retenir, verrouillerAgenda } from "./reservations";
import { dansTransaction } from "./transaction";

type Report = {
  id: string; initial_id: string; demande_par: string; motif: string; expire_le: Date;
  statut: EtatReport; traite_par: string | null; retenu_id: string | null;
};

async function parametres(db: PoolClient) {
  const { rows: [p] } = await db.query(
    "select clock_timestamp() as maintenant, * from public.parametres_rdv_locataire()");
  return { maintenant: p.maintenant as Date, minimum: Number(p.delai_report_heures),
    maximum: Number(p.reports_max), reponse: Number(p.reponse_artisan_heures) };
}

async function historique(db: PoolClient, a: Agenda) {
  return (await db.query<Report>(
    `select * from socle.reports_planning where organization_id=$1 and intervention_id=$2
      order by demande_le desc,id`, referenceMission(a))).rows;
}

async function clore(
  db: PoolClient, a: Agenda, id: string, statut: EtatReport, compte: string | null, retenu: string | null = null,
) {
  const maj = await db.query(
    `update socle.reports_planning set statut=$4, traite_le=clock_timestamp(),traite_par=$5,retenu_id=$6
      where organization_id=$1 and intervention_id=$2 and id=$3 and statut='attente'`,
    [...referenceMission(a),id,statut,compte,retenu]);
  if (!maj.rowCount) throw new Error("Demande déjà traitée.");
  await db.query(
    `update socle.creneaux_planning set statut='ecarte' where organization_id=$1 and intervention_id=$2
       and proposition_id=$3 and statut='propose'`, [...referenceMission(a),id]);
  return statut;
}

async function liberer(
  db: PoolClient, a: Agenda, compte: string, initial: string,
  raison: { report: string } | { motif: string; tardive: boolean },
) {
  const valeurs = [...referenceMission(a),initial];
  const maj = await db.query(
    `update socle.creneaux_planning set statut='libere' where organization_id=$1 and intervention_id=$2
      and id=$3 and statut='confirme' and demarrage_id is null and debut>clock_timestamp()`, valeurs);
  if (!maj.rowCount) throw new Error("Rendez-vous indisponible.");
  await db.query(
    `insert into socle.liberations_planning
      (organization_id,intervention_id,creneau_id,libere_par,report_id,motif,tardive)
     values ($1,$2,$3,$4,$5,$6,$7)`, [...valeurs,compte,"report" in raison ? raison.report : null,
      "motif" in raison ? raison.motif : null,"tardive" in raison && raison.tardive]);
  await db.query("select socle.emettre($1,'creneau.libere',$2,$3)",
    [a.organisationId,initial,{ intervention_id: a.interventionId, creneau_id: initial }]);
}

export async function voirReport(pool: Pool, mission: Mission, role: RolePlanning): Promise<VueReport> {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const a = await ouvrirPlanning(db,m,compte,role);
    const lignes = await lireCreneaux(db,a);
    const actuel = lignes.find(l => l.statut === "confirme");
    const demandes = await historique(db,a);
    const d = demandes.find(r => r.initial_id === actuel?.id || r.retenu_id === actuel?.id);
    const p = await parametres(db);
    if (d?.statut === "attente" && (d.expire_le <= p.maintenant || !actuel || actuel.debut <= p.maintenant)) {
      d.statut = await clore(db,a,d.id,"expire",null);
    }
    const attente = d?.statut === "attente";
    const temps = actuel && delais(actuel.debut,p.maintenant,p.minimum,p.reponse);
    return {
      initial: actuel && !actuel.demarrage_id && !temps?.passe ? creneau(actuel) : null,
      demande: attente ? { id: d.id, motif: d.motif, expire: d.expire_le.toISOString(),
        retrait: compte === d.demande_par, dates: lignes.filter(l => l.proposition_id === d.id).map(creneau) } : null,
      statut: d?.statut ?? null, reportPossible: !!temps && !temps.tardive && !attente && demandes.length < p.maximum,
      tardive: temps?.tardive ?? false,
    };
  });
}

export async function demanderReport(pool: Pool, mission: Mission, demande: DemandeReport): Promise<EtatReport> {
  const m = { ...mission }, d = lireDemande(demande), compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const a = await ouvrirPlanning(db,m,compte,"locataire");
    const lignes = await lireCreneaux(db,a);
    const demandes = await historique(db,a);
    const deja = demandes.find(r => r.id === d.cle);
    const dates = lignes.filter(l => l.proposition_id === d.cle);
    if (deja || dates.length) {
      if (!deja || deja.initial_id !== d.initial || deja.demande_par !== compte || deja.motif !== d.motif
        || dates.length !== 3 || dates.some((l,i) => l.debut.toISOString() !== d.dates[i].debut
          || l.fin.toISOString() !== d.dates[i].fin)) throw new Error("Demande différente.");
      if (deja.statut === "attente" && deja.expire_le <= (await parametres(db)).maintenant) {
        return clore(db,a,deja.id,"expire",null);
      }
      return deja.statut;
    }
    const initial = lignes.find(l => l.id === d.initial && l.statut === "confirme");
    if (!initial || a.artisan === compte) throw new Error("Rendez-vous indisponible.");
    await verrouillerConfirmation(db,m,d.initial,"09");
    const p = await parametres(db);
    const temps = delais(initial.debut,p.maintenant,p.minimum,p.reponse);
    if (temps.tardive || demandes.length >= p.maximum) throw new Error("Limite de report atteinte.");
    const attente = demandes.find(r => r.statut === "attente");
    if (attente) {
      if (attente.expire_le > p.maintenant) throw new Error("Une demande est en attente.");
      await clore(db,a,attente.id,"expire",null);
    }
    await db.query(
      `insert into socle.reports_planning
        (organization_id,intervention_id,id,initial_id,demande_par,motif,demande_le,expire_le)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [...referenceMission(a),d.cle,d.initial,compte,d.motif,p.maintenant,temps.expire]);
    for (const plage of d.dates) {
      if (plage.debut <= p.maintenant.toISOString() || plage.debut === initial.debut.toISOString()) {
        throw new Error("Nouvelle date future requise.");
      }
      await db.query(
        `insert into socle.creneaux_planning
          (organization_id,intervention_id,artisan_id,proposition_id,propose_par,debut,fin)
         values($1,$2,$3,$4,$5,$6,$7)`, [...referenceMission(a),a.artisanId,d.cle,compte,plage.debut,plage.fin]);
    }
    return "attente";
  });
}

export async function repondreReport(pool: Pool, mission: Mission, decision: DecisionReport): Promise<EtatReport> {
  const m = { ...mission }, r = { ...decision }, compte = await compteConnecte();
  if (!["retirer","accepter","refuser"].includes(r.action)) throw new Error("Réponse incorrecte.");
  return dansTransaction(pool, async db => {
    const a = await ouvrirPlanning(db,m,compte,r.action === "retirer" ? "locataire" : "artisan");
    const d = (await historique(db,a)).find(l => l.id === r.demande);
    if (!d || (r.action === "retirer" && d.demande_par !== compte)) throw new Error("Accès refusé.");
    if (d.statut !== "attente") {
      if (d.statut === "expire" || d.statut === "conflit") return d.statut;
      if (d.traite_par === compte && ((d.statut === "accepte" && r.action === "accepter" && r.choix === d.retenu_id)
        || (d.statut === "retire" && r.action === "retirer") || (d.statut === "refuse" && r.action === "refuser"))) {
        return d.statut;
      }
      throw new Error("Demande déjà traitée.");
    }
    const lignes = await lireCreneaux(db,a);
    const ancien = lignes.find(l => l.id === d.initial_id && l.statut === "confirme");
    if (!ancien) throw new Error("Rendez-vous indisponible.");
    await verrouillerConfirmation(db,m,ancien.id,"09");
    if (r.action === "accepter") {
      await ouvrirPlanning(db,m,d.demande_par,"locataire");
      await verrouillerAgenda(db,a);
    }
    const { maintenant } = await parametres(db);
    if (d.expire_le <= maintenant || ancien.debut <= maintenant) return clore(db,a,d.id,"expire",null);
    if (r.action !== "accepter") return clore(db,a,d.id,r.action === "retirer" ? "retire" : "refuse",compte);
    const autre = lignes.find(l => l.id === r.choix && l.statut === "propose" && l.proposition_id === d.id);
    if (!autre || autre.propose_par !== d.demande_par || compte === d.demande_par) throw new Error("Choix impossible.");
    if (!await disponible(db,a,creneau(autre),ancien.id)) return clore(db,a,d.id,"conflit",compte);
    // L’ancien rendez-vous n’est libéré que dans la transaction du nouveau.
    await liberer(db,a,compte,ancien.id,{ report: d.id });
    await retenir(db,a,autre.id,compte);
    return clore(db,a,d.id,"accepte",compte,autre.id);
  });
}

export async function annulerDate(pool: Pool, mission: Mission, initial: string, motif: string) {
  const m = { ...mission }, raison = motifValide(motif), compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const a = await ouvrirPlanning(db,m,compte,"locataire");
    const { rows: [deja] } = await db.query(
      `select libere_par,motif,tardive from socle.liberations_planning
        where organization_id=$1 and intervention_id=$2 and creneau_id=$3`, [...referenceMission(a),initial]);
    if (deja) {
      if (deja.libere_par === compte && deja.motif === raison) return { tardive: Boolean(deja.tardive) };
      throw new Error("Annulation incompatible.");
    }
    const l = (await lireCreneaux(db,a)).find(l => l.id === initial && l.statut === "confirme");
    if (!l) throw new Error("Rendez-vous indisponible.");
    await verrouillerConfirmation(db,m,initial,"09");
    await verrouillerAgenda(db,a);
    const p = await parametres(db);
    const { tardive } = delais(l.debut,p.maintenant,p.minimum,p.reponse);
    const d = (await historique(db,a)).find(l => l.statut === "attente");
    if (d) await clore(db,a,d.id,d.expire_le <= p.maintenant ? "expire" : "annule",d.expire_le <= p.maintenant ? null : compte);
    await liberer(db,a,compte,initial,{ motif: raison, tardive });
    return { tardive };
  });
}
