import "server-only";
import type { Pool } from "pg";
import { echapper } from "@/lib/documents/gabarit";
import { ETATS_ELEMENT } from "@/lib/etats-elements-edl";
import { photoPrivee } from "@/domaines/01-location/visite";
import { lireEntree, type VueEntree } from "./entree-logement";

// Exemplaire autonome imprimable sur le banc. Les preuves restent privées.
// Aucun script, chargement externe ou complément postérieur dans l'original.
export async function exemplaireEntree(pool: Pool, cible: { organisationId: string; bailId: string }) {
  return rendreExemplaire(await lireEntree(pool, cible));
}

export function rendreExemplaire(vue: VueEntree) {
  if (!vue.remisLe || vue.parties.some(p => !p.signeLe)) throw new Error("Signatures manquantes.");
  const lignes = [
    '<!doctype html><html lang="fr"><meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:">',
    "<title>État des lieux d’entrée</title><h1>État des lieux d’entrée</h1>",
  ];
  const ajouter = (texte: string) => lignes.push("<p>" + echapper(texte) + "</p>");
  ajouter(vue.adresse + " · Constat établi ensemble sur place à la remise des clés le " + vue.etablieLe);
  ajouter("Domicile du bailleur · " + vue.domicile);
  for (const p of vue.parties) ajouter(p.nom + " (" + p.role + ") · Signature du " + p.signeLe);
  for (const piece of vue.grille.pieces) {
    lignes.push("<h2>" + echapper(piece.nom) + "</h2>");
    for (const e of piece.elements) {
      ajouter(e.element + " · " + ETATS_ELEMENT[e.etat] + " · " + e.observation);
      // Même contrôle au dépôt et au rendu. Seul un JPEG privé encodé
      // en base64 canonique peut entrer dans l'attribut de l'image.
      if (!photoPrivee(e.photo)) throw new Error("Photo du constat invalide.");
      if (e.photo) lignes.push('<img src="' + echapper(e.photo) + '" alt="Photo du constat" width="300">');
    }
  }
  for (const c of vue.grille.compteurs) ajouter(c.designation + " · " + c.index);
  for (const c of vue.grille.cles) ajouter(c.designation + " · " + c.quantite + " clé(s)");
  ajouter("Empreinte du constat · " + vue.empreinte);
  ajouter("Exemplaire remis le " + vue.remisLe);
  return lignes.join("\n") + "</html>";
}
