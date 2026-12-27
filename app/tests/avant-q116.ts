import { readFileSync } from "node:fs";
import type { Client } from "pg";

const nom = "20261227174000_refus_tiers_bail_couple";
export const appliquerQ116 = readFileSync(`supabase/migrations/${nom}.sql`, "utf8");
export const retirerQ116 = readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8");

// Dans la transaction annulée du test, reproduire une entrée antérieure à Q116.
// Les contrôles de départ, de garantie et de nouvelle signature s'exécutent ensuite
// avec la nouvelle règle en place, sur les mêmes personnes.
export async function avantQ116<T>(db: Client, creer: () => Promise<T>) {
  await db.query(retirerQ116);
  const resultat = await creer();
  await db.query(appliquerQ116);
  return resultat;
}
