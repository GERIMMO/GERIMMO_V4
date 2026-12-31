import "server-only";
import { z } from "zod";
import { estCleSiretValide } from "./inscription";

type EtatRegistre = "actif" | "ferme" | "introuvable" | "cle_invalide" | "indisponible";

const etablissement = z.object({
  siret: z.string(),
  etat_administratif: z.string().nullish(),
});
const reponseRegistre = z.object({
  results: z.array(z.object({
    siren: z.string(),
    etat_administratif: z.string().nullish(),
    siege: etablissement.nullish(),
    matching_etablissements: z.array(etablissement).default([]),
  })),
});

export async function verifierSiretDansLeRegistre(siret: string): Promise<EtatRegistre> {
  if (!estCleSiretValide(siret)) return "cle_invalide";

  // Recherche directe à 14 chiffres documentée par l’Annuaire des Entreprises.
  // N’envoyer que l’identifiant public et vérifier le SIRET exact, même hors siège.
  const url = new URL("https://recherche-entreprises.api.gouv.fr/search");
  url.searchParams.set("q", siret);
  try {
    const reponse = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000) });
    if (!reponse.ok) return "indisponible";
    const resultat = reponseRegistre.safeParse(await reponse.json());
    if (!resultat.success) return "indisponible";

    for (const entreprise of resultat.data.results) {
      if (entreprise.siren !== siret.slice(0, 9)) continue;
      const fiche = entreprise.matching_etablissements.find(e => e.siret === siret)
        ?? (entreprise.siege?.siret === siret ? entreprise.siege : undefined);
      if (!fiche) continue;
      if (fiche.etat_administratif === "F" || entreprise.etat_administratif === "C") return "ferme";
      if (fiche.etat_administratif === "A" && entreprise.etat_administratif === "A") return "actif";
      return "indisponible";
    }
    return "introuvable";
  } catch {
    return "indisponible";
  }
}
