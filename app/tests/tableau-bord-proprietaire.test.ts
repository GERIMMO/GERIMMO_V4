import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { eurCourt } from "@/lib/montant-court";
import { lireBiensAccueil, prochainesEcheances, resumerFinancesAnnee, resumerImmeubles } from "@/lib/tableau-bord-proprietaire";
import type { EcritureFinances } from "@/lib/finances";
import type { EcheanceAgenda } from "@/lib/echeances-agenda";
import { CarteIncidents, CarteMessages, NetDuMois } from "@/components/tableau-bord/cartes";
import { CeQuiReste } from "@/components/tableau-bord/ce-qui-reste";

const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/[\s\u00a0\u202f]+/g, " ");
const ecriture = (e: Partial<EcritureFinances> & Pick<EcritureFinances, "id" | "sens" | "montant" | "date_imputation">): EcritureFinances =>
  ({ categorie: "loyer", libelle: null, lot_id: "lot", contre_ecriture_de: null, ...e });

describe("montant court du tableau de bord", () => {
  it("retire les centimes nuls et garde les autres", () => {
    expect(texte(eurCourt(12850))).toBe("12 850 €");
    expect(texte(eurCourt(500.5))).toBe("500,50 €");
    expect(texte(eurCourt(-320))).toMatch(/^[-−]320 €$/);
  });
});

describe("ce qu’il vous reste", () => {
  const livre = [
    ecriture({ id: "1", sens: "recette", montant: "1200.10", date_imputation: "2026-12-04" }),
    ecriture({ id: "2", sens: "depense", categorie: "assurance", montant: 200.05, date_imputation: "2026-12-10" }),
    ecriture({ id: "3", sens: "depense", categorie: "travaux", montant: 50, date_imputation: "2026-11-10" }),
    // Hors du résultat, comme sur l'écran Finances : le dépôt de garantie et une écriture annulée par sa contre-écriture.
    ecriture({ id: "4", sens: "recette", categorie: "depot_garantie", montant: 900, date_imputation: "2026-12-04" }),
    ecriture({ id: "5", sens: "depense", categorie: "travaux", montant: 400, date_imputation: "2026-12-12" }),
    ecriture({ id: "6", sens: "recette", categorie: "travaux", montant: 400, date_imputation: "2026-12-13", contre_ecriture_de: "5" }),
    ecriture({ id: "7", sens: "recette", montant: 700, date_imputation: "2025-12-04" }),
  ];

  it("reprend les exclusions du livre, par mois et sur l’année, au centime", () => {
    const f = resumerFinancesAnnee(livre, "2026-12-30");
    expect(f.mois).toEqual({ recettes: 1200.1, depenses: 200.05, postes: [{ libelle: "Assurance", montant: 200.05 }] });
    expect(f.annee.depenses).toBe(250.05);
    expect(f.barres).toHaveLength(12);
    expect(f.barres[10]).toEqual({ recettes: 0, depenses: 50 });
  });

  it("réunit les petits postes sans changer le total", () => {
    const f = resumerFinancesAnnee(["a", "b", "c", "d", "e", "f"].map((c, i) => ecriture({ id: c, sens: "depense", categorie: c, montant: 100 - i, date_imputation: "2026-12-01" })), "2026-12-30");
    expect(f.mois.postes).toHaveLength(4);
    expect(f.mois.postes[3].libelle).toBe("Autres dépenses");
    expect(f.mois.postes.reduce((s, p) => s + p.montant, 0)).toBe(f.mois.depenses);
  });

  it("dit chaque mois en toutes lettres à un lecteur d’écran", () => {
    const html = renderToStaticMarkup(createElement(CeQuiReste, { finances: resumerFinancesAnnee(livre, "2026-12-30"), nomMois: "Décembre", annee: "2026", aEncaisser: 100 }));
    expect(texte(html)).toContain("novembre : encaissé 0 €, dépensé 50 €");
    expect(texte(html)).toContain("1 100,05 € si tous les loyers rentrent");
  });

  it("une lecture du livre en échec ne devient pas zéro", async () => {
    const requete = { select: () => requete, eq: () => requete, order: () => requete, range: async () => ({ data: null, error: { message: "panne" } }) };
    const html = renderToStaticMarkup(await NetDuMois({ supabase: { from: () => requete } as never, orgId: "org-panne", aujourdHui: "2026-12-30" }));
    expect(html).toContain("Indisponible");
    expect(html).not.toMatch(/0\s€/);
  });
});

describe("mes biens", () => {
  const biens = [{ id: "b1", nom: "Lilas", city: "Évry" }, { id: "b2", nom: "Quai", city: null }];
  const lots = [{ id: "l1", bien_id: "b1" }, { id: "l2", bien_id: "b1" }, { id: "l3", bien_id: "b2" }];

  it("range chaque échéance dans son bien et écarte du reste un terme repris au décompte", () => {
    const [lilas, quai] = resumerImmeubles(biens, lots, new Set(["l1", "l3"]), [
      { lot_id: "l1", montant_du: "720.50", montant_couvert: "300.25" }, { lot_id: "l2", montant_du: 500, montant_couvert: 0, statut: "au_decompte" },
      { lot_id: "l3", montant_du: 780, montant_couvert: 900 }, { lot_id: "lot-archive", montant_du: 640, montant_couvert: 0 },
    ]);
    expect(lilas).toMatchObject({ lots: 2, loues: 1, encaisse: 300.25, reste: 420.25 });
    expect(quai).toMatchObject({ lots: 1, loues: 1, encaisse: 780, reste: 0 });
  });

  it("sans échéances lues, les montants restent inconnus", () => {
    expect(resumerImmeubles(biens, lots, new Set(), null)[0]).toMatchObject({ encaisse: null, reste: null });
  });

  it("une rupture de transport rend une liste inconnue, jamais une erreur de page", async () => {
    await expect(lireBiensAccueil({ from: () => { throw new Error("réseau"); } } as never, "org-coupure")).resolves.toBeNull();
  });
});

describe("prochaines échéances", () => {
  const e = (cle: string, jour: string, plus: Partial<EcheanceAgenda> = {}): EcheanceAgenda =>
    ({ cle, jour, nature: "loyer", titre: "Loyer", detail: `Locataire ${cle}`, etat: "À recevoir", aFaire: false, href: `/e/${cle}`, ...plus });

  it("réunit les loyers d’un même jour, tait ceux déjà reçus et les dates passées", () => {
    const r = prochainesEcheances([e("a", "2027-01-05"), e("b", "2027-01-05"), e("c", "2027-01-05", { etat: "Reçu" }), e("d", "2026-12-05"),
      e("f", "2026-12-31", { nature: "edl", titre: "État des lieux", aFaire: true })], "2026-12-30", "/espace/org");
    expect(r.map(x => x.titre)).toEqual(["État des lieux", "2 loyers attendus"]);
    expect(r[0]).toMatchObject({ aFaire: true, href: "/e/f" });
    expect(r[1].href).toBe("/espace/org/agenda?mois=2027-01");
  });
});

describe("messages et incidents", () => {
  it("lit les fils par la fonction de l’écran Messages et ne montre que les non lus", async () => {
    const rpc = vi.fn(async () => ({ error: null, data: [
      { person_id: "p1", nom: "Benali", prenom: "Rachid", dernier: "L’eau coule", non_lus: 2 }, { person_id: "p2", nom: "Renaud", prenom: "Tom", dernier: "Merci", non_lus: 0 },
    ] }));
    const html = renderToStaticMarkup(await CarteMessages({ supabase: { rpc } as never, orgId: "org", base: "/espace/org" }));
    expect(rpc).toHaveBeenCalledWith("fils_messages_gerant", { p_org: "org" });
    expect(texte(html)).toContain("« L’eau coule » Rachid Benali, 2 messages");
    expect(html).not.toContain("Merci");
  });

  it("une lecture en échec ne dit ni « Tout est lu » ni « Aucun incident »", async () => {
    const messages = renderToStaticMarkup(await CarteMessages({ supabase: { rpc: async () => ({ data: null, error: { message: "panne" } }) } as never, orgId: "org", base: "/espace/org" }));
    expect(messages).toContain('role="alert"');
    expect(messages).not.toContain("Tout est lu");
    const requete = { select: () => requete, eq: () => requete, neq: () => requete, is: () => requete, order: () => requete, range: async () => ({ data: null, error: { message: "panne" }, count: null }),
      limit: async () => ({ data: null, error: { message: "panne" } }) };
    const incidents = renderToStaticMarkup(await CarteIncidents({ supabase: { from: () => requete } as never, orgId: "org-incidents", base: "/espace/org", lots: [] }));
    expect(incidents).toContain('role="alert"');
    expect(incidents).not.toContain("Aucun incident");
  });
});
