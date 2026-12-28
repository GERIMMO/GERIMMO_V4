import "./service-rappels";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { planningTest, plages } from "../../socle/banc-planning";
import { echeanceRappel, type Destinataire } from "@/domaines/09-rendez-vous/rappels";
import { annulerDate, demanderReport, repondreReport, voirReport } from "@/socle/reports";
import {
  preparerRappels, simulerRappel, livrerCongePlanning, type SimulationRappels,
} from "@/socle/rappels-planning";

const date = (d: string) => new Date(d);
test.each([
  ["2027-03-21T23:00:00Z","2027-03-28T22:15:00Z","j7"],
  ["2027-03-28T21:59:00Z","2027-03-28T22:15:00Z","veille"],
  ["2027-03-28T22:00:00Z","2027-03-28T22:15:00Z",null],
  ["2027-10-24T22:30:00Z","2027-10-31T23:30:00Z","j7"],
  ["2027-10-30T22:15:00Z","2027-10-31T23:30:00Z","veille"],
  ["2027-10-31T23:01:00Z","2027-10-31T23:30:00Z",null],
])("jour exact de Paris à %s", (maintenant,debut,attendu) => {
  expect(echeanceRappel(date("2027-01-03T15:00:00Z"),date(debut!),date(maintenant!))).toBe(attendu);
});
test("confirmation tardive, aucun rattrapage de J−7 et veille conservée", () => {
  const rdv = date("2027-04-15T08:00:00Z");
  const accord = date("2027-04-08T06:00:00Z");
  expect(echeanceRappel(accord,rdv,date("2027-04-08T10:00:00Z"))).toBeNull();
  expect(echeanceRappel(accord,rdv,date("2027-04-09T10:00:00Z"))).toBeNull();
  expect(echeanceRappel(accord,rdv,date("2027-04-14T10:00:00Z"))).toBe("veille");
  expect(echeanceRappel(accord,rdv,date("2027-04-15T10:00:00Z"))).toBeNull();
});

async function situation(pool: Pool) {
  const t = await planningTest(pool);
  await t.proposer();
  session.compte = t.b.locataire;
  const ancien = (await t.deposer()).confirme!;
  let maintenant = new Date();
  const avancer = (jours: number, debut = ancien.debut) => {
    maintenant = new Date(Date.parse(debut) - jours * 86400000);
  };
  avancer(7);
  const recus = new Set<string>();
  const banc: SimulationRappels = {
    maintenant: () => maintenant,
    reglage: async () => true,
    autorise: async () => true,
    presenceApresConge: async () => false,
    simuler: async cle => { recus.add(cle); },
  };
  const preparer = () => preparerRappels(pool,t.mission,banc.maintenant);
  const traiter = (id: string, ticket?: string) => simulerRappel(pool,t.mission,id,banc,ticket);
  const journal = async (id: string) => (await pool.query(
    "select etat,ticket from socle.traces_rappels where organization_id=$1 and rappel_id=$2 order by numero",
    [t.org,id])).rows;
  const cle = async (role: Destinataire) => (await preparer()).find(r => r.role === role)!.id;
  return { ...t, ancien, banc, recus, avancer, preparer, traiter, journal, cle };
}

test.skipIf(!url)("rappels SQL, préparation et reprise après réponse perdue, une trace métier par destinataire", () => avecBase(async pool => {
  const t = await situation(pool);
  const [a,b] = await Promise.all([t.preparer(),t.preparer()]);
  expect(a).toEqual(b);
  expect(a.map(r => r.role)).toEqual(["artisan","locataire"]);
  const artisan = a[0].id, locataire = a[1].id;
  const simuler = t.banc.simuler;
  t.banc.simuler = async cle => {
    await simuler(cle);
    throw new Error("Échec du banc. Ne pas journaliser ce texte.");
  };
  expect(await t.traiter(locataire)).toBe("echec");
  expect(await t.preparer()).toEqual([a[0]]);
  await expect(t.traiter(locataire)).rejects.toThrow("Ticket");
  await expect(t.traiter(locataire,"adresse@test.invalid")).rejects.toThrow("Ticket");
  t.banc.simuler = simuler;
  expect(await Promise.all([t.traiter(locataire,"R3-REPRISE"),t.traiter(locataire,"R3-REPRISE")]))
    .toEqual(["simule","simule"]);
  expect(await t.journal(locataire)).toEqual([{ etat: "attente",ticket: null },{ etat: "echec",ticket: null },
    { etat: "simule",ticket: "R3-REPRISE" }]);
  expect(t.recus.size).toBe(1);
  expect(await Promise.all([t.traiter(artisan),t.traiter(artisan)])).toEqual(["simule","simule"]);
  expect(await t.preparer()).toEqual([]);
  expect(t.recus.size).toBe(2);

  t.avancer(1);
  const veille = await t.preparer();
  expect(veille).toHaveLength(2);
  for (const r of veille) expect(await t.traiter(r.id)).toBe("simule");
  expect(t.recus.size).toBe(4);
  expect(await t.preparer()).toEqual([]);
  const faits = await pool.query("select etat from socle.rappels_planning where organization_id=$1", [t.org]);
  expect(faits.rows.map(l => l.etat)).toEqual(Array(4).fill("simule"));
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221170924_socle_rappels_planning.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("locataire en premier, un rappel par personne et aucun échange de compte", () => avecBase(async pool => {
  const t = await planningTest(pool);
  session.compte = t.b.locataire;
  await t.deposer();
  session.compte = t.a.compte;
  const rdv = (await t.proposer()).confirme!;
  await preparerRappels(pool,t.mission,() => new Date(Date.parse(rdv.debut) - 7 * 86400000));
  const { rows } = await pool.query(
    `select destinataire, compte_id from socle.rappels_planning
      where organization_id=$1 and creneau_id=$2 order by destinataire`, [t.org,rdv.id]);
  expect(rows).toEqual([
    { destinataire: "artisan", compte_id: t.a.compte },
    { destinataire: "locataire", compte_id: t.b.locataire },
  ]);
}));

test.skipIf(!url)("R3, interrupteur fermé et retrait d’autorisation après préparation", () => avecBase(async pool => {
  const t = await situation(pool);
  const locataire = await t.cle("locataire"), artisan = await t.cle("artisan");
  // Le réglage local par défaut est fermé, aucun réglage partagé n’est écrit.
  delete t.banc.reglage;
  expect(await t.traiter(artisan)).toBe("suspendu");
  t.banc.reglage = async () => false;
  expect(await t.traiter(locataire)).toBe("suspendu");
  expect(t.recus.size).toBe(0);
  t.banc.reglage = async () => true;
  t.banc.autorise = async (_,role) => role === "artisan";
  expect(await t.traiter(locataire)).toBe("suspendu");
  expect(await t.traiter(artisan)).toBe("simule");
  expect(await t.preparer()).toEqual([{ id: locataire,role: "locataire" }]);
  t.banc.autorise = async () => true;
  expect(await t.traiter(locataire)).toBe("simule");
  expect((await t.journal(locataire)).map(l => l.etat)).toEqual(["attente","suspendu","simule"]);
}));

test.skipIf(!url)("R3, congé annoncé avant livraison et vérification de l’occupation sans annuler", () => avecBase(async pool => {
  const t = await situation(pool);
  const locataire = await t.cle("locataire");
  const conge = randomUUID();
  await pool.query("select socle.emettre($1,'conge.enregistre',$2,$3)", [t.org,conge,{ conge_id: conge,bail_id: t.b.bailId }]);
  expect(await t.traiter(locataire)).toBe("suspendu");
  expect(await livrerCongePlanning(pool,t.org)).toBe("succes");
  expect(await livrerCongePlanning(pool,t.org)).toBe("vide");
  expect(await t.traiter(locataire)).toBe("suspendu");
  expect((await t.consulter()).confirme).toEqual(t.ancien);
  expect(t.recus.size).toBe(0);
  t.banc.presenceApresConge = async (compte,id,jour) => compte === t.b.locataire && id === conge && jour === t.ancien.debut.slice(0,10);
  expect(await t.traiter(locataire)).toBe("simule");
  t.avancer(1);
  const prochaine = await t.cle("locataire");
  await pool.query("update public.baux set date_fin=public.aujourdhui_paris()+2 where organization_id=$1 and id=$2",
    [t.org,t.b.bailId]);
  expect(await t.traiter(prochaine)).toBe("suspendu");
}));

test.skipIf(!url)("R3, adresse non vérifiée, bail inaccessible et rappel d’une autre organisation", () => avecBase(async pool => {
  const t = await situation(pool);
  const u = await situation(pool);
  const id = await t.cle("locataire");
  await expect(u.traiter(id)).rejects.toThrow("introuvable");
  await pool.query("update auth.users set email_confirmed_at=null where id=$1",[t.b.locataire]);
  expect(await t.traiter(id)).toBe("suspendu");
  expect(await t.traiter(await t.cle("artisan"))).toBe("simule");
  await pool.query("update auth.users set email_confirmed_at=now() where id=$1",[t.b.locataire]);
  await pool.query("update public.memberships set status='inactive' where organization_id=$1 and account_id=$2",
    [t.org,t.b.locataire]);
  expect(await t.traiter(id)).toBe("suspendu");
  expect(t.recus.size).toBe(1);
  for (const table of ["conges_planning","rappels_planning","traces_rappels"]) {
    const nom = "socle." + table;
    expect((await pool.query("select relrowsecurity from pg_class where oid=$1::regclass",[nom])).rows[0].relrowsecurity).toBe(true);
    for (const role of ["anon","authenticated","service_role"]) {
      expect((await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') as acces",[role,nom])).rows[0].acces).toBe(false);
    }
  }
}));

test.skipIf(!url)("R3, report après préparation, seuls les rappels du nouveau rendez-vous restent valables", () => avecBase(async pool => {
  const t = await situation(pool);
  const anciens = await t.preparer();
  const d = { ...plages(30), initial: t.ancien.id, motif: "Absence" };
  await demanderReport(pool,t.mission,d);
  session.compte = t.a.compte;
  const choix = (await voirReport(pool,t.mission,"artisan")).demande!.dates[0];
  expect(await repondreReport(pool,t.mission,{ action: "accepter", demande: d.cle, choix: choix.id })).toBe("accepte");
  for (const r of anciens) expect(await t.traiter(r.id)).toBe("obsolete");
  t.avancer(7,choix.debut);
  const nouveaux = await t.preparer();
  expect(nouveaux).toHaveLength(2);
  const verifications = new Set<string>();
  t.banc.autorise = async compte => { verifications.add(compte); return true; };
  for (const r of nouveaux) expect(await t.traiter(r.id)).toBe("simule");
  expect(verifications).toEqual(new Set([t.b.locataire,t.a.compte]));
  expect(t.recus.size).toBe(2);
}));

test.skipIf(!url)("R3, annulation et démarrage non livré neutralisent les rappels en attente", () => avecBase(async pool => {
  const t = await situation(pool);
  const id = await t.cle("locataire");
  await annulerDate(pool,t.mission,t.ancien.id,"Indisponible");
  expect(await t.traiter(id)).toBe("obsolete");
  const u = await situation(pool);
  const artisan = await u.cle("artisan");
  session.compte = u.a.compte;
  await u.livrer();
  await u.commencer(u.ancien.id);
  expect(await u.traiter(artisan)).toBe("obsolete");
  expect(u.recus.size + t.recus.size).toBe(0);
}));

test.skipIf(!url)("R3, aucune simulation du rappel périmé après une panne", () => avecBase(async pool => {
  const t = await situation(pool);
  const id = await t.cle("locataire");
  t.banc.simuler = async () => { throw new Error("Panne"); };
  expect(await t.traiter(id)).toBe("echec");
  t.avancer(6);
  expect(await t.traiter(id,"R3-DELAI")).toBe("obsolete");
  expect(await t.preparer()).toEqual([]);
  expect(t.recus.size).toBe(0);
}));
