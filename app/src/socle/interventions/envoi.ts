import type { EntrepriseTrouvee } from "@/domaines/08-artisans/choix";
import type { PhotoBot } from "@/domaines/07-incidents/bot";
import type { Commande } from "./commandes";
import type { Planning, Creneau } from "@/domaines/09-rendez-vous/reservation";
import type { EtatReport } from "@/domaines/09-rendez-vous/report";
import type { FactureAffichee } from "@/domaines/08-artisans/decision-facture";
import type { interventionAction } from "./actions";

type Retours = {
  seuil: { centimes: number | null; version: number };
  preuve: string;
  preuveEntretien: string;
  photo: PhotoBot; apres: string;
  chercher: EntrepriseTrouvee[];
  dates: Planning; arbitrer: Creneau;
  report: EtatReport; reponseReport: EtatReport; annuler: { tardive: boolean };
  relire: FactureAffichee & { pdf: string }; decider: "validee" | "refusee";
};

// Un seul point d’entrée réseau. Chaque composant conserve son contrat de retour.
export type Envoyer = <C extends Commande>(commande: C) =>
  Promise<C["action"] extends keyof Retours ? Retours[C["action"]] : void>;
export type Action = typeof interventionAction;
