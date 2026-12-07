/**
 * Mission Thira, phase 4 (06/12/2026) : le bloc « Activité » de la console et la mesure d'audience.
 * Sans dépendance serveur : lu par la console, la route du compteur de pages vues et le composant de mesure d'audience.
 */
import { LIBELLES_ROLES } from "./libelles";

/**
 * Limites de l'offre GRATUITE du service d'envoi des e-mails (Resend), relevées sur resend.com/pricing et dans sa
 * documentation (« account quotas and limits ») le 07/12/2026 : 3 000 e-mails par mois, 100 par jour (jour en temps
 * universel). Au-delà, l'envoi est refusé (erreur 429) et le service ne le garde pas. À relire si l'offre change.
 */
export const LIMITE_GRATUITE_COURRIELS = { mois: 3000, jour: 100, relevee_le: "07/12/2026" } as const;

/** Les pages publiques comptées (sans identifiant) : adresse → nom court enregistré par `noter_visite`. */
const PAGES_EXACTES: Record<string, string> = {
  "/": "accueil",
  "/tarifs": "tarifs",
  "/agences": "agences",
  "/inscription": "inscription",
  "/artisan/inscription": "inscription-artisan",
  "/connexion": "connexion",
  "/confidentialite": "confidentialite",
  "/conditions": "conditions",
  "/mentions-legales": "mentions-legales",
};
/** Les rubriques publiques dont les sous-pages comptent pour la rubrique (un article du journal compte « journal »). */
const RUBRIQUES_PUBLIQUES: Record<string, string> = { "/journal": "journal", "/outils": "outils" };

export const LIBELLES_PAGES: Record<string, string> = {
  accueil: "Accueil",
  tarifs: "Tarifs",
  agences: "Agences",
  inscription: "Inscription",
  "inscription-artisan": "Inscription artisan",
  connexion: "Connexion",
  confidentialite: "Confidentialité",
  conditions: "Conditions",
  "mentions-legales": "Mentions légales",
  journal: "Journal",
  outils: "Outils",
};

/** Le nom court d'une page publique comptée, ou null (page d'un espace, adresse inconnue, texte libre). */
export function pageVisitee(chemin: unknown): string | null {
  if (typeof chemin !== "string" || chemin.length > 200 || !chemin.startsWith("/")) return null;
  const nettoye = chemin.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (Object.hasOwn(PAGES_EXACTES, nettoye)) return PAGES_EXACTES[nettoye];
  for (const [prefixe, page] of Object.entries(RUBRIQUES_PUBLIQUES)) {
    if (nettoye === prefixe || nettoye.startsWith(`${prefixe}/`)) return page;
  }
  return null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Un nom d'article ou de rubrique : des mots en minuscules séparés par des tirets (« loyer-impaye-que-faire »). */
const NOM_LISIBLE = /^[a-z]+(?:-[a-z0-9]+)+$/;
/**
 * L'adresse envoyée à la mesure d'audience de Vercel, sans rien qui désigne une personne ou un dossier : ni paramètres
 * (jetons d'invitation, adresses), ni identifiants dans le chemin (remplacés par « :id ») : identifiants de dossier,
 * nombres, et tout segment long qui n'est pas un nom lisible, comme le jeton de signature d'une caution
 * (/signature/caution/<43 caractères base64url, tirets compris>). Les noms d'articles du journal restent lisibles.
 */
export function adresseSansIdentifiant(adresse: string): string {
  try {
    const u = new URL(adresse);
    return `${u.origin}${cheminSansIdentifiant(u.pathname)}`;
  } catch {
    return "";
  }
}

/**
 * Vercel Web Analytics ne se charge que sur Vercel ET une fois activé dans le tableau de bord du projet : cette
 * activation est un point d'arrêt de la mission, décidé par le directeur. Sans elle, /_vercel/insights/script.js
 * n'existe pas ; le navigateur reçoit une page 404 ou la page de connexion à la place du script, et chaque écran
 * relève une erreur de console (recette de production du 07/12/2026 : 29 échecs, tous pour cette seule raison).
 * `GERIMMO_MESURE_VERCEL=1` se pose dans Vercel le jour de l'activation, pas avant ; il prend effet au déploiement
 * suivant. Le compteur interne (/api/visite) n'en dépend pas.
 */
export function mesureVercelActive(env: Readonly<Record<string, string | undefined>>): boolean {
  return env.VERCEL === "1" && env.GERIMMO_MESURE_VERCEL === "1";
}

/** Le chemin seul, mêmes règles : sans paramètres et identifiants remplacés par « :id ». */
export function cheminSansIdentifiant(chemin: string): string {
  return chemin.split(/[?#]/)[0].split("/").map((s) =>
    UUID.test(s) || /^\d+$/.test(s) || (s.length >= 16 && !NOM_LISIBLE.test(s)) ? ":id" : s).join("/");
}

export type CompteActivite = {
  id: string;
  email: string;
  role: string | null;
  espaces: string | null;
  creeLe: string | null;
  derniereConnexion: string | null;
  derniereAction: string | null;
  derniereActionLe: string | null;
  test: boolean;
};
export type Activite = {
  genereLe: string;
  inscriptions: { total: number; trenteJours: number; proprietaires: number; agences: number };
  actifsMois: number;
  retour: { eligibles: number; revenus: number };
  pages: { aujourdhui: number; septJours: number; trenteJours: number; depuis: string | null; detail: { page: string; vues: number }[] };
  courriels: { mois: number; aujourdhui: number };
  comptes: CompteActivite[];
  comptesTest: { id: string; email: string; modifieLe: string | null }[];
};

const entier = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : typeof v === "string" && /^\d{1,15}$/.test(v) ? Number(v) : null);
const texte = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const objet = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Lit la réponse de `lire_activite()`. Une forme inattendue rend null : la console dit « indisponible », jamais zéro. */
export function lireActivite(brut: unknown): Activite | null {
  const r = objet(brut);
  const ins = objet(r?.inscriptions), ret = objet(r?.retour), pages = objet(r?.pages), courriels = objet(r?.courriels);
  if (!r || !ins || !ret || !pages || !courriels || !Array.isArray(r.comptes) || !Array.isArray(r.comptes_test) || !Array.isArray(pages.detail)) return null;
  const nombres = [ins.total, ins.trente_jours, ins.proprietaires, ins.agences, r.actifs_mois, ret.eligibles, ret.revenus,
    pages.aujourdhui, pages.sept_jours, pages.trente_jours, courriels.mois, courriels.aujourdhui].map(entier);
  if (nombres.some((n) => n === null)) return null;
  const [total, trenteJours, proprietaires, agences, actifsMois, eligibles, revenus, pAujourdhui, pSept, pTrente, cMois, cJour] = nombres as number[];
  const comptes: CompteActivite[] = [];
  for (const brutCompte of r.comptes) {
    const c = objet(brutCompte);
    const id = texte(c?.id), email = texte(c?.email);
    if (!c || !id || !email) return null;
    comptes.push({ id, email, role: texte(c.role), espaces: texte(c.espaces), creeLe: texte(c.cree_le), derniereConnexion: texte(c.derniere_connexion),
      derniereAction: texte(c.derniere_action), derniereActionLe: texte(c.derniere_action_le), test: c.test === true });
  }
  const comptesTest: Activite["comptesTest"] = [];
  for (const brutTest of r.comptes_test) {
    const c = objet(brutTest);
    const id = texte(c?.id), email = texte(c?.email);
    if (!c || !id || !email) return null;
    comptesTest.push({ id, email, modifieLe: texte(c.modifie_le) });
  }
  const detail: Activite["pages"]["detail"] = [];
  for (const brutPage of pages.detail) {
    const p = objet(brutPage);
    const page = texte(p?.page), vues = entier(p?.vues);
    if (!page || vues === null) return null;
    detail.push({ page, vues });
  }
  return {
    genereLe: texte(r.genere_le) ?? "",
    inscriptions: { total, trenteJours, proprietaires, agences },
    actifsMois,
    retour: { eligibles, revenus },
    pages: { aujourdhui: pAujourdhui, septJours: pSept, trenteJours: pTrente, depuis: texte(pages.depuis), detail },
    courriels: { mois: cMois, aujourdhui: cJour },
    comptes,
    comptesTest,
  };
}

/**
 * Le taux de retour en pourcentage entier : parmi les espaces actifs le mois précédent, la part encore active ce mois-ci
 * (définition de la mission Thira). `null` quand aucun espace n'était actif le mois précédent.
 */
export function tauxDeRetour(r: Activite["retour"]): number | null {
  return r.eligibles > 0 ? Math.round((100 * r.revenus) / r.eligibles) : null;
}

export function libelleRoleActivite(role: string | null): string {
  return role ? LIBELLES_ROLES[role] ?? "Autre" : "Sans espace";
}
