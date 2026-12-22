import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { CibleOccupation, ConstatOccupation } from "@/domaines/01-location/vacance";
import { actualiserOccupation } from "@/socle/occupation-lot";

export function observations(pool: Pool, cible: CibleOccupation, jour: string) {
  function preuve(personneId: string | null, le = jour): ConstatOccupation {
    const base = { ...cible, le, preuveId: randomUUID(), verifie: true };
    return personneId === null ? { ...base, nature: "cles", personneId } : { ...base, nature: "depart", personneId };
  }
  const enregistrer = (p?: ConstatOccupation) => actualiserOccupation(pool, cible, p && {
    preuveId: p.preuveId, source: async () => p,
  });
  const cycles = async () => (await pool.query(
    `select id,revision,vacant_le::text,evenement_id,bail_suivant_id from socle.cycles_occupation
      where organization_id=$1 and lot_id=$2 order by revision`, [cible.organisationId, cible.lotId])).rows;
  const faits = async () => (await pool.query(
    "select id,cle,donnees from socle.evenements where organization_id=$1 and type='lot.vacant' order by cree_le",
    [cible.organisationId])).rows;
  return { preuve, enregistrer, cycles, faits };
}
