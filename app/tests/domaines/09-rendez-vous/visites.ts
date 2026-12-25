import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { annulerVisite, livrerDemandeVisite, proposerVisite } from "@/domaines/09-rendez-vous/visites";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { jourFutur } from "../../socle/banc-planning";
import { exempleVisite } from "../../socle/visites";

function horaire() {
  const jour = jourFutur(15);
  return { debut: jour + "T10:00", fin: jour + "T10:30" };
}

test.skipIf(!url)("09-09 SQL, heure de Paris et droits du bailleur sur une place", () => avecBase(async pool => {
  const t = await exempleVisite(pool);
  const autre = await logement(pool);
  const heure = horaire();
  expect(() => proposerVisite(pool,t.place,{ debut: "2027-10-31T02:30", fin: "2027-10-31T03:30" }))
    .toThrow("ambiguë");
  session.compte = autre.bailleur;
  await expect(proposerVisite(pool,t.place,heure)).rejects.toThrow("Accès refusé");
  session.compte = t.b.bailleur;
  expect(await proposerVisite(pool,t.place,heure)).toBe(t.place.creneauId);
  expect(await proposerVisite(pool,t.place,heure)).toBe(t.place.creneauId);
  const { rows } = await pool.query(
    `select to_char(debut at time zone 'Europe/Paris','YYYY-MM-DD"T"HH24:MI') debut,
            to_char(fin at time zone 'Europe/Paris','YYYY-MM-DD"T"HH24:MI') fin
       from socle.plages_visites where organization_id=$1 and id=$2`,[t.org,t.place.creneauId]);
  expect(rows).toEqual([heure]);
  await t.emettre(t.donnees(),autre.organisationId);
  expect(await livrerDemandeVisite(pool,autre.organisationId)).toBe("echec");
  expect(await t.actives()).toEqual([]);
}));

test.skipIf(!url)("09-09 SQL, deux candidats, une visite puis une nouvelle place après annulation", () => avecBase(async pool => {
  const t = await exempleVisite(pool);
  await proposerVisite(pool,t.place,horaire());
  const recevoir = () => livrerDemandeVisite(pool,t.org);
  const a = t.donnees();
  const b = t.donnees();
  const id = await t.emettre(a);
  expect(await t.emettre(a)).toBe(id);
  await t.emettre(b);
  expect(await Promise.all([recevoir(),recevoir()])).toEqual(["succes","succes"]);
  expect(await recevoir()).toBe("vide");
  const [reservation] = await t.actives();
  expect([a.demande_id,b.demande_id]).toContain(reservation.demande_id);
  const autre = reservation.demande_id === a.demande_id ? b : a;
  const creneau_id = t.place.creneauId;
  const reponses = await t.reponses();
  expect(reponses).toHaveLength(2);
  expect(reponses).toEqual(expect.arrayContaining([
    { type: "visite.planifiee", donnees: { ...reservation, creneau_id } },
    { type: "visite.indisponible", donnees: { demande_id: autre.demande_id, creneau_id } },
  ]));
  const annuler = () => annulerVisite(pool,t.place,reservation.visite_id);
  session.compte = (await logement(pool)).bailleur;
  await expect(annuler()).rejects.toThrow("Accès refusé");
  expect(await t.actives()).toEqual([reservation]);
  session.compte = t.b.bailleur;
  await annuler();
  expect(await t.actives()).toEqual([]);
  const nouvelle = { ...autre, demande_id: randomUUID() };
  await t.emettre(nouvelle);
  expect(await recevoir()).toBe("succes");
  await annuler();
  expect(await t.emettre(a)).toBe(id);
  expect(await recevoir()).toBe("vide");
  const [suivante] = await t.actives();
  expect(suivante.demande_id).toBe(nouvelle.demande_id);
  expect(suivante.visite_id).not.toBe(reservation.visite_id);
  const faits = await t.reponses();
  expect(faits).toHaveLength(4);
  expect(faits).toContainEqual({ type: "visite.annulee", donnees: { ...reservation, creneau_id } });
  expect(faits).toContainEqual({ type: "visite.planifiee", donnees: { ...suivante, creneau_id } });
}));

test.skipIf(!url)("09-09 SQL, intervention ignorée et demande arrivée avant sa plage, reprise unique", () => avecBase(async pool => {
  const t = await exempleVisite(pool);
  const recevoir = () => livrerDemandeVisite(pool,t.org);
  const creneau_id = t.place.creneauId;
  await pool.query("select socle.emettre($1,'intervention.planifiee',$2,$3)",
    [t.org,creneau_id,{ intervention_id: randomUUID(), creneau_id }]);
  expect(await recevoir()).toBe("vide");
  const demande = await t.emettre();
  expect(await recevoir()).toBe("echec");
  expect(await t.actives()).toEqual([]);
  expect((await t.reponses()).map(f => f.type)).toEqual(["intervention.planifiee"]);
  await proposerVisite(pool,t.place,horaire());
  await pool.query("select socle.reprendre($1,$2,'09','T-09')",[t.org,demande]);
  expect(await recevoir()).toBe("succes");
  expect(await recevoir()).toBe("vide");
  expect(await t.actives()).toHaveLength(1);
  expect((await t.reponses()).map(f => f.type)).toEqual(["intervention.planifiee","visite.planifiee"]);
  const { rows } = await pool.query(
    "select etat from socle.journal where organization_id=$1 and evenement_id=$2 order by numero",[t.org,demande]);
  expect(rows.map(r => r.etat)).toEqual(["attente","echec","reprise","succes"]);
}));
