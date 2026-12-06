/**
 * L'HISTORIQUE DU LOGEMENT EN MOTS — audit des écrans du 05/12/2026, n° 35 (« Terme appelé ») et n° 42 (« Incident clos —
 * resolu »), vus chez le propriétaire et chez le locataire ; accord du dirigeant le 05/12 : « Oui, commence pendant que
 * je transmets à Codex ». La base rend des codes (choix assumé de `historique_du_lot`) : l'écran les habille.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { habillerEvenement } from "@/lib/historique-lot";

describe("habillerEvenement", () => {
  it("le motif de clôture d'un incident se lit en français", () => {
    expect(habillerEvenement({ nature: "incident", titre: "Incident clos", detail: "resolu" })).toEqual({ titre: "Incident clos", detail: "Résolu" });
    expect(habillerEvenement({ nature: "incident", titre: "Incident clos", detail: "sans_suite" }).detail).toBe("Classé sans suite");
  });
  it("la description d'un incident déclaré n'est pas touchée, même si elle ressemble à un code", () => {
    expect(habillerEvenement({ nature: "incident", titre: "Incident déclaré", detail: "resolu" }).detail).toBe("resolu");
  });
  it("le type de bail, le mode de paiement et l'échéance de loyer se disent en mots", () => {
    expect(habillerEvenement({ nature: "bail", titre: "Bail meuble pris d'effet", detail: "Léa Fontaine" }).titre).toBe("Bail meublé pris d'effet");
    expect(habillerEvenement({ nature: "bail", titre: "Bail colocation pris d'effet", detail: null }).titre).toBe("Bail colocation pris d'effet");
    expect(habillerEvenement({ nature: "encaissement", titre: "Encaissement", detail: "cheque" }).detail).toBe("Chèque");
    expect(habillerEvenement({ nature: "encaissement", titre: "Encaissement", detail: "virement" }).detail).toBe("Virement");
    expect(habillerEvenement({ nature: "appel", titre: "Terme appelé", detail: "Décembre 2026" })).toEqual({ titre: "Échéance de loyer", detail: "Décembre 2026" });
  });
  it("un code inconnu reste affiché plutôt que perdu", () => {
    expect(habillerEvenement({ nature: "incident", titre: "Incident clos", detail: "nouveau_motif" }).detail).toBe("nouveau_motif");
    expect(habillerEvenement({ nature: "encaissement", titre: "Encaissement", detail: "carte" }).detail).toBe("carte");
  });
  it("la fenêtre du logement s'en sert pour chaque ligne", () => {
    const fenetre = readFileSync("src/components/fenetre-lot.tsx", "utf8");
    expect(fenetre).toContain("evenements.map((brut, i) => ({ ...brut, ...habillerEvenement(brut)");
  });
});
