import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect } from "vitest";
import { session } from "../../socle/banc-intervention";
import { inscrireVisiteurFictif } from "../../socle/visites";
import { inscrirePlace, organiserVisite } from "@/socle/visites";
import { mesPlacesVisite } from "@/socle/demande-visite";
import { transmettreCandidature, type SourceCandidature } from "@/socle/transmission-candidatures";
import { comparerDossiers } from "@/socle/lecture-candidatures";
import type { ModeDepot } from "@/domaines/03-mise-en-location/dossier";

type OffreDuBanc = {
  organisationId: string; lotId: string; evenementVacanceId: string;
  corriger: (revision: number, surface: string) => Promise<string>;
};

export async function dossiersDuBanc(pool: Pool, b: OffreDuBanc) {
  const { organisationId, lotId, evenementVacanceId } = b;
  const bailleur = session.compte;
  await b.corriger(1,"40");
  const { rows: [offre] } = await pool.query<{ id: string }>(
    `update socle.offres_location set etat='ouverte'
       where organization_id=$1 and lot_id=$2 and evenement_vacance_id=$3
         and etat='brouillon' and controles->'blocages'='[]'::jsonb returning id`,
    [organisationId,lotId,evenementVacanceId]);
  const cible = { organisationId, lotId, evenementVacanceId, offreId:offre.id };

  // Utiliser de vraies plages brèves sur l'horloge de la base jetable.
  // Aucun accès direct au planning ni modification de la date des visites.
  const { rows: [horloge] } = await pool.query<{ heure: Date }>("select clock_timestamp() heure");
  const debut = horloge.heure.getTime()+5000;
  async function visite(decalage: number, mode: ModeDepot) {
    const candidatId = randomUUID();
    const compte = await inscrireVisiteurFictif(pool,cible,candidatId);
    session.compte = bailleur;
    const creneauId = randomUUID();
    const fin = new Date(debut+decalage+500).toISOString();
    await inscrirePlace(pool,{ ...cible, creneauId },{ debut:new Date(debut+decalage).toISOString(), fin });
    session.compte = compte;
    await organiserVisite(pool,{ ...cible, creneauId, demandeId:randomUUID() });
    const place = (await mesPlacesVisite(pool,cible)).find(p => p.id === creneauId);
    expect(place?.visiteId).toEqual(expect.any(String));
    const identite = { organisationId, offreId:offre.id, candidatId, candidatureId:randomUUID(),
      visiteId:place!.visiteId!, visiteEffectuee:true };
    const source = { ...identite, revision:1, etat:"active", mode, partageId:randomUUID(), accord:true,
      ressourcesMensuellesCentimes:246000, applicables:["A","B","C","D"], satisfaites:["A","C","D"] } as const;
    function publier(donnees: SourceCandidature = source) {
      session.compte = compte;
      return transmettreCandidature(pool,cible,async () => donnees);
    }
    return { identite, source, compte, publier, fin };
  }

  const lou = await visite(0,"classique");
  const sam = await visite(500,"dossierfacile");
  const terminer = async () => {
    await pool.query("select pg_sleep(greatest(0,extract(epoch from ($1::timestamptz-clock_timestamp()))))",[sam.fin]);
  };
  const comparer = async () => {
    session.compte = bailleur;
    const vue = await comparerDossiers(pool,cible);
    if (!vue) throw new Error("Comparaison fictive indisponible.");
    return vue.lignes;
  };
  const choix = async () => (await pool.query(
    "select donnees from socle.evenements where organization_id=$1 and type='candidature.retenue'",[organisationId])).rows;
  return { cible, bailleur, lou, sam, terminer, comparer, choix };
}
