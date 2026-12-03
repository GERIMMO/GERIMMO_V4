/**
 * PA-MANDAT-07, suite (03/12/2026) — « Mandat PDF » sur la fiche d'un mandant, joué par l'agent.
 *
 * Question : la fiche laissait à l'agent le bouton « Mandat PDF ». Constat sur la base locale, l'action serveur
 * `genererDocument` jouée sous l'identité de l'agent : un mandat hors de son portefeuille était introuvable ; pour un
 * mandat de son portefeuille, le PDF était rangé dans Documents, puis chaque lien (mandat, mandant, lots) était refusé
 * par la politique de lecture du portefeuille (`document_liens_agent_portefeuille`) : pièce orpheline, invisible de lui,
 * et message d'échec. Le mandat lui-même relève de l'administrateur (la base refuse à l'agent toute écriture sur les
 * mandats) : le bouton n'est plus proposé à l'agent (tests/mandat-commandes-agent.test.ts) et l'action refuse les
 * documents d'un mandat (catalogue : cible « mandat ») avant toute lecture ou tout dépôt.
 *
 * Banc `audit-gestes-parc-banc.test.ts` ; seuls le rendu PDF (navigateur sans tête) et l'assemblage (une lecture
 * imbriquée que le banc ne sait pas jouer) sont remplacés.
 *
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, creer, creerEspace, creerLogement, debuter, fermerBanc, lire, ouvrirBanc, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));
vi.mock("@/lib/documents/rendu", () => ({
  rendrePdf: async (doc: { html: string }) => new TextEncoder().encode(`%PDF-1.4\n% ${doc.html.length}\n%%EOF`),
  copieDeTravail: () => undefined,
}));

// L'assemblage réel du mandat lit les lots par une ressource imbriquée, que le banc ne sait pas jouer : il est remplacé par
// les mêmes lectures à plat (mandat, puis lots en cours du mandat), sous l'identité du compte. Tout le reste de l'action
// (garde, dépôt dans Documents, liens vers le mandat, la personne et les lots) est le code réel.
type Lecteur = { from: (table: string) => { select: (c: string) => Filtre } };
type Filtre = { eq: (c: string, v: unknown) => Filtre; is: (c: string, v: null) => Filtre; maybeSingle: () => Promise<{ data: Record<string, string> | null }> } & PromiseLike<{ data: Record<string, string>[] | null }>;
vi.mock("@/lib/documents/modeles", async (original) => {
  const reel = await original<typeof import("@/lib/documents/modeles")>();
  const assembler = async (db: Lecteur, orgId: string, mandatId: string) => {
    const { data: mandat } = await db.from("mandats").select("id, person_id").eq("id", mandatId).eq("organization_id", orgId).maybeSingle();
    if (!mandat) return { erreur: "Mandat introuvable." };
    const { data: lignes } = await db.from("mandat_lignes").select("lot_id").eq("mandat_id", mandatId).eq("organization_id", orgId).is("date_fin", null);
    return {
      document: { html: "<p>Mandat de gestion fictif</p>", piedHtml: "", titreDocument: "Mandat de gestion", reference: "M-TEST", empreinte: "e", manquants: [] },
      titreGed: "Mandat de gestion — Fictif",
      nomFichier: "mandat-gestion-test",
      liens: [{ entite: "mandat", entiteId: mandat.id }, { entite: "personne", entiteId: mandat.person_id }, ...(lignes ?? []).map((l) => ({ entite: "lot", entiteId: l.lot_id }))],
    };
  };
  return { ...reel, MODELES: { ...reel.MODELES, mandat_gestion: { ...reel.MODELES.mandat_gestion, assembler } } };
});

import { genererDocument } from "@/app/actions/documents-generes";

describe.skipIf(!urlBase)("« Mandat PDF » joué par l'agent", () => {
  let org: string, admin: string, agent: string, autreAgent: string, mandatAgent: string, mandatAutre: string, personne: string;

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    ({ org, gerant: admin } = await creerEspace("admin_agence", "Agence fictive Mandat PDF"));
    await lire("update public.organizations set address_line1='1 rue du Test', postal_code='75011', city='Paris', siret='12345678900011', carte_pro='CPI 7501 2026 000 000 001', garantie_financiere='Garant fictif, 110 000 €', email_contact='agence@exemple.invalid', telephone='0100000000' where id=$1 returning id", [org]);
    agent = await ajouterMembre(org, "agent");
    autreAgent = await ajouterMembre(org, "agent");
    personne = await creer("insert into public.persons(organization_id,nom,prenom,email,address_line1,postal_code,city) values($1,'Mandant','Fictif','mandant@exemple.invalid','2 rue du Test','75011','Paris') returning id", [org]);
    const { lot } = await creerLogement(org);
    const lot2 = (await creerLogement(org, "disponible", "Second logement")).lot;
    await lire("insert into public.detentions(organization_id,person_id,lot_id,quote_part) values($1,$2,$3,100),($1,$2,$4,100) returning id", [org, personne, lot, lot2]);
    mandatAgent = await creer("insert into public.mandats(organization_id,person_id,etat,date_debut,agent_account_id) values($1,$2,'brouillon',current_date,$3) returning id", [org, personne, agent]);
    await lire("insert into public.mandat_lignes(organization_id,mandat_id,lot_id,taux_honoraires) values($1,$2,$3,7) returning id", [org, mandatAgent, lot]);
    mandatAutre = await creer("insert into public.mandats(organization_id,person_id,etat,date_debut,agent_account_id) values($1,$2,'brouillon',current_date,$3) returning id", [org, personne, autreAgent]);
    await lire("insert into public.mandat_lignes(organization_id,mandat_id,lot_id,taux_honoraires) values($1,$2,$3,8) returning id", [org, mandatAutre, lot2]);
  });
  afterEach(annuler);

  const documents = () => lire("select d.type::text, (select array_agg(l.entite::text order by l.entite::text) from public.document_liens l where l.document_id=d.id) liens from public.documents d where d.organization_id=$1 order by d.created_at", [org]);

  const REFUS = { erreur: "Les documents du mandat sont préparés par l’administrateur de l’agence." };

  it("mandat de son portefeuille : refus explicite, avant tout dépôt ; aucun document, le mandat inchangé", async () => {
    // Avant le 03/12 : « Le PDF a été enregistré dans Documents, mais son rattachement au dossier a échoué » — le PDF
    // restait rangé sous l'espace, sans lien vers le mandat, le mandant ni les lots (la politique de lecture du
    // portefeuille refusait chacun de ces liens à l'agent), donc invisible de lui.
    const avant = await lire("select etat::text, agent_account_id from public.mandats where id=$1", [mandatAgent]);
    seConnecter(agent);
    expect(await genererDocument(org, "mandat_gestion", mandatAgent, `/agence/${org}/personnes/${personne}`)).toEqual(REFUS);
    expect(await documents()).toEqual([]);
    expect(await lire("select etat::text, agent_account_id from public.mandats where id=$1", [mandatAgent])).toEqual(avant);
  });

  it("mandat hors de son portefeuille, et autres documents du mandat (avenant, résiliation) : même refus, rien de créé", async () => {
    seConnecter(agent);
    expect(await genererDocument(org, "mandat_gestion", mandatAutre, `/agence/${org}/personnes/${personne}`)).toEqual(REFUS);
    for (const code of ["avenant_mandat", "avenant_perimetre", "resiliation_mandat"] as const) {
      expect(await genererDocument(org, code, mandatAgent, `/agence/${org}/personnes/${personne}`), code).toEqual(REFUS);
    }
    expect(await documents()).toEqual([]);
  });

  it("témoin : l'administrateur produit le PDF, rangé dans Documents et rattaché au mandat, au mandant et aux lots", async () => {
    seConnecter(admin);
    const r = await genererDocument(org, "mandat_gestion", mandatAutre, `/agence/${org}/personnes/${personne}`);
    expect(r.erreur).toBeUndefined();
    expect(r.documentId).toBeTruthy();
    expect(await documents()).toEqual([{ type: "mandat", liens: ["lot", "mandat", "organisation", "personne"] }]);
  });
});
