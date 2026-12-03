/**
 * Outil gratuit « Simulateur LMNP » (29/09), location meublée de longue durée.
 *
 * Audit Codex du 02/12/2026, SP-01 : le simulateur public fixait le seuil du micro-BIC à 77 700 € et les prélèvements
 * sociaux à 17,2 %, sans année fiscale. Il lit désormais le référentiel daté du module LMNP privé (lib/lmnp/parametres,
 * une seule source) pour l'année choisie, la plus récente vérifiée par défaut :
 *   revenus 2025 : seuil 77 700 €, abattement 50 % (305 € au minimum), prélèvements sociaux 18,6 % ;
 *   revenus 2026 : seuil 83 600 €, abattement 50 % (305 € au minimum), prélèvements sociaux 18,6 %.
 * Sources (wiki « Location meublée au réel (LMNP) ») : art. 50-0 CGI et BOFiP (seuils), LFSS 2026, art. 12 (18,6 % dès
 * les revenus 2025) ; la location nue reste à 17,2 %, ce qui ne concerne pas ce simulateur.
 *
 * L'exemple de la page (DEFAUTS_LMNP, montré en texte indicatif dans les champs vides depuis Q123), refait à la main :
 *   recettes 9 600 €, charges 3 800 € → résultat avant amortissement 5 800 €
 *   bâti : (160 000 + 14 000 de frais) × (1 − 20 % de terrain) ÷ 30 ans = 4 640,00 €
 *   mobilier : 5 000 ÷ 7 ans = 714,29 €
 *   travaux : 10 000 ÷ 10 ans = 1 000,00 €
 *   amortissement annuel = 6 354,29 € ; utilisé 5 800,00 € ; reporté 554,29 €
 *   → base 0, impôt au réel 0,00 €
 *   micro-BIC : 9 600 × 50 % = 4 800 € × (30 % + 18,6 %) = 2 332,80 € (2 265,60 € avant SP-01, à 17,2 %)
 *   économie du réel : 2 332,80 €
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/local", () => ({ default: () => ({ className: "police-document" }) }));
import {
  ABATTEMENT_MICRO_BIC_MEUBLE,
  ANNEE_FISCALE_LMNP_PAR_DEFAUT,
  ANNEES_FISCALES_LMNP,
  parametresLmnpAnnee,
  PRELEVEMENTS_SOCIAUX_LMNP,
  SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE,
  type ParametresLmnpAnnee,
} from "../src/lib/lmnp/parametres";
import { RepereMicroBic } from "../src/components/lmnp/repere-micro-bic";
import { DEFAUTS_LMNP, simulerLmnp, simulerMicroBic, simulerReel } from "../src/lib/outils/lmnp";

const annee = (a: number): ParametresLmnpAnnee => {
  const p = parametresLmnpAnnee(a);
  if (!p) throw new Error(`paramètres ${a} absents`);
  return p;
};
const p2025 = annee(2025);
const p2026 = annee(2026);

describe("SP-01 — année fiscale explicite, référentiel daté partagé avec le module LMNP privé", () => {
  it("les années proposées sont celles du référentiel où seuil et prélèvements sont vérifiés, la plus récente d'abord", () => {
    expect(ANNEES_FISCALES_LMNP).toEqual([2026, 2025]);
    expect(ANNEE_FISCALE_LMNP_PAR_DEFAUT).toBe(2026);
  });

  it("une seule source : les paramètres de l'année sont les objets datés du module privé (valeur, source, date de lecture)", () => {
    expect(p2026.seuilMicro).toBe(SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE[2026]);
    expect(p2026.prelevementsSociaux).toBe(PRELEVEMENTS_SOCIAUX_LMNP[2026]);
    expect(p2026.abattement).toBe(ABATTEMENT_MICRO_BIC_MEUBLE);
    expect(p2025.seuilMicro).toBe(SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE[2025]);
    expect([p2025.seuilMicro.valeur, p2026.seuilMicro.valeur]).toEqual([77_700, 83_600]);
    expect([p2025.prelevementsSociaux.valeur, p2026.prelevementsSociaux.valeur]).toEqual([0.186, 0.186]);
    expect(p2026.abattement.valeur).toEqual({ taux: 0.5, minimum: 305 });
    for (const p of [p2025, p2026]) {
      expect(p.seuilMicro.source).toMatch(/50-0/);
      expect(p.prelevementsSociaux.source).toMatch(/LFSS 2026/);
      expect(p.seuilMicro.lu).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("une année non vérifiée n'a pas de paramètres : rien n'est extrapolé", () => {
    expect(parametresLmnpAnnee(2024)).toBeNull();
    expect(parametresLmnpAnnee(2027)).toBeNull();
  });

  it("exemple de contrôle : 9 600 € de recettes, TMI 30 % → 2 332,80 € au micro-BIC (calcul manuel : 4 800 × 48,6 %)", () => {
    const attendu = Math.round(9600 * 0.5 * (0.3 + 0.186) * 100) / 100;
    expect(attendu).toBe(2332.8);
    for (const p of [p2025, p2026]) {
      expect(simulerMicroBic({ recettes: 9600, precedente: 9600, tmi: 0.3 }, p)).toEqual({ applicable: true, abattement: 4800, base: 4800, impot: attendu });
    }
  });

  it("revenus 2025 : ouvert jusqu'à 77 700 € inclus, fermé à 77 701 €", () => {
    expect(simulerMicroBic({ recettes: 77_700, precedente: 77_700, avantDerniere: 77_701, tmi: 0.3 }, p2025).applicable).toBe(true);
    const ferme = simulerMicroBic({ recettes: 77_701, precedente: 77_701, avantDerniere: 77_701, tmi: 0.3 }, p2025);
    expect(ferme.applicable).toBe(false);
    expect(!ferme.applicable && ferme.motif).toMatch(/77\s700 €/);
    expect(!ferme.applicable && ferme.motif).toContain("revenus 2025");
  });

  it("revenus 2026 : ouvert jusqu'à 83 600 € inclus, fermé à 83 601 € ; 80 000 € : fermé en 2025, ouvert en 2026", () => {
    expect(simulerMicroBic({ recettes: 83_600, precedente: 83_600, avantDerniere: 83_601, tmi: 0.3 }, p2026).applicable).toBe(true);
    const ferme = simulerMicroBic({ recettes: 83_601, precedente: 83_601, avantDerniere: 83_601, tmi: 0.3 }, p2026);
    expect(ferme.applicable).toBe(false);
    expect(!ferme.applicable && ferme.motif).toMatch(/83\s600 €/);
    expect(!ferme.applicable && ferme.motif).toContain("revenus 2026");
    expect(simulerMicroBic({ recettes: 80_000, precedente: 80_000, avantDerniere: 80_000, tmi: 0.3 }, p2025).applicable).toBe(false);
    const ouvert = simulerMicroBic({ recettes: 80_000, precedente: 80_000, avantDerniere: 80_000, tmi: 0.3 }, p2026);
    expect(ouvert).toEqual({ applicable: true, abattement: 40_000, base: 40_000, impot: 19_440 });
  });

  it("la page publique date ses paramètres et distingue les meublés de tourisme, classés ou non", async () => {
    const { default: Page } = await import("../src/app/outils/simulateur-lmnp/page");
    const t = renderToStaticMarkup(createElement(Page))
      .replace(/<!-- -->/g, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&#x27;/g, "'")
      .replace(/[  ]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/ ([.,)])/g, "$1");
    expect(t).toContain("Impôt = base imposable × (tranche marginale + prélèvements sociaux de l'année)");
    expect(t).toContain("Prélèvements sociaux en location meublée : 18,6 % pour les revenus 2025 et 2026.");
    expect(t).toContain("Micro-BIC : base = recettes − abattement forfaitaire de 50 % (305 € au minimum). Seuil de recettes : 83 600 € pour les revenus 2026 et 77 700 € pour les revenus 2025.");
    expect(t).toContain("Les meublés de tourisme non classés relèvent d'un autre seuil et d'un autre abattement (15 000 € et 30 %).");
    expect(t).toContain("Les meublés de tourisme classés et les chambres d'hôtes suivent, pour ces années, le seuil et l'abattement de la longue durée.");
    expect(t).not.toMatch(/17,2\s?%/);
  });

  it("le module public n'écrit plus aucun paramètre fiscal en dur, ni la page publique un taux sans année", () => {
    const moteur = readFileSync("src/lib/outils/lmnp.ts", "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const valeur of ["77_700", "77700", "83_600", "0.172", "0.186", "305"]) expect(moteur, valeur).not.toContain(valeur);
    const page = readFileSync("src/app/outils/simulateur-lmnp/page.tsx", "utf8");
    expect(page).not.toMatch(/17,2\s?%/);
    expect(page).not.toContain("PLAFOND_MICRO_BIC");
  });
});

describe("l'exemple de la page (texte indicatif des champs vides, Q123)", () => {
  it("les valeurs documentées de l'exemple (le taux social vient de l'année, plus de l'exemple)", () => {
    expect(DEFAUTS_LMNP).toEqual({
      recettes: 9600,
      precedente: 9600,
      avantDerniere: 9600,
      charges: 3800,
      prix: 160000,
      frais: 14000,
      fraisAmortis: true,
      partTerrain: 0.2,
      dureeBati: 30,
      mobilier: 5000,
      dureeMobilier: 7,
      travaux: 10000,
      dureeTravaux: 10,
      tmi: 0.3,
    });
  });

  it("revenus 2026 : impôt réel 0,00 €, micro 2 332,80 €, économie 2 332,80 €, amortissement reporté 554,29 €", () => {
    const r = simulerLmnp(DEFAUTS_LMNP, p2026);
    expect(r.reel.resultatAvantAmortissement).toBe(5800);
    expect(r.reel.amortissementBati).toBe(4640);
    expect(r.reel.amortissementMobilier).toBe(714.29);
    expect(r.reel.amortissementTravaux).toBe(1000);
    expect(r.reel.amortissementAnnuel).toBe(6354.29);
    expect(r.reel.amortissementUtilise).toBe(5800);
    expect(r.reel.amortissementReporte).toBe(554.29);
    expect(r.reel.impot).toBe(0);
    expect(r.micro).toEqual({ applicable: true, abattement: 4800, base: 4800, impot: 2332.8 });
    expect(r.economieReel).toBe(2332.8);
  });
});

describe("les deux années de référence du micro-BIC", () => {
  const pour2026 = (recettes: number, precedente?: number, avantDerniere?: number) =>
    simulerMicroBic(Object.assign({ recettes, tmi: 0.3 }, { precedente, avantDerniere }), p2026);

  it("maintient le micro avec un seul dépassement, même si les revenus courants dépassent aussi le seuil", () => {
    expect(pour2026(90_000, 90_000, 83_600)).toMatchObject({ applicable: true, base: 45_000 });
    expect(pour2026(90_000, 83_600, 90_000).applicable).toBe(true);
  });

  it("sort du micro après deux dépassements même quand les revenus courants ont baissé", () => {
    expect(pour2026(9_600, 83_601, 83_601).applicable).toBe(false);
  });

  it("le module privé demande les années de référence sans annoncer une base micro prématurée", () => {
    const rendu = renderToStaticMarkup(createElement(RepereMicroBic, { annee: 2026, seuil: 83_600, baseImposableCents: 480_000 }));
    expect(rendu).toContain("Recettes 2025");
    expect(rendu).toContain("Recettes 2024");
    expect(rendu).toContain("Le plafond reste à vérifier");
    expect(rendu).not.toContain("la base indicative");
  });

  it("demande de vérifier en l’absence d’historique suffisant", () => {
    expect(pour2026(9_600, 90_000)).toMatchObject({ applicable: false, aVerifier: true });
    expect(pour2026(9_600, 0).applicable).toBe(true);
  });
});

describe("micro-BIC", () => {
  it("fermé au-delà du seuil de l'année : pas de comparaison", () => {
    expect(simulerLmnp({ ...DEFAUTS_LMNP, recettes: 90000, precedente: 90_000, avantDerniere: 90_000 }, p2026).economieReel).toBeNull();
    expect(simulerLmnp({ ...DEFAUTS_LMNP, recettes: 80000, precedente: 80_000, avantDerniere: 80_000 }, p2025).economieReel).toBeNull();
  });

  it("abattement minimum de 305 €, sans dépasser les recettes", () => {
    const petit = simulerMicroBic({ recettes: 500, precedente: 0, tmi: 0.3 }, p2026);
    expect(petit.applicable && petit.abattement).toBe(305);
    const minuscule = simulerMicroBic({ recettes: 200, precedente: 0, tmi: 0.3 }, p2026);
    expect(minuscule.applicable && minuscule.base).toBe(0);
  });
});

describe("régime réel", () => {
  it("frais non retenus : ils sortent de la base amortissable", () => {
    expect(simulerReel({ ...DEFAUTS_LMNP, fraisAmortis: false }, p2026).amortissementBati).toBe(4266.67);
  });

  it("résultat négatif avant amortissement : déficit reportable, tout l'amortissement est reporté", () => {
    const r = simulerReel({ ...DEFAUTS_LMNP, charges: 10000 }, p2026);
    expect(r.deficitReportable).toBe(400);
    expect(r.amortissementUtilise).toBe(0);
    expect(r.amortissementReporte).toBe(6354.29);
    expect(r.impot).toBe(0);
  });

  it("résultat supérieur à l'amortissement : la différence est imposée, au taux social de l'année (2 245,71 × 48,6 %)", () => {
    const r = simulerReel({ ...DEFAUTS_LMNP, charges: 1000 }, p2026);
    expect(r.base).toBe(2245.71);
    expect(r.amortissementReporte).toBe(0);
    expect(r.impot).toBe(Math.round(2245.71 * 0.486 * 100) / 100);
    expect(r.impot).toBe(1091.42);
  });
});
