import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect, vi } from "vitest";
import { retenirCandidature } from "@/socle/selection-location";
import { session } from "./banc-intervention";
import { dossier, interrompreApresEcriture } from "./projections-candidatures";

async function preparer(pool: Pool) {
  const t = await dossier(pool);
  await t.effectuee();
  await t.transmettre(t.version);
  const vue = await t.consulter();
  const choix = { ...vue!.lignes[0].reference, confirmation:true } as const;
  const confirmer = (connexion = pool) => retenirCandidature(connexion,t.cible,choix);
  const etat = async () => (await pool.query(
    `select o.etat offre,s.etat dossier,s.choisi_par,s.choisi_le,s.id selection,e.id fait,
            e.cle,e.donnees,l.domaine,j.etat trace
       from socle.offres_location o join socle.selections_location s
         on s.organization_id=o.organization_id and s.offre_id=o.id
       left join socle.evenements e on e.organization_id=o.organization_id and e.type='candidature.retenue'
       left join socle.livraisons l on l.organization_id=e.organization_id and l.evenement_id=e.id
       left join socle.journal j on j.organization_id=l.organization_id and j.evenement_id=e.id and j.domaine=l.domaine
       where o.organization_id=$1 and o.id=$2 order by l.domaine`,[t.org,t.cible.offreId])).rows;
  return { ...t, choix, confirmer, etat, bailleur:session.compte };
}

export async function verifierChoix(pool: Pool) {
  const t = await preparer(pool);
  const depart = await t.etat();
  const selection = depart[0].selection;
  expect(depart).toEqual([{ offre:"ouverte", dossier:"active", choisi_par:null, choisi_le:null,
    selection, fait:null, cle:null, donnees:null, domaine:null, trace:null }]);
  // L'erreur intervient après les trois écritures du journal. Tout doit disparaître.
  const panne = interrompreApresEcriture(pool,/select socle\.emettre.*candidature\.retenue/i);
  await expect(t.confirmer(panne)).rejects.toMatchObject({ code:"22012" });
  expect(await t.etat()).toEqual(depart);

  const [un,deux] = await Promise.all([t.confirmer(),t.confirmer()]);
  expect(un).toBe(deux);
  const apres = await t.etat();
  expect(apres).toEqual(["01","04","12"].map(domaine => ({
    offre:"retenue", dossier:"retenue", choisi_par:t.bailleur, choisi_le:expect.any(Date),
    selection, fait:un, cle:selection, donnees:{ candidature_id:t.version.candidatureId, lot_id:t.cible.lotId },
    domaine, trace:"attente",
  })));
  await expect(t.consulter()).rejects.toThrow("indisponible");
  await expect(t.transmettre({ ...t.version, revision:2 })).rejects.toThrow("Actualisez");
  await t.transmettre({ ...t.identite, revision:2, etat:"retiree" });
  session.compte = t.bailleur;
  expect(await t.confirmer()).toBe(un);
  for (const changement of [{ candidatureId:randomUUID() },{ revision:2 },{ revisionOffre:2 },{ rang:1 }]) {
    await expect(retenirCandidature(pool,t.cible,{ ...t.choix,...changement })).rejects.toThrow("Choix indisponible");
  }
  session.compte = t.visiteur;
  await expect(t.confirmer()).rejects.toThrow("Accès refusé");
  expect(await t.etat()).toEqual(apres);
}

export async function verifierRefusChoix(pool: Pool) {
  const t = await preparer(pool);
  const depart = await t.etat();
  try {
    vi.stubEnv("NODE_ENV","production");
    await expect(t.confirmer()).rejects.toThrow("pas encore ouvertes");
  } finally { vi.unstubAllEnvs(); }
  const autre = await dossier(pool);
  await autre.consulter();
  await expect(t.confirmer()).rejects.toThrow("Accès refusé");
  session.compte = t.bailleur;
  for (const changement of [{ organisationId:autre.org },{ lotId:randomUUID() },{ evenementVacanceId:randomUUID() }]) {
    await expect(retenirCandidature(pool,{ ...t.cible,...changement },t.choix)).rejects.toThrow();
  }
  session.compte = t.visiteur;
  await expect(t.confirmer()).rejects.toThrow("Accès refusé");
  session.compte = t.bailleur;
  const sansAccord = { ...t.choix, confirmation:false } as unknown as typeof t.choix;
  await expect(retenirCandidature(pool,t.cible,sansAccord)).rejects.toThrow("Choix indisponible");
  await pool.query("update socle.acces_visites set revoque_le=now() where organization_id=$1 and candidat_id=$2",
    [t.org,t.identite.candidatId]);
  await expect(t.confirmer()).rejects.toThrow("Choix indisponible");
  expect(await t.etat()).toEqual(depart);
}

export async function verifierChoixPerime(pool: Pool) {
  const t = await preparer(pool);
  const panne = interrompreApresEcriture(pool);
  await t.transmettre({ ...t.version, revision:2 },panne);
  session.compte = t.bailleur;
  await expect(t.confirmer()).rejects.toThrow("Choix indisponible");
  expect(await t.etat()).toMatchObject([{ offre:"ouverte", dossier:"active", fait:null }]);
}

export async function verifierChoixOffre(pool: Pool) {
  const t = await preparer(pool);
  const fiche = randomUUID();
  await pool.query(
    `insert into socle.fiches_location
       (organization_id,lot_id,id,evenement_vacance_id,evenement_id,revision_source,contenu)
     values ($1,$2,$3,$4,socle.emettre($1,'fiche_location.actualisee',$5,$6),2,'{}')`,
    [t.org,t.cible.lotId,fiche,t.cible.evenementVacanceId,fiche,{ fiche_id:fiche, lot_id:t.cible.lotId }]);
  await expect(t.confirmer()).rejects.toThrow("Choix indisponible");

  const autre = await preparer(pool);
  const cycle = await pool.query(
    `update socle.cycles_occupation x set bail_suivant_id=b.id from public.baux b
       where x.organization_id=$1 and x.evenement_id=$2 and b.organization_id=x.organization_id and b.lot_id=x.lot_id`,
    [autre.org,autre.cible.evenementVacanceId]);
  expect(cycle.rowCount).toBe(1);
  await expect(autre.confirmer()).rejects.toThrow("Choix indisponible");
  for (const cas of [t,autre]) {
    expect(await cas.etat()).toMatchObject([{ offre:"ouverte", dossier:"active", fait:null }]);
  }
}
