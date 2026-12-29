import type { Client } from "pg";
import { expect } from "@playwright/test";

// L'organisation est créée exprès pour ce scénario. Vérifier la chaîne entière
// avant que le nettoyage du test ne retire ses données fictives.
export async function verifierLiensLoyers(db: Client, org: string, centimes: number) {
  const { rows } = await db.query(
    `select count(*)::int as nombre, sum(e.montant * 100)::int as centimes
       from public.fiscal_loyers_rapproches r
       join public.ecritures e on e.organization_id=r.organization_id and e.id=r.ecriture_id
         and e.encaissement_id=r.encaissement_id and e.categorie='loyer' and e.sens='recette'
       join socle.evenements f on f.organization_id=r.organization_id and f.type='ecriture.creee'
         and f.cle=e.id::text and f.donnees=jsonb_build_object('ecriture_id',e.id)
       join socle.livraisons l on l.organization_id=f.organization_id and l.evenement_id=f.id and l.domaine='06'
         and l.etat='succes' and l.tentatives=1
       join public.sci_references s on s.organization_id=r.organization_id and s.evenement_id=f.id
         and s.type=f.type and s.piece_id=e.id and s.lot_id=e.lot_id
       where r.organization_id=$1`, [org]);
  expect(rows).toEqual([{ nombre: 3, centimes }]);
}

export async function retirerLiensLoyers(db: Client, org: string) {
  const { rows: [base] } = await db.query("select current_database() nom");
  if (!/^gerimmo_ci_(?:[a-z_]+_api|investisseur_mois)$/.test(base.nom)) throw new Error("Base locale attendue.");
  await db.query("delete from public.sci_references where organization_id=$1", [org]);
  await db.query("delete from public.fiscal_loyers_rapproches where organization_id=$1", [org]);
  await db.query("delete from socle.sources_livre where organization_id=$1", [org]);
  await db.query("delete from socle.journal where organization_id=$1", [org]);
  await db.query("delete from socle.livraisons where organization_id=$1", [org]);
  await db.query("delete from socle.evenements where organization_id=$1", [org]);
}
