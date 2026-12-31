import "server-only";
import { estUuid } from "@/lib/identifiants";
import { emailValide } from "@/lib/marque-organisation";
import { disponibilites, type AgendaVisites } from "./disponibilites";
import type { Offre } from "./vacance";

// Le socle fournira la session et la réservation de cette seule personne.
// Le navigateur ne choisit jamais l'identité ni l'organisation.
export type Visiteur = Omit<Offre,"etat"> & {
  candidatId:string;
  contactConnu:boolean;
  reservation:{ candidatId:string; plageId:string } | null;
  accueil:"entree" | "hall";
};

type Place = { id:string; debut:string; fin:string };

export type DemandeVisite = { version:number } & (
  | { action:"reserver"; destination:string; contact?:string }
  | { action:"deplacer"; destination:string; actuelle:string }
  | { action:"annuler"; actuelle:string }
);

export function voirVisites(offre: Offre, agenda: AgendaVisites, visiteur: Visiteur, maintenant: Date) {
  const { plages, fuseau, version } = disponibilites(offre, agenda);
  if (!estUuid(visiteur.candidatId) || visiteur.organisationId !== offre.organisationId
      || visiteur.lotId !== offre.lotId || visiteur.evenementVacanceId !== offre.evenementVacanceId
      || (visiteur.reservation && visiteur.reservation.candidatId !== visiteur.candidatId)) {
    throw new Error("Cette visite ne correspond pas à votre dossier.");
  }
  const futures = plages.filter(p => p.debut > maintenant.toISOString());
  const libres: Place[] = futures.filter(p => p.etat === "libre").map(({ id, debut, fin }) => ({ id, debut, fin }));
  const actuelle = futures.find(p => p.etat === "reservee" && p.id === visiteur.reservation?.plageId);
  if (visiteur.reservation && !actuelle) throw new Error("Actualisez le suivi de votre visite.");
  if (actuelle && !["hall","entree"].includes(visiteur.accueil)) throw new Error("Vérifiez les modalités d’accueil.");
  const accueil = visiteur.accueil === "hall" ? "Rendez-vous dans le hall." : "Rendez-vous à l’entrée du logement.";
  return { version, fuseau, libres, contactConnu:visiteur.contactConnu === true,
    visite:actuelle ? { id:actuelle.id, debut:actuelle.debut, fin:actuelle.fin, accueil } : null } as const;
}

export type VueVisites = ReturnType<typeof voirVisites>;
export type RetourVisite = { vue:VueVisites; succes:boolean; message:string };

// Simulation pour 03-09. Aucun stockage du contact et aucune notification.
// Le déplacement ne comporte pas d'étape intermédiaire d'annulation.
// La concurrence en base sera éprouvée avec le service de 00 en 03-15.
export function simulerVisite(offre: Offre, agenda: AgendaVisites, visiteur: Visiteur,
  demande: DemandeVisite, maintenant: Date) {
  const vue = voirVisites(offre,agenda,visiteur,maintenant);
  const refuser = (message: string) => ({ agenda, visiteur, retour:{ vue, succes:false, message } });
  if (demande.version !== vue.version) {
    return refuser(vue.visite ? "Le planning a changé. Votre visite est conservée." : "Le planning a changé. Vérifiez les places libres.");
  }

  const attendus = demande.action === "reserver" ? ["destination", ...(!vue.contactConnu ? ["contact"] : [])]
    : demande.action === "deplacer" ? ["actuelle","destination"] : ["actuelle"];
  if (!["reserver","deplacer","annuler"].includes(demande.action)
      || Object.keys(demande).some(cle => !["version","action",...attendus].includes(cle))) {
    return refuser("Vérifiez votre demande de visite.");
  }
  if (demande.action === "reserver") {
    if (vue.visite) return refuser("Vous avez déjà une visite. Utilisez Déplacer pour en changer.");
    if (!vue.contactConnu && (typeof demande.contact !== "string" || !emailValide(demande.contact.trim()))) {
      return refuser("Indiquez une adresse de courriel valide pour la visite.");
    }
  } else if (!vue.visite || demande.actuelle !== vue.visite.id) {
    return refuser("Cette visite ne correspond pas à votre réservation.");
  }

  const destination = demande.action === "annuler" ? null : demande.destination;
  if (demande.action !== "annuler" && !vue.libres.some(place => place.id === destination)) {
    return refuser(vue.visite ? "Cette place est prise. Votre visite est conservée." : "Cette place n’est plus disponible.");
  }
  const suivant: AgendaVisites = {
    ...agenda, version:agenda.version+1,
    plages:agenda.plages.map(p => {
      if (p.id === destination) return { ...p, etat:"reservee" };
      if (p.id === vue.visite?.id) return { ...p, etat:"libre" };
      return p;
    }),
  };
  const personne = { ...visiteur, contactConnu:visiteur.contactConnu || demande.action === "reserver",
    reservation:destination ? { candidatId:visiteur.candidatId, plageId:destination } : null };
  const retour: RetourVisite = {
    vue:voirVisites(offre,suivant,personne,maintenant), succes:true,
    message:destination ? "Votre visite est confirmée." : "Votre visite est annulée.",
  };
  return { agenda:suivant, visiteur:personne, retour };
}
