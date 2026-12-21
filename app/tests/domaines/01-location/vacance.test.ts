import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { avecBase, nouveauCompte, session } from "./banc-signature";
import { bailDeTest, url } from "./banc-paiement";
import { observations } from "./banc-occupation";
import { dateVacance } from "@/domaines/01-location/vacance";
import { actualiserOccupation } from "@/socle/occupation-lot";

async function situation(pool: Pool) {
  const bailleur = randomUUID();
  session.compte = bailleur;
  const c = await bailDeTest(pool, bailleur);
  const { rows: [b] } = await pool.query(
    "select lot_id,locataire_principal,public.aujourdhui_paris()::text as jour from public.baux where id=$1", [c.bailId]);
  const cible = { ...c, lotId: b.lot_id as string };
  const principal = b.locataire_principal as string;
  return { ...observations(pool, cible, b.jour), bailleur, cible, principal, jour: b.jour as string };
}

test("un lot sans occupant identifié ne constitue pas une preuve de vacance", () => {
  expect(dateVacance([], [])).toBeNull();
  const bail = { organisationId: "ici", lotId: "lot", bailId: "bail", debut: "2025-01-01", personnes: [] };
  expect(dateVacance([bail], [{ nature: "cles", bailId: "bail", personneId: null, le: "2025-03-01" }])).toBeNull();
});

test.skipIf(!url)("vacance SQL, R9, le départ de A ne suffit pas, B et les dernières clés libèrent une seule fois", () => avecBase(async pool => {
  const b = await situation(pool);
  const { organisationId, bailId, lotId } = b.cible;
  const a = randomUUID();
  await pool.query("insert into public.persons(id,organization_id,nom,prenom) values ($1,$2,'Test','A')", [a, organisationId]);
  await pool.query("insert into public.bail_personnes(organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')",
    [organisationId, bailId, a]);
  expect(await b.enregistrer()).toBeNull();
  const depart = b.preuve(a);
  expect(await b.enregistrer(depart)).toBeNull();
  expect(await b.enregistrer(depart)).toBeNull();
  expect(await b.enregistrer(b.preuve(null))).toBeNull();
  expect(await b.faits()).toEqual([]);
  const dernier = b.preuve(b.principal);
  const [un, deux] = await Promise.all([b.enregistrer(dernier), b.enregistrer(dernier)]);
  expect(un).toBeTruthy();
  expect(deux).toBe(un);
  expect(await b.enregistrer()).toBe(un);
  const [cycle] = await b.cycles();
  expect(cycle).toMatchObject({ evenement_id: un, revision: "1", vacant_le: b.jour, bail_suivant_id: null });
  expect(await b.faits()).toEqual([{ id: un, cle: cycle.id, donnees: { lot_id: lotId } }]);
  const { rows } = await pool.query("select domaine from socle.livraisons where evenement_id=$1 order by domaine", [un]);
  expect(rows.map(l => l.domaine)).toEqual(["03", "11"]);
  expect((await pool.query("select 1 from socle.restitutions_depot where organization_id=$1", [organisationId])).rowCount).toBe(0);
}));

test.skipIf(!url).each([true, false])("vacance SQL, clés en premier %s, la date retenue est celle du dernier fait", clesAvant => avecBase(async pool => {
  const b = await situation(pool);
  const cles = b.preuve(null, "2024-06-01");
  const depart = b.preuve(b.principal, "2024-05-30");
  expect(await b.enregistrer(clesAvant ? cles : depart)).toBeNull();
  expect(await b.faits()).toEqual([]);
  const id = await b.enregistrer(clesAvant ? depart : cles);
  expect(id).toBeTruthy();
  expect(await b.enregistrer(cles)).toBe(id);
  expect(await b.enregistrer(depart)).toBe(id);
  expect(await b.cycles()).toMatchObject([{ vacant_le: "2024-06-01" }]);
  expect(await b.faits()).toHaveLength(1);
}));

test.skipIf(!url)("vacance SQL, les deux derniers faits simultanés ne perdent aucune preuve", () => avecBase(async pool => {
  const b = await situation(pool);
  const resultats = await Promise.all([b.enregistrer(b.preuve(null)), b.enregistrer(b.preuve(b.principal))]);
  expect(resultats.filter(Boolean)).toHaveLength(1);
  expect(await b.faits()).toHaveLength(1);
  expect((await pool.query("select 1 from socle.preuves_occupation where organization_id=$1", [b.cible.organisationId])).rowCount).toBe(2);
}));

test.skipIf(!url)("vacance SQL, deux cycles du même logement, un ancien rejeu ne clôture pas la nouvelle offre", () => avecBase(async pool => {
  const b = await situation(pool);
  const depart = b.preuve(b.principal, "2024-02-01");
  await b.enregistrer(depart);
  const premier = await b.enregistrer(b.preuve(null, "2024-02-02"));
  const { organisationId, lotId, bailId } = b.cible;
  const autre = { ...b.cible, bailId: randomUUID() };
  const locataire = randomUUID();
  // Le lot reste loué après le changement de bail. Le contrôle historique
  // exige que l'ancien départ et la nouvelle location soient atomiques.
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("update public.baux set etat='termine',date_sortie_reelle='2024-02-01' where id=$1", [bailId]);
    await db.query("insert into public.persons(id,organization_id,nom,prenom) values ($1,$2,'Test','B')", [locataire, organisationId]);
    await db.query(`insert into public.baux(id,organization_id,lot_id,type,etat,loyer_hc,charges,date_debut,locataire_principal)
      values ($1,$2,$3,'nu','actif',800,100,'2024-04-01',$4)`, [autre.bailId, organisationId, lotId, locataire]);
    await db.query("commit");
  } catch (erreur) {
    await db.query("rollback");
    throw erreur;
  } finally { db.release(); }
  const suivant = observations(pool, autre, b.jour);
  expect(await suivant.enregistrer()).toBeNull();
  expect(await b.enregistrer(depart)).toBe(premier);
  expect(await suivant.enregistrer(suivant.preuve(locataire))).toBeNull();
  const second = await suivant.enregistrer(suivant.preuve(null));
  expect(second).toBeTruthy();
  expect(second).not.toBe(premier);
  expect(await b.enregistrer(depart)).toBe(premier);
  const cycles = await b.cycles();
  expect(cycles).toMatchObject([
    { revision: "1", evenement_id: premier, bail_suivant_id: autre.bailId },
    { revision: "2", evenement_id: second, bail_suivant_id: null },
  ]);
  expect(await b.faits()).toEqual(cycles.map(c => ({ id: c.evenement_id, cle: c.id, donnees: { lot_id: lotId } })));
}));

test.skipIf(!url)("vacance SQL, deux baux de chambre du même lot attendent chacun leurs clés et leur occupant", () => avecBase(async pool => {
  const b = await situation(pool);
  const { organisationId } = b.cible;
  const lotId = randomUUID();
  const db = await pool.connect();
  const contrats = ["Cour", "Rue"].map(nom => ({ nom, personne: randomUUID(), bailId: randomUUID() }));
  try {
    await db.query("begin");
    await db.query(`insert into public.lots(id,organization_id,bien_id,nom,etat,surface_m2,colocation_loyer_reference)
      select $1,organization_id,bien_id,'Deux chambres','loue',60,900 from public.lots where id=$2`, [lotId, b.cible.lotId]);
    await db.query(`insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut)
      select organization_id,$1,person_id,100,'2024-01-01' from public.detentions where lot_id=$2`, [lotId, b.cible.lotId]);
    for (const c of contrats) {
      const { rows: [chambre] } = await db.query(
        `insert into public.lot_chambres(organization_id,lot_id,nom,surface_m2,volume_m3,description,espaces_partages)
         values($1,$2,$3,12,30,'Porte','Cuisine') returning id`, [organisationId, lotId, c.nom]);
      await db.query("insert into public.persons(id,organization_id,nom,prenom) values ($1,$2,'Test',$3)",
        [c.personne, organisationId, c.nom]);
      await db.query(`insert into public.baux(id,organization_id,lot_id,type,etat,loyer_hc,charges,date_debut,locataire_principal,chambre_id)
        values ($1,$2,$3,'colocation','actif',450,50,'2024-04-01',$4,$5)`, [c.bailId, organisationId, lotId, c.personne, chambre.id]);
    }
    await db.query("commit");
  } catch (erreur) {
    await db.query("rollback");
    throw erreur;
  } finally { db.release(); }
  const [cour, rue] = contrats.map(c => observations(pool, { organisationId, lotId, bailId: c.bailId }, b.jour));
  expect(await cour.enregistrer(cour.preuve(contrats[0].personne))).toBeNull();
  expect(await cour.enregistrer(cour.preuve(null))).toBeNull();
  expect(await rue.enregistrer(rue.preuve(contrats[1].personne))).toBeNull();
  expect(await b.faits()).toEqual([]);
  const id = await rue.enregistrer(rue.preuve(null));
  expect(id).toBeTruthy();
  expect(await cour.enregistrer()).toBe(id);
  expect(await b.faits()).toHaveLength(1);
}));

test.skipIf(!url)("vacance SQL, aucun enregistrement sur preuve manquante, incohérente, contradictoire ou future", () => avecBase(async pool => {
  const b = await situation(pool);
  const p = b.preuve(b.principal);
  for (const modif of [{ verifie: false }, { le: "2020-01-01" }, { le: "2099-12-31" }, { le: "2025-02-30" }]) {
    await expect(b.enregistrer({ ...p, ...modif })).rejects.toThrow();
  }
  await expect(b.enregistrer(b.preuve(randomUUID()))).rejects.toThrow("Occupant");
  await expect(actualiserOccupation(pool, b.cible, { preuveId: p.preuveId, source: async () => null })).rejects.toThrow("Preuve");
  expect(await b.cycles()).toEqual([]);
  expect(await b.enregistrer(p)).toBeNull();
  await expect(b.enregistrer({ ...p, le: "2024-06-01" })).rejects.toThrow("contradictoire");
  await expect(b.enregistrer(b.preuve(b.principal))).rejects.toThrow("contradictoire");
  expect(await b.faits()).toEqual([]);
  await b.enregistrer(b.preuve(null));
  await expect(b.enregistrer(b.preuve(null))).rejects.toThrow("libéré");
  expect(await b.faits()).toHaveLength(1);
}));

test.skipIf(!url)("vacance SQL, R4, RLS sans droits clients et retour interdit dès le premier cycle", () => avecBase(async pool => {
  const b = await situation(pool);
  const autre = await situation(pool);
  for (const role of ["locataire", "garant"] as const) {
    session.compte = await nouveauCompte(pool, b.cible.organisationId, role);
    await expect(b.enregistrer()).rejects.toThrow("Accès");
  }
  session.compte = b.bailleur;
  await expect(autre.enregistrer()).rejects.toThrow("Accès");
  await expect(b.enregistrer(autre.preuve(null))).rejects.toThrow("Accès");
  await expect(actualiserOccupation(pool, { ...b.cible, lotId: autre.cible.lotId })).rejects.toThrow("Accès");
  expect(await b.cycles()).toEqual([]);
  for (const table of ["socle.cycles_occupation", "socle.baux_occupation", "socle.preuves_occupation"]) {
    for (const role of ["anon", "authenticated", "service_role"]) {
      const { rows } = await pool.query(`select relrowsecurity and not
        has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class where oid=$2::regclass`, [role, table]);
      expect(rows).toEqual([{ isole: true }]);
    }
  }
  await b.enregistrer();
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221142720_socle_cycles_occupation.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
  expect(await b.faits()).toEqual([]);
}));
