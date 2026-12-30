import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { avecOffre, sansBase } from "./banc-projections";
import { dossiersDuBanc } from "./banc-candidatures";
import { logement, session } from "../../socle/banc-intervention";
import { interrompreApresEcriture } from "../../socle/projections-candidatures";
import { retenirCandidature } from "@/socle/selection-location";
import type { Confirmation } from "@/domaines/03-mise-en-location/choix";

// Partir de deux transactions réellement ouvertes, sans supposer quel
// onglet du propriétaire atteindra le verrou en premier.
async function enConcurrence(pool: Pool, premier: (p: Pool) => Promise<string>, second: (p: Pool) => Promise<string>) {
  const depart = Promise.withResolvers<void>();
  let ouverts = 0;
  const simultane = {
    connect: async () => {
      const db = await pool.connect();
      return {
        release: db.release.bind(db),
        query: async (sql: string, valeurs?: unknown[]) => {
          const resultat = await db.query(sql,valeurs);
          if (resultat.command === "BEGIN") {
            if (++ouverts === 2) depart.resolve();
            await depart.promise;
          }
          return resultat;
        },
      };
    },
  } as unknown as Pool;
  const resultats = await Promise.allSettled([premier,second].map(f => f(simultane).finally(depart.resolve)));
  expect(ouverts).toBe(2);
  return resultats;
}

async function instantane(pool: Pool, org: string) {
  const selections = await pool.query(
    `select id,candidature_id,choisi_par,choisi_le,revision_source::int revision from socle.selections_location
       where organization_id=$1 and etat='retenue'`,[org]);
  const faits = await pool.query(
    `select id,emetteur,cle,donnees from socle.evenements
       where organization_id=$1 and type='candidature.retenue'`,[org]);
  const avis = await pool.query(
    `select l.domaine,l.etat,j.etat trace from socle.evenements e
       join socle.livraisons l on l.organization_id=e.organization_id and l.evenement_id=e.id
       left join socle.journal j on j.organization_id=e.organization_id and j.evenement_id=e.id and j.domaine=l.domaine
       where e.organization_id=$1 and e.type='candidature.retenue' order by l.domaine`,[org]);
  return { selections:selections.rows, faits:faits.rows, avis:avis.rows };
}

test.skipIf(sansBase)("I · deux choix concurrents, un seul fait et trois destinataires, même après double clic", () =>
  avecOffre(async (pool,b) => {
    const { lou, sam, comparer, terminer, cible, bailleur } = await dossiersDuBanc(pool,b);
    await terminer();
    await lou.publier();
    await sam.publier();
    const lignes = await comparer();
    const demandes = lignes.map(l => ({ ...l.reference, confirmation:true } as const));
    expect(demandes.map(c => c.candidatureId).sort()).toEqual([lou.identite.candidatureId,sam.identite.candidatureId].sort());
    const confirmer = (choix: Confirmation) => (db: Pool) => retenirCandidature(db,cible,choix);
    const essais = await enConcurrence(pool,confirmer(demandes[0]),confirmer(demandes[1]));
    expect(essais.map(e => e.status).sort()).toEqual(["fulfilled","rejected"]);
    const index = essais.findIndex(e => e.status === "fulfilled");
    expect(essais[1-index]).toMatchObject({ reason:expect.objectContaining({ message:expect.stringContaining("Choix indisponible") }) });
    const retenue = demandes[index];
    const succes = essais[index];
    if (succes.status !== "fulfilled") throw new Error("Confirmation non enregistrée.");
    const etat = await instantane(pool,b.organisationId);
    expect(etat).toEqual({
      selections:[{ id:expect.any(String), candidature_id:retenue.candidatureId, choisi_par:bailleur,
        choisi_le:expect.any(Date), revision:retenue.revision }],
      faits:[{ id:succes.value, emetteur:"03", cle:etat.selections[0].id,
        donnees:{ candidature_id:retenue.candidatureId, lot_id:b.lotId } }],
      avis:["01","04","12"].map(domaine => ({ domaine, etat:"attente", trace:"attente" })),
    });
    const clic = confirmer(retenue);
    expect(await enConcurrence(pool,clic,clic)).toEqual([0,1].map(() => ({ status:"fulfilled", value:succes.value })));
    expect(await instantane(pool,b.organisationId)).toEqual(etat);
    expect(await b.offres()).toMatchObject([{ id:cible.offreId, etat:"retenue" }]);
  }));

test.skipIf(sansBase)("H et I · révisions périmées, retrait, refus entre organisations et reprise après panne", () =>
  avecOffre(async (pool,b) => {
    const { lou, sam, comparer, terminer, cible, bailleur } = await dossiersDuBanc(pool,b);
    await terminer();
    await lou.publier();
    await sam.publier();
    const initiales = await comparer();
    const reference = (id: string) => {
      const dossier = initiales.find(l => l.reference.candidatureId === id)!;
      return dossier.reference;
    };
    const avant = reference(lou.identite.candidatureId), retiree = reference(sam.identite.candidatureId);
    const choisir = (c: Confirmation, db = pool) => retenirCandidature(db,cible,c);
    const vide = { selections:[], faits:[], avis:[] };
    expect(await instantane(pool,b.organisationId)).toEqual(vide);
    await lou.publier({ ...lou.source, revision:2 });
    await sam.publier({ ...sam.identite, revision:2, etat:"retiree" });
    const lignes = await comparer();
    expect(lignes).toHaveLength(1);
    expect(lignes[0].reference).toEqual({ ...avant, revision:2 });
    expect(lignes[0].reference).not.toHaveProperty("confirmation");
    const corrigee = { ...avant, revision:2, confirmation:true } as const;
    await b.corriger(2,"41");
    const [derniere] = await comparer();
    expect(derniere.reference.revisionOffre).toBe(corrigee.revisionOffre+1);
    const choix = { ...derniere.reference, confirmation:true } as const;
    for (const cas of [corrigee, { ...choix, revision:avant.revision },
      { ...choix, candidatureId:retiree.candidatureId, revision:2 },{ ...choix, offreId:randomUUID() }]) {
      await expect(choisir(cas)).rejects.toThrow("Choix indisponible");
    }
    session.compte = (await logement(pool)).bailleur;
    await expect(choisir(choix)).rejects.toThrow("Accès refusé");
    session.compte = bailleur;
    expect(await instantane(pool,b.organisationId)).toEqual(vide);
    const panne = interrompreApresEcriture(pool,/select socle\.emettre.*candidature\.retenue/i);
    await expect(choisir(choix,panne)).rejects.toMatchObject({ code:"22012" });
    expect(await instantane(pool,b.organisationId)).toEqual(vide);
    expect(await comparer()).toEqual([derniere]);
    const fait = await choisir(choix);
    expect(await choisir(choix)).toBe(fait);
    expect(await instantane(pool,b.organisationId)).toMatchObject({
      selections:[{ candidature_id:lou.identite.candidatureId, revision:2 }],
      faits:[{ id:fait, donnees:{ candidature_id:lou.identite.candidatureId, lot_id:b.lotId } }],
    });
  }));
