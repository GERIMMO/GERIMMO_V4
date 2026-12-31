import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ControleLoyers } from "@/socle/controle-loyers";
import { lireControlesLivre } from "@/socle/controle-livre";

vi.mock("@/socle/controle-livre", () => ({ lireControlesLivre: vi.fn() }));

type Livre = Awaited<ReturnType<typeof lireControlesLivre>>;
const vide: Livre = { exercices: [], ecartsJournal: [], sansPiece: [], ordreParDate: null };
const ligne: Livre["exercices"][number] = {
  lotId: "lot_prive", annee: 2026, journalCentimes: 82510, repartiCentimes: 82510, ecartCentimes: 0, anomalies: [],
};
async function afficher(livre: Livre | null) {
  if (livre) vi.mocked(lireControlesLivre).mockResolvedValueOnce(livre);
  else vi.mocked(lireControlesLivre).mockRejectedValueOnce(new Error("erreur_interne"));
  const sortie = renderToStaticMarkup(await ControleLoyers({
    orgId: "proprietaire", base: "/espace/proprietaire", lots: [{ id: ligne.lotId, nom: "Studio" }],
  }));
  expect(sortie).not.toMatch(/lot_prive|ecriture_privee|erreur_interne|null|undefined|NaN|centimes/);
  return sortie.replace(/\s/g, " ");
}

describe("Livre du propriétaire", () => {
  it("distingue l’absence de loyer d’un échec ou d’un lot introuvable", async () => {
    expect(await afficher(vide)).toContain("Aucun loyer à contrôler");
    for (const html of [await afficher(null), await afficher({ ...vide, exercices: [{ ...ligne, lotId: "inconnu" }] })]) {
      expect(html).toContain("Réessayer");
      expect(html).not.toMatch(/Aucun loyer|825,10/);
    }
  });

  it("n’affiche ni zéro ni un total complet en cas de pièce manquante", async () => {
    const html = await afficher({ ...vide, ecartsJournal: ["ecriture_privee"], exercices: [{
      ...ligne, repartiCentimes: null, ecartCentimes: null,
      anomalies: [{ ecritureId: "ecriture_privee", motif: "absente" }],
    }] });
    expect(html).toContain("totaux incomplets");
    expect(html).toContain("825,10 €");
    expect(html).toContain("Il manque la répartition");
    expect(html.match(/À vérifier/g)).toHaveLength(2);
    expect(html).not.toContain("0,00 €");
    expect(await afficher({ ...vide, sansPiece: ["ecriture_privee"] })).toContain("totaux incomplets");
  });

  it("classe les années et conserve les alertes malgré deux écarts qui se compensent", async () => {
    const html = await afficher({ ...vide, exercices: [
      { ...ligne, annee: 2025, journalCentimes: -900, repartiCentimes: -800, ecartCentimes: -100 },
      { ...ligne, anomalies: [{ ecritureId: "ecriture_privee", motif: "montant différent" }] },
    ] });
    expect(html.indexOf("Année 2026")).toBeLessThan(html.indexOf("Année 2025"));
    expect(html).toContain("-1,00 €");
    expect(html).toContain("0,00 €");
    expect(html).toContain("Le détail d’un paiement");
  });
});
