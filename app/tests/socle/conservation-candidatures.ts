import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, vi } from "vitest";
import { effacerProjectionsEchues, planifierEffacement } from "@/socle/conservation-candidatures";
import { livrerCandidature } from "@/socle/livraison-candidatures";
import { retenirCandidature } from "@/socle/selection-location";
import { dossier, interrompreApresEcriture } from "./projections-candidatures";

const migration = "20261230002608_socle_echeances_candidatures";

async function preparer(pool: Pool, enPanne = false) {
  const t = await dossier(pool);
  await t.effectuee();
  const premierEvenementId = await t.transmettre(t.version,enPanne ? interrompreApresEcriture(pool) : pool);
  const cible = { organisationId:t.org, offreId:t.cible.offreId, candidatureId:t.identite.candidatureId };
  const programmer = (purgerLe: Date) => planifierEffacement(pool,cible,async () => ({ ...cible,premierEvenementId,purgerLe }));
  const etat = async () => (await pool.query(
    `select purger_le,purgee_le,etat,mode,partage_id,ressources_mensuelles_centimes,
         rubriques_applicables,rubriques_satisfaites from socle.projections_candidatures
       where organization_id=$1 and offre_id=$2 and candidature_id=$3 order by revision_source`,
    [t.org,cible.offreId,cible.candidatureId])).rows;
  return { ...t, portee:cible, programmer, etat, premierEvenementId };
}

export async function verifierEcheance(pool: Pool) {
  const a = await preparer(pool);
  const b = await preparer(pool);
  const initial = await a.etat();
  const futur = new Date(Date.now()+3600000);
  await expect(planifierEffacement(pool,a.portee,async () => null)).rejects.toThrow("non vérifiée");
  await expect(planifierEffacement(pool,a.portee,async () => ({
    ...b.portee,premierEvenementId:b.premierEvenementId,purgerLe:futur,
  }))).rejects.toThrow("non vérifiée");
  await expect(planifierEffacement(pool,a.portee,async () => ({
    ...a.portee,premierEvenementId:b.premierEvenementId,purgerLe:futur,
  }))).rejects.toThrow("incompatible");
  await expect(a.programmer(new Date(NaN))).rejects.toThrow("non vérifiée");
  expect(await a.etat()).toEqual(initial);
  try {
    vi.stubEnv("NODE_ENV","production");
    await expect(a.programmer(futur)).rejects.toThrow("pas encore ouvertes");
    await expect(effacerProjectionsEchues(pool,a.org)).rejects.toThrow("pas encore ouvertes");
  } finally { vi.unstubAllEnvs(); }
  await Promise.all([a.programmer(futur),a.programmer(futur)]);
  await expect(a.programmer(new Date(futur.getTime()+1))).rejects.toThrow("incompatible");
  await a.transmettre({ ...a.version, revision:2 });
  expect(await effacerProjectionsEchues(pool,a.org)).toBe(0);
  expect(await a.etat()).toEqual([1,2].map(() => ({ ...initial[0], purger_le:futur })));
  expect((await a.consulter())?.lignes).toHaveLength(1);
  expect((await b.etat())[0].purger_le).toBeNull();
  const retour = readFileSync(`supabase/retours-arriere/${migration}.retour.sql`,"utf8");
  await expect(pool.query(retour)).rejects.toThrow("Corriger en avant");
  const sql = readFileSync(`supabase/migrations/${migration}.sql`,"utf8");
  await pool.query(sql);
  await pool.query(sql);
  expect(await a.etat()).toEqual([1,2].map(() => ({ ...initial[0], purger_le:futur })));
}

export async function verifierEffacement(pool: Pool) {
  const t = await preparer(pool);
  await t.transmettre({ ...t.version, revision:2, mode:"dossierfacile" });
  const choix = { ...(await t.consulter())!.lignes[0].reference, confirmation:true } as const;
  const echue = new Date(0);
  await t.programmer(echue);
  expect((await t.consulter())?.lignes).toEqual([]);
  await expect(retenirCandidature(pool,t.cible,choix)).rejects.toThrow("Choix indisponible");
  const avant = await t.etat();
  const panne = interrompreApresEcriture(pool,/update socle\.projections_candidatures set/i);
  await expect(effacerProjectionsEchues(panne,t.org)).rejects.toMatchObject({ code:"22012" });
  expect(await t.etat()).toEqual(avant);
  const purger = () => effacerProjectionsEchues(pool,t.org);
  expect((await Promise.all([purger(),purger()])).sort()).toEqual([0,2]);
  const apres = await t.etat();
  expect(apres).toEqual([1,2].map(() => ({
    etat:"revoquee",mode:null,partage_id:null,ressources_mensuelles_centimes:null,
    rubriques_applicables:null,rubriques_satisfaites:null,purger_le:echue,purgee_le:expect.any(Date),
  })));
  await expect(t.transmettre(t.version)).rejects.toThrow("échéance");
  await expect(t.transmettre({ ...t.version, revision:3 })).rejects.toThrow("échéance");
  await expect(pool.query("update socle.projections_candidatures set ressources_mensuelles_centimes=1 where organization_id=$1",
    [t.org])).rejects.toMatchObject({ code:"23514" });
  expect(await purger()).toBe(0);
  expect(await t.etat()).toEqual(apres);
}

export async function verifierEchecLivraison(pool: Pool) {
  const t = await preparer(pool,true);
  const echeance = new Date(0);
  await t.programmer(echeance);
  expect(await effacerProjectionsEchues(pool,t.org)).toBe(1);
  await pool.query("select socle.reprendre($1,$2,'03','T-319')",[t.org,t.premierEvenementId]);
  expect(await livrerCandidature(pool,t.org,"candidature.actualisee",t.premierEvenementId)).toBe("succes");
  expect((await t.consulter())?.lignes).toEqual([]);
  expect((await pool.query("select id from socle.selections_location where organization_id=$1",[t.org])).rows).toEqual([]);
  expect(await t.etat()).toMatchObject([{ purger_le:echeance,purgee_le:expect.any(Date),partage_id:null }]);
}
