import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { avecOffre, sansBase } from "./banc-projections";
import { dossiersDuBanc } from "./banc-candidatures";
import { session } from "../../socle/banc-intervention";
import { inscrireVisiteurFictif } from "../../socle/visites";
import { interrompreApresEcriture } from "../../socle/projections-candidatures";
import { diffuserSurBanc, reprendreRetraits, type PartenaireFictif } from "@/socle/diffusion-location";
import { retenirCandidature } from "@/socle/selection-location";
import { inscrirePlace, organiserVisite } from "@/socle/visites";
import { mesAvisVisite } from "@/socle/demande-visite";

type Appel = Parameters<PartenaireFictif>[0];

// Le partenaire accepte l'opération avant de perdre la réponse. Une
// nouvelle clé créerait un second effet et ferait échouer les assertions.
function sites(organisationId: string) {
  const premier = { organisationId, destinationId:randomUUID(), active:true, contratActif:true,
    sansDepenseNouvelle:true, deduplication:true, mentionsCompatibles:true };
  const second = { ...premier, destinationId:randomUUID() };
  const manuel = { ...premier, destinationId:randomUUID(), contratActif:false };
  const recus = new Map<string,string>();
  const appels: Appel[] = [], effets: Appel[] = [];
  const simuler: PartenaireFictif = async a => {
    appels.push(a);
    const ancien = recus.get(a.cle);
    if (ancien) return ancien;
    effets.push(a);
    const id = randomUUID();
    recus.set(a.cle,id);
    const perte = a.operation === "publier" ? premier : second;
    if (a.destinationId === perte.destinationId) throw new Error("Confirmation non parvenue");
    return id;
  };
  return { lire:async () => [premier,second,manuel], premier, second, manuel, simuler, appels, effets };
}

test.skipIf(sansBase)("D et J · deux publications, un export et deux retraits malgré la perte des réponses", () =>
  avecOffre(async (pool,b) => {
    const { lou, terminer, comparer, cible, bailleur, choix } = await dossiersDuBanc(pool,b);
    session.compte = bailleur;
    const { lire, simuler, premier, second, manuel, appels, effets } = sites(b.organisationId);
    const version = Number((await b.offres())[0].version);
    const diffuser = () => diffuserSurBanc(pool,cible,version,lire,simuler);
    const depart = await diffuser();
    expect(depart).toMatchObject([
      { destinationId:premier.destinationId, publication:{ etat:"a_reprendre" } },
      { destinationId:second.destinationId, publication:{ etat:"confirmee" } },
      { destinationId:manuel.destinationId, canal:"export" },
    ]);
    const [a,bis] = await Promise.all([diffuser(),diffuser()]);
    expect(a).toEqual(bis);
    expect(a).toMatchObject([{ publication:{ etat:"confirmee" } },depart[1],depart[2]]);
    expect(appels).toEqual([effets[0],effets[1],effets[0]]);
    expect(effets).toHaveLength(2);
    for (const publication of effets) {
      expect(publication.texte).toContain("820 € par mois charges comprises");
      expect(publication.texte).not.toMatch(/Confidentielle|secret@/);
    }

    await terminer();
    await lou.publier();
    const [dossier] = await comparer();
    expect(await choix()).toEqual([]);
    const id = await retenirCandidature(pool,cible,{ ...dossier.reference, confirmation:true },simuler);
    const fait = [{ donnees:{ candidature_id:lou.identite.candidatureId, lot_id:b.lotId } }];
    expect(await choix()).toEqual(fait);
    expect(appels).toHaveLength(5);
    // Même un nouvel appel dédupliqué à l'émetteur serait une erreur.
    const sansEmission = interrompreApresEcriture(pool,/socle\.emettre/i);
    const reprendre = () => reprendreRetraits(sansEmission,cible,simuler);
    const [fin,encore] = await Promise.all([reprendre(),reprendre()]);
    expect(fin).toEqual(encore);
    expect(fin).toMatchObject([
      { retrait:{ etat:"confirmee", journal:[{ etat:"attente" },{ etat:"confirmee" }] } },
      { retrait:{ etat:"confirmee", journal:[{ etat:"attente" },{ etat:"a_reprendre" },{ etat:"confirmee" }] } },
      depart[2],
    ]);
    expect(appels.slice(3)).toEqual([effets[2],effets[3],effets[3]]);
    expect(effets).toHaveLength(4);
    for (const destination of [premier,second]) {
      const paire = effets.filter(a => a.destinationId === destination.destinationId);
      expect(paire.map(a => a.operation)).toEqual(["publier","retirer"]);
      expect(paire[1].clePublication).toBe(paire[0].cle);
      expect(paire[1].cle.startsWith(id+":")).toBe(true);
    }
    expect(appels.some(a => a.destinationId === manuel.destinationId)).toBe(false);
    await expect(diffuser()).rejects.toThrow("Actualisez");
    expect(await choix()).toEqual(fait);
  }));

test.skipIf(sansBase)("J · une publication sans réponse est retirée, seule la visite future est annulée", () =>
  avecOffre(async (pool,b) => {
    const { lou, terminer, comparer, cible, bailleur, choix } = await dossiersDuBanc(pool,b);
    session.compte = bailleur;
    const { lire, simuler, effets, premier } = sites(b.organisationId);
    await diffuserSurBanc(pool,cible,Number((await b.offres())[0].version),lire,simuler);
    const suivant = await inscrireVisiteurFictif(pool,cible);
    const place = { ...cible, creneauId:randomUUID() };
    await inscrirePlace(pool,place,{
      debut:new Date(Date.now()+3600000).toISOString(), fin:new Date(Date.now()+7200000).toISOString(),
    });
    session.compte = suivant;
    await organiserVisite(pool,{ ...place, demandeId:randomUUID() });
    expect(await mesAvisVisite(pool,cible)).toMatchObject([{ message:"Votre visite est confirmée." }]);
    await terminer();
    await lou.publier();
    const [dossier] = await comparer();
    await retenirCandidature(pool,cible,{ ...dossier.reference, confirmation:true },simuler);
    expect(effets.filter(a => a.destinationId === premier.destinationId).map(a => a.operation))
      .toEqual(["publier","retirer"]);
    session.compte = suivant;
    expect(await mesAvisVisite(pool,cible)).toMatchObject([{ message:"Votre visite est annulée." }]);
    session.compte = bailleur;
    await reprendreRetraits(pool,cible,simuler);
    session.compte = suivant;
    expect(await mesAvisVisite(pool,cible)).toMatchObject([{ message:"Votre visite est annulée." }]);
    session.compte = lou.compte;
    expect(await mesAvisVisite(pool,cible)).toMatchObject([{ message:"Votre visite est confirmée." }]);
    expect(await choix()).toHaveLength(1);
  }));
