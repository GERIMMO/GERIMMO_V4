import "server-only";
import type { Pool } from "pg";
import type { Mission } from "@/socle/confirmation-intervention";
import { etatDepot } from "@/socle/factures-missions";
import { registreBrouillons, type SourcesBrouillon } from "@/socle/brouillons-factures";
import type { Visa } from "./brouillon";

// Seul le serveur fournit le coffre. Le formulaire ne choisit ni la mission,
// ni la version signée du devis, ni le mandat de facturation.
export function facturationMission(pool: Pool, cible: Mission, sources: SourcesBrouillon) {
  const registre = registreBrouillons(pool, sources);
  const mission = { ...cible };
  const enAttente = (statut: string) => statut === "attendue" || statut === "refusee";
  return {
    async consulter() {
      // Ne jamais intercepter un refus de lecture du dossier.
      const etat = await etatDepot(pool, mission);
      if (!enAttente(etat.statut)) return { ...etat, copie: null };
      try {
        return { ...etat, copie: await registre.ouvrir(mission) };
      } catch {
        // Une archive absente ou inaccessible ne prive pas l'artisan du dépôt externe.
        return { ...etat, copie: null, brouillonIndisponible: true };
      }
    },
    async confirmer(visa: Visa) {
      const demande = { ...visa };
      const etat = await etatDepot(pool, mission);
      if (!enAttente(etat.statut)) throw new Error("Une facture a déjà été déposée.");
      // Le registre revérifie les droits, la version, le montant et le mandat
      // sous verrou, y compris si un PDF vient d'être déposé simultanément.
      return registre.confirmer(mission, demande);
    },
  };
}
