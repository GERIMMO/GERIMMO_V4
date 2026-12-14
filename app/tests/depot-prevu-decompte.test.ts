/**
 * DÉCOMPTE DE SORTIE SUR UN DÉPÔT NON ENREGISTRÉ — audit des écrans du 05/12/2026, P-46 (bloquant, accord du
 * dirigeant le 05/12 : « Ok pour le plan »).
 *
 * Le bail prévoyait 520 € de dépôt, aucun versement n'était enregistré, et la fenêtre « le décompte est figé, pas de
 * rectificatif » n'en disait rien : un décompte faux devenait définitif et visible du locataire. Désormais l'écran le
 * dit avant la finalisation, la fenêtre exige une case cochée, et l'action serveur refuse sans cette confirmation
 * (essai réel sur base : tests/audit-gestes-argent-depot.test.ts).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { depotPrevuNonEnregistre } from "@/lib/depot-prevu";

describe("depotPrevuNonEnregistre : l'écart entre le dépôt prévu au bail et le dépôt du décompte", () => {
  it("rien d'enregistré pour 520 € prévus : l'écart est rendu", () => {
    expect(depotPrevuNonEnregistre(520, 0)).toEqual({ prevu: 520, enregistre: 0 });
  });
  it("un versement partiel : l'écart est rendu avec le montant enregistré", () => {
    expect(depotPrevuNonEnregistre("640", "300.5")).toEqual({ prevu: 640, enregistre: 300.5 });
  });
  it("dépôt enregistré en entier ou au-delà : aucun écart", () => {
    expect(depotPrevuNonEnregistre(780, 780)).toBeNull();
    expect(depotPrevuNonEnregistre(780, 800)).toBeNull();
  });
  it("comparaison au centime : un reste de flottant ne crée pas d'écart", () => {
    expect(depotPrevuNonEnregistre(0.3, 0.1 + 0.2)).toBeNull();
    expect(depotPrevuNonEnregistre(520, 519.99)).toEqual({ prevu: 520, enregistre: 519.99 });
  });
  it("bail sans dépôt prévu, ou montant contractuel non indiqué : aucun écart", () => {
    expect(depotPrevuNonEnregistre(0, 0)).toBeNull();
    expect(depotPrevuNonEnregistre(null, 0)).toBeNull();
    expect(depotPrevuNonEnregistre(undefined, undefined)).toBeNull();
    expect(depotPrevuNonEnregistre("abc", 0)).toBeNull();
  });
});

const source = readFileSync("src/app/agence/[orgId]/baux/[bailId]/formulaire-restitution.tsx", "utf8");
const texte = source.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "").replace(/&apos;/g, "'").replace(/\s+/g, " ");

describe("écran de restitution : le dépôt prévu se voit et se confirme avant de figer", () => {
  it("avant la finalisation, l'écran rappelle le dépôt prévu et dit d'où part le décompte", () => {
    expect(texte).toContain("data-depot-prevu-manquant");
    expect(texte).toContain("de dépôt de garantie ;");
    expect(texte).toContain("aucun versement n'est enregistré");
    expect(texte).toContain("Le décompte part de ce montant.");
    // Les deux issues sont vraies : enregistrer le versement tant que la base l'accepte, sinon ne pas finaliser.
    expect(texte).toContain("enregistrez-le dans");
    expect(texte).toContain('href="#depot"');
    expect(texte).toContain("Le bail est terminé : {MARQUE.nom} ne permet plus d'enregistrer ce versement.");
  });

  it("dans la fenêtre « Finaliser », une case à cocher conditionne le bouton et part avec l'envoi", () => {
    const bouton = texte.slice(texte.indexOf("function BoutonFinaliser"));
    expect(bouton).toContain("data-confirmation-depot");
    expect(bouton).toContain("n'a versé aucun dépôt de garantie");
    expect(bouton).toContain("disabled={Boolean(depotManquant) && !depotConfirme}");
    expect(bouton).toContain("finaliserDecompte(orgId, bailId, restitutionId, { depotConfirme: depotConfirmeLu.current })");
    // Rouvrir la fenêtre repart d'une case décochée.
    expect(bouton).toContain("confirmerDepot(false); setConfirme(true);");
  });

  it("la fiche du bail transmet le dépôt prévu et la possibilité d'encaisser", () => {
    const page = readFileSync("src/app/agence/[orgId]/baux/[bailId]/page.tsx", "utf8");
    expect(page).toContain("depotPrevu={bail.depot_garantie == null ? null : Number(bail.depot_garantie)}");
    expect(page).toContain("encaissementDepotPossible={loyersActif && depotEncaissable}");
  });

  it("l'action serveur refuse sans confirmation quand le dépôt prévu manque", () => {
    const actions = readFileSync("src/app/actions/restitution.ts", "utf8");
    const finaliser = actions.slice(actions.indexOf("export async function finaliserDecompte"));
    expect(finaliser).toContain("options: { depotConfirme?: boolean } = {}");
    expect(finaliser).toContain("depotPrevuNonEnregistre(bailLu?.depot_garantie, lue.depot)");
    expect(finaliser).toContain("confirmez ce montant avant de finaliser.");
  });
});
