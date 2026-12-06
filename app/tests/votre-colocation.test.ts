/**
 * Audit des écrans du 05/12/2026, L-01 : en bail unique de colocation, la locataire lisait « Il reste 600,00 € à
 * régler » sans savoir avec qui elle partage le bail, ni la part de chacun, ni que ce reste est celui de tout le
 * logement. Le bloc « Votre colocation » le dit, à l'accueil et dans « Mes paiements ».
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const banc = vi.hoisted(() => ({
  donnees: {} as Record<string, unknown>,
  erreurs: {} as Record<string, unknown>,
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspaceLocataire: async () => ({
    supabase: {
      rpc: (nom: string) => {
        const resultat = { data: banc.donnees[nom] ?? [], error: banc.erreurs[nom] ?? null, count: Array.isArray(banc.donnees[nom]) ? banc.donnees[nom].length : 0 };
        const q = { order: () => q, range: () => Promise.resolve(resultat), then: (resolve: (r: typeof resultat) => unknown) => Promise.resolve(resultat).then(resolve) };
        return q;
      },
      // Les lectures de tables (« Mes paiements » : coordonnées de virement, décomptes) : rien d'enregistré.
      from: () => {
        const resultat = { data: null, error: null };
        const q: Record<string, unknown> = { maybeSingle: () => Promise.resolve(resultat), then: (resolve: (r: typeof resultat) => unknown) => Promise.resolve(resultat).then(resolve) };
        for (const op of ["select", "eq", "in", "is", "order", "limit", "range"]) q[op] = () => q;
        return q;
      },
    },
    organisation: { name: "TEST Gestion" },
    personne: { prenom: "Nora" },
    adhesionActive: true,
  }),
}));
vi.mock("@/lib/quittance-conforme", () => ({ disponibilitesQuittances: async () => ({}) }));
vi.mock("@/components/suivi-echeanciers-charges", () => ({ SuiviEcheanciersCharges: () => null }));

import PageAccueilLocataire from "@/app/locataire/[orgId]/page";
import PagePaiementsLocataire from "@/app/locataire/[orgId]/loyers/page";
import { colocationDuBail, VotreColocation, type MembreColocation } from "@/app/locataire/[orgId]/votre-colocation";

const ORG = "org-test";
const jour = "2026-12-05";
const membre = (patch: Partial<MembreColocation>): MembreColocation => ({
  bail_id: "b1", person_id: patch.nom ?? "p", nom: "Nora Haddad", moi: false, principal: false, quote_part: null, date_depart: null, ...patch,
});
const maison = [
  membre({ nom: "Nora Haddad", moi: true, principal: true }),
  membre({ nom: "Inès Garcia" }),
  membre({ nom: "Paul Moreau" }),
];
const rendre = (props: Partial<Parameters<typeof VotreColocation>[0]>) => renderToStaticMarkup(createElement(VotreColocation, {
  colocation: colocationDuBail(maison, "b1", jour), erreur: false, aujourdHui: jour, qui: "propriétaire", ...props,
}));

describe("le bloc « Votre colocation »", () => {
  it("dit avec qui le bail est partagé, que le montant est commun, et la solidarité sous condition", () => {
    const html = rendre({});
    expect(html).toContain("Votre colocation");
    expect(html).toContain("Vous êtes 3 colocataires sur un seul bail.");
    expect(html).toContain("Nora Haddad");
    expect(html).toContain("(vous)");
    expect(html).toContain("Locataire principal (référent)");
    expect(html).toContain("Inès Garcia");
    expect(html).toContain("Paul Moreau");
    expect(html).toContain("le montant à régler est commun à la colocation");
    expect(html).toContain("Si votre bail contient une clause de solidarité, chacun de vous peut être appelé à régler la totalité.");
    // Sans part enregistrée, aucune part n'est inventée.
    expect(html).not.toContain("Part :");
    expect(html).not.toContain("Les parts");
  });

  it("donne la part de chacun quand elle est connue, et le départ d'un colocataire", () => {
    const html = rendre({ colocation: colocationDuBail([
      membre({ nom: "Nora Haddad", moi: true, principal: true }),
      membre({ nom: "Inès Garcia", quote_part: "33.33" }),
      membre({ nom: "Paul Moreau", quote_part: 40, date_depart: "2026-11-30" }),
      membre({ nom: "Léa Roy", date_depart: "2027-01-31" }),
    ], "b1", jour) });
    expect(html).toMatch(/Part : 33,33\s%/);
    expect(html).toMatch(/Part : 40\s%/);
    expect(html).toContain("Les parts, indiquées par votre propriétaire, servent à la répartition entre vous.");
    expect(html).toContain("parti le 30/11/2026");
    expect(html).toContain("départ prévu le 31/01/2027");
    expect(html).toContain("Vous êtes 3 colocataires");
  });

  it("hors colocation, rien ; en panne de lecture sur un bail de colocation, il le dit", () => {
    expect(colocationDuBail([membre({ moi: true, principal: true })], "b1", jour)).toBeNull();
    expect(colocationDuBail(maison, "autre-bail", jour)).toBeNull();
    expect(colocationDuBail(maison, undefined, jour)).toBeNull();
    expect(rendre({ colocation: null })).toBe("");
    const panne = rendre({ colocation: null, erreur: true });
    expect(panne).toContain("Votre colocation");
    expect(panne).toContain("Impossible d&#x27;afficher la liste de vos colocataires");
  });
});

describe("l'accueil de la colocataire", () => {
  const bail = {
    bail_id: "b1", type: "colocation", etat: "actif", loyer_hc: 1650, charges: 150, date_debut: "2024-09-01",
    date_fin: null, lot_nom: "Maison entière", document_signe: null, charges_mode: "provision", jour_echeance: 5,
    surface_m2: 110, pieces: 5, etage: null, meuble: false, adresse: "1 rue A, 75012 Paris", ville: "Paris", zone_tendue: false,
  };
  const echeancier = [{ bail_id: "b1", periode: "2026-12-01", date_echeance: "2026-12-05", montant_du: 1800, montant_couvert: 1200, statut: "partiel", quittance_id: null }];
  const accueil = async () => renderToStaticMarkup(await PageAccueilLocataire({ params: Promise.resolve({ orgId: ORG }) } as never));
  beforeEach(() => { banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: echeancier }; banc.erreurs = {}; });

  it("le reste à régler est dit commun, et le bloc liste les colocataires", async () => {
    banc.donnees.ma_colocation_locataire = maison;
    const html = await accueil();
    expect(html).toContain("à régler pour toute la colocation, par virement");
    expect(html).toContain("Montant commun à toute la colocation");
    expect(html).toContain("Votre colocation");
    expect(html).toContain("Paul Moreau");
  });

  it("bail d'une seule personne : ni bloc, ni mention", async () => {
    banc.donnees.mon_bail_locataire = [{ ...bail, type: "nu" }];
    const html = await accueil();
    expect(html).not.toContain("Votre colocation");
    expect(html).not.toContain("pour toute la colocation");
    expect(html).not.toContain("Montant commun");
  });

  // Contre-vérification de Codex (05/12) : la colocataire a aussi un bail à son seul nom, avec 730 € dus ; le bail de
  // colocation est soldé. La dette du bail personnel n'est pas celle des colocataires.
  const bailPersonnel = { ...bail, bail_id: "b2", type: "nu", lot_nom: "Studio", loyer_hc: 680, charges: 50 };
  const soldeEtDettePersonnelle = [
    { ...echeancier[0], montant_couvert: 1800, statut: "paye" },
    { bail_id: "b2", periode: "2026-11-01", date_echeance: "2026-11-05", montant_du: 730, montant_couvert: 0, statut: "impaye", quittance_id: null },
  ];
  const paiements = async () => renderToStaticMarkup(await PagePaiementsLocataire({ params: Promise.resolve({ orgId: ORG }) } as never));

  it("une dette sur un bail personnel n'est jamais dite commune ; le bloc suit le bail de colocation", async () => {
    for (const baux of [[bail, bailPersonnel], [bailPersonnel, bail]]) {
      banc.donnees = { mon_bail_locataire: baux, mon_echeancier_locataire: soldeEtDettePersonnelle, ma_colocation_locataire: maison };
      for (const html of [await accueil(), await paiements()]) {
        expect(html).toMatch(/730,00\s€/);
        expect(html).not.toContain("pour toute la colocation");
        expect(html).not.toContain("Montant commun");
        expect(html).toContain("Votre colocation");
        expect(html).toContain("Paul Moreau");
      }
    }
  });

  it("le bail de colocation n'est pas le premier lu : son reste à régler reste dit commun", async () => {
    banc.donnees = { mon_bail_locataire: [bailPersonnel, bail], mon_echeancier_locataire: echeancier, ma_colocation_locataire: maison };
    const html = await accueil();
    expect(html).toContain("à régler pour toute la colocation, par virement");
    expect(html).toContain("Montant commun à toute la colocation");
  });

  it("lecture en échec sur un bail de colocation : le bloc le dit au lieu de disparaître", async () => {
    banc.erreurs.ma_colocation_locataire = { message: "panne" };
    const html = await accueil();
    expect(html).toContain("Impossible d&#x27;afficher la liste de vos colocataires");
    expect(html).not.toContain("pour toute la colocation");
  });
});
