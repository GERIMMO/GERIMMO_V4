import "server-only";
import { createHash } from "node:crypto";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";

type Bail = { organisationId: string; bailId: string };
type CiblePlan = Bail & { planId: string };
type Partie = Bail & { compteId: string; role: "proprietaire_direct" | "locataire" };
type Dette = Bail & { appelId: string; echeance: string; resteCentimes: number };
type Tranche = { echeance: string; montantCentimes: number };

export type DossierPlan = CiblePlan & {
  arreteLe: string;
  parties: Partie[];
  restes: Dette[];
  autrePlanVivant: boolean;
};

export type Conditions = {
  acompteCentimes: number;
  premiereEcheance: string;
  nombreTranches: number;
  toleranceJours: number;
};

export type Plan = Omit<DossierPlan, "autrePlanVivant"> & Conditions & {
  detteCentimes: number;
  tranches: Tranche[];
};

export type PreuvePlan = CiblePlan & {
  compteId: string;
  empreinte: string;
  preuveId: string;
  decision: "signature" | "refus";
};

function memeBail(cible: Bail, ligne: Bail) {
  return cible.organisationId === ligne.organisationId && cible.bailId === ligne.bailId;
}

function controlerParties(d: Omit<DossierPlan, "autrePlanVivant">) {
  const comptes = new Set<string>();
  for (const p of d.parties) {
    if (!memeBail(d,p) || !p.compteId.trim() || comptes.has(p.compteId)
      || (p.role !== "locataire" && p.role !== "proprietaire_direct")) throw new Error("Parties incohérentes.");
    comptes.add(p.compteId);
  }
  if (!d.planId.trim() || !d.parties.some(p => p.role === "locataire")
    || !d.parties.some(p => p.role === "proprietaire_direct")) throw new Error("Parties du plan incomplètes.");
}

// Le serveur fournit les appels déjà diminués des imputations. Conserver
// leurs identifiants pour ne jamais couvrir un loyer ultérieur par substitution.
function arreterDette(d: Omit<DossierPlan, "autrePlanVivant">) {
  const jour = dateCivile(d.arreteLe);
  const vus = new Set<string>();
  const restes: Dette[] = [];
  let detteCentimes = 0;
  for (const ligne of d.restes) {
    if (!memeBail(d,ligne)) throw new Error("Accès refusé.");
    if (!ligne.appelId.trim() || vus.has(ligne.appelId) || !Number.isSafeInteger(ligne.resteCentimes)
      || ligne.resteCentimes < 0) throw new Error("Dette incohérente.");
    vus.add(ligne.appelId);
    if (!ligne.resteCentimes || dateCivile(ligne.echeance) >= jour) continue;
    detteCentimes += ligne.resteCentimes;
    if (!Number.isSafeInteger(detteCentimes)) throw new Error("Dette hors limites.");
    restes.push({ ...ligne });
  }
  if (!detteCentimes) throw new Error("Aucune dette échue à étaler.");
  return { restes, detteCentimes };
}

// Même calendrier que proposer_plan_apurement. Chaque mois repart du
// jour initial, donc le 31 janvier donne le dernier jour de février puis le 31 mars.
function echeancier(arreteLe: string, dette: number, c: Conditions) {
  const { nombreTranches: n, acompteCentimes, toleranceJours } = c;
  const premier = dateCivile(c.premiereEcheance);
  const delai = (premier.getTime() - dateCivile(arreteLe).getTime()) / 86_400_000;
  if (!Number.isInteger(n) || n < 1 || n > 60 || delai < 0 || delai > 92
    || !Number.isInteger(toleranceJours) || toleranceJours < 0 || toleranceJours > 30) {
    throw new Error("Calendrier du plan invalide.");
  }
  if (!Number.isSafeInteger(acompteCentimes) || acompteCentimes < 0 || dette - acompteCentimes < n) {
    throw new Error("Vérifiez l’acompte et le nombre de tranches.");
  }
  const reste = dette - acompteCentimes;
  const base = Math.floor(reste / n);
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(premier);
    date.setUTCMonth(premier.getUTCMonth() + i + 1, 0);
    date.setUTCDate(Math.min(premier.getUTCDate(),date.getUTCDate()));
    if (date.getUTCFullYear() > 9999) throw new Error("Calendrier hors limites.");
    return { echeance: date.toISOString().slice(0,10), montantCentimes: base + Number(i < reste % n) };
  });
}

// Dossier daté et liste des signataires établis côté serveur sous verrou.
// Le formulaire du bailleur ne renseigne que les conditions de l'accord.
export function preparerPlan(contexte: ContexteBail | null, d: DossierPlan, choix: Conditions): Plan {
  if (!autoriseBail(contexte,d,"modifierBail")
    || !d.parties.some(p => p.compteId === contexte?.compteId && p.role === "proprietaire_direct")) {
    throw new Error("Accès refusé.");
  }
  if (d.autrePlanVivant !== false) throw new Error("Un plan est déjà en cours.");
  controlerParties(d);
  const { restes, detteCentimes } = arreterDette(d);
  const tranches = echeancier(d.arreteLe,detteCentimes,choix);
  return {
    organisationId: d.organisationId, bailId: d.bailId, planId: d.planId, arreteLe: d.arreteLe,
    parties: d.parties.map(p => ({ ...p })), restes, detteCentimes, tranches,
    acompteCentimes: choix.acompteCentimes, nombreTranches: choix.nombreTranches,
    premiereEcheance: choix.premiereEcheance, toleranceJours: choix.toleranceJours,
  };
}

// L'empreinte relie les attestations à cette version précise. Les preuves
// authentifiées par 00 ne proviennent jamais des valeurs postées par la page.
function empreintePlan(p: Plan) {
  return createHash("sha256").update(JSON.stringify([
    p.organisationId, p.bailId, p.planId, p.arreteLe, p.detteCentimes, p.acompteCentimes, p.toleranceJours,
    p.parties.map(x => [x.compteId,x.role]),
    p.restes.map(x => [x.appelId,x.echeance,x.resteCentimes]),
    p.tranches.map(x => [x.echeance,x.montantCentimes]),
  ])).digest("hex");
}

export function examinerPlan(contexte: ContexteBail | null, plan: Plan, preuves: readonly PreuvePlan[]) {
  if (!autoriseBail(contexte,plan,"lireLoyers")
    || !plan.parties.some(p => p.compteId === contexte?.compteId && p.role === contexte.adhesion?.role)) {
    throw new Error("Accès refusé.");
  }
  controlerParties(plan);
  const { restes, detteCentimes } = arreterDette(plan);
  if (restes.length !== plan.restes.length || detteCentimes !== plan.detteCentimes) {
    throw new Error("Dette arrêtée incohérente.");
  }
  const attendues = echeancier(plan.arreteLe,detteCentimes,plan);
  let total = plan.acompteCentimes;
  for (const t of plan.tranches) {
    if (!Number.isSafeInteger(t.montantCentimes) || t.montantCentimes <= 0) {
      throw new Error("Montant de tranche invalide.");
    }
    total += t.montantCentimes;
    if (!Number.isSafeInteger(total)) throw new Error("Total hors limites.");
  }
  // Positif si le plan laisse un reste, négatif si les tranches dépassent la dette.
  if (total !== detteCentimes) return { etat: "ecart" as const, ecartCentimes: detteCentimes - total };
  if (attendues.length !== plan.tranches.length || attendues.some((t,i) =>
    t.echeance !== plan.tranches[i].echeance || t.montantCentimes !== plan.tranches[i].montantCentimes)) {
    throw new Error("Échéancier à vérifier.");
  }
  const empreinte = empreintePlan(plan);
  const parCompte = new Map<string,PreuvePlan>();
  const references = new Set<string>();
  for (const p of preuves) {
    if (!memeBail(plan,p) || p.planId !== plan.planId || p.empreinte !== empreinte || !p.preuveId.trim()
      || (p.decision !== "signature" && p.decision !== "refus")
      || !plan.parties.some(partie => partie.compteId === p.compteId)) throw new Error("Preuve du plan invalide.");
    const deja = parCompte.get(p.compteId);
    if (deja?.preuveId === p.preuveId && deja.decision === p.decision) continue;
    if (deja || references.has(p.preuveId)) throw new Error("Décisions incompatibles.");
    parCompte.set(p.compteId,p);
    references.add(p.preuveId);
  }
  if (preuves.some(p => p.decision === "refus")) return { etat: "refuse" as const };
  if (parCompte.size < plan.parties.length) return { etat: "a_signer" as const, empreinte };
  // L'acompte convenu ne constitue pas un versement constaté. Le suivi se
  // fonde uniquement sur les paiements imputés à ces appels par le socle.
  return { etat: "actif" as const, empreinte, couverture: restes };
}
