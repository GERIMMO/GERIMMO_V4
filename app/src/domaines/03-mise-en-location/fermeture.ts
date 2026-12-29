import "server-only";
import { estUuid } from "@/lib/identifiants";
import { verifierAgenda, type AgendaVisites } from "./disponibilites";
import type { Offre } from "./vacance";

type Portee = Omit<Offre, "etat"> & { offreId: string };
type Version = Portee & { revisionOffre: number };
type Annonce = Version & Offre & { usage: "essai" | "reel" };

// Projection serveur du choix humain déjà enregistré. Le classement ne
// fournit jamais cette preuve. 03 ne reçoit ici aucune pièce du dossier.
type ChoixEnregistre = Version & {
  selectionId: string;
  candidatureId: string;
  auteurId: string;
  confirmeLe: string;
};
type Diffusion = Portee & {
  destinationId: string;
  version: number;
} & (
  | { canal: "manuel"; site: string; etat: "export" | "publiee" | "retiree" }
  | { canal: "partenaire"; etat: "confirmee" | "a_reprendre" | "retiree" }
);

function verifierPortee(offre: Portee, objet: Portee) {
  for (const cle of ["organisationId", "lotId", "evenementVacanceId", "offreId"] as const) {
    if (!estUuid(offre[cle]) || offre[cle] !== objet[cle]) {
      throw new Error("Cette opération ne correspond pas à l’annonce.");
    }
  }
}

// Essai Q127. La clé de chaque action permet une reprise indépendante.
// 00 réservera ces actions dans la transaction du choix, sans nouvel envoi
// de candidature.retenue. Aucun partenaire ou visiteur n'est contacté ici.
export function simulerFermeture(offre: Annonce, choix: ChoixEnregistre, agenda: AgendaVisites,
  diffusions: readonly Diffusion[]) {
  if (offre.usage !== "essai") throw new Error("Fermeture réservée aux essais.");
  verifierPortee(offre, choix);
  verifierAgenda(offre, agenda);
  const instant = new Date(choix.confirmeLe);
  if (!Number.isSafeInteger(offre.revisionOffre) || offre.revisionOffre < 1
      || choix.revisionOffre !== offre.revisionOffre || !estUuid(choix.selectionId)
      || !estUuid(choix.candidatureId) || !estUuid(choix.auteurId)
      || !Number.isFinite(instant.getTime()) || instant.toISOString() !== choix.confirmeLe) {
    throw new Error("Vérifiez la confirmation du propriétaire.");
  }

  const prefixe = ["03", offre.organisationId, offre.offreId, offre.evenementVacanceId, choix.selectionId];
  const retraitsManuels: { destinationId: string; site: string }[] = [];
  const retraitsPartenaires: { destinationId: string; version: number; cle: string; aVerifier: boolean }[] = [];
  const destinations = new Set<string>();
  for (const diffusion of diffusions) {
    verifierPortee(offre, diffusion);
    const { destinationId, version, etat } = diffusion;
    if (!estUuid(destinationId) || destinations.has(destinationId.toLowerCase())
        || destinationId !== destinationId.toLowerCase() || !Number.isSafeInteger(version) || version < 1) {
      throw new Error("Vérifiez les destinations de l’annonce.");
    }
    destinations.add(destinationId.toLowerCase());
    if (etat === "retiree") continue;
    if (diffusion.canal === "manuel") {
      // Un export seul ne prouve pas une publication sur le site.
      if (etat === "export") continue;
      if (etat !== "publiee" || !diffusion.site.trim()) throw new Error("Vérifiez le site de publication.");
      retraitsManuels.push({ destinationId, site: diffusion.site.trim() });
    } else {
      if (diffusion.canal !== "partenaire" || (etat !== "confirmee" && etat !== "a_reprendre")) {
        throw new Error("Vérifiez la diffusion partenaire.");
      }
      // Une réponse perdue peut masquer une publication effective.
      const cle = [...prefixe, destinationId, "retirer", version].join(":");
      retraitsPartenaires.push({ destinationId, version, cle, aVerifier: etat === "a_reprendre" });
    }
  }

  if (new Set(agenda.plages.map(p => p.id.toLowerCase())).size !== agenda.plages.length) {
    throw new Error("Vérifiez les réservations de l’annonce.");
  }
  const annulations = agenda.plages
    .filter(p => p.etat === "reservee" && p.debut > choix.confirmeLe)
    .map(p => ({
      plageId: p.id, versionAgenda: agenda.version, informerVisiteur: true,
      cle: [...prefixe, p.id.toLowerCase(), "annuler"].join(":"),
    }));

  // L'état « retenue » ferme les entrées. Seul appliquerFait, sur le bail
  // signé corrélé à cette vacance, passera l'offre à « cloturee ».
  const retenue: Offre = {
    organisationId: offre.organisationId, lotId: offre.lotId,
    evenementVacanceId: offre.evenementVacanceId, etat: "retenue",
  };
  return {
    offre: retenue, nouvellesReservations: false, nouvellesCandidatures: false,
    retraitsManuels, retraitsPartenaires, annulations,
  };
}
