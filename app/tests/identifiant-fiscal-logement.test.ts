import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EtatParc } from "@/app/actions/parc";
import { baseSimulee, lecturesSansFiltreOrganisation, type BaseSimulee } from "./fixtures/base-simulee";

const banc = vi.hoisted(() => ({ base: null as BaseSimulee | null, etat: {} as EtatParc }));
vi.mock("@/lib/ged-acces", () => ({
  verifierGerant: async () => ({ supabase: banc.base!.client, user: { id: "gestionnaire" } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("react", async importer => {
  const react = await importer<typeof import("react")>();
  const { hooks } = await import("./aide/hooks-sans-dom");
  return { ...react, ...hooks, default: { ...react, ...hooks } };
});
vi.mock("@/lib/use-action-formulaire", () => ({
  useActionFormulaire: () => ({ etat: banc.etat, soumettre: vi.fn(), enCours: false }),
}));

import { modifierLot } from "@/app/actions/parc";
import { FormulaireLot, type LotFormulaire } from "@/app/agence/[orgId]/parc/[bienId]/lots/[lotId]/formulaire-lot";
import { lireIdentifiantFiscalLogement } from "@/lib/identifiant-fiscal-logement";
import { monter, texte, trouver } from "./aide/hooks-sans-dom";

const orgId = "organisation";
const bienId = "bâtiment";
const lot: LotFormulaire = {
  id: "logement", nom: "Appartement", type_lot: "logement", identifiant_fiscal: "012345678901",
  surface_m2: 42, surface_carrez: null, pieces: 2, meuble: false, etage: null,
  description: "Néant", tantieme: null, chauffage: "Individuel", eau_chaude: "Ballon", locaux_privatifs: "Néant",
};

function modifier(identifiant: string) {
  const saisie = new FormData();
  for (const [champ, valeur] of Object.entries({
    nom: "Appartement corrigé", identifiant_fiscal: identifiant, description: lot.description!,
    chauffage: lot.chauffage!, eau_chaude: lot.eau_chaude!, locaux_privatifs: lot.locaux_privatifs!,
  })) saisie.set(champ, valeur);
  return modifierLot(orgId, bienId, lot.id, {}, saisie);
}

beforeEach(() => {
  banc.base = baseSimulee({ lots: [{ ...lot, organization_id: orgId, bien_id: bienId }] }, { modifiables: ["lots"] });
  banc.etat = {};
});

describe("identifiant fiscal du logement", () => {
  it.each([
    ["012345678901", "012345678901"],
    ["01\u202f234 567 8901 z", "012345678901Z"],
    ["s12345678901", "S12345678901"],
    ["S12345678901Z", "S12345678901Z"],
    ["2A0040152857", "2A0040152857"],
    ["2b 000 000 0001", "2B0000000001"],
  ])("accepte et normalise %s", (saisie, valeur) => {
    expect(lireIdentifiantFiscalLogement(saisie)).toEqual({ valeur });
  });

  it.each(["", "01234567890", "0123456789013", "012345678901ZZ", "012345678-901Z", "ſ12345678901", "2C0000000001"])(
    "refuse la nouvelle valeur %j avant toute écriture",
    async saisie => {
      expect(await modifier(saisie)).toMatchObject({
        erreur: expect.any(String), champErreur: "identifiant_fiscal", valeurs: { identifiant_fiscal: saisie },
      });
      expect(banc.base!.ecritures).toEqual([]);
    },
  );

  it("enregistre une correction valide avec le zéro initial et la clé", async () => {
    banc.base!.tables.lots[0].identifiant_fiscal = "ancien format";
    expect(await modifier("01 234 567 8901 z")).toEqual({ succes: "Lot mis à jour." });
    expect(banc.base!.tables.lots[0].identifiant_fiscal).toBe("012345678901Z");
  });

  it.each(["0123456789013", "01 234 567 8901 z", "référence héritée d'un dossier"])(
    "garde la référence historique %s quand le gestionnaire modifie le nom",
    async reference => {
      banc.base!.tables.lots[0].identifiant_fiscal = reference;
      expect(await modifier(reference)).toEqual({ succes: "Lot mis à jour." });
      expect(banc.base!.tables.lots[0]).toMatchObject({ identifiant_fiscal: reference, nom: "Appartement corrigé" });
      expect(banc.base!.ecritures[0].valeurs).not.toHaveProperty("identifiant_fiscal");
      expect(lecturesSansFiltreOrganisation(banc.base!, orgId)).toEqual([]);
    },
  );

  it("ne reprend pas l’identifiant historique d’un autre lot", async () => {
    banc.base!.tables.lots.push({ ...lot, id: "autre-logement", organization_id: orgId, identifiant_fiscal: "référence héritée" });
    expect(await modifier("référence héritée")).toMatchObject({ champErreur: "identifiant_fiscal" });
    expect(banc.base!.ecritures).toEqual([]);
  });

  it.each([null, "", "   "])("renomme une cave sans exiger ni effacer son ancien identifiant fiscal (champ soumis : %j)", async champ => {
    const cave = { id: "cave", nom: "Cave", type_lot: "cave", identifiant_fiscal: "ancienne référence", organization_id: orgId, bien_id: bienId };
    banc.base!.tables.lots.push(cave);
    const saisie = new FormData();
    saisie.set("nom", "Cave 2");
    if (champ !== null) saisie.set("identifiant_fiscal", champ);

    expect(await modifierLot(orgId, bienId, cave.id, {}, saisie)).toEqual({ succes: "Lot mis à jour." });
    expect(banc.base!.tables.lots[1]).toMatchObject({ nom: "Cave 2", identifiant_fiscal: "ancienne référence" });
    expect(banc.base!.ecritures[0].valeurs).not.toHaveProperty("identifiant_fiscal");
  });

  it("montre le message sous le champ et le retire au changement de la valeur refusée", async () => {
    const instance = monter(FormulaireLot, { orgId, bienId, lot, verrouille: false });
    instance.stabiliser();
    const champ = () => trouver(instance.rendu, element => element.props.id === "lot-fiscal")[0].props;
    const modifierChamp = (valeur: string) => (champ().onChange as (event: { target: { value: string } }) => void)({ target: { value: valeur } });
    const erreur = () => trouver(instance.rendu, element => element.props.id === "lot-fiscal-erreur")[0];
    const saisie = "0123456789013";
    modifierChamp(saisie);
    await instance.vider();
    banc.etat = await modifier(saisie);
    instance.stabiliser();

    expect(champ()).toMatchObject({ value: saisie, "aria-invalid": true, "aria-describedby": "lot-fiscal-erreur lot-fiscal-aide" });
    expect(erreur()?.props.role).toBe("alert");
    expect(texte(erreur())).toContain("12 caractères");
    expect(trouver(instance.rendu, element => element.props.role === "alert")).toHaveLength(1);
    modifierChamp("012345678901Z");
    await instance.vider();
    expect(erreur()).toBeUndefined();
    expect(champ()["aria-invalid"]).toBe(false);
    instance.demonter();
  });
});
