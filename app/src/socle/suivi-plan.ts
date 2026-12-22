import "server-only";
import type { Pool, PoolClient } from "pg";
import { suivreAccord, type VueSuivi } from "@/domaines/01-location/suivi-plan";
import type { Bareme, IntentionRelance } from "@/domaines/01-location/relances";
import type { Plan, PreuvePlan } from "@/domaines/01-location/plan";
import { compteConnecte, verifierBail } from "./droits-bail";
import { relancesPlan } from "./relances-plan";
import { dansTransaction } from "./transaction";

type Bail = { organisationId: string; bailId: string };
type Cible = Bail & { planId: string };
type Dossier = { plan: Plan; preuves: PreuvePlan[]; bareme: Bareme | null; cycleId: string };
type Suivi = Dossier & { compte: string; accepte: string; jour: string; etat: string };

// Adaptateur privé du dossier signé. Le relevé arrêté, les attestations
// vérifiées, le cycle et les seuils ne viennent jamais d'un formulaire.
export type SourceAccord = (db: PoolClient, cible: Cible) => Promise<Dossier>;

async function lireAppels(db: PoolClient, bail: Bail): Promise<Plan["restes"]> {
  const { rows } = await db.query(
    `select a.id,a.date_echeance::text as echeance,
       (100*(e.montant_du-e.montant_couvert))::bigint as reste
     from public.etat_loyers_bail_brut($2) e join public.appels_loyer a on a.id=e.appel_id
     where a.organization_id=$1 and a.bail_id=$2 order by a.periode`,[bail.organisationId,bail.bailId]);
  return rows.map(a => ({
    organisationId: bail.organisationId, bailId: bail.bailId, appelId: a.id,
    echeance: a.echeance, resteCentimes: Number(a.reste),
  }));
}

async function parties(db: PoolClient, cible: Bail) {
  const { rows } = await db.query<{ compte: string | null }>(
    `select m.account_id as compte from public.baux b join public.persons t
       on t.organization_id=b.organization_id and (t.id=b.locataire_principal or exists (
         select 1 from public.bail_personnes l where l.organization_id=b.organization_id and l.bail_id=b.id
           and l.person_id=t.id and l.role='colocataire' and l.date_depart is null))
     left join public.accounts a on a.id=t.account_id and a.efface_le is null and t.archived_at is null
     left join public.memberships m on m.organization_id=b.organization_id and m.account_id=a.id
       and m.role='locataire' and m.status='active'
     where b.organization_id=$1 and b.id=$2 for share of t`,[cible.organisationId,cible.bailId]);
  return rows.map(r => r.compte);
}

// Le plan historique fait foi. La projection de 00 ne qualifie jamais de
// signé un simple projet et n'active ni courrier ni prolongation de délai.
export async function rattacherAccord(pool: Pool, cible: Cible, source: SourceAccord) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const contexte = await verifierBail(db,compte,cible);
    const { organisationId,bailId,planId } = cible;
    const { plan,preuves,cycleId,bareme } = await source(db,cible);
    if (plan.organisationId !== organisationId || plan.bailId !== bailId || plan.planId !== planId) {
      throw new Error("Accès refusé.");
    }
    const locataires = await parties(db,cible);
    const requis = plan.parties.filter(p => p.role === "locataire");
    if (requis.length !== locataires.length || !requis.every(p => locataires.includes(p.compteId))
      || plan.parties.some(p => p.role === "proprietaire_direct" && p.compteId !== compte)) {
      throw new Error("Signataires du plan à vérifier.");
    }
    const { rows: [p] } = await db.query(
      `select date_acceptation::text as accepte, public.aujourdhui_paris()::text as jour
       from public.plans_apurement where organization_id=$1 and bail_id=$2 and id=$3
         and etat in ('actif','en_defaut') and date_acceptation is not null
         and dette_initiale*100=$4 and acompte*100=$5 and nombre_tranches=$6 and tolerance_jours=$7
         and date_arrete=$8 and premiere_echeance=$9 for update`,
      [organisationId,bailId,planId,plan.detteCentimes,plan.acompteCentimes,plan.nombreTranches,
        plan.toleranceJours,plan.arreteLe,plan.premiereEcheance]);
    const { rows: tranches } = await db.query(
      `select rang,echeance::text,montant*100 as montant from public.plan_apurement_tranches
        where organization_id=$1 and plan_id=$2 order by rang for share`,[organisationId,planId]);
    if (!p || tranches.length !== plan.tranches.length || tranches.some((t,i) => t.rang !== i+1
      || t.echeance !== plan.tranches[i].echeance || Number(t.montant) !== plan.tranches[i].montantCentimes)) {
      throw new Error("Échéancier signé différent du plan actif.");
    }
    const vue = suivreAccord(contexte,plan,preuves,p.accepte,p.jour,await lireAppels(db,cible));
    const ajout = await db.query(
      `insert into socle.suivis_plan(organization_id,bail_id,cycle_id,plan_id,compte_id,
        accord,preuves,bareme,reste_centimes) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict do nothing returning cycle_id`,
      [organisationId,bailId,cycleId,planId,compte,plan,JSON.stringify(preuves),bareme,vue.resteCentimes]);
    if (!ajout.rowCount) {
      const meme = await db.query(`select 1 from socle.suivis_plan where organization_id=$1 and bail_id=$2
        and cycle_id=$3 and plan_id=$4 and compte_id=$5 and accord=$6 and preuves=$7 and bareme is not distinct from $8`,
      [organisationId,bailId,cycleId,planId,compte,plan,JSON.stringify(preuves),bareme]);
      if (!meme.rowCount) throw new Error("Accord déjà enregistré avec une autre version.");
    }
    return { cycleId, reprise: !ajout.rowCount };
  });
}

async function dernierSuivi(db: PoolClient, bail: Bail) {
  const { rows: [s] } = await db.query<Suivi>(
    `select s.cycle_id as "cycleId",s.compte_id as compte,s.accord as plan,s.preuves,s.bareme,
       p.date_acceptation::text as accepte,p.etat,public.aujourdhui_paris()::text as jour
     from socle.suivis_plan s join public.plans_apurement p
       on p.organization_id=s.organization_id and p.bail_id=s.bail_id and p.id=s.plan_id
     where s.organization_id=$1 and s.bail_id=$2 order by s.cree_le desc limit 1 for update of s,p`,
    [bail.organisationId,bail.bailId]);
  return s;
}

async function actualiser(db: PoolClient, bail: Bail, s: Suivi, simulation?: IntentionRelance) {
  const contexte = await verifierBail(db,s.compte,bail);
  const cle = [bail.organisationId,bail.bailId,s.cycleId];
  if (!["actif","en_defaut","solde"].includes(s.etat)) {
    await db.query(`update socle.relances_plan set etat='annulee',modifiee_le=clock_timestamp()
      where organization_id=$1 and bail_id=$2 and cycle_id=$3 and etat='attente'`,cle);
    return null;
  }
  if (s.plan.bailId !== bail.bailId || s.plan.organisationId !== bail.organisationId) throw new Error("Accès refusé.");
  const { exigibles, ...vue } = suivreAccord(contexte,s.plan,s.preuves,s.accepte,s.jour,await lireAppels(db,bail));
  await db.query(`update socle.suivis_plan set reste_centimes=$4
    where organization_id=$1 and bail_id=$2 and cycle_id=$3 and reste_centimes<>$4`,[...cle,vue.resteCentimes]);
  const cycle = { ...bail, cycleId: s.cycleId };
  const file = await relancesPlan(db,contexte,cycle,s.jour,s.etat === "solde" ? null : s.bareme,exigibles,simulation);
  return file && { ...vue, ...file };
}

// Le consommateur de loyer.recu a déjà vérifié l'événement. Même si les
// livraisons arrivent à rebours, le solde provient des imputations actuelles.
export async function actualiserApresPaiement(db: PoolClient, bail: Bail) {
  const inscrit = await db.query("select 1 from socle.suivis_plan where organization_id=$1 and bail_id=$2",
    [bail.organisationId,bail.bailId]);
  if (!inscrit.rowCount) return;
  await db.query("select 1 from public.baux where organization_id=$1 and id=$2 for update",
    [bail.organisationId,bail.bailId]);
  const suivi = await dernierSuivi(db,bail);
  if (suivi) await actualiser(db,bail,suivi);
}

export async function voirSuivi(pool: Pool, bail: Bail): Promise<VueSuivi | null> {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    await verrouillerLecture(db,bail,compte);
    const suivi = await dernierSuivi(db,bail);
    if (!suivi) return null;
    if (compte === suivi.compte) return actualiser(db,bail,suivi);
    // La lecture par un locataire ne crée ni ne modifie une relance.
    if (!suivi.plan.parties.some(p => p.compteId === compte && p.role === "locataire")
      || !(await parties(db,bail)).includes(compte)) throw new Error("Accès refusé.");
    if (!["actif","en_defaut","solde"].includes(suivi.etat)) return null;
    const identite = { compteId:compte, organisationId:bail.organisationId, role:"locataire" as const };
    const { lignes,detteCentimes,resteCentimes,horsPlanCentimes } = suivreAccord({
      compteId:compte, adhesion: { ...identite,statut:"active" }, lien: { ...identite,bailId:bail.bailId },
    },suivi.plan,suivi.preuves,suivi.accepte,suivi.jour,await lireAppels(db,bail));
    return { lignes,detteCentimes,resteCentimes,horsPlanCentimes,intention:null,simulees:[] };
  });
}

async function verrouillerLecture(db: PoolClient, bail: Bail, compte: string) {
  const { rows: [droit] } = await db.query(
    `select m.role from public.baux b join public.memberships m on m.organization_id=b.organization_id
       join public.accounts a on a.id=m.account_id
     where b.organization_id=$1 and b.id=$2 and a.id=$3 and a.efface_le is null
       and m.status='active' and m.role in ('proprietaire_direct','locataire')
     for update of b for share of a,m`,[bail.organisationId,bail.bailId,compte]);
  if (droit?.role === "proprietaire_direct") await verifierBail(db,compte,bail);
  else if (!droit || !(await parties(db,bail)).includes(compte)) throw new Error("Accès refusé.");
}

export async function simulerRemise(pool: Pool, demande: IntentionRelance) {
  const compte = await compteConnecte();
  const bail = { organisationId: demande.organisationId, bailId: demande.bailId };
  return dansTransaction(pool,async db => {
    await verifierBail(db,compte,bail);
    const s = await dernierSuivi(db,bail);
    if (!s || s.compte !== compte || s.cycleId !== demande.cycleId) return null;
    return (await actualiser(db,bail,s,demande))?.intention ?? null;
  });
}
