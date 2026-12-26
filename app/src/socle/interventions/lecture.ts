import "server-only";
import type { Pool } from "pg";
import { compteConnecte } from "../droits-bail";
import { type Mission, referenceMission } from "../confirmation-intervention";
import { verifierAccesIncident, apercuBailleur, type Dossier } from "../signalements";
import { voirImputation } from "../imputations";
import { voirEntretien } from "../entretiens-personnels";
import { avisTravaux } from "../reponses-travaux";
import { garantiesDuBailleur } from "../garanties-travaux";
import { repereIncident } from "../recidives";
import { consulterSuivi } from "../suivi-incidents";
import { comparerDevis } from "../choix-artisan";
import { lireSeuil } from "../seuil-delegation";
import { missionArtisan } from "../missions";
import { alerteBailleur } from "../arbitrages-planning";
import { ouvrirArbitrage, type RolePlanning } from "../planning-missions";
import { consulterPlanning, lireCreneaux, creneau } from "../reservations";
import { voirReport } from "../reports";
import { rapportBailleur } from "../rapport-mission";
import { etatDepot, examinerFacture } from "../factures-missions";
import { dansTransaction } from "../transaction";
import { mesDemandes, mesLogements, type Espace } from "./acces";
import { coffre } from "./pieces";
import { demandeAvis, maNote } from "./avis";

async function calendrier(pool: Pool, mission: Mission, role: RolePlanning) {
  const planning = await consulterPlanning(pool,mission,role);
  const report = planning.confirme ? await voirReport(pool,mission,role) : null;
  return { mission, role, planning, report };
}

async function coteLocataire(pool: Pool, dossier: Dossier) {
  const compte = await compteConnecte();
  const mission = await dansTransaction(pool, async db => {
    await verifierAccesIncident(db,dossier,compte,"locataire");
    const { rows: [m] } = await db.query(
      `select intervention_id from socle.missions_planning
        where organization_id=$1 and incident_id=$2 and reponse='acceptee'`,
      [dossier.organisationId,dossier.incidentId]);
    return m && { organisationId: dossier.organisationId, interventionId: String(m.intervention_id) };
  });
  const suivi = await consulterSuivi(pool,dossier,"locataire");
  const agenda = mission ? await calendrier(pool,mission,"locataire") : null;
  // Le locataire ne reçoit ni les montants ni les identifiants des factures.
  const repere = await repereIncident(pool,dossier,"locataire");
  return { role: "locataire" as const, dossier, suivi, agenda, repere };
}

async function coteBailleur(pool: Pool, dossier: Dossier) {
  const compte = await compteConnecte();
  const { organisationId, incidentId } = dossier;
  const etat = await dansTransaction(pool, async db => {
    await verifierAccesIncident(db,dossier,compte,"bailleur");
    const { rows: [d] } = await db.query(
      `select s.imputation,c.qualification_id,c.metier,c.nature,m.id,m.reponse,f.fin,
              exists(select 1 from socle.factures_missions v
                      where v.organization_id=m.organization_id and v.intervention_id=m.id) facture,
              (select count(*) from socle.devis_artisans a where a.organization_id=s.organization_id
                and a.incident_id=s.id and a.devis_id is null) demandes
         from socle.signalements s left join socle.consultations_artisans c
           on c.organization_id=s.organization_id and c.incident_id=s.id
         left join socle.missions_artisans m on m.organization_id=s.organization_id and m.incident_id=s.id
           and m.reponse is distinct from 'refusee'
         left join socle.suivi_missions f on f.organization_id=m.organization_id and f.intervention_id=m.id
        where s.organization_id=$1 and s.id=$2`,[organisationId,incidentId]);
    const mission = d.id ? { organisationId, interventionId: String(d.id) } : null;
    const planifie = mission && d.reponse === "acceptee" && (await db.query(
      `select 1 from socle.missions_planning where organization_id=$1 and intervention_id=$2
         and reponse='acceptee'`, referenceMission(mission))).rowCount;
    const dates = planifie && mission ? await lireCreneaux(db,await ouvrirArbitrage(db,mission,compte)) : [];
    const date = dates.find(l => l.statut === "confirme");
    return { mission, qualifie: !!d.imputation, consulter: !!d.qualification_id && d.imputation === "bailleur",
      demandes: Number(d.demandes), termine: !!d.fin, facture: !!d.facture,
      travaux: d.metier ? { metier: String(d.metier), nature: String(d.nature) } : null,
      planifie: !!planifie, date: date ? creneau(date) : null };
  });
  const { mission, date, demandes, travaux } = etat;
  const { signalement, justificatifs } = coffre(organisationId);
  const suivi = await consulterSuivi(pool,dossier,"bailleur");
  const { repere, garanties } = await garantiesDuBailleur(pool,dossier);
  const fiche = etat.qualifie || repere.clos ? null : await apercuBailleur(pool,dossier,signalement);
  const offres = etat.consulter && !mission ? await comparerDevis(pool,dossier) : null;
  // Les offres sont lues ensemble sous verrou. Sans devis, le bailleur
  // peut déjà régler son seuil, sans exposer ce montant aux autres rôles.
  const seuil = !offres ? null : offres.length
    ? { centimes: offres[0].seuilCentimes ?? null, version: offres[0].versionSeuil ?? 0 }
    : await lireSeuil(pool, dossier);
  const alerte = mission && etat.planifie && !date ? await alerteBailleur(pool,mission) : null;
  const rapport = mission && etat.termine ? await rapportBailleur(pool,mission) : null;
  const document = mission && etat.facture ? await examinerFacture(pool,mission,justificatifs) : null;
  const facture = document && { factureId: document.factureId, revision: document.revision,
    centimes: document.centimes, montantFinal: document.montantFinal, aRevoir: document.aRevoir, statut: document.statut };
  return { role: "bailleur" as const, dossier, suivi, repere, garanties, fiche, offres, seuil, demandes, travaux, mission, date, alerte, rapport, facture };
}

async function coteArtisan(pool: Pool, mission: Mission) {
  const compte = await compteConnecte();
  const etat = await dansTransaction(pool, async db => {
    const { reponse } = await missionArtisan(db,mission,compte);
    const { rows: [s] } = await db.query(
      `select debut,fin from socle.suivi_missions
        where organization_id=$1 and intervention_id=$2 and repondu_par=$3`,[...referenceMission(mission),compte]);
    return { reponse, commence: !!s?.debut, termine: !!s?.fin };
  });
  const agenda = etat.reponse === "acceptee" ? await calendrier(pool,mission,"artisan") : null;
  const depot = etat.termine ? await etatDepot(pool,mission) : null;
  return { mission, ...etat, agenda, depot };
}

// La lecture sur rechargement repart toujours du compte authentifié et de la base.
export async function lireEspace(pool: Pool, espace: Espace) {
  if (espace.role === "artisan") {
    const demandes = [];
    for (const d of await mesDemandes(pool)) {
      const details = d.mission ? await coteArtisan(pool,{ organisationId: d.dossier.organisationId, interventionId: d.mission }) : null;
      demandes.push({ ...d, details });
    }
    return { role: espace.role, demandes, note: await maNote(pool) };
  }
  const logements = await mesLogements(pool,espace);
  const dossiers = [];
  for (const l of logements) {
    for (const incidentId of l.dossiers) {
      const dossier = { organisationId: espace.organisationId, incidentId };
      const contenu = espace.role === "bailleur" ? await coteBailleur(pool,dossier) : await coteLocataire(pool,dossier);
      const decision = await voirImputation(pool,dossier,espace.role);
      const avis = await avisTravaux(pool,dossier,espace.role);
      const evaluation = contenu.repere.clos ? await demandeAvis(pool,dossier,espace.role) : null;
      const personnel = decision?.initiale.imputation === "locataire" || decision?.revision?.imputation === "locataire";
      const entretien = personnel ? await voirEntretien(pool,dossier,espace.role) : null;
      const situation = entretien?.etape === "transmis" ? "Repris dans un nouveau dossier"
        : (decision?.revision ?? decision?.initiale)?.imputation === "locataire" ? "Entretien à la charge du locataire" : null;
      const suivi = situation ? { ...contenu.suivi, situation } : contenu.suivi;
      dossiers.push({ nom: l.nom, decision, avis, evaluation, ...contenu, suivi, entretien });
    }
  }
  return { role: espace.role, logements, dossiers };
}

export type Vue = Awaited<ReturnType<typeof lireEspace>>;
export type Calendrier = Awaited<ReturnType<typeof calendrier>>;
export type Demande = Extract<Vue,{role:"artisan"}>["demandes"][number];
export type DossierBailleur = Awaited<ReturnType<typeof coteBailleur>>;
