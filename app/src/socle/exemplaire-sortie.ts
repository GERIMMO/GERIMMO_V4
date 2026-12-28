import "server-only";
import type { Pool } from "pg";
import { echapper } from "@/lib/documents/gabarit";
import { photoPrivee } from "@/domaines/01-location/visite";
import { lireSortie, type VueSortie } from "./sortie-logement";

// La copie est relue pour le compte connecté à chaque téléchargement.
export async function exemplaireSortie(pool: Pool, cible: { organisationId: string; bailId: string }) {
  return rendreSortie(await lireSortie(pool, cible));
}

export function rendreSortie(vue: VueSortie) {
  if (!vue.remisLe || vue.parties.some(p => !p.signeLe)) throw new Error("Signatures manquantes.");
  const lignes = [
    '<!doctype html><html lang="fr"><meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:">',
    "<title>État des lieux de sortie</title><h1>État des lieux de sortie</h1>",
  ];
  const ajouter = (texte: string) => lignes.push("<p>" + echapper(texte) + "</p>");
  ajouter(vue.adresse + " · Constat établi ensemble sur place à la restitution le " + vue.etablieLe);
  ajouter("Domicile du bailleur · " + vue.domicile);
  for (const p of vue.parties) {
    ajouter(p.nom + " (" + p.role + ") · Signature du " + p.signeLe);
    if (p.nouvelleAdresse) ajouter("Nouvelle adresse · " + p.nouvelleAdresse);
  }
  ajouter(vue.entree ? "Entrée du " + vue.entree.date + " · " + vue.entree.empreinte : "Sans état des lieux d’entrée");
  for (const ligne of vue.comparaison) {
    lignes.push("<h2>" + echapper(ligne.rubrique) + "</h2>");
    for (const cote of ["entree", "sortie"] as const) {
      const repere = ligne[cote];
      ajouter((cote === "entree" ? "Entrée" : "Sortie") + " · " + (repere?.detail ?? "Non renseigné"));
      if (!repere) continue;
      if (!photoPrivee(repere.photo)) throw new Error("Photo du constat invalide.");
      if (repere.photo) lignes.push('<img src="' + echapper(repere.photo) + '" alt="Photo du constat" width="300">');
    }
    ajouter(ligne.evolution);
  }
  ajouter("Empreinte du constat · " + vue.empreinte);
  ajouter("Exemplaire remis le " + vue.remisLe);
  return lignes.join("\n") + "</html>";
}
