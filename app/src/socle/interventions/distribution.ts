import "server-only";
import type { Pool } from "pg";
import { faitsSuivis } from "@/domaines/07-incidents/suivi";
import { livrerRetourArtisan, retoursArtisans } from "../receptions-incidents";
import { livrerValidation } from "../validations-missions";
import { livrerSuivi } from "../suivi-incidents";
import { livrerConsultation } from "../consultations-artisans";
import { livrerReservation } from "../missions";
import { livrerPlanning, type FaitPlanning } from "../planning-missions";
import { livrerFacture } from "../decompte-charges";
import { livrerLivre } from "../livraison-livre";

type Traitement = (pool: Pool, organisation: string) => Promise<string>;
const destinataires = new Map<string,Traitement>();
for (const fait of retoursArtisans) destinataires.set("07/"+fait,(p,o) => livrerRetourArtisan(p,o,fait));
destinataires.set("08/intervention.terminee",livrerValidation);
for (const fait of faitsSuivis) destinataires.set("07/"+fait,(p,o) => livrerSuivi(p,o,fait));
for (const fait of ["incident.signale","incident.qualifie"] as const) {
  destinataires.set("08/"+fait,(p,o) => livrerConsultation(p,o,fait));
}
for (const fait of ["intervention.planifiee","creneau.libere"] as const) {
  destinataires.set("08/"+fait,(p,o) => livrerReservation(p,o,fait));
}
const planning: FaitPlanning[] = ["incident.signale","incident.rattache","artisan.choisi",
  "intervention.acceptee","intervention.refusee","intervention.demarree"];
for (const fait of planning) destinataires.set("09/"+fait,(p,o) => livrerPlanning(p,o,fait));
destinataires.set("01/facture.validee",livrerFacture);
destinataires.set("05/facture.validee", (p,o) => livrerLivre(p,o,"facture.validee"));

// Appelé après une commande autorisée. Uniquement les abonnés de ce parcours.
// Chaque destinataire reprend son verrou dans sa transaction. Une panne ne
// rejoue jamais la commande humaine et un échec métier attend son ticket.
export async function distribuer(pool: Pool, organisation: string) {
  const { rows } = await pool.query<{ cible: string }>(
    `select l.domaine || '/' || e.type as cible
       from socle.livraisons l join socle.evenements e
         on (e.organization_id,e.id)=(l.organization_id,l.evenement_id)
      where l.organization_id=$1 and l.etat='attente' and e.version=1
        and (l.domaine || '/' || e.type)=any($2::text[])
      order by e.cree_le,e.id,l.domaine limit 64`, [organisation,[...destinataires.keys()]]);
  for (const { cible } of rows) await destinataires.get(cible)!(pool,organisation);
}
