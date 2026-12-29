import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { livrerOffre, traiterOffres } from "@/socle/livraison-offres";
import { avecOffre, sansBase } from "./banc-projections";

test.skipIf(sansBase)("A · une offre après deux livraisons concurrentes, dernière fiche conservée", () =>
  avecOffre(async (pool, b) => {
    const prendre = () => livrerOffre(pool, b.organisationId, "lot.vacant");
    expect((await Promise.all([prendre(), prendre()])).sort()).toEqual(["succes","vide"]);
    const [initiale] = await b.offres();
    expect(initiale.etat).toBe("brouillon");
    expect(await b.premier.emettre()).toBe(b.evenementVacanceId);
    expect(await prendre()).toBe("vide");
    const premier = await b.corriger(1,"40");
    expect(await b.corriger(1,"40")).toBe(premier);
    await b.corriger(3,"44");
    await b.corriger(2,"42");
    const offres = await b.offres();
    expect(offres).toEqual([{ ...initiale, revision_source: "3", version: "3",
      logement: expect.stringContaining("44 m²") }]);
    expect(await b.journal(premier)).toEqual([
      { etat: "attente", ticket: null }, { etat: "succes", ticket: null },
    ]);
  }));

test.skipIf(sansBase)("L · signature avant la preuve, reprise après liaison et ancien bail rejoué après la nouvelle vacance", () =>
  avecOffre(async (pool,b) => {
    const org = b.organisationId;
    const signatureId = await b.signature();
    await traiterOffres(pool,org);
    expect(await b.journal(signatureId)).toEqual([{ etat: "attente", ticket: null }]);
    const [avant] = await b.offres();
    await b.corriger(1,"41");
    await b.prouver(signatureId);
    await traiterOffres(pool,org);
    const [cloturee] = await b.offres();
    expect(cloturee).toMatchObject({ id: avant.id, etat: "cloturee", revision_source: "1" });
    const suivante = await b.vacance(2);
    await traiterOffres(pool,org);
    const actuel = await b.offres();
    expect(actuel).toHaveLength(2);
    expect(actuel).toContainEqual(cloturee);
    expect(actuel).toContainEqual(expect.objectContaining({
      evenement_vacance_id: suivante.evenementVacanceId, etat: "brouillon", revision_source: null,
    }));
    expect(await b.signature()).toBe(signatureId);
    expect(await b.premier.emettre()).toBe(b.evenementVacanceId);
    await traiterOffres(pool,org);
    expect(await b.offres()).toEqual(expect.arrayContaining(actuel));
    expect((await b.offres())).toHaveLength(2);
    expect(await b.journal(signatureId)).toEqual([
      { etat: "attente", ticket: null }, { etat: "succes", ticket: null },
    ]);
  }));

// Provoquer une vraie erreur SQL juste après la mise à jour, sur la même
// connexion. Le serveur doit annuler cette écriture sans perdre l'événement.
function interrompreApresEcriture(pool: Pool) {
  return {
    query: pool.query.bind(pool),
    connect: async () => {
      const db = await pool.connect();
      return {
        release: db.release.bind(db),
        query: async (sql: string, valeurs?: unknown[]) => {
          const resultat = await db.query(sql, valeurs);
          if (/update socle\.offres_location set revision_source/i.test(sql) && resultat.rowCount === 1) {
            await db.query("select 1/0");
          }
          return resultat;
        },
      };
    },
  } as unknown as Pool;
}

test.skipIf(sansBase)("panne après écriture, ancienne fiche intacte, reprise unique et ticket circonscrit à l'organisation", () =>
  avecOffre(async (pool,b) => {
    const org = b.organisationId;
    await b.corriger(1,"40");
    const avant = await b.offres();
    const id = await b.corriger(2,"45",interrompreApresEcriture(pool));
    expect(await b.offres()).toEqual(avant);
    const debut = [{ etat: "attente", ticket: null }, { etat: "echec", ticket: null }];
    expect(await b.journal(id)).toEqual(debut);
    const reprendre = (organisation: string) =>
      pool.query("select socle.reprendre($1,$2,'03','T-314')",[organisation,id]);
    await expect(reprendre(randomUUID())).rejects.toThrow("Aucun échec");
    expect(await livrerOffre(pool,org,"fiche_location.actualisee",id)).toBe("vide");
    await reprendre(org);
    await Promise.all([traiterOffres(pool,org), traiterOffres(pool,org)]);
    expect(await b.corriger(2,"45")).toBe(id);
    expect(await b.offres()).toEqual([{ ...avant[0], revision_source: "2", version: "3",
      logement: expect.stringContaining("45 m²") }]);
    expect(await b.journal(id)).toEqual([
      ...debut, { etat: "reprise", ticket: "T-314" }, { etat: "succes", ticket: null },
    ]);
  }));
