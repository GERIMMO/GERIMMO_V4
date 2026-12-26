"use server";

import { refresh } from "next/cache";
import { baseDuBanc } from "./banc";
import { executer, type Commande } from "./commandes";

export async function interventionAction(commande: Commande) {
  try {
    const resultat = await executer(baseDuBanc(),commande);
    if (!["photo","apres","chercher","relire","preuve","preuveEntretien"].includes(commande.action)) refresh();
    return resultat;
  } catch {
    // Une erreur SQL ne doit jamais exposer le contenu d’une demande ou d’un document.
    throw new Error("Opération indisponible. Actualisez le dossier.");
  }
}
