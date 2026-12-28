import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { avecBase, logement, nouveauCompte, session, url } from "../../socle/banc-intervention";
import { missionTest } from "../../socle/banc-missions";
import { livrerSuivi } from "@/socle/suivi-incidents";
import { livrerRetourArtisan } from "@/socle/receptions-incidents";
import { delaiAtteint, verifierReponse, type ChoixTravaux } from "@/domaines/07-incidents/reponse-travaux";
import { avisTravaux, appliquerEcheance, repondreTravaux } from "@/socle/reponses-travaux";
import { rattraperEcheances } from "@/socle/interventions/echeances";
import { executer } from "@/socle/interventions/commandes";

const accord = { reponse: "accord" } as const;
const reserves = { reponse: "reserves", motif: "Joint toujours humide" } as const;
test("sept jours • avant, à la microseconde exacte et après, aucun choix tacite dans le formulaire", () => {
  expect([0.000001,0,-0.000001].map(delaiAtteint)).toEqual([false,true,true]);
  for (const saisie of [{ reponse: "tacite" },{ ...reserves,motif: " " },{ ...accord,date: "2020-01-01" }]) {
    expect(() => verifierReponse(saisie as ChoixTravaux)).toThrow();
  }
});

async function scenario(pool: Pool, colocation = false) {
  const t = await missionTest(pool);
  const { b } = t;
  await t.repondre({ accepte: true });
  await t.planifier();
  await t.commencer();
  await t.finir();
  const personne = randomUUID();
  const coloc = await nouveauCompte(pool,b.org,"locataire");
  if (colocation) {
    await pool.query("insert into public.persons(id,organization_id,account_id,nom,prenom) values ($1,$2,$3,'Test','Colocataire')",
      [personne,b.org,coloc]);
    await pool.query("insert into public.bail_personnes(organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')",
      [b.org,b.bailId,personne]);
  }
  for (const nature of ["artisan.choisi","intervention.acceptee","intervention.planifiee"] as const) {
    expect(await livrerSuivi(pool,b.org,nature)).toBe("succes");
  }
  expect(await livrerRetourArtisan(pool,b.org,"compte_rendu.a_reexaminer")).toBe("succes");
  session.compte = b.locataire;
  const voir = () => avisTravaux(pool,b.dossier,"locataire");
  const agir = (choix: ChoixTravaux) => repondreTravaux(pool,b.dossier,choix);
  const horloge = () => rattraperEcheances(pool,b.org);
  const nombres = async () => (await pool.query(
    `select (select count(*)::int from socle.evenements where organization_id=$1 and type='intervention.terminee') fins,
      (select count(*)::int from socle.validations_missions where organization_id=$1) retours,
      (select count(*)::int from socle.evenements where organization_id=$1 and type='facture.validee') factures`,
    [b.org])).rows[0];
  // Seul le banc avance les invitations en attente. L’API ne reçoit jamais d’heure.
  const expirer = () => pool.query(
    "update socle.reponses_travaux set echeance=clock_timestamp() where organization_id=$1 and reponse is null",[b.org]);
  return { ...b,voir,agir,horloge,nombres,expirer,coloc,personne };
}

test.skipIf(!url)("accord explicite • aucune décision par le bailleur, une seule transmission même après coupure", () =>
  avecBase(async pool => {
    const b = await scenario(pool);
    const autre = await logement(pool);
    for (const compte of [b.bailleur,autre.locataire]) {
      session.compte = compte;
      await expect(b.agir(accord)).rejects.toThrow("refusé");
      await expect(b.voir()).rejects.toThrow("refusé");
    }
    session.compte = b.locataire;
    const coupure = async () => { throw new Error("Hors ligne"); };
    await expect(executer(pool,{ action: "avisTravaux", dossier: b.dossier, choix: accord },coupure))
      .rejects.toThrow("Hors ligne");
    expect(await b.nombres()).toEqual({ fins: 1, retours: 0, factures: 0 });
    await Promise.all([b.agir(accord),b.agir(accord)]);
    await b.horloge();
    expect(await b.voir()).toMatchObject({ etat: "accord", peutRepondre: false });
    expect(await b.nombres()).toEqual({ fins: 1, retours: 1, factures: 0 });
    await expect(b.agir(reserves)).rejects.toThrow("indisponible");
  }));

test.skipIf(!url)("silence • sept jours depuis la première réception, reprise et un seul retour malgré deux horloges", () =>
  avecBase(async pool => {
    const b = await scenario(pool);
    const delai = await pool.query(
      `select r.echeance=s.recu_le+interval '168 hours' exact from socle.reponses_travaux r
       join socle.receptions_incidents s on r.organization_id=s.organization_id and s.evenement_id=r.compte_rendu_id
       where r.organization_id=$1`,[b.org]);
    expect(delai.rows).toEqual([{ exact: true }]);
    expect(await b.voir()).toMatchObject({ etat: "attente", peutRepondre: true });
    expect(await appliquerEcheance(pool,b.dossier)).toBe(false);
    await b.expirer();
    await expect(b.agir(accord)).rejects.toThrow("indisponible");
    expect((await Promise.all([b.horloge(),b.horloge()])).map(r => r.validees).sort()).toEqual([0,1]);
    expect(await b.horloge()).toEqual({ validees: 0, echecs: 0 });
    expect(await b.voir()).toMatchObject({ etat: "tacite", peutRepondre: false });
    expect(await b.nombres()).toEqual({ fins: 1, retours: 1, factures: 0 });
    await expect(pool.query(readFileSync("supabase/retours-arriere/20261222140933_socle_reponses_travaux.retour.sql","utf8")))
      .rejects.toThrow("Retour refusé");
  }));

test.skipIf(!url)("une réserve bloque le silence de l’autre occupant et son motif reste privé", () =>
  avecBase(async pool => {
    const b = await scenario(pool,true);
    await Promise.all([b.agir(reserves),b.agir(reserves)]);
    session.compte = b.coloc;
    await b.expirer();
    expect(await b.horloge()).toEqual({ validees: 0, echecs: 0 });
    expect(await appliquerEcheance(pool,b.dossier)).toBe(false);
    expect(await b.voir()).toMatchObject({ etat: "reserves", motifs: [], peutRepondre: false });
    session.compte = b.bailleur;
    expect((await avisTravaux(pool,b.dossier,"bailleur"))?.motifs).toEqual([reserves.motif]);
    expect(await b.nombres()).toEqual({ fins: 0, retours: 0, factures: 0 });
    const trace = await pool.query(
      `select j.*,e.donnees from socle.journal j join socle.evenements e
         on e.organization_id=j.organization_id and e.id=j.evenement_id where j.organization_id=$1`,[b.org]);
    expect(JSON.stringify(trace.rows)).not.toContain(reserves.motif);
    const securite = await pool.query(
      `select relrowsecurity and not has_table_privilege('authenticated',oid,'select, insert, update, delete')
         and not has_table_privilege('anon',oid,'select, insert, update, delete')
         and not has_table_privilege('service_role',oid,'select, insert, update, delete') protegee
       from pg_class where oid='socle.reponses_travaux'::regclass`);
    expect(securite.rows).toEqual([{ protegee: true }]);
  }));

test.skipIf(!url)("le départ d’un colocataire suspend le délai, même après l’accord d’un autre", () =>
  avecBase(async pool => {
    const b = await scenario(pool,true);
    await b.agir(accord);
    expect(await b.nombres()).toEqual({ fins: 0, retours: 0, factures: 0 });
    await pool.query("update public.bail_personnes set date_depart=public.aujourdhui_paris() where person_id=$1",[b.personne]);
    await b.expirer();
    expect(await appliquerEcheance(pool,b.dossier)).toBe(false);
    expect(await b.voir()).toMatchObject({ etat: "suspendu" });
    session.compte = b.coloc;
    await expect(b.voir()).rejects.toThrow("refusé");
    expect(await b.nombres()).toEqual({ fins: 0, retours: 0, factures: 0 });
  }));
