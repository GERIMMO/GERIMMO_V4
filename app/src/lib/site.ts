import { MARQUE } from "./marque";

// Adresse choisie pour la bascule et ancienne adresse, admise pendant la transition.
// La copie pour les scripts Node est contrôlée par tests/adresse-du-site.test.ts.
export const ORIGINE_PRODUCTION_HISTORIQUE = "https://www.gerimmo.app";
export const ORIGINE_DEFINITIVE_SITE = `https://www.${MARQUE.domaine}`;
export const ORIGINES_PRODUCTION_ADMISES = [ORIGINE_PRODUCTION_HISTORIQUE, ORIGINE_DEFINITIVE_SITE] as const;

/** Garde de production : une origine complète, telle que configurée, sans normalisation. */
export function estOrigineProductionAdmise(origine?: string | null): boolean {
  return ORIGINES_PRODUCTION_ADMISES.some(admise => admise === origine);
}

/** Les hôtes de l'ancienne adresse : avec et sans « www ». */
const HOTES_HISTORIQUES: ReadonlySet<string> = new Set([
  new URL(ORIGINE_PRODUCTION_HISTORIQUE).hostname,
  new URL(ORIGINE_PRODUCTION_HISTORIQUE).hostname.replace(/^www\./, ""),
]);

/**
 * La bascule vers l'adresse définitive (décision du dirigeant, 08/12/2026 : « Bascule les deux »).
 *
 * Une PAGE demandée sur l'ancienne adresse (avec ou sans « www ») est renvoyée vers l'adresse définitive,
 * chemin et paramètres conservés : les liens déjà envoyés par e-mail ou mis en favori continuent de mener au bon
 * écran. Seulement quand le déploiement est configuré sur l'adresse définitive : avant la bascule, ou après un retour
 * arrière de la configuration, rien n'est renvoyé.
 *
 * Restent servis sur l'ancienne adresse, sans renvoi :
 *  - les appels de serveurs (/api) : webhooks de Stripe, Zoho Sign et Resend, contrôle de santé de la publication.
 *    Un prestataire ne suit pas un renvoi ; un webhook renvoyé serait perdu ;
 *  - les envois (POST et autres) : une action lancée depuis une page déjà ouverte ne doit pas être perdue.
 * Renvoi temporaire (307), le temps de vérifier la bascule ; il ne reste pas dans la mémoire des navigateurs.
 */
export function renvoiVersAdresseDefinitive(
  requete: { hote: string | null; methode: string; chemin: string; recherche: string },
  configuree: string | null = adresseDuSite(),
): string | null {
  if (configuree !== ORIGINE_DEFINITIVE_SITE) return null;
  const hote = requete.hote?.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  if (!hote || !HOTES_HISTORIQUES.has(hote)) return null;
  if (requete.methode !== "GET" && requete.methode !== "HEAD") return null;
  if (requete.chemin === "/api" || requete.chemin.startsWith("/api/")) return null;
  return `${ORIGINE_DEFINITIVE_SITE}${requete.chemin}${requete.recherche}`;
}

/**
 * L'adresse complète, sans barre oblique finale, suit la configuration du déploiement
 * puis son adresse Vercel. Renvoie `null` si aucune adresse n'est configurée.
 */
export function adresseDuSite(): string | null {
  const explicite = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicite) return explicite.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercel ? `https://${vercel}` : null;
}

/**
 * Le domaine seul, tel qu'on l'IMPRIME — sans protocole ni chemin.
 *
 * Le pied de page d'un bail n'est pas cliquable : « https:// » y est du bruit,
 * et le domaine se recopie dans un navigateur. À défaut de configuration,
 * on rend le domaine définitif plutôt que rien : un document sans adresse du tout ne dit
 * plus d'où il vient.
 */
export function domaineDuSite(): string {
  const adresse = adresseDuSite();
  if (!adresse) return new URL(ORIGINE_DEFINITIVE_SITE).host;
  try {
    return new URL(adresse).host;
  } catch {
    // Une valeur mal formée ne doit pas faire tomber la génération d'un bail.
    return adresse.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  }
}

/**
 * L'origine à laquelle RENVOYER quelqu'un après un détour externe (Stripe).
 *
 * ICI, L'EN-TÊTE DE LA REQUÊTE PRIME — et c'est l'inverse de `adresseDuSite()`.
 * La différence n'est pas un détail de style : elle décide où retombe un client
 * qui vient de payer.
 *
 * Un e-mail envoyé par une tâche planifiée n'a aucune requête : il ne peut que
 * lire la configuration. Un paiement, lui, part d'un écran — et l'écran sait
 * d'où il vient. Renvoyer vers la configuration ramènerait en PRODUCTION
 * quelqu'un qui payait depuis une préproduction, ce que le commentaire de
 * `origineDeLaRequete` promettait d'éviter depuis le début pendant que le code
 * faisait le contraire (relevé du 12/09, en branchant le domaine). La
 * configuration reste le filet, pour le cas où aucun en-tête d'hôte n'arrive.
 */
export function origineDeRetour(hote: string | null, protocole: string | null): string | null {
  if (!hote) return adresseDuSite();
  const schema = protocole ?? (hote.startsWith("localhost") ? "http" : "https");
  return `${schema}://${hote}`;
}

/**
 * L'origine des liens que Gerimmo ENVOIE par e-mail (confirmation
 * d'inscription, réinitialisation du mot de passe, invitation, quittance…).
 *
 * Audit sécurité du 27/09 : ces liens étaient construits à partir de l'en-tête
 * `Origin` de la requête. Seule la liste d'URL autorisées de Supabase Auth
 * protégeait alors d'un lien de réinitialisation pointant ailleurs, et un
 * e-mail envoyé depuis une préproduction renvoyait le destinataire en
 * préproduction. Un lien d'e-mail n'a pas d'« écran d'origine » : il suit la
 * configuration (`NEXT_PUBLIC_SITE_URL`, à défaut l'adresse Vercel). Sans
 * configuration, une chaîne vide : Supabase retombe sur l'adresse du projet.
 */
export function adresseDeRetour(): string {
  return adresseDuSite() ?? "";
}

/**
 * Ce qu'on dit quand un e-mail qui doit porter un lien ne peut pas partir
 * faute d'adresse configurée (audit du 30/09, B4/M2) : un lien relatif dans
 * un e-mail est un lien mort, on ne l'envoie pas.
 */
export const MESSAGE_SITE_NON_CONFIGURE =
  "L’adresse publique du site n’est pas configurée (NEXT_PUBLIC_SITE_URL) : l’e-mail, qui doit porter un lien, n’a pas été envoyé.";

/**
 * L'origine des adresses ABSOLUES que le site publie sur lui-même : balise
 * canonique, aperçus de partage (Open Graph), robots.txt et sitemap.xml
 * (29/09). Ici, pas de « pas de lien plutôt qu'un lien mort » : ces fichiers
 * exigent une adresse complète. Sans configuration (banc local, CI), on
 * retombe sur le serveur local, comme le fait Next.js lui-même.
 */
export function adresseCanonique(): string {
  return adresseDuSite() ?? "http://localhost:3000";
}
