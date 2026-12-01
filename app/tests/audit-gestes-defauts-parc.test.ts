/**
 * AUDIT DES GESTES (30/11/2026), lot « parc, états des lieux, incidents, artisan, locataire » — LES DÉFAUTS CONSTATÉS.
 *
 * Chaque essai ci-dessous décrit le comportement ATTENDU d'une action serveur et ÉCHOUE aujourd'hui : il est marqué
 * `it.fails`, pour que la suite reste verte et que le défaut reste visible. Rien n'a été corrigé dans `src/` ni dans la
 * base. Le jour où un défaut est corrigé, son essai « réussit » : vitest le signale alors en rouge (« attendu en échec ») ;
 * il suffit de remplacer `defaut(` par `it(` et de le ranger avec les autres essais du geste.
 *
 * `defaut()` n'accepte qu'UNE raison d'échouer : l'attendu final. Une préparation qui casse (fixture, base absente)
 * rend la main sans erreur, donc l'essai passe au rouge au lieu de se faire passer pour le défaut. Pour LIRE ce qui est
 * observé (message rendu, lignes en base) : `AUDIT_GESTES_MONTRER=1 npx vitest run tests/audit-gestes-defauts-parc.test.ts`.
 *
 * Même banc que les autres fichiers de l'audit (`audit-gestes-parc-banc.test.ts`) : action serveur réelle, compte
 * fictif, base locale, transaction annulée. Nécessite SUPABASE_DB_URL.
 *
 * CORRECTIONS DU 30/11/2026 : P-1 à P-4 et A-2 à A-4 sont corrigés (code de `src/` et migration 20261130140000). Leurs
 * essais sont passés de `defaut(` à `corrige(` (un `it` ordinaire), attendu inchangé : ils doivent maintenant réussir, sur
 * une base où la migration est appliquée. Les commentaires « DÉFAUT … » gardent le constat d'origine (ce qui était
 * observé AVANT la correction). Reste en `defaut(` : A-1 (politique des agents d'agence, hors périmètre de ce lot).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, clientDeSession, creer, creerArtisan, creerCompte, creerDossier, creerEspace, creerLocation, creerLogement, debuter, fermerBanc, formulaire, lire, ouvrirBanc, seConnecter, terminerEtFacturer, urlBase } from "./audit-gestes-parc-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { creerAlerte, escaladerAlerte, fermerAlerte } from "@/app/actions/alertes";
import { definirMaVisibilite } from "@/app/actions/artisan";
import { enregistrerMentionsEdl, supprimerCle, supprimerCompteur } from "@/app/actions/edl";
import { cloreDetention, enregistrerInfosPratiques, modifierBien, rouvrirDetention, supprimerPieceLot } from "@/app/actions/parc";

/** Un défaut : `observer` joue le geste (il ne doit pas lever), `attendu` dit ce qui devrait être vrai et ne l'est pas. */
function defaut<T>(nom: string, observer: () => Promise<T>, attendu: (observe: T) => void): void {
  it.fails(nom, async () => {
    let observe: T;
    try {
      observe = await observer();
    } catch (e) {
      console.error(`[audit des gestes] préparation en échec, le défaut n'est PAS démontré : ${nom}`, e);
      return;
    }
    // AUDIT_GESTES_MONTRER=1 : affiche ce que le geste a réellement rendu ou laissé en base (la preuve du défaut).
    if (process.env.AUDIT_GESTES_MONTRER) console.log(`[observé] ${nom}\n${JSON.stringify(observe, null, 1)}`);
    attendu(observe);
  });
}

/**
 * Un défaut CORRIGÉ (30/11/2026, migration 20261130140000 et corrections de `src/`) : le même essai, son attendu inchangé,
 * désormais EXIGÉ (`it`). Une préparation qui casse n'est plus avalée : elle fait échouer l'essai (un `it` qui rendrait la
 * main sans rien vérifier passerait au vert à tort).
 */
function corrige<T>(nom: string, observer: () => Promise<T>, attendu: (observe: T) => void): void {
  it(nom, async () => {
    const observe = await observer();
    if (process.env.AUDIT_GESTES_MONTRER) console.log(`[observé] ${nom}\n${JSON.stringify(observe, null, 1)}`);
    attendu(observe);
  });
}

describe.skipIf(!urlBase)("défauts constatés par l'audit des gestes (parc, états des lieux, incidents, artisan, locataire)", () => {
  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(debuter);
  afterEach(annuler);

  // ═════════════════════════════════════════ IMPORTANT ═════════════════════════════════════════

  // DÉFAUT P-1 (important, cloisonnement) — src/app/actions/parc.ts, `enregistrerInfosPratiques` (upsert sur
  // `bien_infos_pratiques`, clé `bien_id`), table créée par supabase/migrations/20260801_bien_infos_pratiques.sql.
  // Le gérant de l'espace A, avec SON espace et l'identifiant d'un bien de l'espace B, crée la fiche « informations
  // pratiques » du bien de B, rangée sous l'espace A. Observé : « Informations pratiques enregistrées. » ; le locataire
  // de B lit ce texte dans « Mon logement » (`mes_infos_pratiques_locataire` lit par bien, sans regarder l'espace) ; le
  // gérant de B ne voit pas la ligne et ne peut plus enregistrer les siennes (« Gerimmo n'a pas pu terminer… »).
  // Attendu : refus, rien d'écrit. Il faut connaître l'identifiant du bien visé (non devinable), d'où « important » et
  // non « bloquant ». Correction proposée : clé étrangère (bien_id, organization_id) → biens(id, organization_id)
  // (l'unicité `biens_id_org_unique` existe déjà), et filtre `i.organization_id = p_org` dans la lecture du locataire.
  describe("P-1 — informations pratiques : un espace écrit sur le bien d'un autre", () => {
    const scenario = async () => {
      const a = await creerEspace("proprietaire_direct", "Espace fictif A");
      const b = await creerEspace("proprietaire_direct", "Espace fictif B");
      const chezB = await creerLocation(b.org);
      seConnecter(a.gerant);
      const gesteDeA = await enregistrerInfosPratiques(a.org, chezB.bien, {}, formulaire({ gardien: "Texte posé par l'espace A" }));
      const lignes = await lire("select gardien from public.bien_infos_pratiques where bien_id=$1", [chezB.bien]);
      seConnecter(b.gerant);
      const gesteDeB = await enregistrerInfosPratiques(b.org, chezB.bien, {}, formulaire({ gardien: "Mme Vrai, loge au rez-de-chaussée" }));
      seConnecter(chezB.compteLocataire);
      const luParLeLocataire = (await clientDeSession().rpc("mes_infos_pratiques_locataire", { p_org: b.org })).data as { gardien: string | null }[];
      return { gesteDeA, lignes, gesteDeB, luParLeLocataire };
    };
    corrige("le geste de l'espace A sur le bien de B est refusé et n'écrit rien", scenario, ({ gesteDeA, lignes }) => {
      expect(gesteDeA.succes).toBeUndefined();
      expect(lignes).toEqual([]);
    });
    corrige("le gérant de B enregistre ses informations pratiques, et son locataire lit les siennes", scenario, ({ gesteDeB, luParLeLocataire }) => {
      expect(gesteDeB).toEqual({ succes: "Informations pratiques enregistrées." });
      expect(luParLeLocataire.map((l) => l.gardien)).toEqual(["Mme Vrai, loge au rez-de-chaussée"]);
    });
  });

  // DÉFAUT A-1 (important, geste cassé pour un rôle) — src/app/actions/alertes.ts, `escaladerAlerte` (« Confier »),
  // politique `alerts_agent_portefeuille_maj` (supabase/migrations/20260909230000_perimetre_agent_serveur_et_base.sql:406).
  // Un AGENT d'agence à qui une alerte est confiée la transmet à un collègue (ou au responsable) avec un mot. Observé :
  // « Gerimmo n'a pas pu terminer cette action… », rien n'est transmis. La politique restrictive de modification n'a
  // qu'une clause USING, que PostgreSQL applique aussi à la ligne APRÈS modification : dès que l'alerte n'est plus
  // « à moi », la base refuse (« new row violates row-level security policy "alerts_agent_portefeuille_maj" »,
  // reproduit aussi en SQL direct). Seul le responsable peut donc confier ; le formulaire « Confier à » est pourtant
  // proposé à l'agent. Attendu : « Alerte confiée. », l'alerte passe au collègue, l'historique garde la transmission.
  // Correction proposée : donner à cette politique un WITH CHECK qui admet la ligne transmise (par exemple
  // `with check (true)`, les politiques permissives bornant déjà l'espace), ou passer par une fonction de transmission.
  defaut("A-1 — un agent confie à un collègue l'alerte qui lui est assignée", async () => {
    const agence = await creerEspace("admin_agence", "Agence fictive des alertes");
    const agent = await ajouterMembre(agence.org, "agent");
    const collegue = await ajouterMembre(agence.org, "agent", "collegue");
    const alerte = await creer("insert into public.alerts(organization_id,type,titre,assignee_account_id,assigned_all) values($1,'manuelle','Rappeler le syndic',$2,false) returning id", [agence.org, agent]);
    seConnecter(agent);
    const rendu = await escaladerAlerte(agence.org, alerte, {}, formulaire({ vers: collegue, message: "Je pars en congé demain." }));
    const [ligne] = await lire("select assignee_account_id, jsonb_array_length(escalades) as transmissions from public.alerts where id=$1", [alerte]);
    return { rendu, ligne, collegue };
  }, ({ rendu, ligne, collegue }) => {
    expect(rendu).toEqual({ succes: "Alerte confiée." });
    expect(ligne).toEqual({ assignee_account_id: collegue, transmissions: 1 });
  });

  // DÉFAUT A-2 (important, message faux) — src/app/actions/alertes.ts, `fermerAlerte` (« Marquer traitée »), déclencheur
  // `garder_alerte_facture_ouverte`. Une alerte « facture d'artisan à contrôler » ne se ferme pas à la main tant que la
  // facture n'est ni validée ni refusée : le déclencheur rend l'ancienne ligne, sans erreur (voulu, cf.
  // tests/facture-artisan-refus-base.test.ts). La fenêtre de l'alerte propose pourtant « Déjà réglé en dehors de
  // Gerimmo ? Clore à la main » : l'action répond « Alerte traitée. », la fenêtre se ferme, et l'alerte est toujours là.
  // Attendu : un refus qui dit quoi faire (« contrôlez la facture : la valider ou la refuser ferme l'alerte »).
  // Correction proposée : dans `fermerAlerte`, relire les lignes modifiées (`.select("id")`, comme `escaladerAlerte`)
  // et refuser quand aucune ne revient fermée ; ou ne pas proposer la clôture à la main pour ce type d'alerte.
  corrige("A-2 — clore à la main l'alerte d'une facture non contrôlée n'annonce pas « Alerte traitée. »", async () => {
    const { org, gerant } = await creerEspace();
    const dossier = await creerDossier(org, await creerLocation(org), await creerArtisan(), "en_cours");
    const facture = await terminerEtFacturer(dossier);
    const [{ id: alerte }] = await lire<{ id: string }>("select id from public.alerts where organization_id=$1 and type='facture_artisan_a_valider' and details->>'facture_id'=$2 and statut='ouverte'", [org, facture]);
    seConnecter(gerant);
    const rendu = await fermerAlerte(org, alerte, {}, formulaire({ action_effectuee: "Réglée par chèque" }));
    const [{ statut }] = await lire<{ statut: string }>("select statut::text from public.alerts where id=$1", [alerte]);
    return { rendu, statut };
  }, ({ rendu, statut }) => {
    // Soit l'alerte est réellement fermée, soit l'action ne dit pas qu'elle l'est.
    expect(statut === "fermee" || rendu.succes === undefined).toBe(true);
  });

  // ═════════════════════════════════════════ MINEUR ═════════════════════════════════════════

  // DÉFAUT P-2 (mineur, double envoi) — fonction `rouvrir_detention` (appelée par `rouvrirDetention`, parc.ts).
  // Un second clic sur « Rouvrir » (ou un clic sur une détention qui n'était pas close) ne change rien à la détention
  // mais écrit une nouvelle ligne « detention_rouverte » au journal, et l'action répond encore « Détention rouverte. ».
  // Attendu : une seule trace par réouverture réelle. Correction proposée : n'écrire la trace que si la mise à jour
  // a touché une ligne (`if found`), comme `supprimer_detention` le fait depuis l'audit du 13/10 (AUD-A-04).
  corrige("P-2 — « Rouvrir » envoyé deux fois ne laisse qu'une trace au journal", async () => {
    const { org, gerant } = await creerEspace();
    const logement = await creerLogement(org);
    const personne = await creer("insert into public.persons(organization_id,nom,prenom) values($1,'Durand','Paul') returning id", [org]);
    const detention = await creer("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut,date_fin) values($1,$2,$3,100,current_date-30,current_date) returning id", [org, logement.lot, personne]);
    seConnecter(gerant);
    await rouvrirDetention(org, logement.bien, logement.lot, detention);
    await rouvrirDetention(org, logement.bien, logement.lot, detention);
    return lire("select 1 from public.audit_log where organization_id=$1 and action='detention_rouverte'", [org]);
  }, (traces) => {
    expect(traces).toHaveLength(1);
  });

  // DÉFAUT P-3 (mineur, message faux) — src/app/actions/parc.ts : `modifierBien`, `cloreDetention`, `supprimerPieceLot`.
  // Ces gestes écrivent par `update`/`delete` filtré sur l'identifiant et l'espace, sans relire le nombre de lignes
  // touchées : quand l'identifiant n'est pas (ou plus) dans l'espace, la base ne touche rien, ne rend pas d'erreur, et
  // l'action annonce un succès. Rien n'est écrit chez un autre (vérifié dans audit-gestes-parc-biens.test.ts) : le
  // défaut est le message. Attendu : « introuvable », ou au moins pas de succès. Correction proposée : ajouter
  // `.select("id")` à l'écriture et refuser quand aucune ligne ne revient (comme `escaladerAlerte` le fait déjà).
  describe("P-3 — succès annoncé alors qu'aucune ligne n'est touchée", () => {
    const voisins = async () => {
      const moi = await creerEspace("proprietaire_direct", "Espace fictif A");
      const voisin = await creerEspace("proprietaire_direct", "Espace fictif B");
      const monLogement = await creerLogement(moi.org);
      const sonLogement = await creerLogement(voisin.org, "disponible", "Logement du voisin");
      seConnecter(moi.gerant);
      return { moi, voisin, monLogement, sonLogement };
    };
    corrige("modifierBien : le bien d'un autre espace n'est pas « mis à jour »", async () => {
      const { moi, sonLogement } = await voisins();
      return modifierBien(moi.org, sonLogement.bien, {}, formulaire({ nom: "Détourné", address_line1: "1 rue du Test", postal_code: "75011", city: "Paris", annee_construction: "1990" }));
    }, (rendu) => {
      expect(rendu.succes).toBeUndefined();
    });
    corrige("cloreDetention : une détention qui n'existe pas dans l'espace n'est pas « close »", async () => {
      const { moi, voisin, monLogement, sonLogement } = await voisins();
      const personne = await creer("insert into public.persons(organization_id,nom,prenom) values($1,'Durand','Paul') returning id", [voisin.org]);
      const detention = await creer("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,current_date-30) returning id", [voisin.org, sonLogement.lot, personne]);
      return cloreDetention(moi.org, monLogement.bien, monLogement.lot, detention);
    }, (rendu) => {
      expect(rendu.succes).toBeUndefined();
    });
    corrige("supprimerPieceLot : la pièce d'un autre espace n'est pas « retirée »", async () => {
      const { moi, voisin, monLogement, sonLogement } = await voisins();
      const piece = await creer("insert into public.lot_pieces(lot_id,organization_id,nom,ordre) values($1,$2,'Salon du voisin',0) returning id", [sonLogement.lot, voisin.org]);
      return supprimerPieceLot(moi.org, monLogement.bien, monLogement.lot, piece);
    }, (rendu) => {
      expect(rendu.succes).toBeUndefined();
    });
    const etatsDesLieux = async () => {
      const moi = await creerEspace("proprietaire_direct", "Espace fictif A");
      const voisin = await creerEspace("proprietaire_direct", "Espace fictif B");
      const maLocation = await creerLocation(moi.org);
      const monEdl = await creer("insert into public.etats_des_lieux(organization_id,bail_id,type) values($1,$2,'entree') returning id", [moi.org, maLocation.bail]);
      const sonEdl = await creer("insert into public.etats_des_lieux(organization_id,bail_id,type) values($1,$2,'entree') returning id", [voisin.org, (await creerLocation(voisin.org)).bail]);
      seConnecter(moi.gerant);
      return { moi, voisin, maLocation, monEdl, sonEdl };
    };
    corrige("enregistrerMentionsEdl : les mentions de l'état des lieux d'un autre espace ne sont pas « enregistrées »", async () => {
      const { moi, maLocation, sonEdl } = await etatsDesLieux();
      return enregistrerMentionsEdl(moi.org, maLocation.bail, sonEdl, "entree", {}, formulaire({
        personnes_presentes: "Personne", observations: "Néant", detecteur_fumee_present: "oui", detecteur_fumee_etat: "Bon", attestation_assurance_fournie: "oui",
      }));
    }, (rendu) => {
      expect(rendu.succes).toBeUndefined();
    });
    corrige("supprimerCle / supprimerCompteur : la clé et le relevé d'un autre espace ne sont pas « retirés »", async () => {
      const { moi, voisin, maLocation, monEdl, sonEdl } = await etatsDesLieux();
      const cle = await creer("insert into public.edl_cles(organization_id,edl_id,libelle,nombre) values($1,$2,'Porte',1) returning id", [voisin.org, sonEdl]);
      const compteur = await creer("insert into public.edl_compteurs(organization_id,edl_id,type) values($1,$2,'eau_froide') returning id", [voisin.org, sonEdl]);
      return [await supprimerCle(moi.org, maLocation.bail, monEdl, cle), await supprimerCompteur(moi.org, maLocation.bail, monEdl, compteur)];
    }, (rendus) => {
      expect(rendus.map((r) => r.succes)).toEqual([undefined, undefined]);
    });
  });

  // DÉFAUT A-3 (mineur, refus manquant) — src/app/actions/alertes.ts, `creerAlerte` et `escaladerAlerte`.
  // Le destinataire vient du formulaire et n'est comparé à rien : une alerte se confie à un compte qui n'est pas
  // membre de l'espace (compte d'un autre espace, ou locataire de celui-ci), qui ne la verra jamais. La base n'a
  // qu'une clé étrangère vers `accounts`. L'écran ne propose que les membres : il faut forger l'envoi. Attendu : refus.
  // Correction proposée : vérifier dans l'action (ou par un déclencheur) que le destinataire a une adhésion active de
  // gestion dans l'espace.
  describe("A-3 — une alerte se confie à un compte qui n'est pas de l'espace", () => {
    corrige("creerAlerte refuse un destinataire étranger à l'espace", async () => {
      const { org, gerant } = await creerEspace();
      const etranger = await creerCompte("etranger");
      seConnecter(gerant);
      const rendu = await creerAlerte(org, {}, formulaire({ titre: "Alerte fictive", assignee: etranger }));
      return { rendu, lignes: await lire("select 1 from public.alerts where organization_id=$1", [org]) };
    }, ({ rendu, lignes }) => {
      expect(rendu.succes).toBeUndefined();
      expect(lignes).toEqual([]);
    });
    corrige("escaladerAlerte refuse un destinataire étranger à l'espace", async () => {
      const { org, gerant } = await creerEspace();
      const etranger = await creerCompte("etranger");
      const alerte = await creer("insert into public.alerts(organization_id,type,titre,assigned_all) values($1,'manuelle','Alerte fictive',true) returning id", [org]);
      seConnecter(gerant);
      return escaladerAlerte(org, alerte, {}, formulaire({ vers: etranger, message: "Pour vous." }));
    }, (rendu) => {
      expect(rendu.succes).toBeUndefined();
    });
  });

  // DÉFAUT A-4 (mineur, double envoi) — src/app/actions/alertes.ts, `escaladerAlerte`.
  // Le responsable confie une alerte à un agent ; le même envoi rejoué (second clic, formulaire renvoyé) est accepté :
  // l'alerte est « confiée » à celui qui l'a déjà, et l'historique gagne une ligne « de X vers X ». La garde de
  // concurrence ne compare que l'état lu à l'état écrit, jamais le destinataire à l'assigné actuel. Attendu : refus
  // (« déjà confiée à cette personne »), une seule ligne d'historique.
  corrige("A-4 — « Confier » envoyé deux fois ne laisse qu'une ligne dans l'historique des transmissions", async () => {
    const agence = await creerEspace("admin_agence", "Agence fictive des alertes");
    const agent = await ajouterMembre(agence.org, "agent");
    const alerte = await creer("insert into public.alerts(organization_id,type,titre,assigned_all) values($1,'manuelle','Alerte fictive',true) returning id", [agence.org]);
    seConnecter(agence.gerant);
    await escaladerAlerte(agence.org, alerte, {}, formulaire({ vers: agent, message: "Pour vous." }));
    await escaladerAlerte(agence.org, alerte, {}, formulaire({ vers: agent, message: "Pour vous." }));
    return lire<{ n: number }>("select jsonb_array_length(escalades) as n from public.alerts where id=$1", [alerte]);
  }, ([{ n }]) => {
    expect(n).toBe(1);
  });

  // DÉFAUT P-4 (mineur, jargon à l'écran) — src/lib/erreurs.ts, `sansJargon` (motif CODE_INTERNE), vu par `definirMaVisibilite`.
  // Les messages de la base portent une référence interne que l'écran retire (« (RM-4.4.1) »). Le motif exige un
  // chiffre juste après « RM- » : les références d'annexe (« (RM-A1.9) », « (RM-A5.1) ») passent donc telles quelles.
  // Observé : « Un profil ne se publie qu'avec un SIRET vérifié (RM-A1.9) ». L'écran de l'artisan masque ce bouton
  // tant que le SIRET n'est pas vérifié : il faut un écran resté ouvert pendant qu'une vérification est retirée. Les
  // messages « (RM-A5.1) » de la qualification et de la clôture d'un incident passent par le même filtre (lus, non
  // essayés ici). Correction proposée : admettre une lettre après « RM- » dans le motif (`RM-[0-9A-Z]…`).
  corrige("P-4 — le refus de publier un profil sans SIRET vérifié s'affiche sans référence interne", async () => {
    const artisan = await creerArtisan();
    await lire("update public.artisans set siret_etat='non_verifie' where id=$1 returning id", [artisan.artisan]);
    seConnecter(artisan.compte);
    return definirMaVisibilite({}, formulaire({ visibilite: "publique" }));
  }, (rendu) => {
    expect(rendu.erreur).toBe("Un profil ne se publie qu'avec un SIRET vérifié");
  });
});
