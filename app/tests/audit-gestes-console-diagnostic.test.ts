/**
 * AUDIT DES GESTES (30/11/2026) — CONSOLE DE DIRECTION : le diagnostic de l'espace d'un artisan.
 *
 *  - `entrerDansSessionArtisan` : fiche de l'artisan (/admin/clients/artisans/[artisanId]), encart « Consulter l'espace
 *    artisan », champ « Motif du diagnostic » et bouton « Diagnostiquer l'espace de … » ;
 *  - `quitterSessionArtisan` : bandeau rouge « Diagnostic en lecture seule », bouton « Fermer le diagnostic ».
 * Le parcours navigateur e2e/console-clients.spec.ts (« le diagnostic artisan exige un motif, reste en lecture seule et se
 * ferme ») clique déjà ces deux boutons sur le chemin heureux. Ici : la garde, les refus, la trace, le double envoi.
 *
 * Chaque essai appelle L'ACTION SERVEUR elle-même, sous le jeton d'un compte fictif, sur la base locale, puis RELIT LA
 * BASE. Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai : rien ne reste en base.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { annuler, banc, clientDeSession, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, redirectionDe, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";
import { adresseDe, creerArtisan, creerSuperviseur, debuterConsole, ecrituresTentees, journalAudit, profilsRefuses, renduOuRedirection, verifierGarde, type Profil } from "./audit-gestes-console-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { entrerDansSessionArtisan, quitterSessionArtisan } from "@/app/actions/session-artisan";

const MOTIF = "Vérifier la difficulté signalée sur une attestation";

describe.skipIf(!urlBase)("console : le diagnostic de l'espace d'un artisan, joué pour de vrai", () => {
  let superviseur: string, artisan: string, compteArtisan: string, profils: Profil[];

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuterConsole();
    superviseur = await creerSuperviseur();
    const cree = await creerArtisan("Plomberie fictive diagnostiquée");
    artisan = cree.artisan;
    compteArtisan = cree.compte!;
    profils = await profilsRefuses(superviseur);
    seConnecter(superviseur);
    oublierAppels();
  });
  afterEach(annuler);

  const entrer = (motif: string | null = MOTIF, cible = artisan) => entrerDansSessionArtisan(cible, {}, formulaire({ motif }));
  const quitter = (retour: string | null = artisan) => redirectionDe(quitterSessionArtisan(formulaire({ artisan_id: retour })));
  const sessions = (compte = superviseur) => lire("select artisan_id, motif, portee, fermee_le is not null as fermee, round(extract(epoch from (expire_le - ouverte_le)) / 60)::int as minutes from public.supervision_sessions_artisan where account_id = $1 order by ouverte_le, fermee_le nulls last", [compte]);
  const toutesLesSessions = async () => (await lire<{ n: number }>("select count(*)::int as n from public.supervision_sessions_artisan"))[0].n;
  const diagnosticEnCours = async () => (await clientDeSession().rpc("ma_session_artisan_diagnostic")).data as { artisan_id: string; raison_sociale: string; motif: string }[];
  /** Une écriture ordinaire de la console (ouvrir un relais), pour dire si le compte est en lecture seule. */
  async function tenterUneEcriture(): Promise<string | null> {
    const cible = await adresseDe(compteArtisan);
    const r = await clientDeSession().rpc("creer_relais_supervision", { p_email: cible, p_jours: 1, p_motif: "Essai d'écriture pendant le diagnostic" });
    return r.error?.message ?? null;
  }

  // ───────────────────────────────────────── Entrer ─────────────────────────────────────────
  describe("entrerDansSessionArtisan — « Diagnostiquer l'espace de … »", () => {
    it("garde : aucun compte autre qu'un superviseur permanent en double vérification n'ouvre de diagnostic", async () => {
      await verifierGarde(profils, async () => renduOuRedirection(entrer()), (rendu, profil) => {
        // Refusé : un message, jamais la redirection vers le portail de l'artisan.
        expect(rendu, profil.nom).toEqual({ rendu: { erreur: expect.stringMatching(/^Entrée impossible : /) } });
      }, ["rpc:ouvrir_session_artisan"]);
      expect(await toutesLesSessions()).toBe(0);
      expect(await journalAudit("ouverture_session_artisan")).toEqual([]);
      // L'artisan lui-même n'ouvre pas de « diagnostic » sur son propre espace.
      seConnecter(compteArtisan);
      expect(await renduOuRedirection(entrer())).toMatchObject({ rendu: { erreur: expect.stringMatching(/^Entrée impossible : /) } });
      expect(await toutesLesSessions()).toBe(0);
    });

    it("superviseur permanent : diagnostic ouvert trente minutes avec son motif, tracé, puis redirection vers le portail", async () => {
      expect(await redirectionDe(entrer(`  ${MOTIF}  `))).toBe("/artisan");
      expect(await sessions()).toEqual([{ artisan_id: artisan, motif: MOTIF, portee: "diagnostic", fermee: false, minutes: 30 }]);
      const trace = await journalAudit("ouverture_session_artisan");
      expect(trace).toHaveLength(1);
      expect(trace[0]).toMatchObject({ account_id: superviseur, organization_id: null, details: { artisan_id: artisan, motif: MOTIF, portee: "diagnostic", auteur_reel: superviseur } });
      // Le bandeau du portail lit cette session : cible, motif.
      expect(await diagnosticEnCours()).toMatchObject([{ artisan_id: artisan, raison_sociale: "Plomberie fictive diagnostiquée", motif: MOTIF }]);
    });

    it("pendant le diagnostic, le superviseur est en lecture seule : une écriture ordinaire de la console est refusée", async () => {
      expect(await tenterUneEcriture()).toBeNull();
      await redirectionDe(entrer());
      expect(await tenterUneEcriture()).toMatch(/Diagnostic artisan en lecture seule/);
      // L'artisan, lui, n'est pas gêné par le diagnostic ouvert sur son espace.
      seConnecter(compteArtisan);
      const fiche = await clientDeSession().from("artisans").select("id").eq("id", artisan).maybeSingle();
      expect(fiche.data).toEqual({ id: artisan });
    });

    it("motif absent, trop court ou trop long : refusé avant tout appel à la base", async () => {
      const avant = await ecrituresTentees();
      const attendu = { erreur: "Indiquez le motif du diagnostic (3 à 1000 caractères)." };
      expect(await entrer(null)).toEqual(attendu);
      expect(await entrer("  ab  ")).toEqual(attendu);
      expect(await entrer("x".repeat(1001))).toEqual(attendu);
      expect(banc.appels).toEqual([]);
      expect(await ecrituresTentees()).toBe(avant);
    });

    it("artisan inconnu : refus en clair, aucun diagnostic ouvert", async () => {
      expect(await entrer(MOTIF, randomUUID())).toEqual({ erreur: "Entrée impossible : Artisan inconnu." });
      expect(await sessions()).toEqual([]);
      expect(await journalAudit("ouverture_session_artisan")).toEqual([]);
    });

    it("double envoi, ou second diagnostic chez un autre artisan : une seule session ouverte, la précédente est fermée et tracée", async () => {
      const autre = await creerArtisan("Électricité fictive", false);
      await redirectionDe(entrer());
      await redirectionDe(entrer());
      expect(await sessions()).toMatchObject([{ artisan_id: artisan, fermee: true }, { artisan_id: artisan, fermee: false }]);
      await redirectionDe(entrer("Second diagnostic, autre artisan", autre.artisan));
      const toutes = await sessions();
      expect(toutes.filter((s) => !s.fermee)).toMatchObject([{ artisan_id: autre.artisan, motif: "Second diagnostic, autre artisan" }]);
      expect(toutes).toHaveLength(3);
      expect(await journalAudit("ouverture_session_artisan")).toHaveLength(3);
      expect(await journalAudit("fermeture_session_artisan")).toHaveLength(2);
      expect(await diagnosticEnCours()).toMatchObject([{ artisan_id: autre.artisan }]);
    });
  });

  // ───────────────────────────────────────── Quitter ─────────────────────────────────────────
  describe("quitterSessionArtisan — « Fermer le diagnostic »", () => {
    it("ferme la session, la trace, rend les écritures et revient à la fiche de l'artisan", async () => {
      await redirectionDe(entrer());
      oublierAppels();
      expect(await quitter()).toBe(`/admin/clients/artisans/${artisan}`);
      expect(await sessions()).toMatchObject([{ artisan_id: artisan, fermee: true }]);
      const trace = await journalAudit("fermeture_session_artisan");
      expect(trace).toHaveLength(1);
      expect(trace[0]).toMatchObject({ account_id: superviseur, details: { artisan_id: artisan, portee: "diagnostic", auteur_reel: superviseur } });
      expect(await diagnosticEnCours()).toEqual([]);
      expect(await tenterUneEcriture()).toBeNull();
    });

    it("double envoi : le second clic n'écrit rien de plus et quitte quand même", async () => {
      await redirectionDe(entrer());
      await quitter();
      const avant = await ecrituresTentees();
      expect(await quitter()).toBe(`/admin/clients/artisans/${artisan}`);
      expect(await ecrituresTentees()).toBe(avant);
      expect(await journalAudit("fermeture_session_artisan")).toHaveLength(1);
      // Sans fiche de retour, on revient à la liste des clients.
      expect(await quitter(null)).toBe("/admin/clients");
      expect(await quitter("   ")).toBe("/admin/clients");
    });

    it("un autre compte ne ferme pas le diagnostic du superviseur, et n'écrit rien", async () => {
      await redirectionDe(entrer());
      await verifierGarde(profils.filter((p) => !(p.compte === superviseur)), () => quitter(), (rendu, profil) => {
        expect(rendu, profil.nom).toBe(`/admin/clients/artisans/${artisan}`);
      }, ["rpc:fermer_session_artisan"]);
      expect(await sessions()).toMatchObject([{ artisan_id: artisan, fermee: false }]);
      expect(await journalAudit("fermeture_session_artisan")).toEqual([]);
    });

    it("le superviseur qui a perdu son second facteur peut encore fermer son diagnostic (une fermeture ne se refuse pas)", async () => {
      await redirectionDe(entrer());
      seConnecter(superviseur, "aal1");
      expect(await quitter()).toBe(`/admin/clients/artisans/${artisan}`);
      expect(await sessions()).toMatchObject([{ fermee: true }]);
      expect(await journalAudit("fermeture_session_artisan")).toHaveLength(1);
    });
  });
});
