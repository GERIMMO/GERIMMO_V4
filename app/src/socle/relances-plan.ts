import "server-only";
import type { PoolClient } from "pg";
import { actualiserRelance, verifierAvantRemise, type Bareme, type FileRelances,
  type IntentionRelance, type Reste } from "@/domaines/01-location/relances";
import type { ContexteBail } from "@/domaines/01-location/acces";

type Cycle = { organisationId: string; bailId: string; cycleId: string };

// Le bail est verrouillé pendant le calcul, la relecture et la simulation.
// Un nouveau calcul peut réduire ou annuler une intention, jamais rejouer
// un palier déjà remis. Aucun appel réseau dans cette transaction.
export async function relancesPlan(
  db: PoolClient, contexte: ContexteBail, cycle: Cycle, aujourdhui: string, bareme: Bareme | null,
  restes: Reste[], simulation?: IntentionRelance,
) {
  const { organisationId, bailId, cycleId } = cycle;
  const cle = [organisationId,bailId,cycleId];
  const { rows } = await db.query<{ palier: IntentionRelance["palier"] }>(
    `select palier from socle.relances_plan where organization_id=$1 and bail_id=$2 and cycle_id=$3
     and etat='simulee' order by preparee_le`,cle);
  const simulees = rows.map(r => r.palier);
  const file: FileRelances = {
    async actualiser(_,calcul) {
      const intention = calcul({ organisationId,bailId,cycleId,aujourdhui,bareme,restes,envoyes:simulees });
      await db.query(`update socle.relances_plan set etat='annulee',modifiee_le=clock_timestamp()
        where organization_id=$1 and bail_id=$2 and cycle_id=$3 and etat='attente'
        and palier is distinct from $4`, [...cle,intention?.palier ?? null]);
      if (intention) {
        await db.query(`insert into socle.relances_plan as r
          (organization_id,bail_id,cycle_id,palier,montant_centimes,etat) values ($1,$2,$3,$4,$5,'attente')
          on conflict (organization_id,bail_id,cycle_id,palier) do update
          set etat='attente', montant_centimes=excluded.montant_centimes, modifiee_le=clock_timestamp()
          where r.etat='annulee' or (r.etat='attente' and r.montant_centimes<>excluded.montant_centimes)`,
        [...cle,intention.palier,intention.montantCentimes]);
      }
      return intention;
    },
  };
  if (!simulation) {
    const intention = await actualiserRelance(contexte,{ organisationId,bailId },file);
    return { intention, simulees };
  }
  const relue = await verifierAvantRemise(contexte,simulation,file);
  if (!relue) return null;
  await db.query(`update socle.relances_plan set etat='simulee',modifiee_le=clock_timestamp()
    where organization_id=$1 and bail_id=$2 and cycle_id=$3 and palier=$4 and etat='attente'`,
  [...cle,relue.palier]);
  return { intention: relue, simulees: [...simulees,relue.palier] };
}
