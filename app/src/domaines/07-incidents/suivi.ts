export const faitsSuivis = [
  "artisan.choisi", "intervention.acceptee", "intervention.refusee",
  "intervention.planifiee", "creneau.libere", "facture.validee",
] as const;
export type FaitSuivi = typeof faitsSuivis[number];
export type Etape = { nature: FaitSuivi; intervention: string; reference: string };

// Un refus termine sa propre mission, jamais le choix qui lui succède.
// Une libération reste valable même si la confirmation arrive en retard.
export function verifierSuite(fil: Etape[], ajout: Etape) {
  const { nature, intervention } = ajout;
  if (nature === "artisan.choisi") {
    const refus = new Set(fil.filter(e => e.nature === "intervention.refusee").map(e => e.intervention));
    if (fil.some(e => e.nature === "artisan.choisi" && !refus.has(e.intervention))) {
      throw new Error("Un artisan est déjà choisi.");
    }
    return;
  }
  const mission = fil.filter(e => e.intervention === intervention);
  const a = (type: FaitSuivi) => mission.some(e => e.nature === type);
  if (!a("artisan.choisi")) throw new Error("Choix attendu.");
  if (nature === "intervention.planifiee"
    && mission.some(e => e.nature === "creneau.libere" && e.reference === ajout.reference)) return;
  if (a("facture.validee")) throw new Error("Facture déjà validée.");
  if (nature === "intervention.acceptee" || nature === "intervention.refusee") {
    if (a("intervention.acceptee") || a("intervention.refusee")) throw new Error("Réponse déjà reçue.");
    return;
  }
  if (!a("intervention.acceptee")) throw new Error("Accord attendu.");
  if (nature === "facture.validee" && reservations(mission).length !== 1) {
    throw new Error("Confirmation unique attendue.");
  }
}

function reservations(mission: Etape[]) {
  const libres = new Set(mission.filter(e => e.nature === "creneau.libere").map(e => e.reference));
  return mission.filter(e => e.nature === "intervention.planifiee" && !libres.has(e.reference));
}

export type Suivi = { etapes: string[]; situation: string };

// Le navigateur reçoit uniquement les libellés, sans les références des
// personnes, factures et devis. Le serveur fournit les faits par date d’émission.
export function suivreIncident(qualifie: boolean, fil: Etape[]): Suivi {
  const etapes = ["Incident signalé"];
  if (!qualifie) return { etapes, situation: "En attente de qualification" };
  etapes.push("Incident qualifié");
  let situation = "Artisan à choisir";
  for (const choix of fil.filter(e => e.nature === "artisan.choisi")) {
    etapes.push("Artisan choisi");
    const mission = fil.filter(e => e.intervention === choix.intervention);
    const a = (type: FaitSuivi) => mission.some(e => e.nature === type);
    if (a("intervention.refusee")) {
      etapes.push("Mission refusée");
      situation = "Nouvel artisan à choisir";
      continue;
    }
    situation = "En attente de la réponse de l’artisan";
    if (!a("intervention.acceptee")) continue;
    etapes.push("Mission acceptée");
    situation = "Rendez-vous à fixer";
    const actives = reservations(mission);
    const dates = mission.filter(e => e.nature === "intervention.planifiee");
    if (dates.length || a("creneau.libere")) {
      situation = actives.length > 1 ? "Changement de date en cours"
        : actives.length === 0 ? "Rendez-vous annulé"
        : dates.length > 1 ? "Rendez-vous reprogrammé" : "Rendez-vous confirmé";
      for (const date of dates) {
        if (!actives.includes(date)) etapes.push("Ancien créneau libéré");
      }
      etapes.push(situation);
    }
    if (a("facture.validee")) {
      etapes.push("Facture validée");
      situation = "Facture validée";
    }
  }
  return { etapes, situation };
}
