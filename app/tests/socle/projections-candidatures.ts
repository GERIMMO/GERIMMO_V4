import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, vi } from "vitest";
import { comparerDossiers, verifierJustificatifs } from "@/socle/lecture-candidatures";
import { livrerCandidature } from "@/socle/livraison-candidatures";
import { transmettreCandidature, type SourceCandidature } from "@/socle/transmission-candidatures";
import { inscrirePlace, organiserVisite } from "@/socle/visites";
import { mesPlacesVisite } from "@/socle/demande-visite";
import { session } from "./banc-intervention";
import { exempleVisite, inscrireVisiteurFictif } from "./visites";

export async function dossier(pool: Pool) {
  const { b, place, org } = await exempleVisite(pool);
  const { rows: [offre] } = await pool.query(
    `update socle.offres_location set annonce=$3 where organization_id=$1 and id=$2 returning evenement_vacance_id`,
    [org,place.offreId,{ logement:"Deux pièces", totalCentimes:82000 }]);
  const cible = { ...place, evenementVacanceId:offre.evenement_vacance_id as string };
  const candidatId = randomUUID();
  const visiteur = await inscrireVisiteurFictif(pool,cible,candidatId);
  await inscrirePlace(pool,place,{
    debut:new Date(Date.now()+3600000).toISOString(),fin:new Date(Date.now()+7200000).toISOString(),
  });
  session.compte = visiteur;
  await organiserVisite(pool,{ ...place, demandeId:randomUUID() });
  const [reservation] = await mesPlacesVisite(pool,cible);
  const effectuee = () => pool.query(
    `update socle.plages_visites set debut=now()-interval '2 hours',fin=now()-interval '1 hour'
       where organization_id=$1 and id=$2`,[org,place.creneauId]);
  const identite = { organisationId:org,offreId:cible.offreId,candidatId,candidatureId:randomUUID(),
    visiteId:reservation.visiteId!, visiteEffectuee:true };
  const version = { ...identite, revision:1, etat:"active", accord:true, mode:"classique",
    partageId:randomUUID(), ressourcesMensuellesCentimes:246000, applicables:["A","B","C","D"], satisfaites:["A","B","D"],
  } as const;
  const transmettre = (source: SourceCandidature, connexion = pool) => {
    session.compte = visiteur;
    return transmettreCandidature(connexion,cible,async () => source);
  };
  const consulter = () => {
    session.compte = b.bailleur;
    return comparerDossiers(pool,cible);
  };
  return { org, visiteur, cible, identite, version, effectuee, transmettre, consulter };
}

export async function verifierDossier(pool: Pool) {
  const t = await dossier(pool);
  const { org, version, identite, transmettre, consulter, cible } = t;
  const inscription = await pool.query("select socle.emettre($1,'candidat.inscrit',$2,$3) id",
    [org,identite.candidatId,{ candidat_id:identite.candidatId }]);
  expect(await livrerCandidature(pool,org,"candidat.inscrit",inscription.rows[0].id)).toBe("succes");
  expect((await consulter())?.lignes).toEqual([]);
  await expect(transmettre(version)).rejects.toThrow("Visite non vérifiée");
  await t.effectuee();
  await expect(transmettre({ ...version, visiteEffectuee:false })).rejects.toThrow("incompatible");
  await expect(transmettre({ ...version, accord:false })).rejects.toThrow("non autorisé");
  await expect(transmettre({ ...version, applicables:["autre"] })).rejects.toThrow("inconnue");
  await expect(transmettre({ ...version, candidatId:randomUUID() })).rejects.toThrow("incompatible");
  const [a,b] = await Promise.all([transmettre(version),transmettre(version)]);
  expect(a).toBe(b);
  await expect(transmettre({ ...version, ressourcesMensuellesCentimes:240000 })).rejects.toThrow("contradictoire");
  const vue = await consulter();
  expect(vue?.lignes).toHaveLength(1);
  expect(vue?.lignes[0]).toMatchObject({ numero:1, rang:1, consultable:true,
    couverture:{ numerateur:246000,denominateur:82000 }, completude:{ numerateur:3,denominateur:4 } });
  const ref = vue!.lignes[0].reference;
  const ouvrir = vi.fn(async () => {});
  const verifier = () => verifierJustificatifs(pool,cible,ref,async () => ({
    ...cible,candidatId:identite.candidatId,version:1,autorise:true,offreOuverte:true,visiteEffectuee:true,
    piecesProposees:[],partage:{ id:version.partageId,etat:"actif",mode:"classique",accord:true },
  }),ouvrir);
  expect(await verifier()).toBe(true);
  await transmettre({ ...identite, revision:2, etat:"revoquee" });
  expect((await consulter())?.lignes).toEqual([expect.objectContaining({
    numero:1,rang:null,consultable:false,couverture:null,completude:null,
  })]);
  expect(await verifier()).toBe(false);
  expect(ouvrir).toHaveBeenCalledTimes(1);
  await transmettre({ ...identite, revision:3, etat:"retiree" });
  expect((await consulter())?.lignes).toEqual([]);
  await expect(transmettre({ ...version, revision:4 })).rejects.toThrow("Actualisez");
  const faits = await pool.query("select donnees from socle.evenements where organization_id=$1 and type like 'candidature.%'",[org]);
  expect(faits.rows).toHaveLength(3);
  for (const { donnees } of faits.rows) expect(donnees).toEqual({
    projection_id:expect.any(String),candidature_id:version.candidatureId,offre_id:cible.offreId,
  });
}

// Provoquer une vraie erreur SQL juste après la mise à jour, sur la même
// connexion. Le serveur doit annuler cette écriture sans perdre l'événement.
export function interrompreApresEcriture(pool: Pool, requete = /insert into socle\.selections_location/i) {
  return {
    query: pool.query.bind(pool),
    connect: async () => {
      const db = await pool.connect();
      return {
        release: db.release.bind(db),
        query: async (sql: string, valeurs?: unknown[]) => {
          const resultat = await db.query(sql, valeurs);
          if (requete.test(sql) && (resultat.rowCount ?? 0) > 0) {
            await db.query("select 1/0");
          }
          return resultat;
        },
      };
    },
  } as unknown as Pool;
}

export async function verifierRepriseDossier(pool: Pool) {
  const t = await dossier(pool);
  await t.effectuee();
  const premier = await t.transmettre(t.version);
  const deux = await t.transmettre({ ...t.version, revision:2, etat:"revoquee" },interrompreApresEcriture(pool));
  expect((await t.consulter())?.lignes).toEqual([]);
  const etats = async () => (await pool.query(
    "select etat from socle.journal where organization_id=$1 and evenement_id=$2 and domaine='03' order by numero",
    [t.org,deux])).rows.map(r => r.etat);
  expect(await etats()).toEqual(["attente","echec"]);

  const trois = { ...t.version, revision:3, mode:"dossierfacile", partageId:randomUUID(), satisfaites:["A","B","C","D"] } as const;
  await t.transmettre(trois);
  await pool.query("select socle.reprendre($1,$2,'03','T-316')",[t.org,deux]);
  const reprendre = () => livrerCandidature(pool,t.org,"candidature.actualisee",deux);
  expect((await Promise.all([reprendre(),reprendre()])).sort()).toEqual(["succes","vide"]);
  expect(await etats()).toEqual(["attente","echec","reprise","succes"]);
  expect(await t.transmettre(t.version)).toBe(premier);
  expect((await t.consulter())?.lignes[0]).toMatchObject({
    numero:1,reference:{ revision:3 },completude:{ numerateur:4,denominateur:4 },
  });

}

export async function verifierSchemaCandidatures(pool: Pool) {
  const t = await dossier(pool);
  const autre = await dossier(pool);
  await t.effectuee();
  await expect(transmettreCandidature(pool,t.cible,async () => t.version)).rejects.toThrow("Accès refusé");
  await t.transmettre(t.version);
  await expect(comparerDossiers(pool,t.cible)).rejects.toThrow("Accès refusé");
  await autre.consulter();
  await expect(comparerDossiers(pool,t.cible)).rejects.toThrow("Accès refusé");
  await expect(pool.query("update socle.projections_candidatures set organization_id=$2 where organization_id=$1",
    [t.org,autre.org])).rejects.toMatchObject({ code:"23503" });
  for (const table of ["socle.projections_candidatures","socle.selections_location"]) {
    const { rows } = await pool.query("select relrowsecurity from pg_class where oid=$1::regclass",[table]);
    expect(rows).toEqual([{ relrowsecurity:true }]);
    for (const role of ["anon","authenticated","service_role"]) {
      expect((await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') droit",
        [role,table])).rows).toEqual([{ droit:false }]);
    }
  }
  const nom = "20261229191301_socle_projections_candidatures";
  await expect(pool.query(readFileSync(`supabase/retours-arriere/${nom}.retour.sql`,"utf8"))).rejects.toThrow("Corriger en avant");
  const sql = readFileSync(`supabase/migrations/${nom}.sql`,"utf8");
  await pool.query(sql);
  await pool.query(sql);
  expect((await t.consulter())?.lignes).toHaveLength(1);
  try {
    vi.stubEnv("NODE_ENV","production");
    await expect(t.consulter()).rejects.toThrow("pas encore ouvertes");
  } finally { vi.unstubAllEnvs(); }
}
