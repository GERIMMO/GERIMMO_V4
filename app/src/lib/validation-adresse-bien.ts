import "server-only";

import { lireSuggestionsAdresse, urlRechercheAdresse } from "@/lib/geocodage-adresses";
import { verifierCodePostalBien } from "@/lib/validation-fiches";

type AdresseBien = { address_line1: string; postal_code: string; city: string };
export type ChampErreurAdresseBien = keyof AdresseBien;
type ErreurAdresseBien = { champErreur: ChampErreurAdresseBien; erreur: string };

const TYPES_ADRESSE = new Set(["housenumber", "street", "locality"]);

function libelleNormalise(libelle: string): string {
  return libelle.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae")
    .normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export function erreurSaisieAdresseBien(adresse: AdresseBien): ErreurAdresseBien | null {
  if (!adresse.address_line1) return { champErreur: "address_line1", erreur: "L’adresse du bien est obligatoire." };
  if (!adresse.postal_code) return { champErreur: "postal_code", erreur: "Le code postal du bien est obligatoire." };
  const erreurCodePostal = verifierCodePostalBien(adresse.postal_code);
  if (erreurCodePostal) return { champErreur: "postal_code", erreur: erreurCodePostal };
  if (!adresse.city) return { champErreur: "city", erreur: "La ville du bien est obligatoire." };
  return null;
}

export async function verifierAdresseBien(adresse: AdresseBien): Promise<ErreurAdresseBien | null> {
  const voie = libelleNormalise(adresse.address_line1);
  const ville = libelleNormalise(adresse.city);
  const saisie = `${adresse.address_line1} ${adresse.city}`;
  const signal = AbortSignal.timeout(3_500);

  async function chercher(codePostal?: string) {
    const reponse = await fetch(urlRechercheAdresse(saisie, { autocomplete: false, codePostal }), { cache: "no-store", signal });
    if (!reponse.ok) throw new Error("Recherche IGN indisponible");
    const resultat: unknown = await reponse.json();
    if (!Array.isArray((resultat as { features?: unknown })?.features)) throw new Error("Réponse IGN illisible");
    return lireSuggestionsAdresse(resultat).filter((suggestion) =>
      suggestion.type && TYPES_ADRESSE.has(suggestion.type) && libelleNormalise(suggestion.name) === voie);
  }

  try {
    const auCodePostal = await chercher(adresse.postal_code);
    if (auCodePostal.some((s) => s.postcode === adresse.postal_code && libelleNormalise(s.city) === ville)) return null;
    if (auCodePostal.some((s) => s.postcode === adresse.postal_code && s.city)) {
      return { champErreur: "city", erreur: "La ville ne correspond pas à cette voie et à ce code postal." };
    }

    // Sans le filtre, l’IGN peut fournir le bon code postal et permettre de signaler la cause du refus.
    const sansFiltre = await chercher();
    if (sansFiltre.some((s) => s.postcode && s.postcode !== adresse.postal_code && libelleNormalise(s.city) === ville)) {
      return { champErreur: "postal_code", erreur: "Le code postal ne correspond pas à cette adresse." };
    }
    if (sansFiltre.some((s) => s.postcode === adresse.postal_code && s.city && libelleNormalise(s.city) !== ville)) {
      return { champErreur: "city", erreur: "La ville ne correspond pas à cette voie et à ce code postal." };
    }
    return { champErreur: "address_line1", erreur: "Cette adresse n’a pas été trouvée dans la Base Adresse Nationale. Vérifiez la voie ou choisissez une suggestion." };
  } catch {
    return { champErreur: "address_line1", erreur: "La vérification de l’adresse est momentanément indisponible. Réessayez." };
  }
}
