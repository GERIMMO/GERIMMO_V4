import "server-only";
import type { Pool, PoolClient } from "pg";

type Evenement = {
  id: string;
  organization_id: string;
  type: string;
  version: number;
  donnees: Record<string, string>;
};

// Une transaction par destinataire. Aucun appel réseau dans l'action.
export async function traiterUneLivraison(
  pool: Pool,
  organisation: string,
  domaine: string,
  type: string,
  action: (db: PoolClient, evenement: Evenement) => Promise<void>,
  evenementId?: string,
) {
  const db = await pool.connect();
  let detruire = false;
  try {
    await db.query("begin");
    const { rows: [fait] } = await db.query<Evenement>(
      `select e.id, e.organization_id, e.type, e.version, e.donnees
       from socle.livraisons l join socle.evenements e
         on (e.organization_id, e.id) = (l.organization_id, l.evenement_id)
       where l.organization_id = $1 and l.domaine = $2 and e.type = $3
         and e.version = 1 and l.etat = 'attente'
         and ($4::uuid is null or e.id = $4)
       order by e.cree_le, e.id limit 1 for update of l skip locked`,
      [organisation, domaine, type, evenementId ?? null],
    );
    if (!fait) {
      await db.query("commit");
      return "vide";
    }

    const id = fait.id;
    await db.query("savepoint traitement");
    let etat = "succes";
    try {
      await action(db, fait);
    } catch {
      // L'erreur reçue peut contenir des données personnelles. Le journal conserve
      // l'état, l'identifiant du fait et le destinataire, jamais le message brut.
      // Annuler les effets partiels sans perdre le verrou ni la trace.
      await db.query("rollback to savepoint traitement");
      etat = "echec";
    }
    await db.query(
      `with changement as (
         update socle.livraisons set etat = $4, tentatives = tentatives + 1
         where organization_id = $1 and evenement_id = $2 and domaine = $3
         returning organization_id, evenement_id, domaine, etat
       )
       insert into socle.journal(organization_id, evenement_id, domaine, etat)
       select * from changement`,
      [organisation, id, domaine, etat],
    );
    await db.query("commit");
    return etat;
  } catch (erreur) {
    await db.query("rollback").catch(() => { detruire = true; });
    throw erreur;
  } finally {
    db.release(detruire);
  }
}
