/**
 * Audit des pages et rôles du 02/12/2026, PA-ERREUR-08 : la fenêtre d'un lot transformait une indisponibilité de lecture
 * en conclusion métier rassurante.
 *
 * Lot avec bail et mandat actifs, 680 € de dette. Sous une panne isolée de `etat_loyers_bail`, le volet Comptabilité
 * disait « Tous les termes appelés sont soldés » (l'en-tête, lui, disait « Impayé 680 € ») ; sous une panne isolée de
 * `rapport_du_lot`, il disait « Aucun mandat de gestion en cours » (l'en-tête disait « Sous mandat · 6 % »). La cause :
 * `chargerComptabiliteDuLot` changeait chaque erreur en valeur vide (`termes: []`, `rapport: null`). Attendu : chaque
 * section garde son propre état de lecture ; la section indisponible le dit (sans conclure au solde ni à l'absence de
 * mandat, sans geste d'envoi) et les sections saines restent affichées. La panne retirée, la vue normale revient.
 *
 * Sans base : les fonctions SQL sont simulées ; le volet est rendu côté serveur à partir de ce que l'action rend.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const banc = vi.hoisted(() => ({ pannes: [] as string[] }));
const TERMES = [
  { appel_id: "a-nov", periode: "2026-11-01", date_echeance: "2026-11-05", montant_du: 680, montant_couvert: 0, statut: "impaye" },
  { appel_id: "a-oct", periode: "2026-10-01", date_echeance: "2026-10-05", montant_du: 680, montant_couvert: 680, statut: "paye" },
];
const RAPPORT = {
  mandat_id: "mandat-1", mandant: "Bailleur Fictif", mandant_email: "bailleur@exemple.test", lots_du_mandat: 1,
  mois: "2026-11-01", rapport_id: null, statut: null, net: 612, envoye_le: null,
};
const ECRITURES = [
  { ecriture_id: "e1", date_piece: "2026-10-06", libelle: "Loyer d'octobre fictif", categorie: "loyer", montant_signe: 680, systeme: true, contre_passee: false },
];
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (nom: string) => {
      if (banc.pannes.includes(nom)) return { data: null, error: { message: "503 Service Unavailable" } };
      if (nom === "comptabilite_du_lot") return { data: ECRITURES, error: null };
      if (nom === "rapport_du_lot") return { data: [RAPPORT], error: null };
      if (nom === "etat_loyers_bail") return { data: TERMES, error: null };
      return { data: [], error: null };
    },
  }),
}));
vi.mock("@/app/actions/loyers", () => ({ ajouterEncaissement: vi.fn(), ajouterRelance: vi.fn() }));

import { chargerComptabiliteDuLot } from "@/app/actions/fiche-lot";
import { ContenuComptabiliteLot } from "@/components/fenetre-lot";

async function volet(bailId: string | null = "bail-1") {
  const r = await chargerComptabiliteDuLot("lot-1", bailId);
  expect(r.erreur).toBeUndefined();
  const html = renderToStaticMarkup(createElement(ContenuComptabiliteLot, {
    orgId: "org", lotId: "lot-1", bailId, donnees: r.donnees!, estProprietaire: false, relire: () => {},
  }));
  return { donnees: r.donnees!, html, texte: html.replace(/<[^>]+>/g, " ").replace(/[  ]/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ") };
}

beforeEach(() => {
  banc.pannes = [];
});

describe("PA-ERREUR-08 : chaque section de la comptabilité du lot garde son état de lecture", () => {
  it("sans panne : le terme dû, le journal et le rapport du mandat", async () => {
    const { donnees, texte, html } = await volet();
    expect(donnees).toMatchObject({ termesIllisibles: false, rapportIllisible: false });
    expect(texte).toContain("680,00 €");
    expect(texte).not.toContain("Tous les termes appelés sont soldés");
    expect(texte).toContain("Loyer d'octobre fictif");
    expect(texte).toContain("Adressé à Bailleur Fictif");
    expect(texte).not.toContain("Aucun mandat de gestion en cours");
    expect(html).not.toContain('role="alert"');
  });

  it("termes illisibles : ni « soldés » ni liste vide ; une alerte, le journal et le rapport restent", async () => {
    banc.pannes = ["etat_loyers_bail"];
    const { donnees, texte, html } = await volet();
    expect(donnees.termesIllisibles).toBe(true);
    expect(texte).not.toContain("Tous les termes appelés sont soldés");
    expect(html).toContain('role="alert"');
    expect(texte).toContain("Les termes de loyer n’ont pas pu être lus");
    expect(texte).toContain("Ce n’est pas un bail soldé");
    expect(texte).toMatch(/Réessayer/);
    // Les sections saines ne sont pas masquées.
    expect(texte).toContain("Loyer d'octobre fictif");
    expect(texte).toContain("Adressé à Bailleur Fictif");
  });

  it("rapport illisible : ni « aucun mandat » ni bouton d'envoi ; une alerte, les termes et le journal restent", async () => {
    banc.pannes = ["rapport_du_lot"];
    const { donnees, texte, html } = await volet();
    expect(donnees.rapportIllisible).toBe(true);
    expect(texte).not.toContain("Aucun mandat de gestion en cours");
    expect(texte).not.toContain("pas de propriétaire à qui adresser");
    expect(texte).not.toContain("Envoyer le compte rendu");
    expect(html).toContain('role="alert"');
    expect(texte).toContain("Le rapport de gestion n’a pas pu être lu");
    expect(texte).toContain("680,00 €");
    expect(texte).toContain("Loyer d'octobre fictif");
  });

  it("lot réellement sans mandat (lecture réussie, aucun rapport) : la phrase d'absence reste juste", async () => {
    banc.pannes = [];
    const r = await chargerComptabiliteDuLot("lot-1", null);
    const html = renderToStaticMarkup(createElement(ContenuComptabiliteLot, {
      orgId: "org", lotId: "lot-1", bailId: null, donnees: { ...r.donnees!, rapport: null }, estProprietaire: false, relire: () => {},
    }));
    expect(html).toContain("Aucun mandat de gestion en cours");
    expect(html).not.toContain('role="alert"');
  });

  it("termes réellement soldés (lecture réussie) : « soldés » reste dit", async () => {
    const r = await chargerComptabiliteDuLot("lot-1", "bail-1");
    const donnees = { ...r.donnees!, termes: [TERMES[1]] };
    const html = renderToStaticMarkup(createElement(ContenuComptabiliteLot, {
      orgId: "org", lotId: "lot-1", bailId: "bail-1", donnees, estProprietaire: false, relire: () => {},
    }));
    expect(html).toContain("Tous les termes appelés sont soldés");
  });

  it("la panne retirée, la vue normale revient", async () => {
    banc.pannes = ["etat_loyers_bail", "rapport_du_lot"];
    expect((await volet()).donnees).toMatchObject({ termesIllisibles: true, rapportIllisible: true });
    banc.pannes = [];
    const { donnees, html } = await volet();
    expect(donnees).toMatchObject({ termesIllisibles: false, rapportIllisible: false });
    expect(html).not.toContain('role="alert"');
  });
});
