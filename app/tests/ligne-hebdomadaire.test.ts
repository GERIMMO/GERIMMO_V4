import { describe, expect, it } from "vitest";
import { sujetDansPerimetre } from "@/lib/cadre-editorial";
import { prochainSujetHebdomadaire, titresHebdomadairesCandidats } from "@/lib/ligne-hebdomadaire";

describe("ligne éditoriale hebdomadaire", () => {
  it.each([[0, "pratique"], [1, "alerte"]] as const)("sélectionne uniquement des articles du type %s (%s)", (rang, type) => {
    const titres = titresHebdomadairesCandidats(rang);
    const historique = new Set<string>();
    const cles = new Set<string>();

    expect(titres).toHaveLength(8);
    for (const titre of titres) {
      const sujet = prochainSujetHebdomadaire(rang, historique);
      if (!sujet) throw new Error(`Le créneau ${rang} doit proposer « ${titre} ».`);
      expect(sujet).toMatchObject({ titre, audience: "particuliers", cle: expect.stringMatching(`^${type}-`) });
      expect(sujetDansPerimetre(titre)).toBe(true);
      expect(sujet.corps).toContain("## En pratique");
      expect(sujet.corps.length).toBeGreaterThanOrEqual(200);
      expect(sujet.facebook).not.toMatch(/https?:\/\//);
      historique.add(titre);
      cles.add(sujet.cle);
    }

    expect(cles.size).toBe(titres.length);
    expect(prochainSujetHebdomadaire(rang, historique)).toBeUndefined();
  });

  it("sépare les titres des deux créneaux et ignore les rangs inconnus", () => {
    const pratiques = titresHebdomadairesCandidats(0);
    const alertes = titresHebdomadairesCandidats(1);

    expect(alertes.some(titre => pratiques.includes(titre))).toBe(false);
    expect(titresHebdomadairesCandidats(2, "2027-01-08")).toEqual([]);
    expect(prochainSujetHebdomadaire(-1, new Set(), "2027-01-08")).toBeUndefined();
  });

  it.each([
    ["2027-04-02", "d’avril 2027"],
    ["2027-09-02", "de septembre 2027"],
  ])("affiche le mois dans le titre de section pour %s", (jour, mois) => {
    const historique = new Set(titresHebdomadairesCandidats(0));
    const sujet = prochainSujetHebdomadaire(0, historique, jour);
    expect(sujet?.corps).toContain(`## Votre point ${mois}\n`);
  });

  it.each([0, 1])("renouvelle le créneau %s après le stock initial sur l’année suivante", rang => {
    const historique = new Set(titresHebdomadairesCandidats(rang));
    const corpsPrecedents = new Set<string>();

    for (let mois = 1; mois <= 12; mois++) {
      const cleMois = `2027-${String(mois).padStart(2, "0")}`;
      const date = `${cleMois}-02`;
      const titres = titresHebdomadairesCandidats(rang, date);
      const controles = new Set<string>();
      for (let semaine = 0; semaine < 5; semaine++) {
        const sujet = prochainSujetHebdomadaire(rang, historique, date);
        if (!sujet) throw new Error(`Le créneau ${rang} doit proposer un sujet en ${cleMois}.`);
        expect(titres).toContain(sujet.titre);
        expect(sujetDansPerimetre(sujet.titre)).toBe(true);
        expect(sujet.cle).toContain(`-suivi-${cleMois}`);
        expect(sujet.corps).toMatch(/^## Votre point (?:de |d’)/);
        expect(sujet.corps.length).toBeGreaterThanOrEqual(200);
        expect(sujet.facebook).not.toMatch(/https?:\/\//);
        expect(corpsPrecedents.has(sujet.corps)).toBe(false);
        controles.add(sujet.corps.split("## En pratique")[1]);
        corpsPrecedents.add(sujet.corps);
        historique.add(sujet.titre);
      }
      expect(controles.size).toBe(5);
    }

    expect(historique.size).toBe(68);
  });
});
