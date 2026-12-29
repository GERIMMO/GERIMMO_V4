import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { erreurSaisieAdresseBien, verifierAdresseBien } from "@/lib/validation-adresse-bien";

const adresse = { address_line1: "5 rue de Lobau", postal_code: "75004", city: "Paris" };
const paris = { label: "5 Rue de Lobau 75004 Paris", name: "5 Rue de Lobau", city: "Paris",
  postcode: "75004", citycode: "75104", type: "housenumber" };
const reponse = (...adresses: (typeof paris)[]) => Response.json({ features: adresses.map((properties) => ({ properties })) });
const requete = vi.fn<typeof fetch>();

beforeEach(() => {
  requete.mockReset();
  vi.stubGlobal("fetch", requete);
});
afterEach(() => vi.unstubAllGlobals());

describe("contrôle du triplet d’adresse d’un bien", () => {
  it("sépare les champs manquants de la vérification réseau", () => {
    expect(erreurSaisieAdresseBien({ ...adresse, address_line1: "" })?.champErreur).toBe("address_line1");
    expect(erreurSaisieAdresseBien({ ...adresse, postal_code: "7500" })?.champErreur).toBe("postal_code");
    expect(erreurSaisieAdresseBien({ ...adresse, city: "" })?.champErreur).toBe("city");
    expect(erreurSaisieAdresseBien(adresse)).toBeNull();
    expect(requete).not.toHaveBeenCalled();
  });

  it("vérifie la voie, le code postal et la ville même si le code INSEE est celui de l’arrondissement", async () => {
    requete.mockResolvedValueOnce(reponse(paris));
    expect(await verifierAdresseBien(adresse)).toBeNull();
    const [entree, options] = requete.mock.calls[0];
    const url = new URL(String(entree));
    expect(`${url.origin}${url.pathname}`).toBe("https://data.geopf.fr/geocodage/search");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: "5 rue de Lobau Paris", index: "address", limit: "5", autocomplete: "0", postcode: "75004",
    });
    expect(options).toMatchObject({ cache: "no-store", signal: expect.any(AbortSignal) });
  });

  it("refuse le code postal incohérent même si l’IGN retrouve la voie dans la bonne ville", async () => {
    requete.mockResolvedValueOnce(reponse()).mockResolvedValueOnce(reponse(paris));
    expect(await verifierAdresseBien({ ...adresse, postal_code: "69001" })).toMatchObject({ champErreur: "postal_code" });
    expect(new URL(String(requete.mock.calls[1][0])).searchParams.has("postcode")).toBe(false);
  });

  it("refuse la ville incohérente même quand le code postal et la voie sont corrects", async () => {
    requete.mockResolvedValueOnce(reponse(paris));
    expect(await verifierAdresseBien({ ...adresse, city: "Lyon" })).toMatchObject({ champErreur: "city" });
  });

  it.each([[{ ...paris, name: "50 Rue de Lobau" }], [{ ...paris, type: "municipality" }]])(
    "refuse une autre voie ou une commune seule", async (resultat) => {
      requete.mockImplementation(async () => reponse(resultat));
      expect(await verifierAdresseBien(adresse)).toMatchObject({ champErreur: "address_line1", erreur: /n’a pas été trouvée/ });
    },
  );

  it("signale une indisponibilité avec un message distinct", async () => {
    requete.mockRejectedValueOnce(new DOMException("délai dépassé", "TimeoutError"));
    expect(await verifierAdresseBien(adresse)).toMatchObject({ champErreur: "address_line1", erreur: /momentanément indisponible/ });
    expect(requete).toHaveBeenCalledOnce();
    requete.mockResolvedValueOnce(Response.json({}));
    expect(await verifierAdresseBien(adresse)).toMatchObject({ champErreur: "address_line1", erreur: /momentanément indisponible/ });
  });
});
