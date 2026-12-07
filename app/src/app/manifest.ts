import type { MetadataRoute } from "next";
import { MARQUE } from "../lib/marque";

// L'APPLICATION S'INSTALLE SUR LE TÉLÉPHONE (audit « concurrent hostile » du 01/12/2026, « pas d'application »).
//
// Gerimmo s'utilise depuis le navigateur (conditions générales, article 4.8 : « il ne nécessite aucune installation »).
// Ce manifeste permet en plus de l'ajouter à l'écran d'accueil d'un téléphone ou d'un ordinateur et de l'ouvrir comme
// une application, sans passer par une boutique. Il ne change rien au fonctionnement : mêmes pages, même connexion.
// `start_url` mène à « Mes espaces », qui renvoie à la connexion si personne n'est connecté.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${MARQUE.nom} — gestion locative`,
    short_name: `${MARQUE.nom}`,
    description: "Vos biens, baux, loyers, documents et interventions réunis.",
    lang: "fr",
    start_url: "/espaces",
    scope: "/",
    display: "standalone",
    background_color: "#f2f5fb",
    theme_color: "#0f2352",
    icons: [
      { src: "/logo/gerimmo-icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/logo/gerimmo-profile-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
