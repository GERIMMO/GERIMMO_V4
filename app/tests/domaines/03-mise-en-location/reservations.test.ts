import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect, test } from "vitest";
// Installer la session fictive avant le chargement des services serveur.
import { logement, session } from "../../socle/banc-intervention";
import { demanderVisite, mesAvisVisite, mesPlacesVisite } from "@/socle/demande-visite";
import { traiterUneLivraison } from "@/socle/evenements";
import { annulerMaVisite, inscrirePlace, libererVisite, organiserVisite, reserverPlace, traiterVisites } from "@/socle/visites";
import { inscrireVisiteurFictif } from "../../socle/visites";
import { avecOffre, sansBase } from "./banc-projections";

type OffreDuBanc = {
  organisationId: string; lotId: string; evenementVacanceId: string;
  corriger: (revision: number, surface: string) => Promise<string>;
};

// L'ouverture de l'offre est simulée sur la fiche qualifiée de 03.
// Les droits, les faits et les réservations passent par le socle.
async function preparer(pool: Pool, b: OffreDuBanc) {
  const { organisationId, lotId } = b;
  const bailleur = session.compte;
  await b.corriger(1,"40");
  const { rows: [offre] } = await pool.query<{ id: string }>(
    `update socle.offres_location set etat='ouverte'
       where organization_id=$1 and lot_id=$2 and evenement_vacance_id=$3
         and etat='brouillon' and controles->'blocages'='[]'::jsonb returning id`,
    [organisationId,lotId,b.evenementVacanceId]);
  const a = { organisationId, lotId, offreId: offre.id };
  const lou = await inscrireVisiteurFictif(pool,a);
  const sam = await inscrireVisiteurFictif(pool,a);
  const plage = async (jour: number) => {
    const dates = { debut: new Date(Date.now()+jour*86400000).toISOString(),
      fin: new Date(Date.now()+jour*86400000+1800000).toISOString() };
    const place = { ...a, creneauId: randomUUID() };
    await inscrirePlace(pool,place,dates);
    return { place, dates };
  };
  const lireAvis = async (compte: string) => {
    session.compte = compte;
    return mesAvisVisite(pool,a);
  };
  const faits = async () => (await pool.query(
    `select type from socle.evenements where organization_id=$1 and type like 'visite.%' order by type`,
    [organisationId])).rows.map(r => r.type);
  return { a, bailleur, lou, sam, plage, lireAvis, faits };
}

test.skipIf(sansBase)("E · une place pour deux visiteurs, libération et avis uniques malgré les doubles clics", () =>
  avecOffre(async (pool,b) => {
    const { a, bailleur, lou, sam, plage, lireAvis, faits } = await preparer(pool,b);
    const { place, dates } = await plage(2);
    const org = a.organisationId;
    const envoyer = async (compte: string) => {
      session.compte = compte;
      const demande = { ...place, demandeId:randomUUID() };
      const id = await demanderVisite(pool,demande);
      expect(await demanderVisite(pool,demande)).toBe(id);
      return id;
    };
    // Déposer avec deux sessions distinctes puis faire concourir les deux
    // traitements sur la même place et sur deux connexions PostgreSQL.
    const un = await envoyer(lou), deux = await envoyer(sam);
    const recevoir = (id: string) => traiterUneLivraison(pool,org,"09","visite.demandee",
      (db,e) => reserverPlace(db,org,e.id),id);
    expect(await Promise.all([recevoir(un),recevoir(deux)])).toEqual(["succes","succes"]);
    await traiterVisites(pool,org);
    const confirme = "Votre visite est confirmée.", indisponible = "Cette place n’est plus disponible.";
    const [titulaire,autre] = (await lireAvis(lou))[0]?.message === confirme ? [lou,sam] : [sam,lou];
    expect(await lireAvis(autre)).toEqual([{ ...dates, message:indisponible }]);
    expect(await mesPlacesVisite(pool,a)).toEqual([]);
    expect(await lireAvis(titulaire)).toEqual([{ ...dates, message:confirme }]);
    const [active] = await mesPlacesVisite(pool,a);
    expect(active).toEqual({ ...dates, id:place.creneauId, visiteId:expect.any(String) });
    session.compte = bailleur;
    const annuler = () => libererVisite(pool,place,active.visiteId!);
    await Promise.all([annuler(),annuler()]);
    expect(await recevoir(un)).toBe("vide");
    expect(await recevoir(deux)).toBe("vide");
    expect(await lireAvis(titulaire)).toEqual([{ ...dates, message:"Votre visite est annulée." }]);
    expect(await lireAvis(autre)).toEqual([{ ...dates, message:indisponible }]);
    expect(await faits()).toEqual(["visite.annulee","visite.demandee","visite.demandee",
      "visite.indisponible","visite.planifiee"]);
    expect(await mesPlacesVisite(pool,a)).toEqual([{ ...dates, id:place.creneauId, visiteId:null }]);
    await organiserVisite(pool,{ ...place, demandeId:randomUUID() });
    const [nouvelle] = await mesPlacesVisite(pool,a);
    expect(nouvelle.visiteId).toEqual(expect.any(String));
    expect(nouvelle.visiteId).not.toBe(active.visiteId);
    expect(await lireAvis(autre)).toContainEqual({ ...dates, message:confirme });
  }));

test.skipIf(sansBase)("E et K · un tiers ou une autre organisation ne peut ni déplacer ni annuler", () =>
  avecOffre(async (pool,b) => {
    const { a, lou, sam, plage, faits } = await preparer(pool,b);
    const un = await plage(2), deux = await plage(3);
    const tiers = (await logement(pool)).bailleur;
    session.compte = lou;
    await organiserVisite(pool,{ ...un.place, demandeId:randomUUID() });
    const [ancienne] = await mesPlacesVisite(pool,a);
    const visite = ancienne.visiteId!;
    expect(visite).toEqual(expect.any(String));
    const deplacer = () => organiserVisite(pool,{
      ...deux.place, visitePrecedenteId:visite, demandeId:randomUUID(),
    });
    for (const compte of [tiers,sam]) {
      session.compte = compte;
      await expect(deplacer()).rejects.toThrow("Accès refusé");
      await expect(annulerMaVisite(pool,a,visite)).rejects.toThrow("Accès refusé");
      await expect(libererVisite(pool,un.place,visite)).rejects.toThrow("Accès refusé");
      if (compte === tiers) await expect(mesPlacesVisite(pool,a)).rejects.toThrow("Accès refusé");
    }
    expect(await faits()).toEqual(["visite.demandee","visite.planifiee"]);
    session.compte = sam;
    await organiserVisite(pool,{ ...deux.place, demandeId:randomUUID() });
    session.compte = lou;
    await deplacer();
    expect(await mesPlacesVisite(pool,a)).toEqual([ancienne]);
    expect(await mesAvisVisite(pool,a)).toContainEqual({
      ...deux.dates, message:"Cette place n’est plus disponible.",
    });
    await Promise.all([annulerMaVisite(pool,a,visite),annulerMaVisite(pool,a,visite)]);
    expect(await mesPlacesVisite(pool,a)).toEqual([{ ...un.dates, id:un.place.creneauId, visiteId:null }]);
    expect((await faits()).filter(type => type === "visite.annulee")).toHaveLength(1);
  }));

test.skipIf(sansBase)("E · hors disponibilité et panne après la réservation, aucune confirmation prématurée", () =>
  avecOffre(async (pool,b) => {
    const { a, lou, plage, faits } = await preparer(pool,b);
    const { place, dates } = await plage(4);
    session.compte = lou;
    await expect(demanderVisite(pool,{ ...a, demandeId:randomUUID(), creneauId:randomUUID() }))
      .rejects.toThrow("indisponible");
    expect(await faits()).toEqual([]);
    const org = a.organisationId;
    const id = await demanderVisite(pool,{ ...place, demandeId:randomUUID() });
    let confirmation = false;
    const resultat = await traiterUneLivraison(pool,org,"09","visite.demandee",async (db,e) => {
      await reserverPlace(db,org,e.id);
      const preuve = await db.query("select 1 from socle.evenements where organization_id=$1 and type='visite.planifiee'",[org]);
      confirmation = preuve.rowCount === 1;
      await db.query("select 1/0");
    },id);
    expect(confirmation).toBe(true);
    expect(resultat).toBe("echec");
    expect(await faits()).toEqual(["visite.demandee"]);
    expect(await mesAvisVisite(pool,a)).toEqual([]);
    expect(await mesPlacesVisite(pool,a)).toEqual([{ ...dates, id:place.creneauId, visiteId:null }]);
    await pool.query("select socle.reprendre($1,$2,'09','T-315')",[org,id]);
    await Promise.all([traiterVisites(pool,org),traiterVisites(pool,org)]);
    expect(await faits()).toEqual(["visite.demandee","visite.planifiee"]);
    expect(await mesAvisVisite(pool,a)).toEqual([{ ...dates, message:"Votre visite est confirmée." }]);
  }));
