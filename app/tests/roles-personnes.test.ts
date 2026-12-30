/**
 * Rôles déduits des données et recherche de personnes.
 *
 * La fiche n'a pas de rôle en propre : il vient des détentions, des baux et des
 * mandats. La liste doit dire qui est qui — et se chercher sans se soucier des
 * accents ni de l'ordre des mots.
 */
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { correspond, correspondFichePersonne, normaliser, rolesDePersonne, sansRoleEnCours } from "../src/lib/roles-personnes";
import { loyersDeLAnnee, phraseDesLoyers } from "@/app/agence/[orgId]/personnes/apercu-personne";
import { AnnuaireProprietaire } from "../src/app/agence/[orgId]/personnes/annuaire-proprietaire";

vi.mock("next/navigation", async (original) => ({ ...await original<object>(), useRouter: () => ({ push: () => undefined }) }));

const vide = new Set<string>();
const liens = (l: Partial<Record<keyof Parameters<typeof rolesDePersonne>[1], string[]>>) => ({
  proprietaires: new Set(l.proprietaires ?? []),
  mandants: new Set(l.mandants ?? []),
  locataires: new Set(l.locataires ?? []),
  garants: new Set(l.garants ?? []),
});

describe("rolesDePersonne", () => {
  it("distingue le mandant sous mandat du mandant sans mandat (recette 21/08 : jamais « Propriétaire » nu)", () => {
    // Le mandat est l'information commerciale : client ou prospect.
    const l = liens({ proprietaires: ["a", "b"], mandants: ["a"] });
    expect(rolesDePersonne("a", l)[0].libelle).toBe("Propriétaire mandant");
    expect(rolesDePersonne("b", l)[0].libelle).toBe("Propriétaire mandant · sans mandat");
  });

  it("un mandant est propriétaire même sans détention listée", () => {
    // Le mandat prouve la propriété (RM-5.1.1) : ne pas l'afficher serait faux.
    const l = liens({ mandants: ["a"] });
    expect(rolesDePersonne("a", l)[0].libelle).toBe("Propriétaire mandant");
  });

  it("cumule les rôles dans l'ordre possède / occupe / garantit", () => {
    const l = liens({ proprietaires: ["a"], locataires: ["a"], garants: ["a"] });
    expect(rolesDePersonne("a", l).map((r) => r.libelle)).toEqual([
      "Propriétaire mandant · sans mandat",
      "Locataire",
      "Garant",
    ]);
  });

  it("rend une liste vide pour une fiche sans lien", () => {
    expect(
      rolesDePersonne("x", { proprietaires: vide, mandants: vide, locataires: vide, garants: vide })
    ).toEqual([]);
  });
});

describe("sansRoleEnCours (audit #264, FL-09)", () => {
  // Un bail seulement en préparation est nommé dans la liste mais ne fait pas
  // un rôle en cours : la fiche reste dans « Sans bail en cours ».
  it("vaut pour une fiche sans rôle ou dont tous les rôles attendent un bail en préparation", () => {
    expect(sansRoleEnCours([])).toBe(true);
    expect(sansRoleEnCours([{ libelle: "Locataire · bail en préparation" }])).toBe(true);
    expect(sansRoleEnCours([{ libelle: "Locataire · bail en préparation" }, { libelle: "Garant · bail en préparation" }])).toBe(true);
  });

  it("ne vaut plus dès qu'un rôle en cours s'ajoute", () => {
    expect(sansRoleEnCours([{ libelle: "Locataire" }])).toBe(false);
    expect(sansRoleEnCours([{ libelle: "Propriétaire" }, { libelle: "Locataire · bail en préparation" }])).toBe(false);
    expect(sansRoleEnCours([{ libelle: "Propriétaire mandant · sans mandat" }])).toBe(false);
  });
});

describe("recherche", () => {
  it("ignore les accents et la casse", () => {
    expect(normaliser("Hélène")).toBe("helene");
    expect(correspond("helene", "BERTRAND", "Hélène")).toBe(true);
  });

  it("trouve chaque mot, dans n'importe quel ordre", () => {
    expect(correspond("sabine leroy", "LEROY", "Sabine")).toBe(true);
    expect(correspond("leroy sab", "LEROY", "Sabine")).toBe(true);
    expect(correspond("leroy marc", "LEROY", "Sabine")).toBe(false);
  });

  it("cherche aussi dans l'email", () => {
    expect(correspond("dasilva", "PETIT", "Luc", "luc@dasilva-conseil.fr")).toBe(true);
  });

  it("une recherche vide laisse tout passer", () => {
    expect(correspond("", "LEROY")).toBe(true);
    expect(correspond("   ", "LEROY")).toBe(true);
  });

  it("trouve le téléphone et le bail en préparation sur une fiche qui a déjà un rôle en cours", () => {
    const personne = {
      nom: "Dupont", prenom: "Élise", email: null, telephone: "0601020304",
      roles: [{ libelle: "Locataire" }], bailEnPreparation: true,
    };
    expect(correspondFichePersonne("elise 060102", personne, "Sans bail en cours")).toBe(true);
    expect(correspondFichePersonne("bail en preparation", personne, "Sans bail en cours")).toBe(true);
    expect(correspondFichePersonne("sans bail", personne, "Sans bail en cours")).toBe(false);
  });
});

describe("filtres de Personnes chez le propriétaire (audit #264, FL-09 ; maquette du 30/12/2026)", () => {
  // La fiche d'un bail en préparation était nommée « Locataire · bail en
  // préparation » mais ne tombait dans aucun filtre de rôle : les compteurs ne
  // se recoupaient plus et elle n'apparaissait que sous « Toutes les fiches ».
  const fiche = (id: string, ...libelles: string[]) => ({
    id, nom: id, prenom: null, email: null, telephone: null,
    roles: libelles.map((libelle) => ({ libelle, classe: "", puce: "" })),
  });
  const compteurs = (html: string) => Object.fromEntries(
    [...html.matchAll(/<button[^>]*aria-pressed[^>]*>(.*?)<\/button>/g)]
      .map(([, contenu]) => /^(.*?), (\d+)$/.exec(contenu.replace(/<[^>]+>/g, ""))!)
      .map(([, libelle, nombre]) => [libelle, Number(nombre)]),
  );

  it("range toute fiche sans location en cours sous « Autres » : les deux filtres se partagent la liste", () => {
    const html = renderToStaticMarkup(createElement(AnnuaireProprietaire, {
      orgId: "o", listeIllisible: false, personnes: [
        fiche("Alice", "Locataire"),
        fiche("Chloé", "Locataire · bail en préparation"),
        fiche("Paul", "Garant · bail en préparation"),
        fiche("Lucas"),
        { ...fiche("Claire", "Locataire"), bailEnPreparation: true, location: { lot: "Appartement 2", bien: "Lilas", loyer: { texte: "Attendu", ton: "urgent" as const }, attendu: true, fin: "12 janv. 2027", finProche: true } },
        fiche("Jean", "Propriétaire"),
      ],
    }));
    expect(compteurs(html)).toEqual({
      Toutes: 6, Locataires: 2, "Loyer attendu": 1, "Bail qui finit": 1, Autres: 4,
    });
    // Le rôle reste écrit sur chaque ligne sans location.
    expect(html).toContain("Garant · bail en préparation");
    expect(html).toContain("Sans bail en cours");
  });
});

describe("les loyers de l'année dans la fiche en bref", () => {
  const terme = (mois: string, du: number, couvert: number, statut: string) => ({ periode: `2026-${mois}-01`, montant_du: du, montant_couvert: couvert, statut });
  it("un mois sans échéance n'est ni payé ni dû ; un loyer à venir n'est pas un retard", () => {
    const cases = loyersDeLAnnee([terme("02", 860, 400, "partiel"), terme("03", 860, 860, "paye"), terme("10", 860, 0, "non_du"), terme("11", 860, 0, "impaye"), terme("12", 860, 0, "attendu")], 2026);
    expect(cases.map(c => c.etat)).toEqual(["vide", "partiel", "recu", "vide", "vide", "vide", "vide", "vide", "vide", "vide", "attendu", "avenir"]);
    expect(phraseDesLoyers(cases)).toBe("Novembre attendu, 1 mois payé en partie");
    expect(phraseDesLoyers(loyersDeLAnnee([terme("03", 860, 860, "paye")], 2026))).toBeNull();
  });
});
