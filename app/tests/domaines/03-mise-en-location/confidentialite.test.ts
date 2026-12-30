import type { Pool } from "pg";
import { expect, test, vi } from "vitest";
import { avecOffre, sansBase } from "./banc-projections";
import { dossiersDuBanc } from "./banc-candidatures";
import { logement, session } from "../../socle/banc-intervention";
import { comparerDossiers, verifierJustificatifs } from "@/socle/lecture-candidatures";
import { retenirCandidature } from "@/socle/selection-location";
import { effacerProjectionsEchues, planifierEffacement } from "@/socle/conservation-candidatures";
import { transmettreCandidature } from "@/socle/transmission-candidatures";
import { orienterDepot, voirDepot } from "@/domaines/03-mise-en-location/dossier";

// Les seules traces lues ici sont celles du contrat. Les dossiers et
// justificatifs passent par le service de 00, jamais par les tables de 12.
async function traces(pool: Pool, organisationId: string) {
  return (await pool.query(
    `select e.id,e.cle,e.donnees,session_user operateur,to_jsonb(j) trace from socle.evenements e
       join socle.journal j on j.organization_id=e.organization_id and j.evenement_id=e.id
       where e.organization_id=$1 and e.type='candidature.actualisee' order by j.numero`,[organisationId])).rows;
}

test.skipIf(sansBase)("K · le propriétaire voisin et un autre candidat ne peuvent consulter ni modifier le dossier", () =>
  avecOffre(async (pool,b) => {
    const { lou, sam, comparer, terminer, cible, choix } = await dossiersDuBanc(pool,b);
    await terminer();
    await lou.publier();
    await sam.publier();
    const avant = await comparer();
    const journal = await traces(pool,b.organisationId);
    expect(journal).toHaveLength(4);
    const lien = avant.find(l => l.reference.candidatureId === sam.source.candidatureId)!.reference;
    const ouvrir = vi.fn(async () => {});
    const lireSam = vi.fn(async () => ({
      ...cible, candidatId:sam.identite.candidatId, version:1, offreOuverte:true,
      visiteEffectuee:true, autorise:true, piecesProposees:["I-B"],
      partage:{ id:sam.source.partageId, etat:"actif" as const, mode:sam.source.mode, accord:true },
    }));
    const consulter = () => verifierJustificatifs(pool,cible,lien,lireSam,ouvrir);
    expect(await consulter()).toBe(true);
    ouvrir.mockClear();
    lireSam.mockClear();
    const autre = await logement(pool);
    for (const compte of [autre.bailleur,lou.compte]) {
      session.compte = compte;
      await expect(comparerDossiers(pool,cible)).rejects.toThrow("Accès refusé");
      await expect(consulter()).rejects.toThrow("Accès refusé");
      await expect(retenirCandidature(pool,cible,{ ...lien, confirmation:true })).rejects.toThrow("Accès refusé");
      await expect(transmettreCandidature(pool,cible,async () => ({
        ...sam.identite, revision:2, etat:"retiree",
      }))).rejects.toThrow(/Accès refusé|Dossier incompatible/);
    }
    expect(lireSam).not.toHaveBeenCalled();
    const contexte = { ...cible, acteur:"candidat", usage:"essai", candidatId:lou.identite.candidatId } as const;
    expect(await voirDepot(contexte,lireSam)).toBeNull();
    expect(await orienterDepot(contexte,{ mode:"dossierfacile", version:1 },lireSam,ouvrir)).toBe(false);
    expect(ouvrir).not.toHaveBeenCalled();
    expect(await comparer()).toEqual(avant);
    expect(await choix()).toEqual([]);
    expect(await traces(pool,b.organisationId)).toEqual(journal);
  }));

test.skipIf(sansBase)("K · échéance ciblée sur deux révisions, aucune pièce, ressource ou clé de partage dans le journal", () =>
  avecOffre(async (pool,b) => {
    const { lou, sam, comparer, terminer, cible, choix } = await dossiersDuBanc(pool,b);
    await terminer();
    const premierEvenementId = await sam.publier();
    const correction = { ...sam.source, revision:2, ressourcesMensuellesCentimes:317861,
      lien:"https://partage.example.invalid/jeton-prive", document:"document-prive.pdf" };
    await sam.publier(correction);
    await lou.publier();
    const avant = await comparer();
    const classique = avant.find(l => l.reference.candidatureId === lou.identite.candidatureId)!;
    const partage = avant.find(l => l.reference.candidatureId === sam.identite.candidatureId)!;
    expect(partage.couverture?.numerateur).toBe(317861);
    const org = b.organisationId;
    const journal = await traces(pool,org);
    expect(journal).toHaveLength(6);
    for (const ligne of journal) {
      expect([sam.identite.candidatureId,lou.identite.candidatureId]).toContain(ligne.donnees.candidature_id);
      expect(ligne.donnees).toEqual({ projection_id:ligne.cle, offre_id:cible.offreId,
        candidature_id:ligne.donnees.candidature_id });
      expect(ligne.trace).toEqual({ evenement_id:ligne.id, organization_id:org, domaine:"03", ticket:null,
        numero:expect.any(Number), operateur:ligne.operateur, cree_le:expect.any(String),
        etat:expect.stringMatching(/^(attente|succes)$/) });
    }
    const texte = JSON.stringify(journal);
    for (const interdit of [lou.source.partageId,sam.source.partageId,lou.compte,sam.compte,
      sam.identite.candidatId,lou.identite.candidatId,correction.lien,correction.document]) {
      expect(texte).not.toContain(interdit);
    }
    expect(texte).not.toMatch(/:(?:317861|246000)[,}]/);
    const portee = { organisationId:org, offreId:cible.offreId, candidatureId:sam.identite.candidatureId };
    expect(await effacerProjectionsEchues(pool,org)).toBe(0);
    const echue = new Date(0); // Date du scénario, aucune durée légale présumée.
    await planifierEffacement(pool,portee,async () => ({ ...portee,premierEvenementId,purgerLe:echue }));
    const ouvrir = vi.fn(async () => {});
    const lire = vi.fn(async () => null);
    expect(await verifierJustificatifs(pool,cible,partage.reference,lire,ouvrir)).toBe(false);
    expect(lire).not.toHaveBeenCalled();
    expect(ouvrir).not.toHaveBeenCalled();
    const confirmer = () => retenirCandidature(pool,cible,{ ...partage.reference, confirmation:true });
    await expect(confirmer()).rejects.toThrow("Choix indisponible");
    expect(await effacerProjectionsEchues(pool,(await logement(pool)).organisationId)).toBe(0);
    expect(await effacerProjectionsEchues(pool,org)).toBe(2);
    expect(await effacerProjectionsEchues(pool,org)).toBe(0);
    expect(await comparer()).toEqual([{ ...classique, rang:1 }]);
    await expect(sam.publier({ ...sam.source, revision:3 })).rejects.toThrow("échéance");
    expect(await choix()).toEqual([]);
    expect(await traces(pool,org)).toEqual(journal);
  }));
