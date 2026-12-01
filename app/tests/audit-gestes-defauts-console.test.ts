/**
 * AUDIT DES GESTES (30/11/2026), lot « console de direction et comptes » — LES DÉFAUTS CONSTATÉS.
 *
 * Chaque essai ci-dessous décrit le comportement ATTENDU d'une action serveur et ÉCHOUE aujourd'hui : il est marqué
 * `it.fails`, pour que la suite reste verte et que le défaut reste visible. Rien n'a été corrigé dans `src/` ni dans la
 * base. Le jour où un défaut est corrigé, son essai « réussit » : vitest le signale alors en rouge (« attendu en échec ») ;
 * il suffit de remplacer `defaut(` par `it(` et de le ranger avec les autres essais du geste.
 *
 * `defaut()` n'accepte qu'UNE raison d'échouer : l'attendu final. Une préparation qui casse (fixture, base absente)
 * rend la main sans erreur, donc l'essai passe au rouge au lieu de se faire passer pour le défaut. Pour LIRE ce qui est
 * observé (message rendu, lignes en base) : `AUDIT_GESTES_MONTRER=1 npx vitest run --reporter=verbose tests/audit-gestes-defauts-console.test.ts`.
 *
 * Aucun défaut bloquant n'a été constaté dans ce lot : toutes les gardes essayées tiennent (voir les fichiers
 * `audit-gestes-console-*.test.ts`). Un défaut important (C-1), les autres mineurs.
 *
 * Même banc que les autres fichiers du lot : action serveur réelle, compte fictif, base locale, transaction annulée.
 * Nécessite SUPABASE_DB_URL.
 *
 * CORRECTIONS DU 30/11/2026 : C-1, C-2, C-6, C-8 et C-13 sont corrigés (code de `src/` et migration 20261130140000). Leurs
 * essais sont passés de `defaut(` à `corrige(` (un `it` ordinaire), attendu inchangé : ils doivent maintenant réussir, sur
 * une base où la migration est appliquée. Les commentaires « DÉFAUT … » gardent le constat d'origine (ce qui était
 * observé AVANT la correction). Restent en `defaut(` : C-3, C-4, C-5, C-7 et C-9 à C-12.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, banc, clientDeSession, creer, creerCompte, creerEspace, creerLocation, creerLogement, fermerBanc, formulaire, lire, ouvrirBanc, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";
import { adresseDe, creerArtisan, creerSuperviseur, debuterConsole, journalAudit, observe, renduOuRedirection } from "./audit-gestes-console-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("next/headers", async () => (await import("./audit-gestes-console-banc.test")).simulacreEntetes());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));
// Lectures GitHub et Vercel d'autres gestes du même fichier d'actions : jamais appelées ici, jamais de réseau.
vi.mock("@/lib/suivi-corrections", () => ({ verifierCorrection: async () => { throw new Error("réseau interdit dans cet essai"); } }));
vi.mock("@/lib/suivi-publication", () => ({ verifierPublication: async () => { throw new Error("réseau interdit dans cet essai"); } }));

import { seReconnecterPourArchive } from "@/app/actions/archive-identite";
import { ouvrirEspaceProprietaire } from "@/app/actions/auth";
import { creerDelegation, revoquerDelegation } from "@/app/actions/autonomie";
import { enregistrerConsigne } from "@/app/actions/consignes-vacances";
import { enregistrerNouveauBilan, gelerFermetureCompte } from "@/app/actions/fermeture-compte";
import { changerTitulaireMandat, supprimerLigneMandat } from "@/app/actions/mandats";
import { modifierCollaborateur } from "@/app/actions/organisation";
import { entrerDansSessionArtisan } from "@/app/actions/session-artisan";
import { champParis } from "@/lib/dates-supervision";

/** Un défaut : `observer` joue le geste (il ne doit pas lever), `attendu` dit ce qui devrait être vrai et ne l'est pas. */
function defaut<T>(nom: string, observer: () => Promise<T>, attendu: (observe: T) => void): void {
  it.fails(nom, async () => {
    let vu: T;
    try {
      vu = await observer();
    } catch (e) {
      console.error(`[audit des gestes] préparation en échec, le défaut n'est PAS démontré : ${nom}`, e);
      return;
    }
    // AUDIT_GESTES_MONTRER=1 : affiche ce que le geste a réellement rendu ou laissé en base (la preuve du défaut).
    if (process.env.AUDIT_GESTES_MONTRER) console.log(`[observé] ${nom}\n${JSON.stringify(vu, null, 1)}`);
    attendu(vu);
  });
}
/**
 * Un défaut CORRIGÉ (30/11/2026, migration 20261130140000 et corrections de `src/`) : le même essai, son attendu inchangé,
 * désormais EXIGÉ (`it`). Une préparation qui casse (`exiger`) n'est plus avalée : elle fait échouer l'essai.
 */
function corrige<T>(nom: string, observer: () => Promise<T>, attendu: (observe: T) => void): void {
  it(nom, async () => {
    const vu = await observer();
    if (process.env.AUDIT_GESTES_MONTRER) console.log(`[observé] ${nom}\n${JSON.stringify(vu, null, 1)}`);
    attendu(vu);
  });
}
/** Une étape de préparation qui doit réussir : sinon l'essai s'arrête (et `defaut()` le signale en rouge). */
function exiger(condition: unknown, quoi: string): asserts condition {
  if (!condition) throw new Error(`préparation : ${quoi}`);
}
const JARGON = /relation "|constraint|violates|invalid input syntax|null value in column|[a-z]+_[a-z_]+:/;

describe.skipIf(!urlBase)("défauts constatés par l'audit des gestes (console de direction, comptes, agences)", () => {
  let superviseur: string;

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuterConsole();
    superviseur = await creerSuperviseur();
    seConnecter(superviseur);
  });
  afterEach(annuler);

  /** Un bailleur seul gérant de son espace, dont la fermeture est programmée par la fonction réelle (sans souscription). */
  async function fermetureProgrammee() {
    const { org, gerant: titulaire } = await creerEspace("proprietaire_direct", "Espace fictif à fermer");
    await creerLocation(org);
    const fermeture = String((await lire<{ id: string }>("select (public.programmer_fermeture_compte($1, 'super_admin', null, null, $2)) ->> 'id' as id", [titulaire, superviseur]))[0].id);
    return { org, titulaire, fermeture };
  }
  /** Le périmètre grandit après la programmation, puis la tâche de nuit refuse : l'écran propose « Enregistrer le nouveau bilan ». */
  async function bilanChange() {
    const f = await fermetureProgrammee();
    const agence = String((await lire<{ id: string }>("insert into public.organizations(name, type, status) values ('Agence fictive reprise depuis', 'agence', 'active') returning id"))[0].id);
    await lire("insert into public.memberships(account_id, organization_id, role) values ($1, $2, 'admin_agence')", [f.titulaire, agence]);
    await lire("update public.fermetures_comptes set effacement_prevu_le = (now() at time zone 'Europe/Paris')::date - 1 where id = $1", [f.fermeture]);
    await lire("insert into public.tech_log(account_id, evenement, details) values (null, 'tache_sauvegarde', '{\"echecs\": \"0\"}')");
    const nuit = (await lire<{ r: { etat: string } }>("select public.executer_fermeture_compte($1) as r", [f.fermeture]))[0].r;
    exiger(nuit.etat === "bilan_change", `la tâche de nuit devait refuser pour « bilan changé », elle a rendu ${nuit.etat}`);
    return { ...f, agence };
  }

  // ═════════════════════════════════════════ IMPORTANT ═════════════════════════════════════════

  // DÉFAUT C-1 (important, traçabilité d'une décision d'effacement) — src/app/actions/fermeture-compte.ts:181,
  // `enregistrerNouveauBilan` (/admin/donnees, bouton « Enregistrer le nouveau bilan »), fonction SQL
  // `simuler_fermeture_compte(p_account, p_fermeture)` (migration 20261024130000_fermeture_comptes.sql).
  // Scénario : une fermeture est programmée pour un bailleur (un espace). Avant la date d'effet, il devient seul
  // responsable d'une agence. La nuit de la date d'effet, la base refuse d'effacer (« Bilan changé depuis la
  // programmation ») et la console propose « Enregistrer le nouveau bilan ». Le superviseur clique.
  // Observé : « Nouveau bilan enregistré : 2 espaces effacés entièrement… » ; le bilan de la ligne est remplacé, et la nuit
  // suivante les DEUX espaces sont effacés. Le journal d'audit ne garde AUCUNE ligne de ce geste : ni qui a accepté le
  // périmètre élargi, ni quand, ni lequel (seule `simulee_le` change sur la ligne, sans auteur).
  // Attendu : une ligne d'audit au nom du superviseur (comme « Geler », « Programmer », « Annuler » : `fermeture_gelee`,
  // `fermeture_programmee`…), puisque « chaque geste de la console laisse sa ligne » (src/lib/journal-supervision.ts:1).
  // Correction proposée : dans `simuler_fermeture_compte`, quand `p_fermeture` est fourni et que la ligne est mise à jour,
  // insérer `audit_log(action = 'fermeture_bilan_enregistre', details = { fermeture_id, espaces avant/après })` ; ou une
  // fonction dédiée `enregistrer_bilan_fermeture` appelée par l'action.
  corrige("C-1 — « Enregistrer le nouveau bilan » laisse une ligne au journal d'audit, au nom du superviseur", async () => {
    const { fermeture } = await bilanChange();
    const avant = (await lire<{ n: number }>("select count(*)::int as n from public.audit_log"))[0].n;
    const rendu = await enregistrerNouveauBilan({}, formulaire({ fermeture_id: fermeture }));
    exiger(rendu.succes?.startsWith("Nouveau bilan enregistré : 2 espaces"), `le geste devait réussir, il a rendu ${JSON.stringify(rendu)}`);
    const lignes = await lire<{ action: string; account_id: string | null }>("select action, account_id from public.audit_log where details::text like '%' || $1 || '%' order by created_at", [fermeture]);
    return { rendu, lignesAjoutees: (await lire<{ n: number }>("select count(*)::int as n from public.audit_log"))[0].n - avant, lignes };
  }, (vu) => {
    expect(vu.lignes.filter((l) => l.account_id === superviseur && /bilan/.test(l.action))).toHaveLength(1);
  });

  // ═════════════════════════════════════════ MINEURS ═════════════════════════════════════════

  // DÉFAUT C-2 (mineur, écran qui contredit le geste) — même action, src/app/actions/fermeture-compte.ts:181-198, et
  // src/app/admin/donnees/fermetures.tsx:81-82.
  // Scénario : même situation ; le superviseur enregistre le nouveau bilan.
  // Observé : la ligne garde `derniere_erreur = « Bilan changé depuis la programmation… »` jusqu'au prochain passage de
  // nuit : l'écran, rafraîchi, affiche encore « Dernière tentative en échec : Bilan changé… Relisez le bilan
  // (« Enregistrer le nouveau bilan ») ou annulez la fermeture » et repropose le bouton, sous le message de succès.
  // Attendu : le refus levé disparaît de la ligne dès que le nouveau bilan est enregistré.
  // Correction proposée : remettre `derniere_erreur` à NULL dans la mise à jour faite par `simuler_fermeture_compte`
  // quand `p_fermeture` est fourni (ou filtrer l'affichage sur `simulee_le > derniere_tentative_le`).
  corrige("C-2 — après « Enregistrer le nouveau bilan », la ligne n'affiche plus le refus « Bilan changé »", async () => {
    const { fermeture } = await bilanChange();
    const rendu = await enregistrerNouveauBilan({}, formulaire({ fermeture_id: fermeture }));
    exiger(rendu.succes, `le geste devait réussir, il a rendu ${JSON.stringify(rendu)}`);
    return (await lire<{ derniere_erreur: string | null }>("select derniere_erreur from public.fermetures_comptes where id = $1", [fermeture]))[0];
  }, (vu) => {
    expect(vu.derniere_erreur).toBeNull();
  });

  // DÉFAUT C-3 (mineur, message faux) — même action, src/app/actions/fermeture-compte.ts:196.
  // Scénario : le refus « Bilan changé » est affiché ; le superviseur gèle la fermeture (litige), puis enregistre le
  // nouveau bilan.
  // Observé : « … La fermeture s'exécutera la nuit suivante. » alors que le gel est posé : rien ne s'exécutera.
  // Attendu : un message qui ne promet pas l'exécution tant que le gel est posé.
  // Correction proposée : lire `gel_motif` avec `account_id` (ligne 187) et adapter la fin du message.
  defaut("C-3 — fermeture gelée : « Enregistrer le nouveau bilan » n'annonce pas une exécution la nuit suivante", async () => {
    const { fermeture } = await bilanChange();
    const gel = await gelerFermetureCompte({}, formulaire({ fermeture_id: fermeture, motif: "Litige en cours avec le titulaire" }));
    exiger(gel.succes, `le gel devait être posé, il a rendu ${JSON.stringify(gel)}`);
    return enregistrerNouveauBilan({}, formulaire({ fermeture_id: fermeture }));
  }, (vu) => {
    expect(vu.succes ?? vu.erreur).not.toMatch(/s’exécutera la nuit suivante/);
  });

  // DÉFAUT C-4 (mineur, un bouton fait le contraire de son nom) — src/app/actions/fermeture-compte.ts:201-212,
  // `gelerFermetureCompte` (/admin/donnees, bouton « Geler la fermeture »).
  // Scénario : le superviseur veut geler et saisit un motif fait d'espaces (le champ exige cinq caractères : cinq
  // espaces passent le contrôle du navigateur).
  // Observé : « Gel levé : la fermeture s'exécutera à sa date. » ; aucun gel n'est posé, et une ligne `fermeture_degelee`
  // est écrite au journal alors qu'aucun gel n'existait. Le même geste sert « Geler » et « Lever le gel », distingués
  // par le seul motif vide.
  // Attendu : refus (« Motif de gel : 5 à 1000 caractères »), rien au journal.
  // Correction proposée : un champ caché `operation` (« geler » / « lever ») dans les deux formulaires de
  // src/app/admin/donnees/gestes-fermeture.tsx, et refuser « geler » sans motif dans l'action.
  defaut("C-4 — « Geler la fermeture » avec un motif fait d'espaces est refusé, et rien n'est tracé", async () => {
    const { fermeture } = await fermetureProgrammee();
    // Ce que le formulaire « Geler la fermeture » envoie quand le motif n'est fait que d'espaces.
    const rendu = await gelerFermetureCompte({}, formulaire({ fermeture_id: fermeture, motif: "      " }));
    return { rendu, degel: await journalAudit("fermeture_degelee") };
  }, (vu) => {
    expect(vu.rendu.succes).toBeUndefined();
    expect(vu.degel).toEqual([]);
  });

  // DÉFAUT C-5 (mineur, double écriture) — src/app/actions/autonomie.ts:21-35, `creerDelegation` (/admin/relais, bouton
  // « Ouvrir le relais de suivi »), fonction `creer_relais_supervision` (migration 20261018061548_supervision_complete.sql).
  // Scénario : le formulaire part deux fois pour le même remplaçant (réponse perdue puis nouvel envoi, second onglet).
  // Observé : deux relais actifs pour le même compte. « Retirer l'accès » sur l'un répond « L'accès du relais est
  // révoqué. » alors que le remplaçant garde son accès de lecture par l'autre (`has_supervision_power('lecture')` reste
  // vrai) ; il faut retirer les deux lignes, que l'écran liste séparément.
  // Attendu : un seul relais en cours par compte (le second envoi le dit, ou prolonge le premier).
  // Correction proposée : dans `creer_relais_supervision`, refuser (ou remplacer) quand un relais actif et non échu
  // existe déjà pour ce compte ; à défaut, un index unique partiel sur `supervision_delegations(account_id) where active`.
  defaut("C-5 — deux envois de « Ouvrir le relais de suivi » n'ouvrent qu'un relais, et « Retirer l'accès » le retire vraiment", async () => {
    const remplacant = await creerCompte("remplacant");
    const email = await adresseDe(remplacant);
    const envoi = () => creerDelegation({}, formulaire({ email, jours: "7", motif: "Congés du dirigeant" }));
    exiger((await envoi()).succes, "le premier envoi devait ouvrir le relais");
    const second = await envoi();
    const relais = await lire<{ id: string; active: boolean }>("select id, active from public.supervision_delegations where account_id = $1 order by cree_le, id", [remplacant]);
    const retrait = await revoquerDelegation(relais[0].id);
    seConnecter(remplacant, "aal2");
    const accesRestant = (await clientDeSession().rpc("has_supervision_power", { p_pouvoir: "lecture" })).data;
    return { second, relais, retrait, accesRestant };
  }, (vu) => {
    expect(vu.relais).toHaveLength(1);
    expect(vu.accesRestant).toBe(false);
  });

  // DÉFAUT C-6 (mineur, message technique) — src/app/actions/consignes-vacances.ts:17 (`if (error) return { erreur:
  // error.message }` : le message de la base est rendu tel quel, sans `sansJargon`), geste `enregistrerConsigne`
  // (/admin/consignes, bouton « Préparer la consigne »).
  // Scénario : le titre saisi fait trois caractères en comptant ses espaces (« a  » : le navigateur l'accepte).
  // Observé : « new row for relation "supervision_consignes_versions" violates check constraint
  // "supervision_consignes_versions_titre_check" ». Même chose pour un texte fait d'espaces, un plafond à 0 ou vide
  // (contrainte ou « null value in column… »), un responsable non choisi (« invalid input syntax for type uuid: "" »).
  // Attendu : un message en français, sans nom de table ni de contrainte ; rien n'est créé (c'est déjà le cas).
  // Correction proposée : valider titre, texte, plafonds et responsable dans l'action avant l'appel, et passer le
  // message de la base par `sansJargon` (qui devrait aussi retenir « invalid input syntax »).
  corrige("C-6 — « Préparer la consigne » refuse un titre fait d'espaces par un message lisible, sans jargon de la base", async () => {
    const dans = (heures: number) => champParis(new Date(Date.now() + heures * 3_600_000).toISOString());
    const saisie = (champs: Record<string, string>) => formulaire({
      id: "", version: "0", titre: "Surveiller les quittances", texte: "Observer uniquement la mission de quittances.", mission: "quittances",
      debut: dans(-1), fin: dans(48), responsable: superviseur, budget_total: "2", budget_mensuel: "2", types: ["lecture_missions"], ...champs,
    });
    return {
      titre: await enregistrerConsigne({}, saisie({ titre: "  a  " })),
      plafond: await enregistrerConsigne({}, saisie({ budget_total: "0" })),
      responsable: await enregistrerConsigne({}, saisie({ responsable: "" })),
    };
  }, (vu) => {
    for (const rendu of Object.values(vu)) {
      expect(rendu.erreur).toBeTruthy();
      expect(rendu.erreur).not.toMatch(JARGON);
    }
  });

  // DÉFAUT C-7 (mineur, double écriture) — même geste, src/app/actions/consignes-vacances.ts:21-25, fonction
  // `enregistrer_consigne` (branche `p_id is null`).
  // Scénario : « Préparer la consigne » part deux fois (création, sans identifiant).
  // Observé : deux consignes identiques en version 1, chacune en attente d'activation.
  // Attendu : une seule consigne ; le second envoi est reconnu (la nouvelle version d'une consigne existante, elle, est
  // déjà protégée par son numéro de version).
  // Correction proposée : une clé d'envoi posée par le formulaire et rendue unique en base, comme pour les encaissements.
  defaut("C-7 — deux envois de « Préparer la consigne » ne créent qu'une consigne", async () => {
    const dans = (heures: number) => champParis(new Date(Date.now() + heures * 3_600_000).toISOString());
    const saisie = () => formulaire({
      id: "", version: "0", titre: "Surveiller les quittances", texte: "Observer uniquement la mission de quittances.", mission: "quittances",
      debut: dans(-1), fin: dans(48), responsable: superviseur, budget_total: "2", budget_mensuel: "2", types: ["lecture_missions"],
    });
    exiger((await enregistrerConsigne({}, saisie())).succes, "le premier envoi devait créer la consigne");
    const second = await enregistrerConsigne({}, saisie());
    return { second, consignes: (await lire<{ n: number }>("select count(*)::int as n from public.supervision_consignes where cree_par = $1", [superviseur]))[0].n };
  }, (vu) => {
    expect(vu.consignes).toBe(1);
  });

  // DÉFAUT C-8 (mineur, message technique) — src/app/actions/session-artisan.ts:22, `entrerDansSessionArtisan`
  // (bouton « Diagnostiquer l'espace de … »), fonction `ouvrir_session_artisan`.
  // Scénario : le superviseur permanent dont la session n'a plus son second facteur (jeton `aal1`) clique « Diagnostiquer ».
  // Observé : « Entrée impossible : ouvrir_session_artisan: reserve a la supervision permanente avec double
  // verification » (nom de fonction, pas d'accents). Le refus lui-même est correct : rien n'est ouvert.
  // Attendu : un refus en français courant, sans nom de fonction (« Compte de supervision avec double vérification requis »).
  // Correction proposée : garder l'action par `is_permanent_super_admin` comme les autres gestes de la console, avec son
  // message ; ou réécrire le message de la fonction SQL.
  corrige("C-8 — « Diagnostiquer l'espace » sans second facteur est refusé par un message lisible, sans nom de fonction", async () => {
    const { artisan } = await creerArtisan("Plomberie fictive diagnostiquée");
    seConnecter(superviseur, "aal1");
    const rendu = await renduOuRedirection(entrerDansSessionArtisan(artisan, {}, formulaire({ motif: "Vérifier une attestation" })));
    exiger("rendu" in rendu && rendu.rendu.erreur, `le geste devait être refusé, il a rendu ${JSON.stringify(rendu)}`);
    return rendu.rendu;
  }, (vu) => {
    expect(vu.erreur).not.toMatch(/ouvrir_session_artisan|reserve a la/);
  });

  // DÉFAUT C-9 (mineur, preuve écrite avant le refus) — src/app/actions/auth.ts:464-488, `ouvrirEspaceProprietaire`
  // (/espaces, carte « Je gère mes propres biens », bouton « Ouvrir mon espace »).
  // Scénario : le compte porte l'adresse d'un propriétaire mandant d'une agence (mandat actif). Il coche les conditions
  // et clique « Ouvrir mon espace ».
  // Observé : refus correct (« Cette adresse est celle d'un propriétaire mandant… »), aucun espace ouvert ; mais
  // l'acceptation des conditions générales est déjà enregistrée (`acceptations_cgu`, source « espace_proprietaire »,
  // registre en ajout seul) et les métadonnées du compte disent `espace: proprietaire_direct`. Chaque nouvel essai
  // ajoute une preuve d'acceptation d'un contrat qui ne s'est pas formé.
  // Attendu : aucune preuve d'acceptation tant que l'espace n'est pas ouvert.
  // Correction proposée : faire enregistrer l'acceptation par `initialiser_espace_proprietaire` elle-même, dans la
  // transaction qui crée l'espace (paramètre `p_version`), au lieu de l'appel séparé de la ligne 478.
  defaut("C-9 — « Ouvrir mon espace » refusé (adresse d'un mandant) ne laisse aucune preuve d'acceptation des conditions", async () => {
    const compte = await creerCompte("mandant-en-direct");
    const agence = await creerEspace("admin_agence", "Agence fictive du mandant");
    const mandant = await creer("insert into public.persons(organization_id, nom, email) values ($1, 'Mandant fictif', $2) returning id", [agence.org, await adresseDe(compte)]);
    await lire("insert into public.mandats(organization_id, person_id, etat) values ($1, $2, 'actif')", [agence.org, mandant]);
    seConnecter(compte, "aal1");
    const rendu = await renduOuRedirection(ouvrirEspaceProprietaire({}, formulaire({ prenom: "Claire", nom: "Fictive", qualite: "Personne physique", adresse: "12 rue des Lilas", code_postal: "69003", ville: "Lyon", cgu: "on" })));
    exiger("rendu" in rendu && /propriétaire mandant/.test(rendu.rendu.erreur ?? ""), `le refus métier était attendu, reçu ${JSON.stringify(rendu)}`);
    return { acceptations: await lire("select version, source from public.acceptations_cgu where account_id = $1", [compte]) };
  }, (vu) => {
    expect(vu.acceptations).toEqual([]);
  });

  // DÉFAUT C-10 (mineur, panne non dite — risque à confirmer hors banc) — src/app/actions/archive-identite.ts:16,
  // `seReconnecterPourArchive` (/compte/donnees, bouton « Se reconnecter avec mon mot de passe »).
  // Scénario : le service d'authentification ne répond pas au moment de fermer la session (panne SIMULÉE par le banc :
  // `signOut` rend une erreur et la session reste ouverte, comme le fait le SDK sur une erreur réseau).
  // Observé : l'erreur de `signOut` n'est pas lue ; le cookie d'activité est retiré et la personne est envoyée sur
  // /connexion comme si la session était fermée. Encore connectée, elle en est renvoyée vers ses espaces (le proxy
  // renvoie de /connexion un compte connecté) : le bouton semble ne rien faire, sans message.
  // Attendu : comme `seDeconnecter` (src/app/actions/auth.ts:45-62), dire que la déconnexion n'a pas pu être confirmée.
  // Correction proposée : lire `{ error }` de `signOut` et lever le même message que `seDeconnecter`.
  defaut("C-10 — « Se reconnecter avec mon mot de passe » ne fait pas comme si la session était fermée quand la déconnexion échoue", async () => {
    const compte = await creerCompte("archive");
    seConnecter(compte, "aal1");
    observe.panneDeconnexion = true;
    const rendu = await seReconnecterPourArchive().then(() => ({ redirection: null as string | null }), (e: unknown) => ({ redirection: (e as { chemin?: string }).chemin ?? null }));
    return { ...rendu, sessionEncoreOuverte: banc.session.compte === compte };
  }, (vu) => {
    expect(vu.sessionEncoreOuverte && vu.redirection?.startsWith("/connexion")).toBe(false);
  });

  // ───────────────────────────────────────── Agences (palier 2) ─────────────────────────────────────────

  /** Une agence, son responsable, deux agents, un mandant et son mandat en brouillon portant un lot. */
  async function agenceAvecMandat() {
    const { org, gerant: admin } = await creerEspace("admin_agence", "Agence fictive de l'audit");
    const agent = await ajouterMembre(org, "agent");
    const autreAgent = await ajouterMembre(org, "agent", "second-agent");
    const { lot } = await creerLogement(org);
    const mandant = await creer("insert into public.persons(organization_id, nom, prenom, email) values ($1, 'Mandant', 'Fictif', $2) returning id", [org, `mandant-${randomUUID()}@exemple.invalid`]);
    await lire("insert into public.detentions(organization_id, lot_id, person_id, quote_part, date_debut) values ($1, $2, $3, 100, current_date - 30)", [org, lot, mandant]);
    const mandat = await creer("insert into public.mandats(organization_id, person_id, etat, date_debut) values ($1, $2, 'brouillon', current_date) returning id", [org, mandant]);
    const ligne = await creer("insert into public.mandat_lignes(organization_id, mandat_id, lot_id) values ($1, $2, $3) returning id", [org, mandat, lot]);
    return { org, admin, agent, autreAgent, mandant, mandat, ligne };
  }

  // DÉFAUT C-11 (mineur, succès affiché à tort) — src/app/actions/mandats.ts:239-249, `changerTitulaireMandat` (fiche du
  // mandant, liste « Confié à »). La modification n'est pas relue (`update` sans `.select()`), et une modification qui
  // ne touche aucune ligne ne rend pas d'erreur.
  // Scénario : un agent (non responsable) envoie le geste pour un mandat confié à un collègue, qu'il ne voit pas (RLS du
  // portefeuille). Même chose pour un identifiant de mandat inconnu ou celui d'une autre agence.
  // Observé : « Mandat confié. » et les trois écrans rafraîchis ; en base, le mandat reste au collègue. (Sur un mandat
  // qu'il VOIT, la base refuse en clair : ce cas-là est juste, voir audit-gestes-console-agences.test.ts.)
  // Attendu : un refus (« Mandat introuvable. »), aucun rafraîchissement. L'écran ne propose pas ce geste sur un mandat
  // caché : il faut forger l'envoi, d'où « mineur ».
  // Correction proposée : `.select("id").maybeSingle()` après la modification, et refuser quand rien n'est rendu.
  defaut("C-11 — « Confié à » ne dit pas « Mandat confié. » quand aucun mandat n'a été modifié", async () => {
    const a = await agenceAvecMandat();
    seConnecter(a.admin);
    exiger((await changerTitulaireMandat(a.org, a.mandant, a.mandat, {}, formulaire({ agent_account_id: a.autreAgent }))).succes, "le responsable devait confier le mandat au collègue");
    seConnecter(a.agent);
    const cache = await changerTitulaireMandat(a.org, a.mandant, a.mandat, {}, formulaire({ agent_account_id: a.agent }));
    seConnecter(a.admin);
    const inconnu = await changerTitulaireMandat(a.org, a.mandant, randomUUID(), {}, formulaire({ agent_account_id: a.agent }));
    const titulaire = (await lire<{ agent_account_id: string }>("select agent_account_id from public.mandats where id = $1", [a.mandat]))[0].agent_account_id;
    exiger(titulaire === a.autreAgent, "le mandat devait rester au collègue");
    return { cache, inconnu };
  }, (vu) => {
    expect(vu.cache.succes).toBeUndefined();
    expect(vu.inconnu.succes).toBeUndefined();
  });

  // DÉFAUT C-12 (mineur, succès affiché à tort) — src/app/actions/mandats.ts:127-136, `supprimerLigneMandat` (lien
  // « Retirer » d'un lot). La suppression n'est pas relue.
  // Scénario : le geste vise une ligne qui n'appartient pas au mandat (identifiant inconnu, ou ligne d'un autre mandat).
  // Observé : « Lot retiré du mandat. » ; rien n'est retiré. (Un second clic sur la même ligne rend le même message :
  // sans gravité.) L'écran n'affiche d'ailleurs ni ce message ni un refus : le résultat de l'action est ignoré
  // (formulaire-mandat.tsx:187-189), donc un refus « Seul un mandat en brouillon se recompose. » ne se voit pas non plus.
  // Attendu : « Ligne introuvable », et un refus affiché à l'écran.
  // Correction proposée : `.select("id")` sur la suppression ; brancher le bouton sur `useActionState` pour afficher le retour.
  defaut("C-12 — « Retirer » un lot ne dit pas « Lot retiré du mandat. » quand aucune ligne n'a été retirée", async () => {
    const a = await agenceAvecMandat();
    seConnecter(a.admin);
    const rendu = await supprimerLigneMandat(a.org, a.mandant, a.mandat, randomUUID());
    const restantes = (await lire<{ n: number }>("select count(*)::int as n from public.mandat_lignes where mandat_id = $1", [a.mandat]))[0].n;
    exiger(restantes === 1, "la ligne du mandat devait rester");
    return rendu;
  }, (vu) => {
    expect(vu.succes).toBeUndefined();
  });

  // DÉFAUT C-13 (mineur, message technique) — src/app/actions/organisation.ts:349, `modifierCollaborateur`
  // (/agence/[orgId]/administration, « Gérer l'accès de … », bouton « Appliquer »).
  // Scénario : « Retirer l'accès » envoyé sans repreneur (la liste est obligatoire dans le navigateur ; l'action, elle,
  // envoie une chaîne vide à la base).
  // Observé : « invalid input syntax for type uuid: "" ». Rien n'est modifié.
  // Attendu : « Choisissez un responsable de reprise. » (le message que la base réserve à ce cas).
  // Correction proposée : `p_repreneur: … || null` au lieu de `|| ""`, et retenir « invalid input syntax » dans `sansJargon`.
  corrige("C-13 — « Retirer l'accès » sans repreneur est refusé par le message prévu, pas par une erreur de la base", async () => {
    const a = await agenceAvecMandat();
    seConnecter(a.admin);
    return modifierCollaborateur(a.org, a.agent, {}, formulaire({ operation: "retirer", confirme: "oui" }));
  }, (vu) => {
    expect(vu.erreur).toBe("Choisissez un responsable de reprise.");
  });
});
