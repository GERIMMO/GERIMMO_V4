import "server-only";
import { construireBailNu } from "@/lib/documents/modeles/bail-nu";
import { Fusion } from "@/lib/documents/gabarit";
import type { ContexteBail } from "./acces";
import { preparerModele, terminerApercu, type ApercuBail, type DossierModele } from "./modele-bail";

export type { ApercuBail, DossierModele } from "./modele-bail";

export function previsualiserBailNu(contexte: ContexteBail | null, dossier: DossierModele): ApercuBail {
  const projet = preparerModele(contexte, dossier, "nu");
  if ("erreur" in projet) return projet;
  const rendu = construireBailNu(projet.document, { dpeClasse: projet.classe, f: new Fusion() });
  return terminerApercu("Bail nu", projet.manquants, rendu);
}
