import { afterEach, describe, expect, it, vi } from "vitest";
import { PHASES, phaseValide, prochainAngle, rendezVousEditorial } from "@/lib/phases-marketing";
import { LANCEMENT_GRATUIT, PHRASES_LANCEMENT } from "@/lib/lancement";

afterEach(() => vi.unstubAllEnvs());

describe("programmation marketing", () => {
  it.each(["www.gerimmo.app", "www.thirahome.fr"])("les nouvelles propositions suivent le domaine configuré %s", domaine => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", `https://${domaine}`);
    expect(prochainAngle("preparation", new Set())?.action).toContain(domaine);
    expect(prochainAngle("commercial", new Set())?.action).toContain(`${domaine}/inscription`);
    expect(rendezVousEditorial("lancement", "2026-12-15", new Set())?.action).toContain(`${domaine}/inscription`);
  });

  it("propose un nouveau sujet de lancement puis poursuit avec des points pratiques renouvelés chaque mois", () => {
    const titres = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const sujet = prochainAngle("lancement", titres);
      expect(sujet).toBeDefined();
      titres.add(sujet!.titre);
    }
    expect(titres.size).toBe(5);
    for(const mois of ["2026-11","2026-12","2027-01"]){
      for(let i=0;i<10;i++){
        const sujet=rendezVousEditorial("lancement",mois+"-15",titres,"trafic")!;
        expect(titres.has(sujet.titre)).toBe(false);
        // Décision du dirigeant du 07/12/2026 : pendant le lancement, les textes Facebook disent « gratuit », pas « essai ».
        expect(sujet.action).toContain(LANCEMENT_GRATUIT ? "gratuit pendant son lancement" : "sans carte bancaire");
        if (LANCEMENT_GRATUIT) expect(sujet.action).not.toMatch(/essai|carte bancaire|€/);
        if(!i)expect(sujet.objectif).toBe("trafic");
        titres.add(sujet.titre);
      }
    }
    expect(titres.size).toBe(35);
  });
  it("toutes les phases ont une action et la phase commerciale ne promet aucune vente", () => {
    for (const phase of Object.keys(PHASES)) {
      if (!phaseValide(phase)) throw Error("Phase invalide");
      expect(prochainAngle(phase,new Set())?.action).toBeTruthy();
    }
    expect(prochainAngle("commercial",new Set())?.action).toContain(LANCEMENT_GRATUIT ? PHRASES_LANCEMENT[0] : "essai gratuit");
    if (LANCEMENT_GRATUIT) {
      for (const phase of Object.keys(PHASES)) if (phaseValide(phase)) expect(prochainAngle(phase,new Set())?.action).not.toMatch(/essai gratuit|€/);
    }
    expect(phaseValide("__proto__")).toBe(false);
  });
});
