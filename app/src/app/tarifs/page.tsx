import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { EnTetePublic, PiedPublic } from "@/components/chrome-public";
import { EncartOutils } from "@/components/outils/encart-outils";
import { Article } from "@/components/coquille-legale";
import { CartesOffresPubliques } from "@/components/cartes-offres-publiques";
import { InfoContextuelle } from "@/components/info-contextuelle";
import { REGIME_TVA } from "@/lib/editeur";
import { badgeEssai, dateParis, dureeEssai, etiquetteTaxes, euros, finEssaiInitial, mentionTaxesPubliques, montantAbonnementUnique } from "@/lib/tarifs";
import { metadonneesPubliques } from "@/lib/metadonnees-publiques";

import { clientDeService } from "@/lib/supabase/service";
import { datePremierPrelevement } from "@/lib/stripe-offres";
import { jourEnLettres } from "@/lib/delai-retractation";
import { lireReglageSouscription } from "@/lib/reglage-souscription-serveur";
import { lireMotifIdentiteEditeur } from "@/lib/garde-souscription-serveur";
import { configurationStripe } from "@/lib/stripe";
import { nouvellesSouscriptionsFermees } from "@/lib/verrou-pilote";
import { MARQUE } from "@/lib/marque";
import { LANCEMENT_GRATUIT, MENTION_LANCEMENT, TEXTE_LANCEMENT } from "@/lib/lancement";
import { EncadreLancement } from "@/components/encadre-lancement";

export const revalidate = 3600;

const TTC = etiquetteTaxes("ttc", REGIME_TVA);
const avec = (e: string | null) => (e ? ` ${e}` : "");

/**
 * L'exemple de premier prélèvement part du jour même (audit « concurrent hostile » du 01/12/2026) : daté en dur du
 * 27/11/2026, il vieillissait avec la page. `connection()` le calcule à chaque affichage, hors du cache de la page.
 */
function exemplePremierPrelevement(maintenant = new Date()): { ouverture: string; prelevement: string | null } {
  const ouverture = dateParis(maintenant);
  return { ouverture, prelevement: datePremierPrelevement(finEssaiInitial(maintenant), maintenant.getTime()) };
}

const EXEMPLE_SANS_DATE = "Le premier prélèvement part à la fin de l’essai, à la date affichée dans « Mon abonnement » avant toute confirmation.";

async function ExemplePrelevement() {
  await connection();
  const { ouverture, prelevement } = exemplePremierPrelevement();
  if (!prelevement) return <p className="my-3">{EXEMPLE_SANS_DATE}</p>;
  return <p className="my-3">Pour un espace ouvert aujourd’hui, le {jourEnLettres(ouverture)}, avec une souscription ce jour-là et un nombre de biens stable, le premier prélèvement a lieu le {jourEnLettres(prelevement)}.</p>;
}

export function generateMetadata() {
  if (LANCEMENT_GRATUIT) return metadonneesPubliques({ titre: `Tarifs — ${MARQUE.nom}`, description: TEXTE_LANCEMENT, chemin: "/tarifs" });
  return metadonneesPubliques({
    titre: `Tarifs — ${MARQUE.nom}`,
    description: `Un abonnement ${MARQUE.nom} pour les particuliers et SCI, dès ${euros(montantAbonnementUnique(1, "mensuel"))}${avec(TTC)}/mois.${REGIME_TVA?.nature === "franchise" ? " TVA non applicable, article 293 B du CGI." : ""} Essai gratuit de ${dureeEssai()}.`,
    chemin: "/tarifs",
  });
}

const AIDE_SOUSCRIPTION = "Consultez « Mon abonnement » dans votre espace pour connaître les modalités de souscription.";

async function EtatSouscriptions() {
  await connection();
  const db = clientDeService();
  if (!db || process.env.GERIMMO_MODE !== "commercial" || !REGIME_TVA || !configurationStripe().pret) {
    return <p className="mt-4">{AIDE_SOUSCRIPTION}</p>;
  }
  const reglage = await lireReglageSouscription(db);
  const ouverts = !nouvellesSouscriptionsFermees(reglage.ventesOuvertes)
    && !await lireMotifIdentiteEditeur(db, false, true, true, reglage);
  return <p className="mt-4">{ouverts
    ? "Les souscriptions sont ouvertes. Dans votre espace, choisissez le paiement mensuel ou annuel dans « Mon abonnement »."
    : AIDE_SOUSCRIPTION}</p>;
}

export default function PageTarifs() {
  return LANCEMENT_GRATUIT ? <PageTarifsLancement /> : <PageTarifsAbonnement />;
}

/**
 * /tarifs PENDANT LE LANCEMENT (décision du dirigeant du 07/12/2026 : « Oui, aligne le site »). Ni prix, ni essai, ni
 * date : son texte mot pour mot (lib/lancement.ts), puis seulement ce que la page disait déjà et qui reste vrai sans
 * abonnement (données, travaux sur devis, agences, outils). La page reste en ligne : Google et d'anciens liens y mènent.
 * La page des prix, plus bas, revient telle quelle à la fin du lancement.
 */
function PageTarifsLancement() {
  return (
    <div className="site-public flex min-h-full flex-1 flex-col">
      <EnTetePublic />
      <main className="texte-lisible flex-1">
        <header className="public-page-intro"><div className="public-conteneur">
          <h1>{MENTION_LANCEMENT}.</h1>
          <EncadreLancement variante="public" />
          <Link href="/inscription" className="btn-or mt-4">Créer mon compte</Link>
        </div></header>
        <div className="public-conteneur public-section">
          <div className="public-tarifs-details">
        <Article titre="Vos données restent les vôtres">
          <ul className="list-disc space-y-1 pl-5">
            <li>Vos données sont stockées à Paris (France). Le détail des prestataires est sur la page <Link href="/confidentialite" className="lien-texte">Confidentialité</Link>.</li>
            <li>Vos documents sont produits en PDF et vos données s&apos;exportent au format CSV, lisible par les tableurs courants.</li>
            <li>Si vous arrêtez, vos données restent consultables et exportables. Le compte est supprimé après vingt-quatre mois sans connexion ni abonnement, après deux avertissements par courriel ; certaines pièces suivent leur propre durée (page <Link href="/confidentialite" className="lien-texte">Confidentialité</Link>). Vous pouvez aussi demander la suppression après export. Aucun frais de sortie.</li>
          </ul>
        </Article>

        <Article titre="Ce qui n'est pas compris">
          <ul className="list-disc space-y-1 pl-5">
            <li>Les travaux et interventions d&apos;artisans : toujours sur devis, facturés séparément. Le réseau d&apos;artisans dépend de la commune du bien et du métier, après validation. La gestion, elle, est ouverte partout en France.</li>
          </ul>
        </Article>

        <Article titre="Agences de gestion">
          <ul className="list-disc space-y-1 pl-5">
            <li>L&apos;offre pour les agences de gestion locative et sa grille ne sont pas publiées : elles sont en préparation. Cette page ne concerne que les particuliers et les SCI.</li>
            <li>Pour être prévenu de l&apos;ouverture de l&apos;offre aux agences, <Link href="/agences" className="lien-texte">inscrivez votre agence sur la liste d&apos;attente</Link>. Date d&apos;ouverture et tarifs ne sont pas encore fixés.</li>
          </ul>
        </Article>

        <EncartOutils
          titre="Avant de vous lancer : nos outils gratuits"
          chapo="Chiffrez votre projet sans créer de compte : rentabilité d'un achat, fiscalité d'une location meublée, garantie des loyers."
          chemins={["/outils/rentabilite-locative", "/outils/simulateur-lmnp", "/outils/comparateur-gli-visale"]}
        />

        <div className="flex flex-wrap gap-3">
          <Link href="/inscription" className="btn-or">
            Créer mon compte
          </Link>
          <Link href="/conditions" className="btn-secondaire">
            Conditions générales d&apos;utilisation et de vente
          </Link>
        </div>
          </div>
        </div>
      </main>
      <PiedPublic courant="/tarifs" />
    </div>
  );
}

/** /tarifs une fois le lancement fini : la grille, le simulateur et l'essai, inchangés. */
function PageTarifsAbonnement() {
  const mentionTaxes = mentionTaxesPubliques(REGIME_TVA);
  return (
    <div className="site-public flex min-h-full flex-1 flex-col">
      <EnTetePublic />
      <main className="texte-lisible flex-1">
        <header className="public-page-intro"><div className="public-conteneur">
          <h1>L’abonnement {MARQUE.nom} pour votre espace propriétaire.</h1>
          <p>{badgeEssai()}, sans carte bancaire.</p>
          <Link href="/inscription" className="btn-or mt-4">Commencer mon essai gratuit</Link>
          <Suspense fallback={<p className="mt-4">{AIDE_SOUSCRIPTION}</p>}>
            <EtatSouscriptions />
          </Suspense>
        </div></header>
        <div className="public-conteneur public-section">
          <CartesOffresPubliques />
          <p className="public-note">{mentionTaxes}</p>
          <section className="offre-publique mx-auto mt-8 max-w-2xl">
            <h2 id="exemples-prelevement">Exemples de premier prélèvement</h2>
            <Suspense fallback={<p className="my-3">{EXEMPLE_SANS_DATE}</p>}>
              <ExemplePrelevement />
            </Suspense>
            <table aria-labelledby="exemples-prelevement" className="w-full text-left text-sm">
              <thead><tr><th scope="col" className="py-2">Biens</th><th scope="col">Mensuel</th><th scope="col">Annuel</th></tr></thead>
              <tbody>
                {[1, 2, 8].map(biens => (
                  <tr key={biens} className="border-t border-[var(--filet)]">
                    <th scope="row" className="py-2">{biens}</th>
                    <td>{euros(montantAbonnementUnique(biens, "mensuel"))}</td>
                    <td>{euros(montantAbonnementUnique(biens, "annuel"))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-sm">L’annuel est prélevé en une fois et coûte l’équivalent de 10 mensualités. La date et le montant de votre premier prélèvement sont affichés dans « Mon abonnement » avant de confirmer.</p>
          </section>
          <div className="public-tarifs-details">
        <Article titre="Particuliers et SCI gérant leurs propres biens">
          <ul className="list-disc space-y-1 pl-5">
            <li>Le prix dépend des unités locatives indépendantes gérées dans l’espace choisi. Vous pouvez y réunir vos logements en nom propre et ceux de votre SCI. Ajouter la SCI dans cet espace ne crée pas de deuxième abonnement.</li>
            <li>Mensuel : sans engagement, résiliable à tout moment pour la prochaine échéance.</li>
            <li>Annuel : payé en une fois pour douze mois (deux mois offerts), renouvelé à sa date anniversaire ; résiliable pour la prochaine échéance annuelle. Le montant annuel prélevé est affiché avant paiement.</li>
            <li>Sont comptés les biens activement gérés, occupés ou vacants. Un logement et ses annexes louées au même bail comptent pour un bien ; un parking loué séparément compte pour un bien. Un bien archivé n&apos;est plus compté et reste consultable.</li>
            <li>Une SCI ou une indivision qui gère ses propres biens relève de cette grille.</li>
          </ul>
        </Article>

        {/* Audit « concurrent hostile » du 01/12/2026 : « que deviennent mes données ? ». Seulement ce que disent déjà les
            conditions générales (articles 4.8 et 9) et la page Confidentialité ; aucune promesse nouvelle. */}
        <Article titre="Vos données restent les vôtres">
          <ul className="list-disc space-y-1 pl-5">
            <li>Vos données sont stockées à Paris (France). Le détail des prestataires est sur la page <Link href="/confidentialite" className="lien-texte">Confidentialité</Link>.</li>
            <li>Vos documents sont produits en PDF et vos données s&apos;exportent au format CSV, lisible par les tableurs courants.</li>
            <li>À la fin de l&apos;essai ou de l&apos;abonnement, rien n&apos;est supprimé d&apos;office : vos données restent consultables et exportables, en lecture seule. Aucun frais de sortie.</li>
          </ul>
        </Article>

        <Article titre="Changer, arrêter">
          <ul className="list-disc space-y-1 pl-5">
            <li>Toute augmentation vous est présentée avant d&apos;être appliquée : nouveau montant, date d&apos;effet et prorata. Rien n&apos;est prélevé sans votre confirmation.</li>
            <li>Une baisse s&apos;applique d&apos;elle-même à la prochaine échéance, quand votre parc le permet.</li>
            <li>Souscrire pendant l&apos;essai ne le raccourcit pas : le premier prélèvement part à sa fin, date affichée.</li>
            {/* Plan de conformité du 23/10 (lot 4, constats R14 et R06) : la suppression après vingt-quatre mois sans
                connexion ni abonnement (article 9 des conditions générales), puis l'impayé (article 15). */}
            <li>À la fin de l&apos;essai ou des droits payés, vos données restent consultables et exportables, en lecture seule. Le compte est supprimé après vingt-quatre mois sans connexion ni abonnement, après deux avertissements par courriel ; certaines pièces suivent leur propre durée (page <Link href="/confidentialite" className="lien-texte">Confidentialité</Link>). Vous pouvez aussi demander la suppression après export. Aucun frais de sortie.</li>
            <li>Si un prélèvement échoue, vous êtes prévenu le jour même. Si vous avez déjà réglé une échéance, la saisie reste ouverte quinze jours, puis le compte passe en lecture seule jusqu&apos;au paiement ; s&apos;il s&apos;agit du tout premier prélèvement, à la fin de l&apos;essai, la lecture seule s&apos;applique dès l&apos;échec. Rien n&apos;est supprimé du fait de l&apos;impayé (article 15 des conditions générales).</li>
          </ul>
        </Article>

        {/* 23/10 (audit A06) : les circuits Zoho Sign sont ouverts depuis le 19/10 (bail, documents, devis) et le
            cautionnement depuis le 21/10, sous un plafond mensuel commun et un arrêt d'urgence (/admin/relais). Ni
            prix ni volume promis : la page dit seulement ce qui existe.
            Relecture du 23/10 : la signature n'est pas facturée au client (budget Zoho commun à Gerimmo) ; rangée
            sous « Ce qui n'est pas dans l'abonnement », elle se lisait comme exclue ou payante en sus. Elle est
            dans l'abonnement, avec les mêmes réserves de volume et de suspension.
            Décisions du dirigeant du 23/10 (plan de conformité, lot 4) : signature comprise sans supplément, essai
            compris, dans la limite du volume mensuel commun ; l'acte de cautionnement et l'état des lieux se signent
            dans Gerimmo et restent dans la liste (article 4.7 des conditions générales). */}
        <Article titre="Ce qui est dans l'abonnement">
          <ul className="list-disc space-y-1 pl-5">
            <li>Le suivi des baux, des loyers, des dépenses et des interventions, avec un espace pour vos locataires. Le tableau de bord signale les échéances. Vous pouvez préparer les relances de loyer en PDF.</li>
            <li><div className="flex items-center gap-1">
              <span>{MARQUE.nom} s&apos;utilise dans le navigateur, sur ordinateur, tablette ou téléphone, sans rien installer.</span>
              <InfoContextuelle libelle={`Ouvrir ${MARQUE.nom} depuis l’écran d’accueil`}>
                Vous pouvez ajouter {MARQUE.nom} à l&apos;écran d&apos;accueil de votre téléphone pour l&apos;ouvrir comme une application.
              </InfoContextuelle>
            </div></li>
            <li>La révision IRL se prépare à votre initiative. Pour la location nue au réel, vous pouvez vérifier les montants du récapitulatif 2044. Le simulateur LMNP propose une estimation distincte pour le meublé.</li>
            {/* Décision du 24/11/2026 (Q11) : même contenu qu'avant, la signature électronique citée en premier, le papier toujours possible. */}
            <li>Si le service est ouvert pour votre dossier, vous pouvez demander la signature électronique du bail et de ses avenants, des accords d&apos;échelonnement et de travaux, de l&apos;acceptation des devis, de l&apos;acte de cautionnement et de l&apos;état des lieux, avec un code envoyé par SMS à chaque signataire. Elle est comprise dans l&apos;abonnement et dans l&apos;essai, sans supplément pour vous ni pour les signataires, dans la limite d&apos;un volume mensuel commun à l&apos;ensemble des clients (conditions générales) ; si elle est momentanément indisponible, l&apos;écran vous le dit. Vous pouvez toujours déposer votre bail signé sur papier.</li>
          </ul>
        </Article>

        <Article titre="Ce qui n'est pas dans l'abonnement">
          <ul className="list-disc space-y-1 pl-5">
            <li>Les travaux et interventions d&apos;artisans : toujours sur devis, facturés séparément. Le réseau d&apos;artisans dépend de la commune du bien et du métier, après validation ; le prix de l&apos;abonnement n&apos;en dépend pas. La gestion, elle, est ouverte partout en France.</li>
            <li>Aucun envoi de SMS en dehors du code de signature, aucun service bancaire.</li>
          </ul>
        </Article>

        {/* La liste d'attente des agences (20/10/2026) : l'offre et sa grille ne sont pas publiées ; aucun prix, aucune
            date ici, seulement le chemin pour être prévenu (tests/vitrine-agences.test.ts). */}
        <Article titre="Agences de gestion">
          <ul className="list-disc space-y-1 pl-5">
            <li>L&apos;offre pour les agences de gestion locative et sa grille ne sont pas publiées : elles sont en préparation. Cette page ne concerne que les particuliers et les SCI.</li>
            <li>Pour être prévenu de l&apos;ouverture de l&apos;offre aux agences, <Link href="/agences" className="lien-texte">inscrivez votre agence sur la liste d&apos;attente</Link>. Date d&apos;ouverture et tarifs ne sont pas encore fixés.</li>
          </ul>
        </Article>

        <EncartOutils
          titre="Avant de vous lancer : nos outils gratuits"
          chapo="Chiffrez votre projet sans créer de compte : rentabilité d'un achat, fiscalité d'une location meublée, garantie des loyers."
          chemins={["/outils/rentabilite-locative", "/outils/simulateur-lmnp", "/outils/comparateur-gli-visale"]}
        />

        <p className="text-[13px] text-[var(--texte-secondaire)]">{mentionTaxes}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/inscription" className="btn-or">
            Commencer l&apos;essai gratuit
          </Link>
          <Link href="/conditions" className="btn-secondaire">
            Conditions générales d&apos;utilisation et de vente
          </Link>
        </div>
          </div>
        </div>
      </main>
      <PiedPublic courant="/tarifs" />
    </div>
  );
}
