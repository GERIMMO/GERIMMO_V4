import "server-only";
import type { Pool, PoolClient } from "pg";
import { cible, consultation, type Consultation } from "./consultations-artisans";
import { compteConnecte } from "./droits-bail";
import { dansTransaction } from "./transaction";

type Seuil = { centimes: number | null; version: number };

// À lire sous le verrou commun de consultation, après contrôle du propriétaire.
async function dernierSeuil(db: PoolClient, c: Consultation) {
  const { rows: [s] } = await db.query(
    `select version,centimes,fixe_par from socle.seuils_delegation
      where organization_id=$1 and incident_id=$2 order by version desc limit 1`, cible(c));
  return s ? { version: Number(s.version), centimes: Number(s.centimes), auteur: String(s.fixe_par) }
    : { version: 0, centimes: null, auteur: null };
}

export async function consultationAvecSeuil(db: PoolClient, c: Consultation, compte: string) {
  if (!compte) throw new Error("Accès refusé.");
  const fiche = await consultation(db, c, compte);
  const { centimes, version } = await dernierSeuil(db, c);
  return { jour: fiche.jour, qualificationId: fiche.qualificationId, seuil: { centimes, version } };
}

export async function lireSeuil(pool: Pool, dossier: Consultation): Promise<Seuil> {
  const c = { ...dossier };
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => (await consultationAvecSeuil(db, c, compte)).seuil);
}

export async function fixerSeuil(pool: Pool, dossier: Consultation, centimes: number, versionLue: number): Promise<Seuil> {
  const c = { ...dossier };
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await consultation(db, c, compte);
    if (!Number.isSafeInteger(centimes) || centimes < 0 || !Number.isSafeInteger(versionLue) || versionLue < 0) {
      throw new Error("Seuil ou version invalide.");
    }
    const actuel = await dernierSeuil(db, c);
    // Même auteur, même saisie et même état initial après une réponse perdue.
    if (actuel.version === versionLue + 1 && actuel.centimes === centimes && actuel.auteur === compte) {
      return { centimes, version: actuel.version };
    }
    if (actuel.version !== versionLue) throw new Error("Relisez le seuil en vigueur.");
    const active = await db.query(
      `select 1 from socle.missions_artisans where organization_id=$1 and incident_id=$2
        and reponse is distinct from 'refusee'`, cible(c));
    if (active.rowCount) throw new Error("Mission déjà attribuée.");
    if (actuel.centimes === centimes) return { centimes, version: actuel.version };
    const version = versionLue + 1;
    await db.query(
      `insert into socle.seuils_delegation(organization_id,incident_id,version,centimes,fixe_par)
       values ($1,$2,$3,$4,$5)`, [...cible(c), version, centimes, compte]);
    return { centimes, version };
  });
}
