/**
 * Mission Thira, phase 3 (06/12/2026) : la taille maximale d'un fichier déposé, réglée par le superviseur
 * (migration 20261207100000, `taille_max_fichier_octets()`).
 *
 * 10 Mo par défaut, de 4 à 10 Mo. 10 Mo est la limite technique actuelle : les espaces de stockage et la table des
 * documents refusent au-delà, et la relever demanderait de modifier leurs contraintes (non additif). 4 Mo est la limite
 * des formulaires classiques (transport limité à 4,5 Mo) : en dessous, il faudrait revoir chaque formulaire.
 * Le message dit le poids du fichier, la limite et quoi faire.
 */
import { nombreAffiche } from "@/lib/nombre-affiche";

export const TAILLE_FICHIER_DEFAUT_MO = 10;
export const TAILLE_FICHIER_MIN_MO = 4;
export const TAILLE_FICHIER_MAX_MO = 10;
const MO = 1024 * 1024;

export function formaterMo(octets: number): string {
  // Arrondi au dixième SUPÉRIEUR : un fichier à peine trop lourd ne s'affiche jamais au poids de la limite.
  const texte = nombreAffiche(Math.ceil((octets / MO) * 10) / 10, { maximumFractionDigits: 1 });
  return `${texte} Mo`;
}

/** Limite effective en octets : le réglage, borné à la plage permise ; réglage illisible = valeur par défaut. */
export function limiteFichierOctets(reglage: unknown): number {
  const valeur = typeof reglage === "number" && Number.isSafeInteger(reglage) ? reglage : TAILLE_FICHIER_DEFAUT_MO * MO;
  return Math.min(TAILLE_FICHIER_MAX_MO * MO, Math.max(TAILLE_FICHIER_MIN_MO * MO, valeur));
}

export function messageFichierTropGros(nom: string | null, taille: number, limite: number): string {
  const quoi = nom ? `Le fichier « ${nom} »` : "Ce fichier";
  return `${quoi} pèse ${formaterMo(taille)} : la taille maximale est de ${formaterMo(limite)} par fichier. ` +
    "Réduisez-le avant de l’envoyer (photo prise en qualité moyenne, scan en noir et blanc ou PDF compressé), " +
    "ou découpez-le en plusieurs fichiers.";
}
