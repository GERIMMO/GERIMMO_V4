import "server-only";
import type { Pool } from "pg";
import { lireAccord, type Accord, type AlertePlanning } from "@/domaines/09-rendez-vous/arbitrage";
import { compteConnecte } from "./droits-bail";
import { referenceMission, type Mission } from "./confirmation-intervention";
import { ouvrirArbitrage } from "./planning-missions";
import { depotsActuels, disponible, lireCreneaux, reserverPlage, verrouillerAgenda, creneau } from "./reservations";
import { dansTransaction } from "./transaction";

// Le bailleur retrouve l’alerte dans son dossier sans lire les calendriers privés.
export async function alerteBailleur(pool: Pool, mission: Mission): Promise<AlertePlanning | null> {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const a = await ouvrirArbitrage(db,m,compte);
    const { rows: [alerte] } = await db.query(
      `select id,revision from socle.arbitrages_planning
        where organization_id=$1 and intervention_id=$2 and cloture is null`, referenceMission(a));
    if (!alerte) return null;
    const { artisan,locataire } = await depotsActuels(db,a);
    if (!artisan || !locataire) return null;
    return { id: String(alerte.id), revision: Number(alerte.revision) };
  });
}

// L’accord recueilli par le propriétaire ne réserve que si la situation est toujours la même.
export async function arbitrerPlanning(pool: Pool, mission: Mission, donnees: Accord) {
  const m = { ...mission }, accord = lireAccord(donnees);
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const a = await ouvrirArbitrage(db,m,compte);
    const ref = [...referenceMission(a),accord.id,accord.revision];
    const { rows: [alerte] } = await db.query(
      `select decision,arbitre_id,creneau_id from socle.arbitrages_planning
        where organization_id=$1 and intervention_id=$2 and id=$3 and revision=$4 for update`, ref);
    if (!alerte) throw new Error("Alerte absente ou actualisée.");
    const precedent = (await lireCreneaux(db,a)).find(l => l.statut === "confirme");
    if (alerte.decision || precedent) {
      if (precedent && alerte.decision === "arbitrage" && alerte.arbitre_id === compte
        && precedent.id === alerte.creneau_id && precedent.debut.toISOString() === accord.debut
        && precedent.fin.toISOString() === accord.fin) return creneau(precedent);
      throw new Error("Arbitrage déjà clos.");
    }
    const { artisan,locataire } = await depotsActuels(db,a);
    if (!artisan || !locataire) throw new Error("Accord caduc.");
    await verrouillerAgenda(db,a);
    if (!await disponible(db,a,accord)) throw new Error("Créneau indisponible.");
    const retenu = await reserverPlage(db,a,accord,artisan.compte_id,locataire.compte_id);
    await db.query(
      `update socle.arbitrages_planning set decision='arbitrage',cloture=clock_timestamp(),arbitre_id=$5,creneau_id=$6
        where organization_id=$1 and intervention_id=$2 and id=$3 and revision=$4`,
      [...ref,compte,retenu.id]);
    return retenu;
  });
}
