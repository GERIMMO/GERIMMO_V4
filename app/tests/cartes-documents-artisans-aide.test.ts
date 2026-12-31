import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BienDemarrer } from "@/app/agence/[orgId]/faq/bien-demarrer";
import { resumeNotes } from "@/app/agence/[orgId]/artisans/fiche-carnet";
import { compterQuittances, phraseQuittances } from "@/lib/quittances-du-mois";

const ligne = (x: Partial<Parameters<typeof compterQuittances>[0][number]> = {}) => ({ statut: "solde", montant_du: 700, montant_couvert: 700, quittance_id: null, est_quittance: null, email_envoye_at: null, ...x });

describe("« Quittances du mois » dans Documents", () => {
  it("compte les quittances, jamais les reçus partiels, les termes non dus ni les termes repris au décompte", () => {
    const compte = compterQuittances([ligne({ quittance_id: "q1", est_quittance: true, email_envoye_at: "2026-12-06" }), ligne({ quittance_id: "q2", est_quittance: true }),
      ligne({ quittance_id: "r1", est_quittance: false, montant_couvert: 200 }), ligne(), ligne({ statut: "non_du", montant_du: 0, montant_couvert: 0 }), ligne({ statut: "au_decompte", montant_couvert: 0 })]);
    expect(compte).toEqual({ loyers: 4, etablies: 2, envoyees: 1, attendus: 1, aEtablir: 1 });
    expect(phraseQuittances(compte)).toBe("2 quittances établies sur 4 loyers, dont 1 envoyée par e-mail.");
  });
  it("dit quand rien n'est établi, et pourquoi", () => {
    expect(phraseQuittances(compterQuittances([ligne({ montant_couvert: 0 })]))).toBe("Aucune quittance établie pour l’instant, sur 1 loyer.");
    expect(phraseQuittances(compterQuittances([ligne(), ligne()]))).toBe("2 loyers reçus en entier, quittances à établir.");
  });
});

describe("la fiche d'un artisan du carnet", () => {
  it("fait la moyenne des avis de l'espace, et ne note personne sans avis", () => {
    expect(resumeNotes([])).toBe("Pas encore noté");
    expect(resumeNotes([{ note_globale: 4 }, { note_globale: 5 }])).toBe("4,5 sur 5 (2 avis)");
  });
});

describe("« Bien démarrer » dans l'aide", () => {
  const rendre = async (retour: unknown) => { const el = await BienDemarrer({ supabase: { rpc: async () => retour } as never, orgId: "org", base: "/espace/org" }); return el && renderToStaticMarkup(el); };
  const etape = (nom: string, faite: boolean) => ({ etape: nom, faite, detail: null, lot_id: null, bien_id: null });
  it("montre chaque étape avec son état et son lien", async () => {
    const html = await rendre({ data: [etape("bien", false), etape("identite", true)], error: null });
    expect(html).toContain("1 étape sur 2");
    expect(html!.indexOf("Votre identité")).toBeLessThan(html!.indexOf("Un premier bien"));
    expect(html).toContain('href="/espace/org/parc/nouveau"');
  });
  it("se tait quand tout est fait ou quand la lecture échoue", async () => {
    expect(await rendre({ data: [etape("bien", true)], error: null })).toBeNull();
    expect(await rendre({ data: null, error: { message: "indisponible" } })).toBeNull();
  });
});
