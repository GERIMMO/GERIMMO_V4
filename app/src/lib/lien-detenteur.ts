/** Garde le détenteur choisi d'une page à l'autre : « ?detenteur=… » ou « &detenteur=… » selon l'adresse, avant l'ancre. */
export function avecDetenteur(href: string, choisi: { id: string } | null | undefined, cle = "detenteur"): string {
  if (!choisi) return href;
  const [chemin, ancre] = href.split("#");
  return `${chemin}${chemin.includes("?") ? "&" : "?"}${cle}=${choisi.id}${ancre ? `#${ancre}` : ""}`;
}

/** `?detenteur=` tel que l'adresse le porte : une valeur répétée arrive en tableau et ne choisit rien. */
export const detenteurDemande = (v: string | string[] | undefined) => typeof v === "string" && v ? v : undefined;
