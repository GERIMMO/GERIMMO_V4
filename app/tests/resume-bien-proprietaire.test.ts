/**
 * LA LISTE DES BIENS DIT À QUI EST LE BIEN ET CE QUI POSE PROBLÈME — audit des écrans du 05/12/2026, P-08 et P-09 (n° 8
 * des points à décider, accord du dirigeant le 05/12 : « Ok pour le plan »).
 *
 * « Biens & locations » ne donnait que le nom, l'adresse et « 4 lots » ; la fiche de l'immeuble ne nommait pas la SCI,
 * affichait « Loué » sans signe de deux mois impayés, et « aucun lot ne peut passer en disponible » au-dessus d'un lot
 * « Disponible ».
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VueParcProprietaire } from "@/app/agence/[orgId]/parc/vue-parc-proprietaire";
import { detenteursDesLots, impayesParBien, listerDetenteurs, texteDetenteurs, texteOccupation } from "@/lib/resume-bien-proprietaire";

describe("le détenteur du bien", () => {
  const detentions = [
    { lot_id: "t3", person: { nom: "SCI Les Tilleuls", prenom: null } },
    { lot_id: "t2", person: [{ nom: "SCI Les Tilleuls", prenom: null }] },
    { lot_id: "maison", person: { nom: "Benali", prenom: "Karim" } },
    { lot_id: "orphelin", person: null },
  ];
  it("un seul nom pour tous les lots d'une SCI", () => {
    expect(detenteursDesLots(["t3", "t2"], detentions)).toEqual(["SCI Les Tilleuls"]);
    expect(texteDetenteurs(["SCI Les Tilleuls"])).toBe("Détenu par SCI Les Tilleuls");
  });
  it("plusieurs détenteurs se nomment tous", () => {
    expect(texteDetenteurs(detenteursDesLots(["t3", "maison"], detentions))).toBe("Détenu par SCI Les Tilleuls et Karim Benali");
    expect(texteDetenteurs(["A", "B", "C"])).toBe("Détenu par A, B et C");
  });
  it("chaque détenteur garde ses lots, pour filtrer le patrimoine ; un nom illisible ne crée pas de filtre", () => {
    const liste = listerDetenteurs(["a", "b", "c"], [
      { lot_id: "a", person_id: "sci", person: { nom: "SCI Les Tilleuls", prenom: null } }, { lot_id: "b", person_id: "sci", person: { nom: "SCI Les Tilleuls", prenom: null } },
      { lot_id: "b", person_id: "karim", person: { nom: "Benali", prenom: "Karim" } }, { lot_id: "c", person_id: "vide", person: null }, { lot_id: "ailleurs", person_id: "autre", person: { nom: "Autre", prenom: null } },
    ]);
    expect(liste.map(d => [d.id, d.nom, [...d.lots]])).toEqual([["karim", "Karim Benali", ["b"]], ["sci", "SCI Les Tilleuls", ["a", "b"]]]);
  });
  it("sans détenteur connu, rien n'est affirmé", () => {
    expect(detenteursDesLots(["orphelin"], detentions)).toEqual([]);
    expect(texteDetenteurs([])).toBeNull();
  });
});

describe("l'occupation du bien", () => {
  it("un bien d'un seul lot dit « Loué » ou « Non loué » ; un préavis reste loué", () => {
    expect(texteOccupation(["loue"])).toBe("Loué");
    expect(texteOccupation(["preavis"])).toBe("Loué");
    expect(texteOccupation(["disponible"])).toBe("Non loué");
  });
  it("un immeuble dit combien de lots sont loués", () => {
    expect(texteOccupation(["loue", "loue", "preavis", "disponible"])).toBe("3/4 loués");
    expect(texteOccupation(["loue", "brouillon"])).toBe("1/2 loué");
  });
});

describe("l'impayé échu de chaque bien", () => {
  it("additionne les retards des baux du bien, au centime, et ignore le reste", () => {
    const parBien = impayesParBien(
      [{ bail_id: "roux", reste: 168000 }, { bail_id: "autre", reste: 5000 }, { bail_id: "inconnu", reste: 900 }, { bail_id: "nul", reste: 0 }],
      new Map([["roux", "t3"], ["autre", "t2"], ["nul", "maison"]]),
      new Map([["t3", "tilleuls"], ["t2", "tilleuls"], ["maison", "lilas"]])
    );
    expect(parBien.get("tilleuls")).toBe(173000);
    expect(parBien.has("lilas")).toBe(false);
  });
});

describe("les écrans s'en servent", () => {
  const vue = readFileSync("src/app/agence/[orgId]/parc/vue-parc-proprietaire.tsx", "utf8");
  const page = readFileSync("src/app/agence/[orgId]/parc/page.tsx", "utf8");
  const fiche = readFileSync("src/app/agence/[orgId]/parc/[bienId]/fiche-bien.tsx", "utf8");

  it("la carte d'un bien montre détenteur, occupation, préavis et impayé en mots, comptés sur tous les lots", () => {
    const bien = (nom: string, etats: string[], impaye: number | null, loyers: number | null = 700) => ({ id: nom, nom, ville: "Lyon", adresse: "", loyers, impaye,
      detenteurs: ["SCI Les Tilleuls"], lots: etats.map((etat, i) => ({ nom: `Lot ${i}`, etat, locataires: [] })) });
    const rendu = (b: ReturnType<typeof bien>) => renderToStaticMarkup(createElement(VueParcProprietaire, { base: "/espace/x", moisNomme: "de décembre", immeuble: null, biens: [b] })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(rendu(bien("Tilleuls", ["loue", "loue", "preavis", "disponible"], 173000))).toMatch(/Tilleuls Lyon, SCI Les Tilleuls 3 \/ 4 3 lots loués sur 4 700 € par mois Impayé 1 730 €/);
    expect(rendu(bien("Maison", ["preavis"], 0))).toContain("Préavis en cours");
    expect(rendu(bien("Lilas", ["loue", "preavis"], 0))).toContain("Préavis, 1 lot");
    // Une lecture en échec n'affirme ni impayé ni loyer.
    expect(rendu(bien("Quai", ["loue"], null, null))).toMatch(/Loyers non lus(?!.*Impayé)/);
  });

  it("la page lit le nom du détenteur et l'impayé par la règle de « Loyers & charges », et dit un échec", () => {
    expect(page).toContain("person:persons!detentions_person_id_fkey(nom, prenom)");
    expect(page).toContain("await chargerRetardsARelancer(supabase, orgId, lignesMois, aujourdhuiParis())");
    expect(page).toContain('noter("les impayés des biens", estProprietaire && (!lignesMois || retardsParc?.erreur));');
  });

  it("la fiche de l'immeuble nomme le détenteur, marque l'impayé du lot et ne contredit plus un lot disponible", () => {
    expect(fiche).toContain("{detenteurs && <p className=\"mt-1 text-sm font-medium\" data-detenteur>{detenteurs}</p>}");
    expect(fiche).toContain("Impayé {eur((impayeParLot.get(lot.id) ?? 0) / 100)}");
    expect(fiche).toContain("un lot en préparation ne peut pas passer en disponible.");
    expect(fiche).not.toContain("aucun lot ne peut passer en disponible");
  });
});
