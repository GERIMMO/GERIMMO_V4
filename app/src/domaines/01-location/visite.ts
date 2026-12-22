import "server-only";
import { isDeepStrictEqual } from "node:util";
import { autoriseBail, type ContexteBail } from "./acces";
import { ETATS_ELEMENT } from "@/lib/etats-elements-edl";
import { detecterMimeReel, TAILLE_MAX_DEPOT_OCTETS } from "@/lib/file-type";

export type ElementVisite = {
  id: string;
  element: string;
  etat: string;
  observation: string;
  photo: string | null;
};

export type GrilleVisite = {
  pieces: { id: string; nom: string; elements: ElementVisite[] }[];
  compteurs: { id: string; designation: string; index: string }[];
  cles: { id: string; designation: string; quantite: string }[];
};

export type SaisieVisite = {
  visiteId: string;
  revision: string;
  precedente: string | null;
  grille: GrilleVisite;
};

// Dossier privé du banc de 01. Le serveur rattache chaque visite à un bail
// et génère une clé de copie aléatoire propre à cette visite et à son auteur.
// La copie locale chiffrée ne contient jamais cette clé.
export type VisitePrivee = {
  organisationId: string;
  bailId: string;
  visiteId: string;
  auteurId: string;
  type: "entree" | "sortie";
  signee: boolean;
  cleCopie: string;
  equipements: string[];
  saisie: SaisieVisite;
};

function exigerAuteur(contexte: ContexteBail | null, v: VisitePrivee) {
  if (!autoriseBail(contexte, v, "modifierBail") || contexte?.compteId !== v.auteurId
    || v.signee !== false || !v.visiteId || v.visiteId !== v.saisie.visiteId) {
    throw new Error("Visite indisponible.");
  }
}

export function ouvrirVisite(contexte: ContexteBail | null, v: VisitePrivee) {
  exigerAuteur(contexte, v);
  const cle = ["gerimmo", "visite", "v1", v.auteurId, v.organisationId, v.bailId, v.visiteId]
    .map(encodeURIComponent).join(":");
  return { cle, cleCopie: v.cleCopie, type: v.type, equipements: [...v.equipements], saisie: structuredClone(v.saisie) };
}

export type OuvertureVisite = ReturnType<typeof ouvrirVisite>;

function texte(valeur: string, taille: number) {
  return typeof valeur === "string" && valeur.length <= taille;
}

function champs(objet: object, attendus: string[]) {
  if (Object.keys(objet).length !== attendus.length || attendus.some(nom => !Object.hasOwn(objet, nom))) {
    throw new Error("Champs de visite inattendus.");
  }
}

export function photoPrivee(valeur: string | null) {
  if (valeur === null) return true;
  if (!texte(valeur, 2 * TAILLE_MAX_DEPOT_OCTETS) || !valeur.startsWith("data:image/jpeg;base64,")) return false;
  const contenu = valeur.slice("data:image/jpeg;base64,".length);
  const octets = Buffer.from(contenu, "base64");
  return octets.length <= TAILLE_MAX_DEPOT_OCTETS && octets.toString("base64") === contenu
    && detecterMimeReel(octets) === "image/jpeg" && octets.at(-2) === 255 && octets.at(-1) === 217;
}

// Le brouillon admet les champs incomplets pendant la visite. La signature
// imposera une relecture complète. Un élément conserve son identifiant au rejeu.
export function verifierGrille(g: GrilleVisite, equipements: readonly string[]) {
  champs(g, ["pieces", "compteurs", "cles"]);
  if (![g.pieces, g.compteurs, g.cles].every(Array.isArray)) throw new Error("Grille invalide.");
  const identifiants = new Set<string>();
  function verifierId(id: string) {
    if (!texte(id, 64) || !id.trim() || identifiants.has(id)) throw new Error("Repère absent ou en double.");
    identifiants.add(id);
  }
  const autorises = new Set(["Sol", "Murs", "Plafond", "Fenêtres", "Porte", ...equipements]);
  for (const piece of g.pieces) {
    champs(piece, ["id", "nom", "elements"]);
    verifierId(piece.id);
    if (!texte(piece.nom, 100) || !Array.isArray(piece.elements)) throw new Error("Pièce invalide.");
    for (const ligne of piece.elements) {
      champs(ligne, ["id", "element", "etat", "observation", "photo"]);
      verifierId(ligne.id);
      if (!autorises.has(ligne.element) || !texte(ligne.etat, 20)
        || (ligne.etat !== "" && !Object.hasOwn(ETATS_ELEMENT, ligne.etat))
        || !texte(ligne.observation, 2000) || !photoPrivee(ligne.photo)) {
        throw new Error("Élément ou photo invalide.");
      }
    }
  }
  for (const c of g.compteurs) {
    champs(c, ["id", "designation", "index"]);
    verifierId(c.id);
    if (!texte(c.designation, 100) || !texte(c.index, 20) || (c.index && !/^\d+([.,]\d+)?$/.test(c.index))) {
      throw new Error("Relevé invalide.");
    }
  }
  for (const c of g.cles) {
    champs(c, ["id", "designation", "quantite"]);
    verifierId(c.id);
    if (!texte(c.designation, 100) || !texte(c.quantite, 4) || !/^\d*$/.test(c.quantite)) {
      throw new Error("Nombre de clés invalide.");
    }
  }
}

// Le service appelant relit la version courante sous verrou. Remplacement
// complet et conditionnel, jamais d'ajout ligne par ligne lors d'une reprise.
export function enregistrerVisite(contexte: ContexteBail | null, v: VisitePrivee, saisie: SaisieVisite): VisitePrivee {
  exigerAuteur(contexte, v);
  champs(saisie, ["visiteId", "revision", "precedente", "grille"]);
  if (saisie.visiteId !== v.visiteId || !texte(saisie.revision, 64) || !saisie.revision.trim()) {
    throw new Error("Visite indisponible.");
  }
  if (isDeepStrictEqual(saisie, v.saisie)) return v;
  if (saisie.revision === v.saisie.revision || saisie.precedente !== v.saisie.revision) {
    throw new Error("La visite a été modifiée ailleurs.");
  }
  verifierGrille(saisie.grille, v.equipements);
  return { ...v, saisie: structuredClone(saisie) };
}
