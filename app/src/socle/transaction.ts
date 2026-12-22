import "server-only";
import type { Pool, PoolClient } from "pg";

// La connexion est réservée uniquement pour les écritures locales.
// Tout effet externe attend la validation de la transaction.
export async function dansTransaction<T>(pool: Pool, action: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  let detruire = false;
  try {
    await db.query("begin");
    const resultat = await action(db);
    await db.query("commit");
    return resultat;
  } catch (erreur) {
    await db.query("rollback").catch(() => { detruire = true; });
    throw erreur;
  } finally {
    db.release(detruire);
  }
}
