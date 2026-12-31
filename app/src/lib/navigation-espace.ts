// LA NAVIGATION DES ESPACES — les règles, sans écran.
//
// PRINCIPE (refonte v4, 19/09) : même accès qu'avant, nouvel ordre, nouveaux
// noms. Rien de ce qu'un rôle pouvait atteindre ne disparaît ; ce qui change,
// c'est ce qui est mis en avant. Les entrées principales sont celles que le
// porteur du projet a nommées (agenda et statistiques ajoutés le 24/09 : un
// clic de trop dans « Plus »), et un groupe « Plus » replié pour le reste.
//
// CE QUE CE MODULE PRÉSERVE, décision par décision :
//  · l'agent ne voit ni Comptabilité ni Documents dans son menu principal
//    (12/09) : il ne pose qu'une question, « qu'est-ce que j'ai sur CE lot ? »,
//    et la fenêtre du lot y répond. La comptabilité reste hors de son menu
//    principal : ses écritures et ses rapports de gestion sont sous « Plus »
//    (24/09) — son tableau de bord et son fil d'activité l'y envoient pour
//    « Valider » un rapport de gestion, et la validation n'existe que là.
//    Documents entre dans son « Plus » (décision du dirigeant, 10/12) : la page
//    s'ouvrait déjà à l'agent, limitée à son portefeuille, mais seulement par URL ;
//  · « Mon abonnement » et « Administration » n'apparaissent qu'au responsable ;
//  · le propriétaire direct garde son vocabulaire (« Mes lots », « Locataires &
//    garants ») et sa FAQ.
//
// Les BADGES ne disent que ce qui attend un geste, et ne sont rouges que si
// quelque chose est critique : une pastille rouge permanente n'alerte plus.

import type { ReactNode } from "react";
import { baseEspace, versRouteAgence } from "@/lib/racine-espace";

export type RoleEspace = "admin_agence" | "agent" | "proprietaire_direct";

export type EntreeNav = {
  href: string;
  libelle: string;
  icone: string;
  /** L'entrée ne s'allume que sur son chemin exact (l'accueil). */
  exact?: boolean;
  alias?: string[];
  /** Le mot qui tient sous une icône de barre basse ; le nom accessible reste `libelle`. */
  court?: string;
  /** Nombre d'éléments qui attendent un geste ; 0 = pas de pastille. */
  badge?: number;
  /** Une pastille qui arrive après le menu, avec son texte pour les lecteurs d'écran ; elle remplace `badge`. */
  pastille?: ReactNode;
  /** Ce que la pastille compte, au singulier puis au pluriel, pour le nom accessible (« élément à traiter » sinon). */
  badgeSens?: readonly [string, string];
  /** La pastille passe au rouge : au moins un élément est critique. */
  critique?: boolean;
};

export type NavigationEspace = {
  separateurEnTete?: boolean;
  /** Neuf au plus, toujours visibles. */
  principales: EntreeNav[];
  /** Le reste, sous « Plus » : accessible, pas mis en avant. */
  secondaires: EntreeNav[];
  /** Les quatre de la barre basse du téléphone, choisies par rôle. */
  barreBasse: EntreeNav[];
};

export type BadgesEspace = {
  incidents?: number;
  alertes?: number;
  alertesCritiques?: number;
  messages?: number;
  /** Chez le propriétaire : le nombre de « À faire », lu sans retarder le menu. */
  aFaire?: ReactNode;
};

export function navigationEspace({
  orgId,
  role,
  badges = {},
}: {
  orgId: string;
  role: RoleEspace;
  badges?: BadgesEspace;
}): NavigationEspace {
  // Décision D27 : le propriétaire direct navigue sous /espace/<id>, l'agence et ses agents sous /agence/<id>.
  const base = baseEspace(orgId, role === "proprietaire_direct");
  const b = {
    incidents: badges.incidents ?? 0,
    alertes: badges.alertes ?? 0,
    critiques: badges.alertesCritiques ?? 0,
    messages: badges.messages ?? 0,
  };

  // Décision du dirigeant du 15/12 (« je préfère "tableau de bord" ») : la barre basse du téléphone disait « Accueil »
  // et le menu « Tableau de bord » pour la même page (audit visuel de Codex du 15/12) ; un seul nom désormais.
  // Audit visuel du 15/12 (lot B) : le journal s'ouvre depuis le tableau de bord (« Tout le journal ») ; il l'allume.
  const tableauDeBord: EntreeNav = { href: base, libelle: "Tableau de bord", icone: "maison", exact: true, alias: [`${base}/journal`] };
  // Les fiches ouvertes depuis un lot (bail, état des lieux, diagnostic, ancienne adresse d'un lot) n'allumaient aucune
  // entrée du menu (audit visuel du 15/12, lot B) : elles appartiennent au parc, comme la fiche du lot.
  const sousLeParc = [`${base}/baux`, `${base}/lots`, `${base}/diagnostics`];
  const incidents: EntreeNav = { href: `${base}/incidents`, libelle: "Incidents", icone: "outil", badge: b.incidents };
  // « Alertes » mène à ce qui attend un geste — c'est ce que compte la
  // pastille. L'agenda a sa propre entrée, dans « Plus » : l'annoncer ici
  // promettait un écran que ce lien n'ouvre pas.
  const alertes: EntreeNav = {
    href: `${base}/alertes`,
    libelle: "Alertes",
    icone: "cloche",
    badge: b.alertes,
    critique: b.critiques > 0,
  };
  const agenda: EntreeNav = { href: `${base}/agenda`, libelle: "Agenda", icone: "agenda" };
  const messages: EntreeNav = { href: `${base}/messages`, libelle: "Messages", icone: "bulle", badge: b.messages };
  const parametres: EntreeNav = { href: `${base}/profil`, libelle: "Paramètres", icone: "roue" };
  const statistiques: EntreeNav = { href: `${base}/statistiques`, libelle: "Statistiques", icone: "stats" };
  const documents: EntreeNav = { href: `${base}/documents`, libelle: "Documents", icone: "doc" };
  const abonnement: EntreeNav = { href: `${base}/abonnement`, libelle: "Abonnement", icone: "carte" };
  // Le carnet d'artisans : la page s'ouvre à tout rôle de l'espace (l'agent la
  // lit, seul le responsable désactive) — elle n'était atteignable que par URL.
  // Le propriétaire direct l'a aussi dans « Plus » (24/09) : il n'y arrivait
  // que par le petit lien de l'en-tête d'Incidents.
  // « Trouver un artisan » (la recherche dans le réseau) s'ouvre depuis le carnet et la fiche du lot : elle allume le carnet.
  const artisans: EntreeNav = { href: `${base}/artisans`, libelle: "Carnet d’artisans", icone: "casque", alias: [`${base}/reseau`] };
  const loyers: EntreeNav = { href: `${base}/loyers`, libelle: "Loyers et charges", icone: "euro", court: "Loyers" };

  if (role === "proprietaire_direct") {
    const lots: EntreeNav = { href: `${base}/parc`, libelle: "Biens et locations", icone: "cle", court: "Biens", alias: sousLeParc };
    // « Rénovation et aides » s'ouvre depuis Finances (page réservée au propriétaire direct) : elle allume Finances.
    const finances: EntreeNav = { ...loyers, libelle: "Finances", court: "Finances", alias: [`${base}/comptabilite`, `${base}/renovation`] };
    // Les statistiques s’ouvrent depuis le tableau de bord et allument son entrée.
    const accueilProprietaire: EntreeNav = { ...tableauDeBord, alias: [...(tableauDeBord.alias ?? []), `${base}/statistiques`] };
    const aFaire: EntreeNav = { href: alertes.href, libelle: "À faire", icone: alertes.icone, ...(badges.aFaire ? { pastille: badges.aFaire } : {}) };
    return {
      separateurEnTete: true,
      // Tour du 24/09 : le livre (l'écran d'argent du bailleur, vers lequel
      // Loyers et Fiscalité renvoient) et les statistiques sortent de « Plus » ;
      // Paramètres, déjà atteignable par le menu du compte, y entre.
      principales: [
        accueilProprietaire,
        aFaire,
        lots,
        { href: `${base}/personnes`, libelle: "Personnes", icone: "gens", court: "Personnes" },
        finances,
        messages,
        documents,
      ],
      secondaires: [
        incidents,
        agenda,
        artisans,
        { href: `${base}/faq`, libelle: "Aide", icone: "quest", alias: [`${base}/regles`] },
      ],
      barreBasse: [accueilProprietaire, lots, finances, incidents],
    };
  }

  if (role === "agent") {
    const portefeuille: EntreeNav = { href: `${base}/parc`, libelle: "Mon portefeuille", icone: "parc", court: "Portefeuille", alias: sousLeParc };
    return {
      principales: [
        tableauDeBord,
        portefeuille,
        { href: `${base}/personnes`, libelle: "Personnes", icone: "gens" },
        // Loyers & charges entre au menu de l'agent (décision du porteur,
        // 24/09) : l'écran est quotidien, et il ne se trouvait que par la
        // tuile de l'accueil. La comptabilité reste hors de son menu
        // principal : ses écritures et ses rapports de gestion sont sous
        // « Plus » (24/09), voir plus bas.
        loyers,
        incidents,
        alertes,
        agenda,
        statistiques,
        messages,
        // Les paramètres d'un agent, ce sont ceux de SON compte (mot de passe,
        // second facteur) : le profil de l'agence, il ne le modifie pas. Il
        // reste lisible dans « Plus ».
        // « Mon compte » et non « Paramètres » (audit 27/09) : pour l'admin,
        // « Paramètres » ouvre le profil de l'agence — le même mot pour deux
        // écrans différents selon le rôle.
        { href: "/compte", libelle: "Mon compte", icone: "compte" },
      ],
      secondaires: [
        // Dans l'espace (20/11) : le menu ouvrait /veille, hors de la coquille. La page s'ouvre sur le public du profil.
        { href: `${base}/regles`, libelle: "Les règles à connaître", icone: "balance" },
        artisans,
        // La comptabilité reste hors de son menu principal : ses écritures et
        // ses rapports de gestion sont sous « Plus » (24/09). Son tableau de
        // bord et son fil d'activité l'envoient ici (« Valider » un rapport de
        // gestion), et la validation des rapports n'existe que sur cet écran :
        // le lien devait exister quelque part dans le menu.
        { href: `${base}/comptabilite`, libelle: "Écritures et rapports", icone: "livre" },
        // Décision du dirigeant (10/12) : « Ajoute documents à l'agent ». La
        // page lui était déjà ouverte, restreinte à son portefeuille (RLS et
        // lotsDuPortefeuille) ; elle n'était atteignable que par URL.
        documents,
        // La roue, comme le profil de l'agence chez le responsable ; « Mon compte » a la sienne (audit visuel du 15/12).
        { href: `${base}/profil`, libelle: "Profil de l’agence", icone: "roue" },
      ],
      barreBasse: [tableauDeBord, portefeuille, incidents, alertes],
    };
  }

  const parc: EntreeNav = { href: `${base}/parc`, libelle: "Parc de l’agence", icone: "parc", court: "Parc", alias: sousLeParc };

  return {
    principales: [
      tableauDeBord,
      parc,
      { href: `${base}/personnes`, libelle: "Personnes", icone: "gens" },
      loyers,
      incidents,
      // « Comptabilité & fiscalité » du brief : la fiscalité (récapitulatif 2044)
      // n'existe que pour le propriétaire direct — l'entrée pointait sur une 404
      // pour l'agence (audit du 20/09).
      { href: `${base}/comptabilite`, libelle: "Écritures et rapports", icone: "livre" },
      alertes,
      // Agenda et statistiques sortent de « Plus » (retour du porteur, 24/09) :
      // un clic de trop pour deux écrans consultés tous les jours.
      agenda,
      statistiques,
      messages,
      // Le profil de l'agence, nommé comme chez l'agent (audit 27/09).
      { ...parametres, libelle: "Profil de l’agence" },
    ],
    secondaires: [
      // Dans l'espace (20/11) : le menu ouvrait /veille, hors de la coquille. La page s'ouvre sur le public du profil.
      { href: `${base}/regles`, libelle: "Les règles à connaître", icone: "balance" },
      // « Mandats & versements » (audit 27/09) : deux entrées finissaient par
      // « rapports » (celle-ci et « Écritures & rapports ») ; l'écran suit
      // chaque mandat, son dernier rapport et l'état du versement.
      { href: `${base}/mandats`, libelle: "Mandats et versements", icone: "mallette" },
      artisans,
      documents,
      abonnement,
      { href: `${base}/administration`, libelle: "Administration", icone: "cles" },
    ],
    barreBasse: [tableauDeBord, parc, loyers, alertes],
  };
}

/**
 * Le complément accessible d'une pastille : « 1 élément à traiter », ou ce que l'entrée dit compter (audit visuel du
 * 15/12/2026, L3 : le « 1 » de Mes documents du locataire compte les pièces à transmettre, pas ses documents).
 */
export function sensDuBadge(e: Pick<EntreeNav, "badge" | "badgeSens">): string {
  const nb = e.badge ?? 0;
  const [un, plusieurs] = e.badgeSens ?? ["élément à traiter", "éléments à traiter"];
  return `${nb} ${nb > 1 ? plusieurs : un}`;
}

/**
 * L'entrée qui répond à un chemin : la plus précise l'emporte.
 *
 * Décision D27 : le chemin lu dans le navigateur peut porter l'une ou l'autre racine (/espace/<id>/… pour le
 * propriétaire direct, /agence/<id>/… pour une agence — et, selon la version du routeur, la racine réécrite par le
 * proxy). Les deux côtés sont comparés sous la racine des dossiers : l'entrée s'allume quelle que soit celle que
 * le navigateur rapporte.
 */
export function entreeActive(entrees: EntreeNav[], chemin: string): EntreeNav | null {
  const lu = versRouteAgence(chemin);
  let meilleure: EntreeNav | null = null;
  for (const e of entrees) {
    const href = versRouteAgence(e.href).split("?")[0];
    const touche = e.alias?.some(a => { const alias = versRouteAgence(a); return lu === alias || lu.startsWith(`${alias}/`); }) || (e.exact ? lu === href : lu === href || lu.startsWith(`${href}/`));
    if (touche && (!meilleure || e.href.length > meilleure.href.length)) meilleure = e;
  }
  return meilleure;
}

/**
 * Les quatre entrées de la barre basse d'un téléphone : les plus fréquentes,
 * pas les premières — choisies par rôle, alertes comprises (sa pastille est la
 * seule à dire qu'un geste attend). Le reste passe par le tiroir « Menu ».
 */
export function entreesBarreBasse(nav: NavigationEspace): EntreeNav[] {
  return nav.barreBasse;
}
