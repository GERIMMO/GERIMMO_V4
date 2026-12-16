import type { RubriqueEcran } from "@/components/titre-ecran";

// Cinq repères, sans doublon : les 17 destinations et leurs sous-pages sont conservées.
export type Onglet = { href: string; libelle: string; badge?: "artisans" | "decisions"; exact?: boolean };
// `ecran` : l'icône du titre des pages de la rubrique, reprise par son entrée de menu (audit visuel du 15/12/2026, lot B).
export type Rubrique = { cle: string; libelle: string; href: string; ecran: RubriqueEcran; onglets: Onglet[]; aussi?: string[]; badge?: "artisans" | "decisions" };

// Lot A du visuel (15/12/2026) : l'onglet de /admin/territoire s'appelait « Développement territorial », le menu et le
// titre « Développement commercial ». Un seul nom, celui du menu.
const DEVELOPPEMENT_COMMERCIAL = "Développement commercial";

export const RUBRIQUES: Rubrique[] = [
  { cle: "bureau", libelle: "Vue d’ensemble", href: "/admin/brief", ecran: "bureau", onglets: [{ href: "/admin/brief", libelle: "Vue d’ensemble", exact: true }] },
  // Mission Thira, phase 4 (07/12/2026) : inscriptions, espaces actifs, retour, pages vues, e-mails, comptes de test.
  { cle: "activite", libelle: "Activité", href: "/admin/activite", ecran: "statistiques", onglets: [{ href: "/admin/activite", libelle: "Activité" }] },
  { cle: "decisions", libelle: "Décisions à prendre", href: "/admin/brief?vue=decisions", ecran: "decisions", badge: "decisions", onglets: [{ href: "/admin/brief?vue=decisions", libelle: "Décisions à prendre", badge: "decisions" }] },
  { cle: "comptes-rendus", libelle: "Équipes et comptes rendus", href: "/admin/brief?vue=equipes", ecran: "comptes-rendus", onglets: [{ href: "/admin/brief?vue=equipes", libelle: "Comptes rendus" }], aussi: ["/admin/brief"] },
  { cle: "utilisateurs", libelle: "Utilisateurs", href: "/admin/clients", ecran: "personnes", onglets: [{ href: "/admin/clients", libelle: "Utilisateurs" }, { href: "/admin/marque-blanche", libelle: "Personnalisation des agences" }], aussi: ["/admin/organisations", "/admin/comptes"] },
  { cle: "dossiers", libelle: "Activité et dossiers", href: "/admin/autonomie?vue=dossiers", ecran: "dossiers", onglets: [{ href: "/admin/autonomie?vue=dossiers", libelle: "Activité et dossiers" }], aussi: ["/admin/autonomie"] },
  { cle: "artisans", libelle: "Réseau d’artisans", href: "/admin/artisans", ecran: "artisans", badge: "artisans", onglets: [{ href: "/admin/artisans", libelle: "Inscriptions et validations", badge: "artisans" }, { href: "/admin/couverture", libelle: "Couverture du réseau" }], aussi: ["/admin/clients/artisans"] },
  { cle: "assistance", libelle: "Assistance clients", href: "/admin/retours", ecran: "messages", onglets: [{ href: "/admin/retours", libelle: "Demandes et suivi" }] },
  { cle: "finances", libelle: "Abonnements et finances", href: "/admin", ecran: "abonnements", onglets: [{ href: "/admin", libelle: "Abonnements et finances" }] },
  { cle: "marketing", libelle: "Marketing et contenus", href: "/admin/marketing", ecran: "marketing", onglets: [{ href: "/admin/marketing", libelle: "Communication et résultats" }, { href: "/admin/publications", libelle: "Articles du site" }] },
  { cle: "commercial", libelle: DEVELOPPEMENT_COMMERCIAL, href: "/admin/territoire", ecran: "commercial", onglets: [{ href: "/admin/territoire", libelle: DEVELOPPEMENT_COMMERCIAL }, { href: "/admin/devis", libelle: "Demandes de contact" }, { href: "/admin/liste-attente", libelle: "Liste d’attente des agences" }] },
  { cle: "automatismes", libelle: "Automatismes et consignes", href: "/admin/equipes", ecran: "automatismes", onglets: [{ href: "/admin/equipes", libelle: "Tâches automatiques" }, { href: "/admin/consignes", libelle: "Consignes du dirigeant" }] },
  { cle: "relais", libelle: "Vacances et relais", href: "/admin/relais", ecran: "relais", onglets: [{ href: "/admin/relais", libelle: "Vacances et relais" }] },
  { cle: "produit", libelle: "Améliorations du produit", href: "/admin/autonomie?vue=ameliorations", ecran: "produit", onglets: [{ href: "/admin/autonomie?vue=ameliorations", libelle: "Améliorations du produit" }] },
  { cle: "sante", libelle: "Santé et connexions", href: "/admin/sante", ecran: "sante", onglets: [{ href: "/admin/sante", libelle: "Santé et connexions" }] },
  // /admin/donnees (file RGPD) n'appartenait à aucune rubrique et ne se joignait que par des liens de page (audit du 23/10, ART-5).
  { cle: "securite", libelle: "Sécurité et conformité", href: "/admin/securite", ecran: "securite", onglets: [{ href: "/admin/securite", libelle: "Accès et données" }, { href: "/admin/donnees", libelle: "Demandes sur les données" }, { href: "/admin/conservation", libelle: "Durées de conservation" }, { href: "/admin/veille", libelle: "Veille réglementaire" }] },
  { cle: "historique", libelle: "Historique et sauvegardes", href: "/admin/journaux", ecran: "historique", onglets: [{ href: "/admin/journaux", libelle: "Historique et sauvegardes" }] },
  { cle: "parametres", libelle: "Paramètres généraux", href: "/admin/parametres", ecran: "profil", onglets: [{ href: "/admin/parametres", libelle: "Paramètres généraux" }] },
];

export const GROUPES_SUPERVISION = [
  { libelle: "Aujourd’hui", cles: ["bureau", "activite", "decisions", "comptes-rendus"] },
  { libelle: "Clients et abonnements", cles: ["utilisateurs", "finances", "artisans", "dossiers"] },
  { libelle: "Assistance", cles: ["assistance"] },
  { libelle: "Croissance", cles: ["marketing", "commercial"] },
  { libelle: "Exploitation et sécurité", cles: ["sante", "automatismes", "relais", "produit", "securite", "historique", "parametres"] },
];

/**
 * Une rubrique par sa clé : le nom et l'adresse que lisent les titres et les liens de retour, ceux du menu (lot A du
 * visuel, 15/12/2026 : la fiche d'un artisan, rangée sous « Réseau d’artisans », revenait à « ← Utilisateurs »).
 */
export function rubriqueParCle(cle: string): Rubrique {
  const rubrique = RUBRIQUES.find((r) => r.cle === cle);
  if (!rubrique) throw new Error(`Rubrique de supervision inconnue : ${cle}`);
  return rubrique;
}

// Les vues ont priorité sur la page générique ; les filtres ne changent pas
// de rubrique. Le préfixe le plus précis gagne pour les fiches imbriquées.
function pertinence(onglet: Onglet, chemin: string, recherche: string): number {
  const cible = new URL(onglet.href, "https://gerimmo.invalid");
  if (!(chemin === cible.pathname || (!onglet.exact && cible.pathname !== "/admin" && chemin.startsWith(`${cible.pathname}/`)))) return -1;
  const courante = new URLSearchParams(recherche);
  for (const [cle, valeur] of cible.searchParams) if (courante.get(cle) !== valeur) return -1;
  return cible.pathname.length + cible.searchParams.size * 1000;
}
export function rubriqueActive(chemin: string, recherche = ""): Rubrique | null {
  let active: Rubrique | null = null;
  let meilleur = -1;
  for (const r of RUBRIQUES) for (const o of [...r.onglets, ...(r.aussi ?? []).map(href => ({ href, libelle: r.libelle }))]) {
    const score = pertinence(o, chemin, recherche);
    if (score > meilleur) { meilleur = score; active = r; }
  }
  return active;
}
export function ongletActif(chemin: string, recherche = ""): Onglet | null {
  return rubriqueActive(chemin, recherche)?.onglets.filter(o => pertinence(o, chemin, recherche) >= 0).sort((a, b) => pertinence(b, chemin, recherche) - pertinence(a, chemin, recherche))[0] ?? null;
}

/**
 * Les onglets d'une page de la console (audit visuel du 15/12/2026, lot B) : ils sont posés sous le titre, et seulement
 * sur les pages qui sont elles-mêmes un onglet de leur rubrique. Une fiche (organisation, compte, article, prospect…)
 * n'en affiche pas : elle a son lien de retour, et une rangée sous son titre passerait pour ses propres onglets.
 */
export function ongletsDeLaPage(chemin: string, recherche = ""): Rubrique | null {
  const rubrique = rubriqueActive(chemin, recherche);
  if (!rubrique || rubrique.onglets.length < 2) return null;
  return rubrique.onglets.some((o) => new URL(o.href, "https://gerimmo.invalid").pathname === chemin) ? rubrique : null;
}
