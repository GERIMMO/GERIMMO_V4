import type { Localisation } from "@/domaines/07-incidents/signalement";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { session } from "./banc-intervention";
import { consultationTest, type Chantier } from "./banc-artisans";
import { demarrerMission, livrerReservation, repondreMission } from "@/socle/missions";
import { terminerMission, type PhotoTravaux } from "@/socle/rapport-mission";
import type { CompteRendu, Reponse } from "@/domaines/08-artisans/mission";

export async function missionTest(pool: Pool, localisation?: Localisation, chantier?: Chantier) {
  const b = await consultationTest(pool,true,localisation);
  const a = await b.devis("Alpha", 11000, chantier);
  const autre = await b.devis("Bravo", 13000, chantier);
  const interventionId = await b.choisir(a.choix);
  const mission = { organisationId: b.org, interventionId };
  const date: string = randomUUID();
  session.compte = a.compte;
  const repondre = (r: Reponse) => repondreMission(pool, mission, r);
  // 09 sera remplacé par le véritable producteur dans la recette commune.
  const emettre = async (creneau = date, annuler = false) => {
    await pool.query("select socle.emettre($1,$2,$3,$4)", [b.org, annuler ? "creneau.libere" : "intervention.planifiee",
      creneau, { intervention_id: interventionId, creneau_id: creneau }]);
  };
  const livrer = (annuler = false) => livrerReservation(pool, b.org, annuler ? "creneau.libere" : "intervention.planifiee");
  const planifier = async () => { await emettre(); await livrer(); };
  const commencer = (creneau = date) => demarrerMission(pool, mission, creneau);
  const photo = {
    ...mission, photoId: randomUUID(), auteurId: a.compte, etape: "apres" as const, prive: true,
    imageVerifiee: true, contenu: b.piece.contenu,
  };
  const depot: PhotoTravaux = async (_, id) => photo.photoId === id ? photo : null;
  const rapport: CompteRendu = {
    travaux: "Remplacement du joint", cause: "Usure", causeDifferente: true, centimes: 11000, photoId: photo.photoId,
  };
  const finir = (r = rapport) => terminerMission(pool, mission, r, depot);
  return { b, a, autre, mission, date, photo, depot, rapport, repondre, emettre, livrer, planifier, commencer, finir };
}
