import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { avecOffre, sansBase } from "./banc-projections";
import { dossiersDuBanc } from "./banc-candidatures";
import { logement, session } from "../../socle/banc-intervention";
import { livrerCandidature } from "@/socle/livraison-candidatures";
import { comparerDossiers, verifierJustificatifs } from "@/socle/lecture-candidatures";
import { voirDepot } from "@/domaines/03-mise-en-location/dossier";

test.skipIf(sansBase)("F et H · ni inscription ni visite réservée ne transmettent de dossier", () =>
  avecOffre(async (pool,b) => {
    const { lou, sam, comparer, choix, terminer, cible } = await dossiersDuBanc(pool,b);
    const org = b.organisationId;
    const { candidatId } = lou.identite;
    const { rows: [inscription] } = await pool.query("select socle.emettre($1,'candidat.inscrit',$2,$3) id",
      [org,candidatId,{ candidat_id:candidatId }]);
    const livrer = () => livrerCandidature(pool,org,"candidat.inscrit",inscription.id);
    expect(await livrer()).toBe("succes");
    expect(await livrer()).toBe("vide");
    expect(await comparer()).toEqual([]);
    await expect(lou.publier()).rejects.toThrow("Visite non vérifiée");
    await terminer();
    await expect(lou.publier({ ...lou.source,visiteEffectuee:false })).rejects.toThrow("incompatible");
    for (const { identite, source, publier } of [lou,sam]) {
      const portee = { ...cible,candidatId:identite.candidatId };
      const depot = await voirDepot({ ...portee,acteur:"candidat",usage:"essai" }, async () => ({
        ...portee, version:1, autorise:true, offreOuverte:true, visiteEffectuee:true,
        piecesProposees:["I-A","I-B","I-C-1","I-D-1","releve_bancaire"],
        partage:{ id:source.partageId,etat:"actif",mode:source.mode,accord:true },
      }));
      expect(depot?.rubriques).toEqual(["Identité (une pièce)","Domicile (une seule pièce)",
        "Activités professionnelles","Ressources"]);
      await expect(publier({ ...source, applicables:["releve_bancaire"] })).rejects.toThrow("inconnue");
      await expect(publier({ ...source, accord:false })).rejects.toThrow("non autorisé");
    }
    expect(await comparer()).toEqual([]);
    expect(await choix()).toEqual([]);
  }));

test.skipIf(sansBase)("G · deux canaux à égalité, correction ciblée et ressources inconnues sans exclusion", () =>
  avecOffre(async (pool,b) => {
    const { lou, sam, terminer, comparer, choix } = await dossiersDuBanc(pool,b);
    await terminer();
    const id = await lou.publier();
    await sam.publier();
    expect(await lou.publier()).toBe(id);
    const egalite = await comparer();
    expect(egalite).toHaveLength(2);
    for (const ligne of egalite) {
      expect(ligne).toMatchObject({ rang:1, consultable:true,
        couverture:{ numerateur:246000, denominateur:82000 }, completude:{ numerateur:3, denominateur:4 } });
    }
    const classique = egalite.find(l => l.reference.candidatureId === lou.identite.candidatureId)!;
    const lien = egalite.find(l => l.reference.candidatureId === sam.identite.candidatureId)!;
    expect(classique.numero).not.toBe(lien.numero);
    const complet = { ...sam.source, revision:2, satisfaites:["D","C","A","B","B"] };
    await sam.publier(complet);
    const suite = await comparer();
    expect(suite).toEqual([
      { ...lien, reference:{ ...lien.reference,revision:2 }, completude:{ numerateur:4,denominateur:4 } },
      { ...classique, rang:2 },
    ]);
    await lou.publier({ ...lou.source, revision:2, ressourcesMensuellesCentimes:null });
    expect(await comparer()).toEqual([suite[0],{
      ...classique, reference:{ ...classique.reference,revision:2 }, rang:null, couverture:null,
    }]);
    expect(await choix()).toEqual([]);
  }));

test.skipIf(sansBase)("F et H · partage révoqué puis retrait sans effet sur le dossier voisin", () =>
  avecOffre(async (pool,b) => {
    const { lou, sam, terminer, comparer, choix, cible } = await dossiersDuBanc(pool,b);
    await terminer();
    await lou.publier();
    await sam.publier();
    const lignes = await comparer();
    const classique = lignes.find(l => l.reference.candidatureId === lou.identite.candidatureId)!;
    const lien = lignes.find(l => l.reference.candidatureId === sam.identite.candidatureId)!;
    const ouvrir = vi.fn(async () => {});
    const lireLien = () => verifierJustificatifs(pool,cible,lien.reference,async () => ({
      ...cible,candidatId:sam.identite.candidatId,version:1,offreOuverte:true,visiteEffectuee:true,
      autorise:true,piecesProposees:[],partage:{ id:sam.source.partageId,mode:sam.source.mode,etat:"actif",accord:true },
    }),ouvrir);
    expect(await lireLien()).toBe(true);
    expect(ouvrir).toHaveBeenCalledWith(expect.anything(),sam.source.partageId,1);
    await expect(lou.publier({ ...sam.source, revision:2 })).rejects.toThrow("incompatible");
    session.compte = (await logement(pool)).bailleur;
    await expect(comparerDossiers(pool,cible)).rejects.toThrow("Accès refusé");
    await expect(lireLien()).rejects.toThrow("Accès refusé");
    await sam.publier({ ...sam.identite, revision:2, etat:"revoquee" });
    expect(await comparer()).toEqual([classique,{
      ...lien, reference:{ ...lien.reference,revision:2 }, rang:null, couverture:null, completude:null, consultable:false,
    }]);
    expect(await lireLien()).toBe(false);
    await sam.publier({ ...sam.identite, revision:3, etat:"retiree" });
    await expect(sam.publier({ ...sam.source, revision:4, partageId:randomUUID() })).rejects.toThrow("Actualisez");
    expect(await comparer()).toEqual([classique]);
    expect(await lireLien()).toBe(false);
    expect(ouvrir).toHaveBeenCalledTimes(1);
    expect(await choix()).toEqual([]);
  }));
