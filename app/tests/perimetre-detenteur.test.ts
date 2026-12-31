/**
 * Le choix d'un détenteur (nom propre, SCI) sur les écrans du propriétaire, maquette validée le 30/12/2026.
 * Données fictives.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FiltreDetenteur } from "@/components/filtre-detenteur";
import { livreDuTitulaire, ventilerParTitulaire } from "@/lib/entites-patrimoine";
import { resumerLivre, type EcritureFinances } from "@/lib/finances";
import { cleDetenteur } from "@/lib/lien-detenteur";
import { alerteDansPerimetre, avecDetenteur, construirePerimetre, detenteurDemande, filtreIncidents, incidentDansPerimetre, lirePerimetreDetenteur, tacheDansPerimetre } from "@/lib/perimetre-detenteur";
import { resumerOperations } from "@/lib/tableau-bord-proprietaire";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [SCI, CLAIRE, LOT_SCI, LOT_CLAIRE, IMMEUBLE, MAISON, BAIL_SCI, BAIL_CLAIRE, LOCATAIRE, GARANT, VOISIN] = Array.from({ length: 11 }, (_, i) => id(i + 1));
// L'immeuble est partagé : un lot à la SCI, un lot à Claire. La maison est à Claire.
const LOT_MAISON = id(12);
const lu = {
  lots: [{ id: LOT_SCI, bien_id: IMMEUBLE }, { id: LOT_CLAIRE, bien_id: IMMEUBLE }, { id: LOT_MAISON, bien_id: MAISON }],
  baux: [{ id: BAIL_SCI, lot_id: LOT_SCI, locataire_principal: LOCATAIRE }, { id: BAIL_CLAIRE, lot_id: LOT_CLAIRE, locataire_principal: VOISIN }],
  liens: [{ bail_id: BAIL_SCI, person_id: GARANT }, { bail_id: BAIL_CLAIRE, person_id: VOISIN }],
  incidents: [{ id: id(20), lot_id: LOT_SCI, bien_id: IMMEUBLE }, { id: id(21), lot_id: LOT_CLAIRE, bien_id: IMMEUBLE }, { id: id(22), lot_id: null, bien_id: IMMEUBLE }, { id: id(23), lot_id: null, bien_id: MAISON }],
};
const sci = construirePerimetre({ id: SCI, nom: "SCI TEST", lots: new Set([LOT_SCI]) }, lu);

describe("ce qui revient à un détenteur", () => {
  it("réunit ses lots, leurs immeubles, leurs baux, les personnes de ces baux et lui-même", () => {
    expect([...sci.biens]).toEqual([IMMEUBLE]);
    expect([...sci.baux]).toEqual([BAIL_SCI]);
    expect([...sci.personnes].sort()).toEqual([SCI, LOCATAIRE, GARANT].sort());
  });
  it("garde l'incident des parties communes de son immeuble, jamais celui du lot voisin", () => {
    expect([...sci.incidents]).toEqual([id(20), id(22)]);
    expect(incidentDansPerimetre({ lot_id: LOT_CLAIRE, bien_id: IMMEUBLE }, sci)).toBe(false);
    expect(incidentDansPerimetre({ lot_id: null, bien_id: IMMEUBLE }, sci)).toBe(true);
    expect(incidentDansPerimetre({ lot_id: null, bien_id: MAISON }, sci)).toBe(false);
    expect(filtreIncidents(sci)).toBe(`lot_id.in.(${LOT_SCI}),and(lot_id.is.null,bien_id.in.(${IMMEUBLE}))`);
  });
  it("range une alerte par son lien le plus précis, et ne cache jamais celle qui n'en a pas", () => {
    expect(alerteDansPerimetre({ lot_id: LOT_CLAIRE, bien_id: IMMEUBLE }, sci)).toBe(false);
    expect(alerteDansPerimetre({ bail_id: BAIL_SCI }, sci)).toBe(true);
    expect(alerteDansPerimetre({ bien_id: MAISON }, sci)).toBe(false);
    expect(alerteDansPerimetre({ rattachement_rappel: { type: "lot", id: LOT_CLAIRE } }, sci)).toBe(false);
    expect(alerteDansPerimetre({ rattachement_rappel: { type: "bien", id: IMMEUBLE } }, sci)).toBe(true);
    expect(alerteDansPerimetre({}, sci)).toBe(true);
    expect(alerteDansPerimetre(null, sci)).toBe(true);
    expect(alerteDansPerimetre({ lot_id: LOT_CLAIRE }, null)).toBe(true);
  });
  it("range une tâche par la fiche qu'elle ouvre", () => {
    const base = `/espace/${id(99)}`;
    expect(tacheDansPerimetre({ href: `${base}/parc/${IMMEUBLE}/lots/${LOT_CLAIRE}` }, sci)).toBe(false);
    expect(tacheDansPerimetre({ href: `${base}/parc/${IMMEUBLE}#consommations` }, sci)).toBe(true);
    expect(tacheDansPerimetre({ href: `${base}/baux/${BAIL_CLAIRE}` }, sci)).toBe(false);
    expect(tacheDansPerimetre({ href: `${base}/profil` }, sci)).toBe(true);
  });
});

describe("le choix dans l'adresse", () => {
  it("suit d'une page à l'autre, avant l'ancre et sans casser les autres paramètres", () => {
    expect(avecDetenteur("/parc", null)).toBe("/parc");
    expect(avecDetenteur("/parc", { id: SCI })).toBe(`/parc?detenteur=${SCI}`);
    expect(avecDetenteur("/loyers?detail=1#total", { id: SCI }, "entite")).toBe(`/loyers?detail=1&entite=${SCI}#total`);
    expect(detenteurDemande([SCI, CLAIRE])).toBeUndefined();
  });
});

it("le menu garde le choix sur les seuls écrans qui filtrent, jamais sur un lien précis", () => {
  const espace = `/espace/${id(99)}`;
  expect(cleDetenteur(espace, espace)).toBe("detenteur");
  expect(cleDetenteur(`${espace}/loyers`, espace)).toBe("entite");
  expect(cleDetenteur(`/agence/${id(99)}/agenda`, espace)).toBe("detenteur");
  for (const precis of ["/faq", `/personnes/${id(1)}`, `/incidents?sel=${id(20)}`, "/alertes?traiter=x"]) expect(cleDetenteur(espace + precis, espace)).toBeNull();
  expect(cleDetenteur("/compte", espace)).toBeNull();
  expect(cleDetenteur("/parc", "")).toBeNull();
});

/** Une base factice : chaque table rend ses lignes, ou une erreur. */
function base(tables: Record<string, unknown[] | "panne">) {
  return { from: (table: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "is", "order", "range"]) q[m] = () => q;
    q.then = (r: (v: unknown) => unknown) => {
      const lignes = tables[table] ?? [];
      return Promise.resolve(lignes === "panne" ? { data: null, error: { message: "panne" }, count: null } : { data: lignes, error: null, count: lignes.length }).then(r);
    };
    return q;
  } } as never;
}
const detentions = [
  { id: id(40), lot_id: LOT_SCI, person_id: SCI, person: { nom: "SCI TEST", prenom: null } },
  { id: id(41), lot_id: LOT_CLAIRE, person_id: CLAIRE, person: { nom: "TEST", prenom: "Claire" } },
];
const tables = { detentions, lots: lu.lots.map(l => ({ ...l, etat: "disponible" })), baux: lu.baux, bail_personnes: lu.liens.map((l, i) => ({ id: id(60 + i), ...l })), incidents: lu.incidents };

describe("la lecture du périmètre", () => {
  it("rend le détenteur demandé avec ses seuls baux", async () => {
    const p = await lirePerimetreDetenteur(base(tables), id(99), SCI);
    expect(p.detenteurs.map(d => d.id).sort()).toEqual([SCI, CLAIRE].sort());
    expect([...p.choisi!.baux]).toEqual([BAIL_SCI]);
    expect(p.illisible).toBe(false);
  });
  it("ignore un identifiant inconnu ou malformé : tout le patrimoine reste affiché", async () => {
    expect((await lirePerimetreDetenteur(base(tables), id(99), id(98))).choisi).toBeNull();
    expect((await lirePerimetreDetenteur(base(tables), id(99), "a,b)")).choisi).toBeNull();
  });
  it("dit que le choix est indisponible quand une lecture échoue, sans filtrer à moitié", async () => {
    const p = await lirePerimetreDetenteur(base({ ...tables, baux: "panne" }), id(99), SCI);
    expect(p.choisi).toBeNull();
    expect(p.illisible).toBe(true);
    expect(renderToStaticMarkup(createElement(FiltreDetenteur, { perimetre: p, lien: () => "/" }))).toContain("Tout le patrimoine est affiché");
  });
  it("tait les pastilles avec un seul détenteur", () => {
    expect(renderToStaticMarkup(createElement(FiltreDetenteur, { perimetre: { detenteurs: [{ id: SCI, nom: "SCI TEST" }], choisi: null, illisible: false }, lien: () => "/" }))).toBe("");
  });
});

describe("les montants d'un détenteur", () => {
  const ecriture = (n: number, patch: Partial<EcritureFinances>): EcritureFinances => ({ id: id(70 + n), categorie: "loyer", sens: "recette", montant: 100, date_imputation: "2026-12-05",
    libelle: null, lot_id: LOT_SCI, bien_id: IMMEUBLE, contre_ecriture_de: null, ...patch });
  const periode = (lot_id: string, titulaire: string) => ({ lot_id, titulaire, date_debut: "2020-01-01", date_fin: null, quote_part: 100 });
  const livre = [ecriture(1, { montant: 700 }), ecriture(2, { montant: 900, lot_id: LOT_CLAIRE }), ecriture(3, { sens: "depense", categorie: "travaux", montant: 60.1 }),
    ecriture(4, { sens: "depense", categorie: "charge_copro", montant: 300, lot_id: null }), ecriture(5, { montant: 500, lot_id: LOT_MAISON, bien_id: MAISON, date_imputation: "2026-03-05" })];
  const periodes = [periode(LOT_SCI, SCI), periode(LOT_CLAIRE, CLAIRE), periode(LOT_MAISON, CLAIRE)];
  const entite = (i: string, lots: string[]) => ({ id: i, nom: i, qualite: null, lots });

  it("reprend l'attribution de Finances : la charge commune d'un immeuble partagé ne va à personne", () => {
    const deLaSci = resumerOperations(livreDuTitulaire(livre, 2026, entite(SCI, [LOT_SCI]), periodes, lu.lots), "2026-12-31");
    const deClaire = resumerOperations(livreDuTitulaire(livre, 2026, entite(CLAIRE, [LOT_CLAIRE, LOT_MAISON]), periodes, lu.lots), "2026-12-31");
    expect([deLaSci.mois.recettes, deLaSci.mois.depenses]).toEqual([700, 60.1]);
    expect([deClaire.annee.recettes, deClaire.annee.depenses]).toEqual([1400, 0]);
    const groupes = ventilerParTitulaire(resumerLivre(livre, 2026, null).lignes, periodes, lu.lots);
    expect(groupes.get(SCI)?.recettes).toBe(70000);
    expect(groupes.get(CLAIRE)?.recettes).toBe(140000);
    expect(groupes.get(null)?.depenses).toBe(30000);
  });
});
