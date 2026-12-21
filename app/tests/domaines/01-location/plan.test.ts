import { expect, test } from "vitest";
import { examinerPlan, preparerPlan, type Conditions, type DossierPlan, type Plan,
  type PreuvePlan } from "@/domaines/01-location/plan";
import { acces, cible } from "./dossier-modele";

const conditions: Conditions = {
  acompteCentimes: 10000, nombreTranches: 3, premiereEcheance: "2028-01-31", toleranceJours: 3,
};

function dossier(): DossierPlan {
  return {
    ...cible, planId: "plan-1", autrePlanVivant: false, arreteLe: "2028-01-30",
    parties: [
      { ...cible, compteId: acces.compteId, role: "proprietaire_direct" },
      { ...cible, compteId: "l1", role: "locataire" },
      { ...cible, compteId: "l2", role: "locataire" },
    ],
    restes: [
      { ...cible, appelId: "nov", echeance: "2027-11-05", resteCentimes: 0 },
      { ...cible, appelId: "dec", echeance: "2027-12-05", resteCentimes: 5001 },
      { ...cible, appelId: "jan", echeance: "2028-01-05", resteCentimes: 45000 },
      { ...cible, appelId: "autre", echeance: "2028-01-30", resteCentimes: 34000 },
      { ...cible, appelId: "fev", echeance: "2028-02-05", resteCentimes: 90000 },
    ],
  };
}

function contexte(compteId: string, role: "locataire" | "garant" = "locataire") {
  return { compteId, lien: { ...acces.lien, compteId, role }, adhesion: { ...acces.adhesion, compteId, role } };
}

function signer(plan: Plan): PreuvePlan[] {
  const etat = examinerPlan(acces,plan,[]);
  if (etat.etat !== "a_signer") throw new Error("Plan absent");
  return plan.parties.map(({ compteId }) => ({
    ...cible, compteId, planId: plan.planId, empreinte: etat.empreinte,
    decision: "signature", preuveId: "preuve-" + compteId,
  }));
}

test("les appels échus sont figés, le dernier jour de février ne décale pas mars", () => {
  const d = dossier();
  const plan = preparerPlan(acces,d,conditions);
  expect(plan.detteCentimes).toBe(50001);
  expect(plan.restes.map(r => r.appelId)).toEqual(["dec","jan"]);
  expect(plan.tranches).toEqual([
    { echeance: "2028-01-31", montantCentimes: 13334 },
    { echeance: "2028-02-29", montantCentimes: 13334 },
    { echeance: "2028-03-31", montantCentimes: 13333 },
  ]);
  const preuves = signer(plan);
  d.restes[1].resteCentimes = 1;
  d.parties.pop();
  expect(plan.restes[0].resteCentimes).toBe(5001);
  expect(examinerPlan(acces,plan,preuves).etat).toBe("actif");
});

test.each([-1,1])("l'écart de %i centime est signalé et empêche la couverture", difference => {
  const plan = preparerPlan(acces,dossier(),conditions);
  const preuves = signer(plan);
  plan.tranches[0].montantCentimes -= difference;
  expect(examinerPlan(acces,plan,preuves)).toEqual({ etat: "ecart", ecartCentimes: difference });
});

test("dette couverte seulement après toutes les signatures, même si la dernière est reçue deux fois", () => {
  const plan = preparerPlan(acces,dossier(),conditions);
  const [b,l1,l2] = signer(plan);
  const attente = examinerPlan(contexte("l1"),plan,[b,l1,l1]);
  expect(attente.etat).toBe("a_signer");
  expect(attente).not.toHaveProperty("couverture");
  const actif = examinerPlan(contexte("l2"),plan,[l1,l2,b,b]);
  expect(actif).toEqual(examinerPlan(acces,plan,[b,l1,l2]));
  expect(actif).toEqual({ etat: "actif", empreinte: b.empreinte, couverture: dossier().restes.slice(1,3) });
  expect(plan.detteCentimes).toBe(50001);
  expect(examinerPlan(acces,plan,[b,l1,{ ...l2, decision: "refus" }])).toEqual({ etat: "refuse" });
});

test("reprise sur preuve manquante, rejet des preuves contradictoires, étrangères ou réutilisées", () => {
  const plan = preparerPlan(acces,dossier(),conditions);
  const [b,l1,l2] = signer(plan);
  expect(examinerPlan(acces,plan,[b,l1]).etat).toBe("a_signer");
  for (const champs of [{ compteId: "autre" }, { preuveId: "" }, { preuveId: l1.preuveId },
    { organisationId: "autre" }, { bailId: "autre" }, { planId: "autre" }, { empreinte: "autre" }]) {
    expect(() => examinerPlan(acces,plan,[b,l1,{ ...l2,...champs }])).toThrow();
  }
  expect(() => examinerPlan(acces,plan,[b,l1,l2,{ ...l2, decision: "refus" }])).toThrow("incompatibles");
  expect(examinerPlan(acces,plan,[b,l1,l2]).etat).toBe("actif");
});

test("un montant total inchangé ne permet de remplacer ni appel ni accord", () => {
  const plan = preparerPlan(acces,dossier(),conditions);
  const preuves = signer(plan);
  const modifie = { ...plan, toleranceJours: 6 };
  expect(() => examinerPlan(acces,modifie,preuves)).toThrow("Preuve");
  plan.restes[1].appelId = "substitution";
  expect(() => examinerPlan(acces,plan,preuves)).toThrow("Preuve");
  plan.tranches[1].echeance = plan.tranches[0].echeance;
  expect(() => examinerPlan(acces,plan,preuves)).toThrow("Échéancier");
});

test("R4, seuls les signataires habilités consultent le plan et le bailleur le prépare", () => {
  const d = dossier();
  const plan = preparerPlan(acces,d,conditions);
  for (const c of [null, contexte("l1","garant"), contexte("inconnu"),
    { ...acces, adhesion: { ...acces.adhesion, statut: "inactive" as const } }]) {
    expect(() => preparerPlan(c,d,conditions)).toThrow("Accès refusé");
    expect(() => examinerPlan(c,plan,[])).toThrow("Accès refusé");
  }
  expect(() => preparerPlan(contexte("l1"),d,conditions)).toThrow("Accès refusé");
  for (const cible of [{ organisationId: "autre" }, { bailId: "autre" }]) {
    expect(() => preparerPlan(acces,{ ...d,...cible },conditions)).toThrow("Accès refusé");
    expect(() => examinerPlan(acces,{ ...plan,...cible },[])).toThrow("Accès refusé");
  }
  d.restes[1].organisationId = "autre";
  expect(() => preparerPlan(acces,d,conditions)).toThrow("Accès refusé");
});

test("dette nulle ou ambiguë, partie étrangère ou absente, autre plan vivant", () => {
  const d = dossier();
  for (const variation of [
    { autrePlanVivant: true }, { parties: [d.parties[0]] }, { parties: [...d.parties,d.parties[0]] },
    { parties: [d.parties[0],{ ...d.parties[1],bailId: "autre" }] },
    { restes: d.restes.slice(3) }, { restes: [...d.restes,d.restes[0]] },
    { restes: [{ ...d.restes[1],resteCentimes: -1 }] }, { restes: [{ ...d.restes[1],resteCentimes: 0.1 }] },
  ]) expect(() => preparerPlan(acces,{ ...d,...variation },conditions)).toThrow();
});

test.each([
  { acompteCentimes: -1 }, { acompteCentimes: 0.1 }, { acompteCentimes: 49999 },
  { nombreTranches: 0 }, { nombreTranches: 61 }, { nombreTranches: 2.5 },
  { premiereEcheance: "2028-01-29" }, { premiereEcheance: "2028-02-31" },
  { premiereEcheance: "2028-05-02" }, { toleranceJours: -1 }, { toleranceJours: 31 },
])("paramètres invalides %j", choix => {
  expect(() => preparerPlan(acces,dossier(),{ ...conditions,...choix })).toThrow();
});

test("sans acompte, les 60 tranches couvrent la dette au centime", () => {
  const plan = preparerPlan(acces,dossier(),{
    acompteCentimes: 0, nombreTranches: 60, premiereEcheance: "2028-05-01", toleranceJours: 0,
  });
  expect(plan.tranches).toHaveLength(60);
  expect(plan.tranches[59].echeance).toBe("2033-04-01");
  expect(plan.tranches.reduce((total,t) => total + t.montantCentimes,0)).toBe(plan.detteCentimes);
  expect(examinerPlan(acces,plan,signer(plan)).etat).toBe("actif");
});
