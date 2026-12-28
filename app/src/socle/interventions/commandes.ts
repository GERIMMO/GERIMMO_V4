import "server-only";
import type { Pool } from "pg";
import type { Qualification, Signalement } from "@/domaines/07-incidents/signalement";
import type { Devis, Travaux } from "@/domaines/08-artisans/choix";
import type { CompteRendu, Reponse } from "@/domaines/08-artisans/mission";
import type { DecisionFacture } from "@/domaines/08-artisans/facture";
import type { Accord } from "@/domaines/09-rendez-vous/arbitrage";
import type { Proposition } from "@/domaines/09-rendez-vous/reservation";
import type { DemandeReport, DecisionReport } from "@/domaines/09-rendez-vous/report";
import type { GesteDossier } from "@/domaines/07-incidents/recidive";
import type { ChoixTravaux } from "@/domaines/07-incidents/reponse-travaux";
import { repondreTravaux } from "../reponses-travaux";
import type { DepotGarantie, Famille } from "@/domaines/07-incidents/garanties";
import { enregistrerGarantie, lirePreuve } from "../garanties-travaux";
import { contesterDecision, reviserDecision } from "../imputations";
import type { GesteEntretien } from "@/domaines/07-incidents/entretien";
import { enregistrerEntretien, preuveEntretien } from "../entretiens-personnels";
import type { Version } from "@/domaines/07-incidents/imputation";
import { changerCloture } from "../recidives";
import { confirmerBot, joindreAuBot } from "./bot";
import { qualifierIncident, verifierAccesIncident, type Dossier } from "../signalements";
import { solliciterArtisan } from "../consultations-artisans";
import { choisirArtisan, deposerDevis } from "../choix-artisan";
import { fixerSeuil } from "../seuil-delegation";
import { repondreMission, demarrerMission } from "../missions";
import { terminerMission } from "../rapport-mission";
import { traiterFacture, examinerFacture, deposerFacture } from "../factures-missions";
import { deposerDisponibilites } from "../reservations";
import { arbitrerPlanning } from "../arbitrages-planning";
import { demanderReport, repondreReport, annulerDate } from "../reports";
import type { Mission } from "../confirmation-intervention";
import type { Logement } from "../droits-intervention";
import type { RolePlanning } from "../planning-missions";
import { compteConnecte } from "../droits-bail";
import { chercherArtisans } from "./acces";
import { coffre, deposerPiece } from "./pieces";
import { distribuer } from "./distribution";
import { deposerAvis, type InvitationAvis, type Notes } from "./avis";
import { dansTransaction } from "../transaction";

export type Commande =
  | ({ action: "entretien"; dossier: Dossier } & GesteEntretien)
  | { action: "preuveEntretien"; dossier: Dossier; role: "locataire" | "bailleur" }
  | { action: "noter"; dossier: Dossier; role: "bailleur" | "locataire"; invitation: InvitationAvis; notes: Notes }
  | { action: "photo"; logement: Logement; cle: string; fichier: File }
  | { action: "signaler"; saisie: Signalement }
  | { action: "garantie"; dossier: Dossier; depot: DepotGarantie }
  | { action: "preuve"; dossier: Dossier; famille: Famille }
  | { action: "avisTravaux"; dossier: Dossier; choix: ChoixTravaux }
  | { action: "contester"; dossier: Dossier; version: Version; motif: string }
  | { action: "reviser"; dossier: Dossier; decision: Qualification }
  | { action: "cloture"; dossier: Dossier; choix: GesteDossier }
  | { action: "qualifier"; dossier: Dossier; decision: Qualification }
  | { action: "chercher"; dossier: Dossier; travaux: Travaux }
  | { action: "consulter"; dossier: Dossier; artisan: string; travaux: Travaux }
  | { action: "devis"; dossier: Dossier; demande: string; offre: Devis }
  | { action: "seuil"; dossier: Dossier; centimes: number; version: number }
  | { action: "choisir"; dossier: Dossier; choix: Parameters<typeof choisirArtisan>[2] }
  | { action: "repondre"; mission: Mission; decision: Reponse }
  | { action: "dates"; mission: Mission; role: RolePlanning; proposition: Proposition }
  | { action: "arbitrer"; mission: Mission; accord: Accord }
  | { action: "report"; mission: Mission; demande: DemandeReport }
  | { action: "reponseReport"; mission: Mission; decision: DecisionReport }
  | { action: "annuler"; mission: Mission; initial: string; motif: string }
  | { action: "commencer"; mission: Mission; date: string }
  | { action: "apres"; mission: Mission; cle: string; fichier: File }
  | { action: "terminer"; mission: Mission; rapport: CompteRendu }
  | { action: "facturer"; mission: Mission; cle: string }
  | { action: "relire"; mission: Mission }
  | { action: "decider"; mission: Mission; decision: DecisionFacture };

// Toute mutation relit la session et les droits dans son service. Seules les
// références de pièces issues du coffre de cette organisation sont recevables.
export async function executer(pool: Pool, c: Commande, livraison = distribuer) {
  const compte = await compteConnecte();
  if (c.action === "chercher" || c.action === "consulter" || c.action === "seuil" || c.action === "choisir") {
    await dansTransaction(pool, async db => {
      await verifierAccesIncident(db,c.dossier,compte,"bailleur");
      const permis = await db.query(
        "select 1 from socle.signalements where organization_id=$1 and id=$2 and imputation='bailleur'",
        [c.dossier.organisationId,c.dossier.incidentId]);
      if (!permis.rowCount) throw new Error("Accès refusé.");
    });
  }
  if (c.action === "seuil") return fixerSeuil(pool, c.dossier, c.centimes, c.version);
  if (c.action === "garantie") return enregistrerGarantie(pool,c.dossier,c.depot);
  if (c.action === "preuve") return lirePreuve(pool,c.dossier,c.famille);
  if (c.action === "contester") return contesterDecision(pool,c.dossier,c.version,c.motif);
  if (c.action === "entretien") return enregistrerEntretien(pool,c.dossier,c);
  if (c.action === "preuveEntretien") return preuveEntretien(pool,c.dossier,c.role);
  if (c.action === "noter") return deposerAvis(pool,c.dossier,c.role,c.invitation,c.notes);
  if (c.action === "cloture") return changerCloture(pool,c.dossier,c.choix);
  if (c.action === "photo") return joindreAuBot(pool,c.logement,c.cle,c.fichier);
  if (c.action === "apres") return deposerPiece(pool,{ type: "apres", mission: c.mission },c.cle,c.fichier);
  if (c.action === "chercher") return chercherArtisans(pool,c.dossier,c.travaux);
  if (c.action === "relire") return examinerFacture(pool,c.mission,coffre(c.mission.organisationId).justificatifs);

  const org = c.action === "signaler" ? c.saisie.organisationId
    : c.action === "avisTravaux" || c.action === "reviser" || c.action === "qualifier" || c.action === "consulter" || c.action === "devis" || c.action === "choisir"
      ? c.dossier.organisationId : c.mission.organisationId;
  const { justificatifs } = coffre(org);
  async function livrer<T>(resultat: T) {
    await livraison(pool,org);
    return resultat;
  }
  switch (c.action) {
    case "reviser": await reviserDecision(pool,c.dossier,c.decision); break;
    case "avisTravaux": await repondreTravaux(pool,c.dossier,c.choix); break;
    case "signaler":
      await confirmerBot(pool,c.saisie);
      break;
    case "qualifier": await qualifierIncident(pool,c.dossier,c.decision); break;
    case "consulter": await solliciterArtisan(pool,c.dossier,c.artisan,c.travaux); break;
    case "devis": await deposerDevis(pool,c.dossier,c.demande,c.offre); break;
    case "choisir": await choisirArtisan(pool,c.dossier,c.choix); break;
    case "repondre": await repondreMission(pool,c.mission,c.decision); break;
    case "dates": return livrer(await deposerDisponibilites(pool,c.mission,c.role,c.proposition));
    case "arbitrer": return livrer(await arbitrerPlanning(pool,c.mission,c.accord));
    case "report": return livrer(await demanderReport(pool,c.mission,c.demande));
    case "reponseReport": return livrer(await repondreReport(pool,c.mission,c.decision));
    case "annuler": return livrer(await annulerDate(pool,c.mission,c.initial,c.motif));
    case "commencer": await demarrerMission(pool,c.mission,c.date); break;
    case "terminer": await terminerMission(pool,c.mission,c.rapport,justificatifs.photo); break;
    case "facturer": {
      const id = await deposerPiece(pool,{ type: "facture", mission: c.mission },c.cle);
      await deposerFacture(pool,c.mission,id,justificatifs);
      break;
    }
    case "decider": return livrer(await traiterFacture(pool,c.mission,c.decision,justificatifs));
    default: throw new Error("Commande inconnue.");
  }
  return livrer(undefined);
}
