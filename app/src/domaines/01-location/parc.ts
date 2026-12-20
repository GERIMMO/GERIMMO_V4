import "server-only";
import { randomUUID } from "node:crypto";
import { lireCleEnvoi } from "@/lib/cle-envoi";
import { lireDecimal } from "@/lib/saisie-montant";
import { TYPES_NON_DECOUPABLES } from "@/lib/parc";
import type { ContexteBail } from "./acces";

// Le serveur reconstruit ces droits pour chaque demande. L'habilitation
// porte sur ce bien et ses lots, sans conférer de pouvoir de signature.
export type ContexteParc = Pick<ContexteBail, "compteId" | "adhesion"> & {
  habilitation: { compteId: string; organisationId: string; bienId: string } | null;
};

type Lot = {
  id: string;
  organisationId: string;
  bienId: string;
  creationId: string | null;
  nom: string;
  etat: "brouillon" | "disponible" | "loue" | "preavis" | "archive";
  surface: number;
  pieces: number;
  meuble: boolean;
};

export type DossierParc = {
  bien: {
    id: string;
    organisationId: string;
    nom: string;
    type: "maison" | "immeuble" | "appartement" | "parking" | "local" | "terrain" | "autre";
    adresse: string;
  };
  lots: readonly Lot[];
};

function verifierAcces(contexte: ContexteParc | null, { bien, lots }: DossierParc) {
  const adhesion = contexte?.adhesion;
  const droit = contexte?.habilitation;
  if (!contexte?.compteId.trim() || !bien.id.trim() || !bien.organisationId.trim()
    || adhesion?.statut !== "active" || adhesion.role !== "proprietaire_direct"
    || adhesion.compteId !== contexte.compteId || adhesion.organisationId !== bien.organisationId
    || droit?.compteId !== contexte.compteId || droit.organisationId !== bien.organisationId
    || droit.bienId !== bien.id
    || lots.some(lot => lot.bienId !== bien.id || lot.organisationId !== bien.organisationId)) {
    throw new Error("Accès refusé");
  }
}

export function lireParc(contexte: ContexteParc | null, dossier: DossierParc) {
  verifierAcces(contexte, dossier);
  const { bien, lots } = dossier;
  return {
    bienId: bien.id, nom: bien.nom, adresse: bien.adresse,
    ajoutPossible: !lots.length || !TYPES_NON_DECOUPABLES.some(type => type === bien.type),
    lots: lots.map(({ id, nom, etat, surface, pieces, meuble }) => ({ id, nom, etat, surface, pieces, meuble })),
  };
}

export type SaisieLot = {
  bienId: string;
  cle: string;
  nom: string;
  surface: string;
  pieces: string;
  meuble: boolean;
};

export type VueParc = ReturnType<typeof lireParc>;
export type RetourLot = { erreur: string } | { vue: VueParc; dejaPresent: boolean };

// À appliquer sur la dernière version du dossier, dans la transaction du bien.
// Aucun état, droit, identifiant de lot ou champ d'adresse ne vient du client.
export function ajouterLot(contexte: ContexteParc | null, dossier: DossierParc, saisie: SaisieLot) {
  const vue = lireParc(contexte, dossier);
  if (saisie?.bienId !== vue.bienId) throw new Error("Accès refusé");
  const { bienId, meuble } = saisie;
  const envoi = lireCleEnvoi(saisie.cle);
  if ("erreur" in envoi) return envoi;
  if (Object.keys(saisie).some(champ => !["bienId", "cle", "nom", "surface", "pieces", "meuble"].includes(champ))
    || typeof meuble !== "boolean" || typeof saisie.surface !== "string" || typeof saisie.pieces !== "string") {
    return { erreur: "Données inattendues. Rechargez le bien." };
  }
  const nom = typeof saisie.nom === "string" ? saisie.nom.trim() : "";
  if (!nom) return { erreur: "Donnez un nom au lot." };

  const mesure = lireDecimal(saisie.surface);
  if ("erreur" in mesure || mesure.valeur <= 0
    || mesure.valeur >= 100000 || !/^\d+([,.]\d{1,2})?$/.test(saisie.surface.trim())) {
    return { erreur: "Indiquez une surface positive inférieure à 100 000 m², avec deux décimales maximum." };
  }
  const nombre = lireDecimal(saisie.pieces);
  if ("erreur" in nombre || nombre.valeur < 1
    || nombre.valeur > 2147483647 || !/^\d+$/.test(saisie.pieces.trim())) {
    return { erreur: "Indiquez un nombre entier de pièces supérieur à zéro." };
  }
  const surface = mesure.valeur;
  const pieces = nombre.valeur;
  const cle = envoi.cle;
  const precedent = dossier.lots.find(lot => lot.creationId === cle);
  if (precedent) {
    if (precedent.nom !== nom || precedent.surface !== surface || precedent.pieces !== pieces || precedent.meuble !== meuble) {
      return { erreur: "Cet envoi correspond déjà à un autre lot. Rechargez le bien." };
    }
    return { dossier, dejaPresent: true };
  }
  if (!vue.ajoutPossible) return { erreur: "Ce bien ne peut comporter qu’un seul lot." };

  const lot: Lot = {
    id: randomUUID(), bienId, organisationId: dossier.bien.organisationId,
    creationId: cle, etat: "brouillon", nom, surface, pieces, meuble,
  };
  return { dossier: { bien: dossier.bien, lots: [...dossier.lots, lot] }, dejaPresent: false };
}
