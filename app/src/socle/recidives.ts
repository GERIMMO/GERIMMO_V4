import "server-only";
import type { Pool, PoolClient } from "pg";
import { gestePossible, type GesteDossier, type Repere } from "@/domaines/07-incidents/recidive";
import { compteConnecte } from "./droits-bail";
import { verifierAccesIncident, type Dossier } from "./signalements";
import { dansTransaction } from "./transaction";

async function etat(db: PoolClient, d: Dossier) {
  const { rows: [s] } = await db.query(
    `select s.qualification_id is not null qualifie, s.demande->'localisation' localisation,
       (exists (select 1 from socle.receptions_incidents r
          where r.organization_id=s.organization_id and r.incident_id=s.id and r.nature='compte_rendu')
        or exists (select 1 from socle.suivi_incidents f
          where f.organization_id=s.organization_id and f.incident_id=s.id and f.nature='facture.validee')) termine
     from socle.signalements s where s.organization_id=$1 and s.id=$2 for update`,
    [d.organisationId,d.incidentId]);
  if (!s) throw new Error("Accès refusé.");
  const { rows: [periode] } = await db.query(
    `select numero,motif,clos_par,rouvert_par from socle.clotures_incidents
     where organization_id=$1 and incident_id=$2 order by numero desc limit 1`,
    [d.organisationId,d.incidentId]);
  const clos = !!periode && !periode.rouvert_par;
  // La clôture d'une commande personnelle appartient au locataire seul.
  const personnel = await db.query(
    "select 1 from socle.entretiens_personnels where organization_id=$1 and incident_id=$2",
    [d.organisationId,d.incidentId]);
  const action = personnel.rowCount ? null : gestePossible(periode?.numero ?? 0,clos,s.qualifie,s.termine);
  return { localisation: s.localisation, periode, clos, action };
}

export async function repereIncident(pool: Pool, d: Dossier, role: "locataire" | "bailleur"): Promise<Repere> {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await verifierAccesIncident(db,d,compte,role);
    const { localisation, clos, action } = await etat(db,d);
    const repere = { localisation, clos, action: role === "bailleur" ? action : null };
    if (!localisation) return { ...repere, precedent: null };
    // Au moment de la nouvelle panne, le dossier précédent était-il clos ?
    // Ne jamais remonter au bail précédent, même si le lot n’a pas changé.
    const { rows: [avant] } = await db.query<{ dossier: string; recidive: boolean }>(
      `select p.id dossier,exists (
         select 1 from socle.clotures_incidents c where c.organization_id=p.organization_id
           and c.incident_id=p.id and c.clos_le<=s.cree_le and (c.rouvert_le is null or c.rouvert_le>s.cree_le)
       ) recidive
       from socle.signalements s join socle.signalements p on p.organization_id=s.organization_id
         and p.lot_id=s.lot_id and p.bail_id is not distinct from s.bail_id
         and p.demande ? 'localisation' and p.demande->'localisation'=s.demande->'localisation'
         and (p.cree_le,p.id)<(s.cree_le,s.id)
       where s.organization_id=$1 and s.id=$2 order by p.cree_le desc,p.id desc limit 1`,
      [d.organisationId,d.incidentId]);
    return { ...repere, precedent: avant ?? null };
  });
}

// Le numéro sert à reconnaître une répétition et à écarter un vieil onglet.
// Une clôture locale à 07 ne commande ni l’artisan, ni le paiement.
export async function changerCloture(pool: Pool, d: Dossier, choix: GesteDossier) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await verifierAccesIncident(db,d,compte,"bailleur");
    const { periode, action } = await etat(db,d);
    const { geste, numero } = choix;
    if (periode && numero === periode.numero &&
      ((geste === periode.motif && compte === periode.clos_par) ||
       (geste === "rouvrir" && compte === periode.rouvert_par))) return;
    if (!action || geste !== action.geste || numero !== action.numero) throw new Error("Actualisez le dossier.");
    const cible = [d.organisationId,d.incidentId,numero,compte];
    if (geste === "rouvrir") {
      await db.query(
        `update socle.clotures_incidents set rouvert_le=clock_timestamp(),rouvert_par=$4
         where organization_id=$1 and incident_id=$2 and numero=$3 and rouvert_le is null`,cible);
    } else {
      await db.query(
        `insert into socle.clotures_incidents(organization_id,incident_id,numero,clos_par,motif)
         values ($1,$2,$3,$4,$5)`,[...cible,geste]);
    }
  });
}
