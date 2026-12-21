import "server-only";
import { dateCivile } from "./calendrier";
import { examinerPlan, type Plan, type PreuvePlan } from "./plan";
import type { ContexteBail } from "./acces";
import type { IntentionRelance, Reste } from "./relances";

type LignePlan = {
  libelle: string; echeance: string; montantCentimes: number; resteCentimes: number;
  statut: "honoree" | "en_retard" | "a_regler";
};

export type VueSuivi = {
  detteCentimes: number; resteCentimes: number; horsPlanCentimes: number; lignes: LignePlan[];
  intention: IntentionRelance | null; simulees: IntentionRelance["palier"][];
};

// La couverture est figée par appel. Ne pas soustraire l'acompte prévu,
// ni ajouter une seconde fois les paiements déjà imputés dans les restes.
export function suivreAccord(
  contexte: ContexteBail, plan: Plan, preuves: PreuvePlan[], accepteLe: string, jour: string,
  appels: Plan["restes"],
) {
  const etat = examinerPlan(contexte,plan,preuves);
  if (etat.etat !== "actif") throw new Error("Accord incomplet.");
  const maintenant = dateCivile(jour).getTime();
  if (dateCivile(accepteLe).getTime() > maintenant || accepteLe < plan.arreteLe) {
    throw new Error("Date de signature incohérente.");
  }
  const couverts = new Map(etat.couverture.map(d => [d.appelId,d]));
  const vus = new Set<string>();
  const exigibles: Reste[] = [];
  const bail = { organisationId: plan.organisationId, bailId: plan.bailId };
  let resteCentimes = 0;
  let horsPlanCentimes = 0;
  for (const appel of appels) {
    if (appel.organisationId !== bail.organisationId || appel.bailId !== bail.bailId) throw new Error("Accès refusé.");
    if (!appel.appelId.trim() || vus.has(appel.appelId) || !Number.isSafeInteger(appel.resteCentimes)
      || appel.resteCentimes < 0) throw new Error("Reste incohérent.");
    vus.add(appel.appelId);
    const couvert = couverts.get(appel.appelId);
    if (couvert && couvert.echeance !== appel.echeance) throw new Error("Appel du plan modifié.");
    const part = Math.min(couvert?.resteCentimes ?? 0,appel.resteCentimes);
    resteCentimes += part;
    const libre = appel.resteCentimes - part;
    if (libre && dateCivile(appel.echeance).getTime() < maintenant) {
      horsPlanCentimes += libre;
      if (!Number.isSafeInteger(horsPlanCentimes)) throw new Error("Solde hors limites.");
      exigibles.push({ ...bail, ligneId: "appel-" + appel.appelId, echeance: appel.echeance, resteCentimes: libre });
    }
  }
  if (etat.couverture.some(l => !vus.has(l.appelId))) throw new Error("Appel du plan absent.");

  let paye = plan.detteCentimes - resteCentimes;
  const lignes: LignePlan[] = [];
  function repartir(libelle: string, echeance: string, montantCentimes: number) {
    const verse = Math.min(montantCentimes,paye);
    paye -= verse;
    const reste = montantCentimes - verse;
    const retard = (maintenant - dateCivile(echeance).getTime()) / 86_400_000;
    const statut = !reste ? "honoree" : retard > plan.toleranceJours ? "en_retard" : "a_regler";
    lignes.push({ libelle, echeance, montantCentimes, resteCentimes: reste, statut });
    if (statut === "en_retard") exigibles.push({
      ...bail, ligneId: "plan-" + plan.planId + "-" + lignes.length, echeance, resteCentimes: reste,
    });
  }
  if (plan.acompteCentimes) repartir("Acompte",accepteLe,plan.acompteCentimes);
  plan.tranches.forEach((t,i) => repartir("Tranche " + (i + 1),t.echeance,t.montantCentimes));
  return { detteCentimes: plan.detteCentimes, resteCentimes, horsPlanCentimes, lignes, exigibles };
}
