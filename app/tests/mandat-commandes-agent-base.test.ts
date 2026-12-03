/**
 * PA-MANDAT-07 (audit Codex du 02/12/2026) — LA GARDE SERVEUR QUE L'ÉCRAN SUIT DÉSORMAIS.
 *
 * La fiche d'un mandant ne propose plus à l'agent les commandes du mandat (tests/mandat-commandes-agent.test.ts). Ce
 * fichier établit, sur la base locale, que ce choix d'écran recouvre exactement la garde : chacune de ces commandes,
 * jouée par l'agent titulaire du mandat (son propre portefeuille), est refusée par la base sans rien changer ; jouée par
 * l'administrateur, elle passe. Une tentative forcée de l'agent reste donc refusée.
 *
 * Banc : `audit-gestes-parc-banc.test.ts` (actions serveur réelles, client simulé sous le rôle et le jeton du compte).
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, clientDeSession, creer, creerEspace, creerLogement, debuter, fermerBanc, formulaire, lire, ouvrirBanc, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { ajouterLigneMandat, changerTitulaireMandat, creerMandat, modifierDateMandat, supprimerLigneMandat } from "@/app/actions/mandats";

const GERES_PAR_ADMIN = /Les mandats sont gérés par l.administrateur de l.agence/;

describe.skipIf(!urlBase)("PA-MANDAT-07 : la base refuse à l'agent chaque commande du mandat que l'écran ne lui propose plus", () => {
  let org: string, admin: string, agent: string, autreAgent: string, personne: string, mandat: string, ligne: string, lotLibre: string;
  const etat = async () => ({
    mandats: await lire("select id, etat::text, agent_account_id, to_char(date_debut,'YYYY-MM-DD') date_debut from public.mandats where organization_id=$1 order by created_at", [org]),
    lignes: await lire("select id, lot_id, taux_honoraires, date_fin from public.mandat_lignes where organization_id=$1 order by created_at", [org]),
  });

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    ({ org, gerant: admin } = await creerEspace("admin_agence", "Agence fictive PA-MANDAT-07"));
    agent = await ajouterMembre(org, "agent");
    autreAgent = await ajouterMembre(org, "agent");
    personne = await creer("insert into public.persons(organization_id,nom,prenom) values($1,'Mandant','Fictif') returning id", [org]);
    const { lot } = await creerLogement(org);
    lotLibre = (await creerLogement(org, "disponible", "Second logement fictif")).lot;
    await lire("insert into public.detentions(organization_id,person_id,lot_id,quote_part) values($1,$2,$3,100),($1,$2,$4,100) returning id", [org, personne, lot, lotLibre]);
    mandat = await creer("insert into public.mandats(organization_id,person_id,etat,date_debut,agent_account_id) values($1,$2,'brouillon',current_date,$3) returning id", [org, personne, agent]);
    ligne = await creer("insert into public.mandat_lignes(organization_id,mandat_id,lot_id,taux_honoraires) values($1,$2,$3,7) returning id", [org, mandat, lot]);
  });
  afterEach(annuler);

  it("agent titulaire : attribution, date, lots, état et nouveau mandat refusés ; rien ne change", async () => {
    // L'agent lit bien ce mandat : il est de son portefeuille.
    seConnecter(agent);
    const avant = await etat();
    const gestes: [string, () => Promise<{ erreur?: string; succes?: string }>][] = [
      ["Confié à", () => changerTitulaireMandat(org, personne, mandat, {}, formulaire({ agent_account_id: autreAgent }))],
      ["date de prise d'effet", () => modifierDateMandat(org, personne, mandat, {}, formulaire({ date_debut: "2027-01-01" }))],
      ["ajouter un lot", () => ajouterLigneMandat(org, personne, mandat, {}, formulaire({ lot_id: lotLibre, taux_honoraires: "6,5" }))],
      ["retirer un lot", () => supprimerLigneMandat(org, personne, mandat, ligne)],
      ["nouveau mandat", () => creerMandat(org, personne, {}, formulaire({ date_debut: "2027-01-01" }))],
    ];
    for (const [nom, geste] of gestes) {
      const rendu = await geste();
      expect(rendu.succes, nom).toBeUndefined();
      expect(rendu.erreur, nom).toMatch(GERES_PAR_ADMIN);
    }
    // Le changement d'état (« Passer à signer ») compte d'abord les lots par une lecture que le banc ne sait pas jouer
    // (`count: "exact"`) : on joue l'écriture qu'il ferait ensuite, sous l'identité de l'agent.
    const ecriture = await clientDeSession().from("mandats").update({ etat: "a_signer" }).eq("id", mandat).eq("organization_id", org).eq("etat", "brouillon").select("id");
    expect(ecriture.error?.message).toMatch(GERES_PAR_ADMIN);
    expect(await etat()).toEqual(avant);
  });

  it("administrateur : la même attribution passe (la garde ne vise que l'agent)", async () => {
    seConnecter(admin);
    expect(await changerTitulaireMandat(org, personne, mandat, {}, formulaire({ agent_account_id: autreAgent }))).toEqual({ succes: "Mandat confié." });
    expect(await lire("select agent_account_id from public.mandats where id=$1", [mandat])).toEqual([{ agent_account_id: autreAgent }]);
  });
});
