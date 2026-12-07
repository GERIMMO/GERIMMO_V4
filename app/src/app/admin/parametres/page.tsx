import { ConsoleSection } from "@/components/console-section";
import { lireEditeur } from "@/lib/editeur-serveur";
import {createClient} from "@/lib/supabase/server";
import {IdentiteEditeur} from "./identite";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { defautsVendeur, faitsACompleter, faitsManquants } from "@/lib/editeur";
import { lireReglageSouscription } from "@/lib/reglage-souscription-serveur";
import { BlocageSouscription, OuvertureVentes } from "./blocage-souscription";
import { InterrupteurIA } from "./interrupteur-ia";
import { etatIA, motifIANonConnectee } from "@/lib/etat-ia";
import { EnvoisAutomatiques } from "./envois-automatiques";
import { ServicesPayants } from "./services-payants";
import { GardeFous, type EtatGardeFous } from "./garde-fous";
import { lireEtatServicesPayants, SERVICES_PAYANTS, type EtatServicesPayants } from "@/lib/services-payants";
import { envoisOuverts, FLUX_ENVOIS_AUTOMATIQUES, type AccordsEspaces, type EtatEnvoisAutomatiques } from "@/lib/envois-suspendus";
import { ReperesFiscauxReglage } from "./reperes-fiscaux";
import { chargerReperesFiscaux, libelleVerification } from "@/lib/reperes-fiscaux";
import { aujourdhuiParis } from "@/lib/ged";
import { formaterDateHeureParis } from "@/lib/heure-paris";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: "Paramètres généraux" };

/**
 * PARAMÈTRES (26/09) : la dernière entrée du plan dessiné par le porteur.
 * Ce qui se règle une fois et se revoit rarement : l'identité de l'éditeur
 * (les huit faits exigés par les pages légales), la sécurité du compte de
 * supervision, l'ouverture d'une organisation. Les coordonnées publiques sont versionnées ici ; les accès gardent leurs
 * procédures de contrôle dédiées.
 */
export default async function PageParametres() {
  const {editeur,indisponible}=await lireEditeur();
  const regle=await lireReglageSouscription();
  const db=await createClient();
  const config=await db.from("supervision_identite").select("revision").eq("singleton",true).maybeSingle();
  // Interrupteur IA (22/11/2026) : le réglage n'est lisible que par le superviseur permanent ; l'état constaté par
  // les écrans (`ia_disponible`), lui, l'est par tout compte connecté.
  const reglageIA = await db.from("ia_plafond_reglage").select("ia_active").eq("singleton", true).maybeSingle();
  const iaActive = reglageIA.error || !reglageIA.data ? null : reglageIA.data.ia_active === true;
  const etatDeLIA = await etatIA(db);
  // Défaut E107/E214 : la carte disait « Activée » d'après le seul réglage, même quand aucun appel ne peut partir de ce
  // serveur (clé du fournisseur absente, mode pilote). Elle lit désormais aussi l'état constaté par les écrans.
  const motifIA = motifIANonConnectee();
  const libelleIA = iaActive === null ? 'État indisponible' : !iaActive ? 'Désactivée'
    : etatDeLIA === 'active' ? 'Activée'
    : etatDeLIA === 'non_connectee' ? (motifIA === 'pilote' ? 'Activée, mode pilote' : 'Activée, non connectée')
    : 'Activée, état à vérifier';
  // Envois automatiques (audit palier 1, P1-08 ; Q37 du 24/11) : cinq interrupteurs, fermés à la livraison. Illisible = on n'affiche
  // aucun bouton plutôt qu'un état supposé.
  const reglageEnvois = await db.rpc("lire_envois_automatiques");
  const lu = reglageEnvois.error || !reglageEnvois.data || typeof reglageEnvois.data !== "object" ? null : reglageEnvois.data as Record<string, unknown>;
  const etatEnvois: EtatEnvoisAutomatiques | null = lu && FLUX_ENVOIS_AUTOMATIQUES.every((f) => typeof lu[f] === "boolean")
    ? Object.fromEntries(FLUX_ENVOIS_AUTOMATIQUES.map((f) => [f, lu[f] === true])) as EtatEnvoisAutomatiques
    : null;
  const nbEnvoisOuverts = envoisOuverts(etatEnvois);
  // Mission Thira, phase 2 : les services payants à l'acte, fermés à la livraison. Illisible = aucun bouton.
  const reglageServices = await db.rpc("lire_services_payants");
  const luServices = reglageServices.error || !reglageServices.data || typeof reglageServices.data !== "object" ? null : reglageServices.data as Record<string, unknown>;
  const etatServices: EtatServicesPayants | null = luServices && SERVICES_PAYANTS.every((s) => typeof luServices[s] === "boolean") ? lireEtatServicesPayants(luServices) : null;
  const nbServicesOuverts = etatServices === null ? null : SERVICES_PAYANTS.filter((s) => etatServices[s]).length;
  const servicesModifiesLe = typeof luServices?.modifie_le === "string" ? formaterDateHeureParis(luServices.modifie_le) : null;
  const compte = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;
  // Mission Thira, phase 3 : plafond d'e-mails par espace et par jour, e-mails retenus, taille maximale d'un fichier.
  const reglageGardeFous = await db.rpc("lire_garde_fous");
  const etatGardeFous = lireGardeFous(reglageGardeFous.error ? null : reglageGardeFous.data, compte);
  const accordsEspaces: AccordsEspaces = { avis_echeance: compte(lu?.espaces_avis_echeance), relance_loyer: compte(lu?.espaces_relance_loyer) };
  // Repères fiscaux (audit palier 1, P2-09) : plafond et abattement du micro-foncier cités par l'aide du récapitulatif
  // fiscal. Illisible = aucun formulaire, et l'aide des propriétaires ne cite alors aucune valeur.
  const reperesFiscaux = await chargerReperesFiscaux(db);
  const jourDeParis = aujourdhuiParis();
  const requis = faitsManquants({});
  // Seconde reprise du 24/11/2026 (relecture T4R-05) : le statut de la rubrique lit la même liste que la garde de
  // paiement (`defautsVendeur` : faits requis, type de vendeur, mention « EI »), et non les seuls faits requis.
  const defauts = defautsVendeur(editeur);
  const manquants = new Set(faitsManquants(editeur));
  // Le médiateur se complète à part : il ne ferme que la première souscription d'un particulier (lib/editeur.ts, A_COMPLETER).
  const nonBloquants = faitsACompleter({});
  const aCompleter = new Set(faitsACompleter(editeur));
  const exiges = [...requis, ...nonBloquants];
  const fournis = exiges.length - manquants.size - aCompleter.size;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 p-4 sm:p-7">
      <div className="entete-page">
        <div className="min-w-0 flex-[1_1_20rem]">
          <TitreEcran rubrique="profil">Paramètres généraux</TitreEcran>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="État des paramètres">
        <a className="loc-carte" href="#identite"><strong className="block">Identité de {MARQUE.nom} ↓</strong><span className="text-sm text-muted-foreground">{indisponible ? 'Lecture indisponible' : `${fournis} / ${exiges.length} fournis`}</span></a>
        <a className="loc-carte" href="#souscriptions"><strong className="block">Abonnements ↓</strong><span className="text-sm text-muted-foreground">Vérifier la règle d’ouverture</span></a>
        <a className="loc-carte" href="#ia"><strong className="block">Fonctions assistées par l’IA ↓</strong><span className="text-sm text-muted-foreground">{libelleIA}</span></a>
        <a className="loc-carte" href="#services-payants"><strong className="block">Services payants ↓</strong><span className="text-sm text-muted-foreground">{nbServicesOuverts === null ? 'État indisponible' : nbServicesOuverts === 0 ? 'Tous fermés' : `${nbServicesOuverts} ouvert${nbServicesOuverts > 1 ? 's' : ''} sur ${SERVICES_PAYANTS.length}`}</span></a>
        <a className="loc-carte" href="#garde-fous"><strong className="block">Garde-fous ↓</strong><span className="text-sm text-muted-foreground">{etatGardeFous === null ? 'État indisponible' : etatGardeFous.enAttente + etatGardeFous.aRenvoyer > 0 ? `${etatGardeFous.enAttente + etatGardeFous.aRenvoyer} e-mail${etatGardeFous.enAttente + etatGardeFous.aRenvoyer > 1 ? 's' : ''} en attente` : `${etatGardeFous.plafond} e-mails par jour, ${etatGardeFous.tailleMo} Mo par fichier`}</span></a>
        <a className="loc-carte" href="#envois-automatiques"><strong className="block">Envois automatiques ↓</strong><span className="text-sm text-muted-foreground">{nbEnvoisOuverts === null ? 'État indisponible' : nbEnvoisOuverts === 0 ? 'Tous fermés' : `${nbEnvoisOuverts} ouvert${nbEnvoisOuverts > 1 ? 's' : ''} sur ${FLUX_ENVOIS_AUTOMATIQUES.length}`}</span></a>
        <a className="loc-carte" href="#reperes-fiscaux"><strong className="block">Repères fiscaux ↓</strong><span className="text-sm text-muted-foreground">{libelleVerification(reperesFiscaux, jourDeParis)}</span></a>
        <Link className="loc-carte" href="/admin/conservation"><strong className="block">Conservation</strong><span className="text-sm text-muted-foreground">Régler les durées par catégorie →</span></Link>
      </div>

      <section id="identite" className="scroll-mt-24">
        {indisponible||config.error||!config.data ? <p role="alert" className="err">Paramètres indisponibles. Rechargez avant de modifier.</p> : <IdentiteEditeur valeurs={editeur} revision={config.data.revision}/>}
        <Link className="lien-discret mt-4 inline-flex" href="/admin/journaux?registre=supervision_identite">Historique des modifications →</Link>
      </section>

      <ConsoleSection id="souscriptions" titre="Ouverture des abonnements" description="Ouverture des ventes, et règle de blocage tant que l’identité du vendeur est incomplète ou que le médiateur de la consommation manque." icone="securite" ton="ambre" statut={indisponible || regle.revision === null ? "Lecture indisponible" : defauts.length ? `${defauts.length} à fournir` : 'Identité du vendeur complète'}>
        <OuvertureVentes ouvertes={regle.ventesOuvertes} revision={regle.revision} />
        <BlocageSouscription actif={regle.blocageIdentiteActif} revision={regle.revision} manquants={defauts} aCompleter={[...aCompleter]} venteSansMediateurDepuis={regle.venteSansMediateurLe ? formaterDateHeureParis(regle.venteSansMediateurLe) : null} />
      </ConsoleSection>

      <section id="ia" className="scroll-mt-24">
        <InterrupteurIA active={iaActive} etat={etatDeLIA} motif={motifIA} />
      </section>

      <section id="services-payants" className="scroll-mt-24">
        <ServicesPayants etat={etatServices} modifieLe={servicesModifiesLe} />
      </section>

      <section id="garde-fous" className="scroll-mt-24">
        <GardeFous etat={etatGardeFous} />
      </section>

      <section id="envois-automatiques" className="scroll-mt-24">
        <EnvoisAutomatiques etat={etatEnvois} accords={accordsEspaces} />
      </section>

      <section id="reperes-fiscaux" className="scroll-mt-24">
        <ReperesFiscauxReglage reperes={reperesFiscaux} aujourdHui={jourDeParis} />
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="loc-carte">
          <div className="entete-carte"><h2>Votre compte</h2></div>
          <p className="text-sm text-[var(--texte-secondaire)]">
            Mot de passe et second facteur du compte de supervision.
          </p>
          <Link href="/compte" className="btn-secondaire mt-4">Sécurité du compte</Link>
        </section>
        <section className="loc-carte">
          <div className="entete-carte"><h2>Organisations</h2></div>
          <p className="text-sm text-[var(--texte-secondaire)]">
            Créer l’espace d’une agence ou d’un propriétaire et inviter son premier responsable.
          </p>
          <Link href="/admin/organisations/nouvelle" className="btn-secondaire mt-4">Ouvrir une organisation</Link>
        </section>
      </div>
    </main>
  );
}

/** Lecture prudente de `lire_garde_fous` : une valeur manquante ou d'un autre type rend la carte « indisponible ». */
function lireGardeFous(brut: unknown, compte: (v: unknown) => number | null): EtatGardeFous | null {
  if (!brut || typeof brut !== "object") return null;
  const l = brut as Record<string, unknown>;
  const plafond = compte(l.plafond_courriels_jour), tailleMo = compte(l.taille_max_fichier_mo);
  const envoyesAujourdhui = compte(l.envoyes_aujourdhui), enAttente = compte(l.en_attente), aRenvoyer = compte(l.a_renvoyer), expires = compte(l.expires);
  if (plafond === null || tailleMo === null || envoyesAujourdhui === null || enAttente === null || aRenvoyer === null || expires === null || !Array.isArray(l.espaces)) return null;
  const espaces = l.espaces.flatMap((e: unknown) => {
    if (!e || typeof e !== "object") return [];
    const x = e as Record<string, unknown>;
    const retenus = compte(x.retenus), envoyes = compte(x.envoyes_aujourdhui);
    if (typeof x.id !== "string" || typeof x.nom !== "string" || retenus === null || envoyes === null) return [];
    return [{ id: x.id, nom: x.nom, retenus, envoyesAujourdhui: envoyes, plusAncien: typeof x.plus_ancien === "string" ? formaterDateHeureParis(x.plus_ancien) : null }];
  });
  return { plafond, tailleMo, modifieLe: typeof l.modifie_le === "string" ? formaterDateHeureParis(l.modifie_le) : null, envoyesAujourdhui, enAttente, aRenvoyer, expires, espaces };
}
