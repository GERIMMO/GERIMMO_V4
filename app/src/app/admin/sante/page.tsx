import { InfoContextuelle } from "@/components/info-contextuelle";
import { lireSuccesTraitements, ReperesTraitement } from "./suivi-traitements";
import styles from "../console-direction.module.css";
import TraitementsDurables from "./traitements-durables";
import { ConsoleSection } from "@/components/console-section";
import { SuiviStripe, type ControleStripe } from "./controle-stripe";
import { BudgetSignatures, type BudgetSignature } from "./budget-signatures";
import { ouvertureSignatures } from "@/lib/ouverture-signatures";
import {lireEditeur} from '@/lib/editeur-serveur';
import { lireReglageSouscription } from "@/lib/reglage-souscription-serveur";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { NOTE_FUSEAU } from "@/lib/heure-paris";
import { faitsACompleter, faitsManquants } from "@/lib/editeur";
import { etatVendeurPourLaSante } from "@/lib/garde-souscription";
import { EQUIPES } from "@/lib/missions";
import {
  adoptionAutomatique,
  chargerSante,
  type Etat,
  type EtatCycleMensuel,
  type EtatTache,
  type OrganisationPourAdoption,
  type Prestataire,
} from "@/lib/sante-service";
import { masquerAdresse } from "@/lib/relais-alerte";
import { DELAI_URGENCE_MAX_MINUTES } from "@/lib/relais-urgences";
import { adressesRelaisDuServeur } from "@/lib/relais-alerte-reglage";
import { lirePassagesRelais, suivreAlerteQuotidienne } from "@/lib/relais-alerte-suivi";
import { BandeauAlerteQuotidienne } from "@/components/bandeau-alerte-quotidienne";
import { LancerMission } from "./lancer-mission";
import { ArchiveConditions, type AcceptationsSansArchive } from "./archive-conditions";
import { jourDeParis, listerVersionsArchivees } from "@/lib/conditions-versions";
import { MARQUE } from "@/lib/marque";
import { LANCEMENT_GRATUIT } from "@/lib/lancement";

// Le nom de l'entrée de menu (audit 25/09, C8).
export const metadata = { title: "Santé et connexions" };

// Ce qui est posé, ce qui tourne, ce qui manque — sur un seul écran.
//
// Né de la préparation du lancement (20/09) : la tâche des abonnements
// n'avait jamais tourné en production, faute de Stripe, et rien ne le disait.
// Il ne montre JAMAIS une valeur d'environnement : la présence d'un secret est
// une information, le secret n'en est pas une ici.
//
// 25/09 (audit C5) : chaque ligne rouge porte la commande qui la règle — le nom
// de la variable et le prestataire chez qui l'obtenir, « Lancer maintenant »
// pour une tâche, ou l'aveu qu'aucun écran ne règle encore le point.

const PUCE_ETAT: Record<Etat, { classe: string; libelle: string }> = {
  ok: { classe: "puce-loue", libelle: "Configuré" },
  attention: { classe: "puce-prep", libelle: "à vérifier" },
  manque: { classe: "puce-rouge", libelle: "manque" },
};

const PUCE_TACHE: Record<EtatTache, { classe: string; libelle: string }> = {
  ok: { classe: "puce-loue", libelle: "à l’heure" },
  echec: { classe: "puce-rouge", libelle: "en échec" },
  retard: { classe: "puce-prep", libelle: "en retard" },
  jamais: { classe: "puce-rouge", libelle: "aucune exécution" },
  // Comme la sandbox Youtrust dans la liste des connexions (25/09) : à
  // vérifier, pas en échec — la connexion manquante est déjà comptée plus haut.
  non_configuree: { classe: "puce-prep", libelle: "non configurée — à vérifier" },
  // Audit console 27/09 : une mission en pause n'est pas une alerte.
  pause: { classe: "puce-grise", libelle: "en pause" },
};

// Le cycle mensuel (D07) : « jamais » n'est pas une panne annoncée (environnement neuf), « suspendu » est un arrêt voulu.
const PUCE_CYCLE: Record<EtatCycleMensuel, { classe: string; libelle: string }> = {
  ok: { classe: "puce-loue", libelle: "à l’heure" },
  retard: { classe: "puce-rouge", libelle: "en retard" },
  jamais: { classe: "puce-prep", libelle: "aucun passage — à vérifier" },
  suspendu: { classe: "puce-grise", libelle: "arrêt d’urgence" },
};

// Où la valeur s'obtient, sans lien inventé : le tableau de bord du prestataire
// la fournit, et elle se pose dans les variables d'environnement du projet
// Vercel (production), puis redéploiement.
const OU_OBTENIR: Record<Prestataire, string> = {
  Stripe: "tableau de bord Stripe (Développeurs → Clés API / Webhooks / Produits)",
  Resend: "tableau de bord Resend (Clés API / Domaines)",
  Yousign: "espace Yousign (API / Webhooks)",
  "Zoho Sign": "compte européen Zoho Sign (console API OAuth / Paramètres → Développeurs → Webhooks)",
  Vercel: "à choisir par le responsable technique",
  Supabase: "tableau de bord Supabase (Réglages du projet → API)",
  OpenAI: "plateforme OpenAI (Clés API ; le crédit se recharge dans Facturation)",
};

export default async function PageSante() {
  const supabase = await createClient();
  // Le layout /admin a déjà vérifié is_super_admin ; la RLS reste la garde de fond.
  const [budgetSignature, controleStripe, reglageSignature] = await Promise.all([supabase.rpc("lire_budget_signatures"), supabase.rpc("supervision_stripe_controles"), supabase.from("signature_budget").select("devis_actif").eq("singleton",true).single()]);
  const ouverture = ouvertureSignatures(process.env, budgetSignature.error || reglageSignature.error || !budgetSignature.data ? null : {
    plafond: budgetSignature.data.plafond, utilise: budgetSignature.data.utilise, devisActif: reglageSignature.data?.devis_actif === true,
  });
  // 24/10 (plan de conformité, R12) : l'archive des versions des conditions et le contrôle des acceptations.
  const [identite, regle, versionsArchivees, sansArchive, permanent] = await Promise.all([
    lireEditeur(),
    lireReglageSouscription(),
    listerVersionsArchivees(supabase),
    supabase.rpc("acceptations_sans_version_archivee"),
    supabase.rpc("is_permanent_super_admin"),
  ]);
  const manquants = faitsManquants(identite.indisponible?{}:identite.editeur);
  // Le médiateur se compte à part : il ne ferme que la première souscription d'un particulier (lib/editeur.ts, A_COMPLETER).
  // Relecture du 23/10 : lecture en échec, on ne sait rien du médiateur — il est compté non fourni, comme les
  // faits requis, et non plus « fourni » faute d'entrée dans une liste vide.
  const aCompleter = faitsACompleter(identite.indisponible ? {} : identite.editeur);
  // Seconde reprise du 24/11/2026 (relecture T4R-05) : la même vérité que la garde de paiement. `horsFaits` : ce qui
  // ferme la vente sans être un fait requis des pages légales (type de vendeur non choisi, mention « EI » absente).
  const vendeur = etatVendeurPourLaSante(identite.indisponible ? {} : identite.editeur, { blocageIdentiteActif: regle.blocageIdentiteActif, venteSansMediateurDecidee: Boolean(regle.venteSansMediateurLe) });
  const aFournir = manquants.length + vendeur.horsFaits.length;
  // Les adresses de l'alerte du relais (réglage du serveur), affichées masquées seulement.
  const relais = adressesRelaisDuServeur();
  // Le même calcul que /admin et /admin/brief (25/09) : une seule requête du
  // journal, une seule fenêtre, un seul chiffre.
  const maintenant = new Date();
  const [sante, orgs, passagesRelais, succes] = await Promise.all([
    chargerSante(supabase, process.env, manquants.length, maintenant),
    supabase
      .from("organizations")
      .select("status, quittances_envoi_auto, appels_envoi_auto, relances_envoi_auto"),
    // Incident du 12 au 19/11 : l'alerte e-mail de 5 h n'est plus le seul signal de son propre échec.
    lirePassagesRelais(supabase),
    lireSuccesTraitements(supabase, maintenant),
  ]);

  const { configuration, taches, cycleMensuel: cycle } = sante;
  const adoption = orgs.error
    ? null
    : adoptionAutomatique((orgs.data ?? []) as OrganisationPourAdoption[]);
  const cronPose = configuration.find((v) => v.cle === "CRON_SECRET")?.etat === "ok";

  const absentes = new Set(configuration.filter(v => v.etat === "manque").map(v => v.cle));
  const nbManque = absentes.size;
  const nbAttention = new Set(configuration.filter(v => v.etat === "attention" && !absentes.has(v.cle)).map(v => v.cle)).size;
  const nbPoints = taches === null ? null : sante.bloquants;
  const nbJamais = taches?.filter((t) => t.etat === "jamais").length ?? 0;
  const nbEchec = taches?.filter((t) => t.etat === "echec").length ?? 0;
  const nbRetard = taches?.filter((t) => t.etat === "retard").length ?? 0;
  const nbPause = taches?.filter((t) => t.etat === "pause").length ?? 0;
  const nbNonConfigurees = taches?.filter((t) => t.etat === "non_configuree").length ?? 0;
  const detailPoints = [
    nbManque > 0 && `${nbManque} connexion${nbManque > 1 ? "s" : ""} manquante${nbManque > 1 ? "s" : ""}`,
    nbJamais > 0 && `${nbJamais} tâche${nbJamais > 1 ? "s" : ""} sans passage enregistré`,
    nbEchec > 0 && `${nbEchec} tâche${nbEchec > 1 ? "s" : ""} en échec`,
    nbRetard > 0 && `${nbRetard} tâche${nbRetard > 1 ? "s" : ""} en retard`,
    cycle?.etat === "retard" && "cycle mensuel en retard",
    manquants.length > 0 && "documents légaux incomplets",
  ].filter(Boolean).join(", ");
  const aVerifier = [
    nbAttention > 0 && `${nbAttention} connexion${nbAttention > 1 ? "s" : ""} à vérifier`,
    nbNonConfigurees > 0 && `${nbNonConfigurees} tâche${nbNonConfigurees > 1 ? "s" : ""} sans service relié`,
    nbPause > 0 && `${nbPause} mission${nbPause > 1 ? "s" : ""} en pause`,
  ].filter(Boolean).map((x) => ` · ${x}`).join("");
  // Les huit faits exigés, fournis ou non : `faitsManquants({})` les rend
  // tous, dans l'ordre de lib/editeur.ts ; puis ceux à compléter sans blocage.
  const faitsExiges = faitsManquants({});
  const faitsNonBloquants = faitsACompleter({});

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-4 sm:p-7">
      <div className="entete-page mb-6">
        <div className="min-w-0 flex-[1_1_20rem]">
          <TitreEcran rubrique="sante">Santé et connexions</TitreEcran>
        </div>
      </div>
      <BandeauAlerteQuotidienne suivi={suivreAlerteQuotidienne(passagesRelais)} />
      <section className={styles.resume} aria-label="État des contrôles">
        <h2>{nbPoints === null || sante.tachesIllisibles || cycle === null ? "L’état du service reste à vérifier" : nbPoints > 0 ? `${nbPoints} point${nbPoints > 1 ? "s" : ""} nécessite${nbPoints > 1 ? "nt" : ""} votre attention` : "Les contrôles suivis sont à jour"}</h2>
        <p>{detailPoints || "Aucun blocage remonté par ces contrôles."}{aVerifier}</p>
        {(taches === null || sante.tachesIllisibles || cycle === null) && <p role="alert">Certains résultats sont indisponibles. Actualisez avant de conclure au bon fonctionnement.</p>}
        <p>Ce suivi ne remplace pas la vérification d’un envoi ou d’un paiement auprès du prestataire.</p>
        <nav aria-label="Accès aux contrôles" className={styles.liens}><a href="#connexions">Vérifier les services</a><a href="#taches">Voir les traitements et la sauvegarde</a><a href="#traitements-durables">Suivre les e-mails et factures</a><a href="#budget-signatures">Budget des signatures</a></nav>
      </section>
      <TraitementsDurables />

      {/* ── Configuration ─────────────────────────────────────────────── */}
      <ConsoleSection
        id="connexions"
        titre="Connexions des services"
        description="Ce contrôle vérifie la présence des réglages. Il ne teste pas un paiement, un e-mail ou une signature chez le prestataire."
        icone="sante"
        ton={nbManque + nbAttention ? "ambre" : "vert"}
        statut={nbManque + nbAttention ? `${nbManque + nbAttention} à vérifier` : "Réglages présents"}
      >
        <div className="entete-carte mb-3">
          <span className="text-sm text-muted-foreground">{configuration.filter((v) => v.estConnexion !== false).length} connexions suivies</span>
          <InfoContextuelle libelle="Où régler les connexions des services ?">Les clés restent masquées. Les réglages du serveur se modifient chez l’hébergeur avant un redéploiement Vercel.</InfoContextuelle>
        </div>
        {/* La liste commune de la console (nuit du 25/09) : des rangs à filet
            et coins arrondis, comme l'ancienne « Santé du service ». */}
        <ul className="colonne-liste">
          {configuration.map((v) => (
            <li key={`${v.cle}:${v.usage}`} className="rang w-full flex-wrap items-start gap-y-1">
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-[var(--encre)]">{v.usage}</span>
                {v.etat !== "ok" && <span className="block text-sm">{v.etat === "manque" ? "Service à relier avec le responsable technique." : "Configuration à vérifier avant utilisation."}</span>}
                <details className={styles.detail}><summary>Détails techniques</summary>
                  {v.detail && <p>{v.detail}</p>}
                  {v.etat !== "ok" && <p>{v.commande ?? (v.etat === "attention" && !v.absente
                      ? <>Posée. Pour passer en production : remplacer la valeur de <code className="rounded bg-[var(--filet-leger)] px-1 py-0.5 text-[length:var(--pas-mention)]">{v.cle}</code> dans les variables d’environnement du projet Vercel — valeur : {OU_OBTENIR[v.prestataire]}.</>
                      : <>À poser : <code className="rounded bg-[var(--filet-leger)] px-1 py-0.5 text-[length:var(--pas-mention)]">{v.cle}</code> dans les variables d’environnement du projet Vercel — valeur : {OU_OBTENIR[v.prestataire]}.</>)}
                  </p>}
                </details>
              </span>
              <span className={`puce ${v.information ? "puce-grise" : PUCE_ETAT[v.etat].classe}`}>{v.information ?? PUCE_ETAT[v.etat].libelle}</span>
            </li>
          ))}
        </ul>
      </ConsoleSection>

      {/* ── Tâches planifiées ─────────────────────────────────────────── */}
      <ConsoleSection id="taches" titre="Tâches automatiques" description="Passages, succès, preuves de livraison et prochains créneaux." icone="historique" ton={taches === null || nbEchec + nbRetard + nbJamais ? "ambre" : "vert"} statut={taches === null ? "Lecture indisponible" : nbEchec+nbRetard+nbJamais ? `${nbEchec+nbRetard+nbJamais} à vérifier` : "Passages consultables"}>
        <div className="entete-carte mb-3">

          <Link href="/admin/journaux#historique-service" className="lien-discret text-sm">
            Voir l’historique →
          </Link>
        </div>
        {taches === null ? (
          <p role="alert" className="err">
            L’historique n’a pas pu être lu : l’état du travail automatique est
            inconnu. Rechargez la page.
          </p>
        ) : (
          <ul className="colonne-liste">
            {taches.map((t) => (
              <li key={t.nom} id={t.nom === "sauvegarde" ? "sauvegarde" : `tache-${t.nom}`} className="rang w-full flex-wrap items-start gap-y-2 scroll-mt-6">
                <div className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium text-[var(--encre)]">{t.libelle}</span>
                    <span className="mono-discret sans-majuscules">Équipe {EQUIPES[t.equipe].nom} · {t.horaire}</span>
                  </span>
                  <span className="block text-sm text-[var(--texte-secondaire)]">{t.role}</span>
                  <ReperesTraitement traitement={{ ...t, passage: t.le, suspendu: t.etat === "pause" }}
                    succes={succes[t.nom]} maintenant={maintenant} />
                  {t.etat === "pause" && <Link href="/admin/equipes" className="lien-discret">Vérifier la pause dans Équipes</Link>}
                  {t.etat === "non_configuree" && <a href="#connexions" className="lien-discret">Vérifier les connexions</a>}
                  {/* La commande de la ligne (audit C5). */}
                  {(t.etat === "jamais" || t.etat === "echec" || t.etat === "retard") && (
                    <div className="mt-2">
                      {t.commandable ? (
                        cronPose ? <LancerMission mission={t.nom} /> : <span className="text-sm text-[var(--encre)]">Le lancement manuel sera disponible une fois le service relié. Consultez les connexions ci-dessus.</span>
                      ) : t.nom === "sauvegarde" ? (
                        <><a href="https://github.com/GERIMMO/GERIMMO_V4/actions/workflows/sauvegarde.yml" target="_blank" rel="noreferrer" className="lien-discret">Relancer la sauvegarde →<span className="sr-only"> (nouvel onglet)</span></a>{" "}<span className="text-xs text-muted-foreground">Chez GitHub, bouton <code>Run workflow</code>.</span></>
                      ) : t.nom === "factures" ? (
                        // Audit du 10/12 (CON-08) : elle repasse seule chaque minute ; son journal dit quelle étape a échoué.
                        <Link href="/admin/journaux?type=tache_factures" className="lien-discret">Lire ses derniers passages dans les journaux →</Link>
                      ) : (
                        <Link href="/admin/autonomie?vue=dossiers" className="lien-discret">Actualiser les prochaines étapes dans « Activité et dossiers » →</Link>
                      )}
                    </div>
                  )}
                </div>
                <span className={`puce ${PUCE_TACHE[t.etat].classe}`}>{PUCE_TACHE[t.etat].libelle}</span>
              </li>
            ))}
          </ul>
        )}
        {/* Le cycle mensuel (D07) : tâche de la base de données, hors Vercel — lue à part, son dernier passage a plus de 30 jours d'âge. */}
        <ul className="colonne-liste mt-3">
          <li id="tache-cycle-mensuel" className="rang w-full flex-wrap items-start gap-y-2 scroll-mt-6">
            <div className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium text-[var(--encre)]">Cycle mensuel des loyers</span>
                <span className="mono-discret sans-majuscules">Équipe {EQUIPES.exploitation.nom} · le 1er de chaque mois, au matin</span>
              </span>
              <span className="block text-sm text-[var(--texte-secondaire)]">
                Génère les appels de loyer du mois et les quittances qui en découlent. Tâche de la base de données : elle ne se relance pas depuis cet écran.
              </span>
              {cycle ? <ReperesTraitement traitement={{ nom: "cycle-mensuel", passage: cycle.le, bilan: cycle.bilan, suspendu: cycle.arretEnCours }}
                succes={succes["cycle-mensuel"]} maintenant={maintenant} /> :
                <p role="alert">Le dernier passage du cycle mensuel n’a pas pu être lu. Rechargez la page.</p>}
              {cycle && (
                <>
                  {cycle.etat === "retard" && (
                    <span className="mt-2 block text-sm text-[var(--encre)]">
                      Aucun passage depuis {cycle.joursDepuis} jours (seuil : 32). Les appels de loyer ne sont plus générés automatiquement tant que la tâche ne repart pas.
                      <details className={styles.detail}><summary>Détails techniques</summary>Vérifier que la tâche planifiée « cycle-mensuel » existe dans la base de données et que les extensions <code className="rounded bg-[var(--filet-leger)] px-1 py-0.5 text-[length:var(--pas-mention)]">pg_cron</code> et{" "}
                      <code className="rounded bg-[var(--filet-leger)] px-1 py-0.5 text-[length:var(--pas-mention)]">pg_net</code> sont actives ; sinon la recréer en suivant la procédure de
                      reprise (<code className="rounded bg-[var(--filet-leger)] px-1 py-0.5 text-[length:var(--pas-mention)]">app/docs/sauvegarde-et-restauration.md</code>). En attendant, « Générer l’échéancier » rattrape un bail à la fois (page du bail).</details>
                    </span>
                  )}
                  {cycle.arretEnCours && (
                    <span className="mt-2 block text-sm text-[var(--encre)]">
                      Un arrêt d’urgence couvre le cycle mensuel : il ne se lance pas tant que l’arrêt n’est pas levé.{" "}
                      <Link href="/admin/relais" className="lien-discret">Ouvrir « Vacances et relais » →</Link>
                    </span>
                  )}
                </>
              )}
            </div>
            <span className={`puce ${PUCE_CYCLE[cycle?.etat ?? "jamais"].classe}`}>{cycle ? PUCE_CYCLE[cycle.etat].libelle : "à vérifier"}</span>
          </li>
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-x-1">
          <Link href="/admin/equipes" className="lien-discret">Mettre en pause ou relancer une tâche →</Link>
          <InfoContextuelle libelle="Lire l’historique des tâches">Une pastille verte indique un passage récent. Une pastille rouge demande une vérification. L’historique est conservé pendant six mois. {NOTE_FUSEAU}</InfoContextuelle>
        </div>
        {/* IA-03 / D46 : dire vrai — cet écran se consulte, il n'avertit personne. D46-B (15/10) : trois envois d'alerte
            existent, et l'écran les nomme tous : le veto marketing, l'e-mail de 5 h et l'e-mail immédiat des urgences. */}
        <p className="mesure-lecture mt-1.5 text-sm text-muted-foreground">
          Cet écran ne prévient personne : une tâche en retard ou en échec s’y voit quand vous l’ouvrez, ou par le
          compteur « À décider » de la console. {MARQUE.nom} envoie trois e-mails d’alerte : le veto d’une publication
          marketing, au superviseur, avant sa parution ;{" "}
          {relais.configure
            ? `l’alerte quotidienne du relais, à 5 h (heure de Paris), qui signale aussi les tâches en échec ou absentes sur les dernières 24 h ; et l’e-mail immédiat des urgences du mode vacances, au plus ${DELAI_URGENCE_MAX_MINUTES} minutes après l’événement. Ces deux derniers partent vers ${relais.valides.length} adresse${relais.valides.length > 1 ? "s" : ""} : ${relais.valides.map(masquerAdresse).join(", ")}.`
            : "l’alerte quotidienne du relais, à 5 h (heure de Paris), et l’e-mail immédiat des urgences du mode vacances, qui ne partent pas : le relais n’est pas configuré, aucune tâche en échec n’est signalée par e-mail."}{" "}
          <Link href="/admin/relais#alerte-email" className="lien-discret">Alerte e-mail du relais →</Link>
        </p>
      </ConsoleSection>

      <ConsoleSection titre="Protection des fichiers" description="Formats, accès et analyse antivirus." icone="securite" ton="ambre" statut="Antivirus à connecter">
        <div className="entete-carte mb-3">

          <span className="puce puce-prep">antivirus à connecter</span>
        </div>
        <p className="mesure-lecture text-sm text-[var(--texte-secondaire)]">
          {MARQUE.nom} contrôle le format et la taille des pièces déposées. Leur accès
          reste réservé aux personnes autorisées. L’analyse contre les virus
          n’est pas encore disponible : le service dédié doit être relié et
          testé avant son activation.
        </p>
      </ConsoleSection>

      {/* ── Documents légaux ──────────────────────────────────────────── */}
      {/* Compteurs de la rubrique : l'en-tête additionnait les faits à fournir (bloquants) et ceux à compléter (le
          médiateur) sous « à compléter » (« 12 à compléter » au-dessus d'une pastille « 9 à fournir »). Il les compte
          désormais à part, avec les mots de la pastille et de la liste. */}
      <ConsoleSection titre="Informations légales" description="Faits requis et informations à compléter." icone="documents" statut={identite.indisponible ? "Lecture indisponible" : aFournir+aCompleter.length ? [aFournir > 0 && `${aFournir} à fournir`, aCompleter.length > 0 && `${aCompleter.length} à compléter`].filter(Boolean).join(" · ") : "Complètes"}>
        <div className="entete-carte mb-3">

          <span className={`puce ${aFournir > 0 ? "puce-rouge" : aCompleter.length > 0 ? "puce-prep" : "puce-loue"}`}>
            {aFournir > 0
              ? `${aFournir} à fournir`
              : aCompleter.length > 0
                ? `${aCompleter.length} à compléter (médiateur)`
                : "complets"}
          </span>
        </div>
        {aFournir === 0 && aCompleter.length === 0 ? (
          <p className="text-sm text-[var(--texte-secondaire)]">
            L’identité de l’éditeur est complète : mentions légales,
            conditions et confidentialité sont publiables.
          </p>
        ) : (
          <div className="loc-carte text-sm">
            {identite.indisponible && (
              <p role="alert" className="err mb-2 font-semibold">
                L’identité de l’éditeur n’a pas pu être lue : chaque fait est compté comme non fourni.
              </p>
            )}
            {/* Relecture du 23/10 : le paiement n'est dit fermé que si la règle de blocage est active
                (lib/garde-souscription.ts : un `false` lu en base la lève ; une lecture impossible la garde). */}
            <p>{vendeur.phrase}</p>
            <ul className="mt-3 divide-y divide-[var(--filet)]">
              {faitsExiges.map((fait) => {
                const manque = manquants.includes(fait);
                return (
                  <li key={fait} className="flex items-center justify-between gap-3 py-2.5">
                    <span>{fait[0].toUpperCase() + fait.slice(1)}</span>
                    <span className={`puce ${manque ? "puce-rouge" : "puce-loue"}`}>
                      {manque ? "manquant" : "fourni"}
                    </span>
                  </li>
                );
              })}
              {vendeur.horsFaits.map((manque) => (
                <li key={manque} className="flex items-center justify-between gap-3 py-2.5">
                  <span>{manque[0].toUpperCase() + manque.slice(1)}</span>
                  <span className="puce puce-rouge">manquant</span>
                </li>
              ))}
              {faitsNonBloquants.map((fait) => {
                const manque = aCompleter.includes(fait);
                return (
                  <li key={fait} className="flex items-center justify-between gap-3 py-2.5">
                    <span>{fait[0].toUpperCase() + fait.slice(1)}</span>
                    <span className={`puce ${manque ? "puce-prep" : "puce-loue"}`}>
                      {manque ? "à compléter" : "fourni"}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-sm text-[var(--encre)]">
              Ils se saisissent dans les{" "}
              <Link href="/admin/parametres" className="lien-texte">paramètres généraux</Link>, puis sont repris
              sans déploiement par les trois pages publiques.
            </p>
            <p className="mt-1.5">
              <Link href="/mentions-legales" className="lien-discret text-sm">
                Voir la page publique →
              </Link>
            </p>
          </div>
        )}
      </ConsoleSection>

      <ArchiveConditions
        versions={versionsArchivees}
        sansArchive={sansArchive.error ? null : (sansArchive.data ?? []) as AcceptationsSansArchive[]}
        autorise={!permanent.error && permanent.data === true}
        aujourdhui={jourDeParis(new Date()) ?? ""}
      />

      {/* ── Envois automatiques ───────────────────────────────────────── */}
      <ConsoleSection titre="Envois des organisations" description="Avis d’échéance, quittances et relances activés." icone="personnes" ton="violet" statut={adoption ? `${adoption.vivantes} espaces` : "Lecture indisponible"}>
        <div className="entete-carte mb-3">

          <span className="mono-discret">
            {adoption ? `${adoption.vivantes} organisation${adoption.vivantes > 1 ? "s" : ""} active${adoption.vivantes > 1 ? "s" : ""} ${LANCEMENT_GRATUIT ? "ou du lancement gratuit" : "ou en essai"}` : "—"}
          </span>
        </div>
        {adoption === null ? (
          <p role="alert" className="err">Les organisations n’ont pas pu être lues.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              ["Avis d’échéance", adoption.appels],
              ["Quittances", adoption.quittances],
              ["Relances de loyers", adoption.relances],
              ["Tout à la main", adoption.toutManuel],
            ].map(([libelle, n]) => (
              <div key={String(libelle)} className={`kpi ${libelle === "Tout à la main" && Number(n) > 0 ? "ambre" : "bleu"}`}>
                <span className="libelle-champ">{libelle}</span>
                <div className="chiffre montant">{n}</div>
                <span className="mono-discret sans-majuscules">
                  sur {adoption.vivantes}
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="mesure-lecture mt-3 text-sm text-muted-foreground">
          Les préférences de chaque organisation sont consultables sur sa fiche.
          Un envoi suspendu par {MARQUE.nom} reste bloqué, même si sa préférence est activée.
          {/* La commande de la section (audit C36) : les organisations, pas un chiffre seul. */}
          {" "}<Link href="/admin/clients" className="lien-discret">Voir les organisations →</Link>
        </p>
      </ConsoleSection>
    <SuiviStripe controle={controleStripe.error ? null : controleStripe.data as ControleStripe} stripeRelie={!absentes.has("STRIPE_SECRET_KEY") && !absentes.has("STRIPE_WEBHOOK_SECRET")}/><BudgetSignatures budget={budgetSignature.error ? null : budgetSignature.data as BudgetSignature} ouverture={ouverture}/></main>
  );
}
