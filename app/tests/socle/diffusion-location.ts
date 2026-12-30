import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect, vi } from "vitest";
import { diffuserSurBanc, reprendreRetraits, type PartenaireFictif } from "@/socle/diffusion-location";
import { transmettreFicheLocation } from "@/socle/fiche-location";
import { retenirCandidature } from "@/socle/selection-location";
import { inscrirePlace, organiserVisite } from "@/socle/visites";
import { mesAvisVisite } from "@/socle/demande-visite";
import { session, logement } from "./banc-intervention";
import { dossier, interrompreApresEcriture } from "./projections-candidatures";
import { exemplesFiche } from "./projection-offres";
import { inscrireVisiteurFictif } from "./visites";

async function preparer(pool: Pool) {
  const t = await dossier(pool);
  await t.effectuee();
  await t.transmettre(t.version);
  await t.consulter();
  const bailleur = session.compte;
  const { fiche } = await exemplesFiche(pool,t.cible);
  const corriger = (version: number) => transmettreFicheLocation(pool,t.cible,async () => fiche(version));
  await corriger(2);
  const choix = { ...(await t.consulter())!.lignes[0].reference, confirmation:true } as const;
  const destinationId = randomUUID();
  const canal = { destinationId, organisationId:t.org, active:true, deduplication:true,
    contratActif:true, mentionsCompatibles:true, sansDepenseNouvelle:true };
  const suivi = async () => (await pool.query(
    "select canaux,etat from socle.offres_location where organization_id=$1 and id=$2",
    [t.org,t.cible.offreId])).rows[0];
  return { ...t, corriger, bailleur, choix, canal, suivi };
}

export async function verifierDiffusion(pool: Pool) {
  const t = await preparer(pool);
  const { cible, canal, choix } = t;
  const second = { ...canal, destinationId:randomUUID() };
  const manuel = { ...canal, destinationId:randomUUID(), contratActif:false };
  const lire = async () => [canal,second,manuel];
  const recus = new Map<string,string>();
  const simuler = vi.fn<PartenaireFictif>(async ({ cle,destinationId }) => {
    if (!recus.has(cle)) {
      recus.set(cle,randomUUID());
      if (destinationId === canal.destinationId) throw new Error("Détail privé du partenaire");
    }
    return recus.get(cle)!;
  });
  const envoyer = () => diffuserSurBanc(pool,cible,choix.revisionOffre,lire,simuler);
  await expect(reprendreRetraits(pool,cible,simuler)).rejects.toThrow("Aucun choix");
  const premiere = await envoyer();
  expect(premiere).toMatchObject([
    { publication:{ etat:"a_reprendre", erreur:"confirmation_absente" } },
    { publication:{ etat:"confirmee" } },{ canal:"export" },
  ]);
  const [un,deux] = await Promise.all([envoyer(),envoyer()]);
  expect(un).toEqual(deux);
  expect(un).toMatchObject([{ publication:{ etat:"confirmee" } },premiere[1],premiere[2]]);
  expect(simuler.mock.calls.map(([a]) => a.destinationId)).toEqual([canal.destinationId,second.destinationId,canal.destinationId]);
  expect(recus.size).toBe(2);

  const id = await retenirCandidature(pool,cible,choix,simuler);
  const initial = await t.suivi();
  expect(initial.canaux.suivi).toMatchObject([
    { retrait:{ etat:"a_reprendre", erreur:"confirmation_absente" } },
    { retrait:{ etat:"confirmee" } },{ canal:"export" },
  ]);
  await expect(envoyer()).rejects.toThrow("Actualisez");
  const reprise = () => reprendreRetraits(pool,cible,simuler);
  const [a,b] = await Promise.all([reprise(),reprise()]);
  expect(a).toEqual(b);
  expect(a).toMatchObject([{ retrait:{ etat:"confirmee" } },initial.canaux.suivi[1],premiere[2]]);
  expect(a[0].canal === "partenaire" && a[0].retrait?.journal.map(t => t.etat))
    .toEqual(["attente","a_reprendre","confirmee"]);
  expect(JSON.stringify(await t.suivi())).not.toMatch(/Détail privé|€|example\.invalid/);
  expect(await retenirCandidature(pool,cible,choix,simuler)).toBe(id);
  expect(simuler).toHaveBeenCalledTimes(6);
  expect(recus.size).toBe(4);
}

export async function verifierRetraitsEtVisites(pool: Pool) {
  const t = await preparer(pool);
  const { cible, canal, choix } = t;
  const publier = vi.fn<PartenaireFictif>(async () => { throw new Error("Réponse perdue"); });
  await diffuserSurBanc(pool,cible,choix.revisionOffre,async () => [canal],publier);
  const avant = await t.suivi();
  const futur = await inscrireVisiteurFictif(pool,cible);
  const place = { ...cible, creneauId:randomUUID() };
  await inscrirePlace(pool,place,{
    debut:new Date(Date.now()+3600000).toISOString(), fin:new Date(Date.now()+7200000).toISOString(),
  });
  session.compte = futur;
  await organiserVisite(pool,{ ...place, demandeId:randomUUID() });
  const mesAvis = (compte: string) => {
    session.compte = compte;
    return mesAvisVisite(pool,cible);
  };
  const confirmation = await mesAvis(futur);
  expect(confirmation).toMatchObject([{ message:"Votre visite est confirmée." }]);
  session.compte = t.bailleur;
  const panne = interrompreApresEcriture(pool,/select socle\.emettre.*visite\.annulee/i);
  const retirer = vi.fn<PartenaireFictif>(async () => randomUUID());
  await expect(retenirCandidature(panne,cible,choix,retirer)).rejects.toMatchObject({ code:"22012" });
  expect(await t.suivi()).toEqual(avant);
  expect(retirer).not.toHaveBeenCalled();
  expect(await mesAvis(futur)).toEqual(confirmation);

  session.compte = t.bailleur;
  const id = await retenirCandidature(pool,cible,choix,retirer);
  expect(await retenirCandidature(pool,cible,choix,retirer)).toBe(id);
  expect(retirer).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    operation:"retirer", destinationId:canal.destinationId, clePublication:publier.mock.calls[0][0].cle,
  }));
  expect(await mesAvis(futur)).toMatchObject([{ message:"Votre visite est annulée." }]);
  expect(await mesAvis(t.visiteur)).toMatchObject([{ message:"Votre visite est confirmée." }]);
}

export async function verifierRefusDiffusion(pool: Pool) {
  const t = await preparer(pool);
  const { cible, canal, choix } = t;
  const simuler = vi.fn<PartenaireFictif>(async () => randomUUID());
  const envoyer = (destination = canal) =>
    diffuserSurBanc(pool,cible,choix.revisionOffre,async () => [destination],simuler);
  try {
    vi.stubEnv("NODE_ENV","production");
    await expect(envoyer()).rejects.toThrow("pas encore ouvertes");
  } finally { vi.unstubAllEnvs(); }
  const autre = await logement(pool);
  session.compte = autre.bailleur;
  await expect(envoyer()).rejects.toThrow("Accès refusé");
  await expect(reprendreRetraits(pool,cible,simuler)).rejects.toThrow("Accès refusé");
  session.compte = t.bailleur;
  await expect(envoyer({ ...canal, organisationId:autre.organisationId })).rejects.toThrow("destinations");
  expect(await envoyer({ ...canal, deduplication:false })).toMatchObject([{ canal:"export" }]);
  await t.corriger(3);
  await expect(envoyer()).rejects.toThrow("Actualisez");
  expect(simuler).not.toHaveBeenCalled();
}
