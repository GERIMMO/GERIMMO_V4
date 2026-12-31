import { versRouteAgence } from "@/lib/racine-espace";

/** Garde le détenteur choisi d'une page à l'autre : « ?detenteur=… » ou « &detenteur=… » selon l'adresse, avant l'ancre. */
export function avecDetenteur(href: string, choisi: { id: string } | null | undefined, cle = "detenteur"): string {
  if (!choisi) return href;
  const [chemin, ancre] = href.split("#");
  return `${chemin}${chemin.includes("?") ? "&" : "?"}${cle}=${choisi.id}${ancre ? `#${ancre}` : ""}`;
}

/** `?detenteur=` tel que l'adresse le porte : une valeur répétée arrive en tableau et ne choisit rien. */
export const detenteurDemande = (v: string | string[] | undefined) => typeof v === "string" && v ? v : undefined;

const ECRANS_FILTRES = new Set(["", "/alertes", "/parc", "/personnes", "/messages", "/documents", "/incidents", "/agenda"]);

/** Le paramètre qui porte le détenteur sur cet écran : « detenteur », « entite » dans Finances, `null` si l'écran ne filtre pas. */
export function cleDetenteur(chemin: string, base: string): "detenteur" | "entite" | null {
  // Le serveur lit l'adresse réécrite, le navigateur celle de la barre : on compare les deux sous la même forme.
  chemin = versRouteAgence(chemin); base = versRouteAgence(base);
  if (!base || (chemin !== base && !chemin.startsWith(`${base}/`))) return null;
  const ecran = chemin.slice(base.length);
  return ecran === "/loyers" ? "entite" : ECRANS_FILTRES.has(ecran) ? "detenteur" : null;
}
