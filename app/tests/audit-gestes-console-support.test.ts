/**
 * AUDIT DES GESTES (30/11/2026) — CONSOLE DE DIRECTION : le virement enregistré par le support.
 *
 * Écran : /admin/organisations/[orgId]/support (« Ouvrir le support » depuis la fiche du client), une carte par appel de
 * loyer qui garde un reste à payer.
 *  - `preparerEncaissementSupport` : bouton « Préparer ce seul encaissement » (motif et case de confirmation) ;
 *  - `executerEncaissementSupport` : bouton « Exécuter ce geste de support » (case de confirmation), dans les cinq minutes.
 * C'est le seul geste de la console qui écrit de l'argent dans le dossier d'un client.
 *
 * Chaque essai appelle L'ACTION SERVEUR elle-même, sous le jeton d'un compte fictif, sur la base locale, puis RELIT LA
 * BASE. Les fonctions SQL appelées étaient déjà essayées seules (tests/traversee-lecture-seule-base.test.ts) ; ici, c'est
 * le geste entier : lecture du formulaire, garde, message rendu, écrans rafraîchis, trace.
 *
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai : rien ne reste en base.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { annuler, banc, clientDeSession, creer, creerEspace, creerLocation, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, seConnecter, urlBase, type Location } from "./audit-gestes-parc-banc.test";
import { creerSuperviseur, debuterConsole, ecrituresTentees, journalAudit, profilsRefuses, verifierGarde, type Profil } from "./audit-gestes-console-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { executerEncaissementSupport, preparerEncaissementSupport, type EtatSupportEncaissement } from "@/app/actions/support-encaissement";

const REFUS_GARDE = "Compte de supervision avec double vérification requis.";
const MOTIF = "Virement reçu le 28, confirmé par le bailleur au téléphone";
const GENERIQUE = "Gerimmo n’a pas pu terminer cette action. Réessayez dans un instant ; si le problème continue, signalez-le depuis Aide et retours.";

describe.skipIf(!urlBase)("console : le virement enregistré par le support, joué pour de vrai", () => {
  let superviseur: string, org: string, gerant: string, location: Location, appel: string, profils: Profil[];

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuterConsole();
    superviseur = await creerSuperviseur();
    ({ org, gerant } = await creerEspace("proprietaire_direct", "Espace fictif suivi par le support"));
    location = await creerLocation(org);
    // L'appel du mois : 700 € de loyer et 50 € de charges, rien de reçu.
    appel = await creer(
      "insert into public.appels_loyer(organization_id, bail_id, periode, date_echeance, loyer_hc, charges, montant_du) values ($1, $2, date_trunc('month', current_date)::date, date_trunc('month', current_date)::date + 4, 700, 50, 750) returning id",
      [org, location.bail]);
    profils = await profilsRefuses(superviseur);
    seConnecter(superviseur);
    oublierAppels();
  });
  afterEach(annuler);

  const saisie = (champs: Record<string, string | null> = {}) => formulaire({ bailId: location.bail, appelId: appel, reste: "750", anterieure: "0", motif: MOTIF, confirmation: "oui", ...champs });
  const preparer = (champs: Record<string, string | null> = {}, espace = org) => preparerEncaissementSupport(espace, {}, saisie(champs));
  const executer = (gesteId: string | undefined, champs: Record<string, string | null> = {}) => executerEncaissementSupport(org, {}, formulaire({ gesteId: gesteId ?? "", confirmation: "oui", ...champs }));
  const gestes = () => lire("select id, auteur, organization_id, bail_id, appel_id, motif, reste::float8 as reste, anterieure::float8 as anterieure, execute_le is not null as execute, transaction_active, resultat->>'statut' as statut from support_interne.gestes_encaissement where organization_id = $1 order by cree_le", [org]);
  const encaissements = () => lire("select montant::float8 as montant, mode, note from public.encaissements where bail_id = $1 order by created_at", [location.bail]);
  const resteDu = async () => Number((await lire<{ r: string }>("select (montant_du - montant_couvert)::text as r from public.etat_loyers_bail_brut($1) where appel_id = $2", [location.bail, appel]))[0].r);

  // ───────────────────────────────────────── Préparer ─────────────────────────────────────────
  describe("preparerEncaissementSupport — « Préparer ce seul encaissement »", () => {
    it("garde : tout compte qui n'est pas superviseur permanent en double vérification est refusé, sans rien écrire", async () => {
      await verifierGarde(profils, () => preparer(), (rendu, profil) => expect(rendu, profil.nom).toEqual({ erreur: REFUS_GARDE }));
      expect(await gestes()).toEqual([]);
      expect(await journalAudit("support_encaissement_prepare")).toEqual([]);
    });

    it("superviseur permanent : le geste est préparé pour lui seul, cinq minutes, tracé ; aucun argent n'est encore écrit", async () => {
      const rendu = await preparer({ motif: `   ${MOTIF}  ` });
      expect(rendu.erreur).toBeUndefined();
      expect(rendu.gesteId).toMatch(/^[0-9a-f-]{36}$/);
      const duree = new Date(rendu.expireLe!).getTime() - Date.now();
      expect(duree).toBeGreaterThan(4 * 60_000);
      expect(duree).toBeLessThanOrEqual(5 * 60_000 + 1_000);
      expect(await gestes()).toEqual([{
        id: rendu.gesteId, auteur: superviseur, organization_id: org, bail_id: location.bail, appel_id: appel, motif: MOTIF,
        reste: 750, anterieure: 0, execute: false, transaction_active: null, statut: null,
      }]);
      const trace = await journalAudit("support_encaissement_prepare");
      expect(trace).toHaveLength(1);
      expect(trace[0]).toMatchObject({ account_id: superviseur, organization_id: org, details: { geste_id: rendu.gesteId, bail_id: location.bail, appel_id: appel, motif: MOTIF, auteur_reel: superviseur, reste: 750 } });
      expect(await encaissements()).toEqual([]);
      expect(await resteDu()).toBe(750);
      // La préparation ne change rien à l'écran : aucun rafraîchissement.
      expect(banc.revalidations).toEqual([]);
    });

    it("refuse une saisie incomplète avant tout appel à la base, avec le message de chaque cas", async () => {
      const avant = await ecrituresTentees();
      for (const [champs, message] of [
        [{ motif: "Trop bref" }, "Indiquez un motif de support de 10 à 500 caractères."],
        [{ motif: "x".repeat(501) }, "Indiquez un motif de support de 10 à 500 caractères."],
        [{ confirmation: null }, "Confirmez que le virement a déjà été reçu."],
        [{ reste: "0" }, "Rechargez les montants de l’appel de loyer."],
        [{ reste: "-750" }, "Rechargez les montants de l’appel de loyer."],
        [{ reste: "sept cents" }, "Rechargez les montants de l’appel de loyer."],
        [{ anterieure: "" }, "Rechargez les montants de l’appel de loyer."],
        [{ appelId: "pas-un-identifiant" }, "Appel de loyer introuvable."],
        [{ bailId: "" }, "Appel de loyer introuvable."],
      ] as const) {
        expect(await preparer(champs), JSON.stringify(champs)).toEqual({ erreur: message });
      }
      expect(await preparerEncaissementSupport("pas-un-espace", {}, saisie())).toEqual({ erreur: "Appel de loyer introuvable." });
      expect(banc.appels).toEqual([]);
      expect(await ecrituresTentees()).toBe(avant);
    });

    it("refuse un appel qui n'est pas celui de cet espace ou de ce bail : rien n'est préparé", async () => {
      const voisin = await creerEspace("proprietaire_direct", "Espace fictif voisin");
      const autreBail = await creerLocation(org);
      expect(await preparer({}, voisin.org)).toEqual({ erreur: "Appel de loyer introuvable" });
      expect(await preparer({ bailId: autreBail.bail })).toEqual({ erreur: "Appel de loyer introuvable" });
      expect(await preparer({ appelId: randomUUID() })).toEqual({ erreur: "Appel de loyer introuvable" });
      expect(await gestes()).toEqual([]);
      expect(await lire("select count(*)::int as n from support_interne.gestes_encaissement where organization_id = $1", [voisin.org])).toEqual([{ n: 0 }]);
      expect(await journalAudit("support_encaissement_prepare")).toEqual([]);
    });

    it("un reste écrit avec une virgule est lu tel quel (750,50 vaut 750,50, jamais 75050)", async () => {
      const rendu = await preparer({ reste: "750,50" });
      expect(rendu.gesteId).toBeTruthy();
      expect(await gestes()).toMatchObject([{ reste: 750.5 }]);
    });
  });

  // ───────────────────────────────────────── Exécuter ─────────────────────────────────────────
  describe("executerEncaissementSupport — « Exécuter ce geste de support »", () => {
    const SUCCES: EtatSupportEncaissement = { succes: "Encaissement enregistré. L’auteur, le motif et le résultat sont conservés au journal." };
    const SANS_EFFET = { erreur: "Aucun nouvel encaissement : le solde a changé, est déjà couvert ou le règlement a été annulé. Rechargez les loyers." };

    it("garde : le geste préparé par le superviseur ne peut être exécuté par aucun autre compte, et rien n'est écrit", async () => {
      const { gesteId } = await preparer();
      // La garde est dans la fonction SQL (l'action ne la répète pas) : le message de la base revient tel quel, sans point
      // final. Sans session, la base refuse l'appel lui-même (droit d'exécution) et l'écran rend le message générique.
      await verifierGarde(profils, () => executer(gesteId), (rendu, profil) => expect(rendu, profil.nom).toEqual({
        erreur: profil.compte ? "Compte de supervision avec double vérification requis" : GENERIQUE,
      }), ["rpc:executer_encaissement_support"]);
      expect(await encaissements()).toEqual([]);
      expect(await gestes()).toMatchObject([{ id: gesteId, execute: false, statut: null }]);
      expect(await journalAudit("support_encaissement_execute")).toEqual([]);
      // Un autre superviseur permanent non plus : le geste est attaché à son auteur.
      const collegue = await creerSuperviseur("collegue");
      seConnecter(collegue);
      expect(await executer(gesteId)).toEqual({ erreur: "Geste de support introuvable" });
      expect(await encaissements()).toEqual([]);
    });

    it("superviseur permanent : le virement est enregistré une fois, le reste tombe à zéro, la trace nomme l'auteur et le motif", async () => {
      const { gesteId } = await preparer();
      oublierAppels();
      expect(await executer(gesteId)).toEqual(SUCCES);
      expect(await encaissements()).toEqual([{ montant: 750, mode: "virement", note: "Encaissé depuis le quittancement" }]);
      expect(await resteDu()).toBe(0);
      expect(await gestes()).toMatchObject([{ id: gesteId, execute: true, transaction_active: null, statut: "enregistre" }]);
      const trace = await journalAudit("support_encaissement_execute");
      expect(trace).toHaveLength(1);
      expect(trace[0]).toMatchObject({ account_id: superviseur, organization_id: org, details: { geste_id: gesteId, bail_id: location.bail, appel_id: appel, motif: MOTIF, auteur_reel: superviseur, resultat: { statut: "enregistre", montant: 750 } } });
      expect(banc.revalidations).toEqual([`/admin/organisations/${org}/support`, `/agence/${org}`, `/espace/${org}`]);
      // Le bailleur voit le règlement dans son espace.
      seConnecter(gerant);
      const vu = await clientDeSession().from("encaissements").select("montant").eq("bail_id", location.bail);
      expect(vu.data).toEqual([{ montant: 750 }]);
    });

    it("double envoi : le second clic ne crée aucun doublon et le dit", async () => {
      const { gesteId } = await preparer();
      expect(await executer(gesteId)).toEqual(SUCCES);
      expect(await executer(gesteId)).toEqual({ succes: "Cet encaissement avait déjà été enregistré : aucun doublon." });
      expect(await encaissements()).toHaveLength(1);
      expect(await journalAudit("support_encaissement_execute")).toHaveLength(1);
    });

    it("deux préparations du même appel (double clic sur « Préparer ») : une seule exécution écrit de l'argent", async () => {
      const premier = await preparer();
      const second = await preparer();
      expect(second.gesteId).not.toBe(premier.gesteId);
      expect(await executer(premier.gesteId)).toEqual(SUCCES);
      expect(await executer(second.gesteId)).toEqual(SANS_EFFET);
      expect(await encaissements()).toHaveLength(1);
      expect(await gestes()).toMatchObject([{ statut: "enregistre" }, { statut: "deja_couvert" }]);
    });

    it("le solde a changé depuis la préparation (le bailleur a saisi un règlement) : rien n'est ajouté, et le message le dit", async () => {
      const { gesteId } = await preparer();
      await lire("insert into public.encaissements(organization_id, bail_id, montant) values ($1, $2, 300)", [org, location.bail]);
      oublierAppels();
      expect(await executer(gesteId)).toEqual(SANS_EFFET);
      expect((await encaissements()).map((e) => e.montant)).toEqual([300]);
      expect(await gestes()).toMatchObject([{ execute: true, statut: "solde_modifie" }]);
      expect(banc.revalidations).toEqual([]);
      // Le résultat « sans effet » est tracé lui aussi.
      expect((await journalAudit("support_encaissement_execute"))[0].details).toMatchObject({ resultat: { statut: "solde_modifie", montant: 0 } });
    });

    it("le règlement enregistré puis retiré par le bailleur : un nouveau clic ne le recrée pas", async () => {
      const { gesteId } = await preparer();
      expect(await executer(gesteId)).toEqual(SUCCES);
      await lire("delete from public.encaissements where bail_id = $1", [location.bail]);
      expect(await executer(gesteId)).toEqual(SANS_EFFET);
      expect(await encaissements()).toEqual([]);
    });

    it("geste expiré, sans confirmation ou inconnu : refusé, rien n'est écrit", async () => {
      const { gesteId } = await preparer();
      expect(await executer(gesteId, { confirmation: null })).toEqual({ erreur: "Confirmez l’enregistrement de cet encaissement." });
      expect(await executer("pas-un-identifiant")).toEqual({ erreur: "Geste de support introuvable." });
      expect(await executer(randomUUID())).toEqual({ erreur: "Geste de support introuvable" });
      await lire("update support_interne.gestes_encaissement set cree_le = clock_timestamp() - interval '6 minutes', expire_le = clock_timestamp() - interval '1 minute' where id = $1", [gesteId]);
      expect(await executer(gesteId)).toEqual({ erreur: "Geste de support expiré : préparez une nouvelle demande" });
      expect(await encaissements()).toEqual([]);
      expect(await journalAudit("support_encaissement_execute")).toEqual([]);
    });
  });
});
