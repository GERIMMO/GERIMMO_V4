import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import type { ContexteBail } from "@/domaines/01-location/acces";
import { preavisLocataire, type CongeLocataire, type ModeRemise } from "@/domaines/01-location/conge-locataire";

const cible = {
  organisationId: randomUUID(), bailId: randomUUID(), congeId: randomUUID(),
  auteurId: randomUUID(), destinataireId: randomUUID(),
};
function compte(compteId: string, role: "locataire" | "proprietaire_direct" | "garant"): ContexteBail {
  const id = { compteId, role, organisationId: cible.organisationId };
  return { compteId, adhesion: { ...id, statut: "active" }, lien: { ...id, bailId: cible.bailId } };
}

const sortant = compte(cible.auteurId, "locataire");
const bailleur = compte(cible.destinataireId, "proprietaire_direct");
const jour = "2026-09-10";
const remise = { ...cible, preuveId: randomUUID(), mode: "lrar" as const, recueLe: "2026-09-05", verifiee: true };
const conge: CongeLocataire = {
  ...cible, regime: "nu", mode: "lrar", premierePresentation: "2026-09-01", remise, reduction: null,
};
const reduction: NonNullable<CongeLocataire["reduction"]> = {
  ...cible, motif: "mutation", preciseDansConge: true, justifieALenvoi: true,
  reference: randomUUID(), eligibilite: "confirmee",
};
const calcul = (modif: Partial<CongeLocataire> = {}) => preavisLocataire(sortant, { ...conge, ...modif }, jour);

test("une première présentation, même ancienne, ne donne aucun début ni fin", () => {
  expect(calcul({ remise: null })).toEqual({ etat: "attente_reception" });
  expect(calcul({ remise: { ...remise, verifiee: false } })).toEqual({ etat: "attente_reception" });
  expect(calcul({ remise: { ...remise, preuveId: " " } })).toEqual({ etat: "attente_reception" });
});

test("l’annonce du départ et le courriel ordinaire ne remplacent pas la réception", () => {
  for (const mode of ["annonce", "courriel"] as const) {
    expect(calcul({ mode, premierePresentation: null, remise: null })).toEqual({ etat: "attente_reception" });
  }
  expect(calcul({ mode: "signification", premierePresentation: null })).toEqual({ etat: "attente_reception" });
});

test("location nue, le recommandé présenté le 1er et reçu le 5 court jusqu’au 5 décembre inclus", () => {
  const avant = structuredClone(conge);
  const resultat = { etat: "calcule", debut: "2026-09-05", mois: 3, dernierJour: "2026-12-05" };
  expect(calcul()).toEqual(resultat);
  expect(preavisLocataire(bailleur, conge, jour)).toEqual(resultat);
  expect(conge).toEqual(avant);
});

test.each<ModeRemise>(["signification", "recepisse", "emargement"])("la date attestée fait foi pour %s", mode => {
  expect(calcul({ mode, remise: { ...remise, mode }, premierePresentation: null })).toEqual({
    etat: "calcule", debut: remise.recueLe, mois: 3, dernierJour: "2026-12-05",
  });
});

test.each(["meuble", "meuble_etudiant"] as const)("un mois sans justificatif supplémentaire en %s", regime => {
  expect(calcul({ regime })).toEqual({ etat: "calcule", debut: remise.recueLe, mois: 1, dernierJour: "2026-10-05" });
});

test("le motif vérifié, précisé et justifié lors de l'envoi réduit le délai en nu", () => {
  for (const motif of [
    "zone_tendue", "mutation", "premier_emploi", "perte_emploi", "emploi_apres_perte",
    "sante", "protection_violences", "rsa", "aah", "attribution_logement_social",
  ] as const) {
    expect(calcul({ reduction: { ...reduction, motif } })).toEqual({
      etat: "calcule", debut: remise.recueLe, mois: 1, dernierJour: "2026-10-05",
    });
  }
});

test("zone tendue seule, motif absent, justificatif tardif ou inéligibilité établie, trois mois", () => {
  for (const modif of [
    { motif: "zone_tendue" as const, preciseDansConge: false }, { justifieALenvoi: false },
    { reference: null }, { reference: " " }, { eligibilite: "exclue" as const },
  ]) {
    expect(calcul({ reduction: { ...reduction, ...modif } })).toMatchObject({ mois: 3, dernierJour: "2026-12-05" });
  }
});

test("la simulation reste en attente si le justificatif exige une vérification", () => {
  expect(calcul({ reduction: { ...reduction, eligibilite: "a_verifier" } })).toEqual({ etat: "reduction_a_verifier" });
  expect(calcul({ reduction: { ...reduction, motif: "inconnu" as typeof reduction.motif } }))
    .toEqual({ etat: "reduction_a_verifier" });
});

test.each([
  ["2023-11-30", "2024-02-29", "nu"],
  ["2024-11-30", "2025-02-28", "nu"],
  ["2024-01-31", "2024-02-29", "meuble"],
  ["2025-01-30", "2025-02-28", "meuble"],
  ["2025-09-26", "2025-10-26", "meuble"],
] as const)("de quantième à quantième ou au dernier jour existant, du %s au %s", (recueLe, dernierJour, regime) => {
  expect(calcul({ premierePresentation: null, remise: { ...remise, recueLe }, regime }))
    .toMatchObject({ debut: recueLe, dernierJour });
});

test("aucune date future, impossible ou inversée, aucun régime inventé", () => {
  for (const recueLe of ["2026-09-11", "2026-09-00", "2026-08-31", "2026-09-05T00:00:00Z"]) {
    expect(() => calcul({ remise: { ...remise, recueLe } })).toThrow();
  }
  expect(() => calcul({ premierePresentation: "2026-10-01", remise: null })).toThrow("incohérente");
  expect(() => calcul({ mode: "recepisse" })).toThrow("incompatible");
  expect(() => calcul({ regime: "autre" as CongeLocataire["regime"] })).toThrow("Régime");
});

test("R4, ni le colocataire resté sur place, ni un garant, ni un compte retiré ne lisent ce calcul", () => {
  for (const acces of [null, compte(randomUUID(), "locataire"), compte(randomUUID(), "proprietaire_direct"),
    compte(cible.auteurId, "garant"), { ...sortant, adhesion: null }]) {
    expect(() => preavisLocataire(acces, conge, jour)).toThrow("Accès refusé");
  }
  for (const modif of [{ organisationId: randomUUID() }, { bailId: randomUUID() }]) {
    expect(() => calcul({ ...modif, remise: null })).toThrow("Accès refusé");
  }
});

test("R4, impossible de transposer une preuve ou une réduction au congé d'un autre", () => {
  for (const champ of Object.keys(cible)) {
    const modif = { [champ]: randomUUID() };
    expect(() => calcul({ remise: { ...remise, ...modif } })).toThrow("Accès refusé");
    expect(() => calcul({ reduction: { ...reduction, ...modif } })).toThrow("Accès refusé");
  }
});
