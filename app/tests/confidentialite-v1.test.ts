/**
 * Plan de conformité du 23/10/2026, lot 4 : confidentialité, mentions et pages publiques, avec les décisions du
 * dirigeant du 23/10 qui priment sur le plan (log.md) :
 *  - éditeur non commerçant : les factures de Gerimmo se gardent six ans (LPF, art. L. 102 B), la preuve du contrat dix ;
 *  - cautionnement et état des lieux signés dans Gerimmo : ils restent dans toutes les listes de documents signables ;
 *  - signature comprise sans supplément, essai compris, dans la limite du volume mensuel commun ;
 *  - aucun DPO désigné (référent : le dirigeant) ; violation notifiée « dans les meilleurs délais », sans 48 heures ;
 *  - certification d'OpenAI et de GitHub au cadre UE–États-Unis non vérifiée : la page ne s'en prévaut pas, et cite
 *    pour eux les seules clauses contractuelles types (relecture du 23/10, sans aveu public de non-vérification).
 *
 * Les pages sont rendues sans base (identité fictive) ou lues telles quelles.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONFIDENTIALITE_DATE, PRESTATAIRES, cleCoordonnees } from "../src/lib/editeur";

const lecture = vi.hoisted(() => ({ valeurs: {} as Record<string, string | null> }));
vi.mock("@/lib/conservation-publique", () => ({ lireDureesPubliques: async () => ({ regles: [], indisponible: false }) }));
vi.mock("@/lib/editeur-serveur", () => ({
  lireEditeur: async () => ({ editeur: lecture.valeurs, indisponible: false }),
}));
vi.mock("@/components/chrome-public", () => ({ EnTetePublic: () => null, PiedPublic: () => null }));
import Confidentialite from "../src/app/confidentialite/page";
import Mentions from "../src/app/mentions-legales/page";
import PageTarifs from "../src/app/tarifs/page";

const SRC = path.resolve(__dirname, "..", "src");
const lire = (p: string) => fs.readFileSync(path.join(SRC, p), "utf8");
/** Le texte lu par le visiteur : balises retirées, entités et blancs normalisés. */
const texte = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
/** Le code sans ses commentaires, apostrophes JSX dépliées et blancs réduits. */
const source = (p: string) =>
  lire(p).replace(/\{?\/\*[\s\S]*?\*\/\}?/g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1").replace(/&apos;/g, "'").replace(/\s+/g, " ");

beforeEach(() => {
  lecture.valeurs = {
    denomination: "Personne fictive EI", forme: "Entrepreneur individuel (EI)", siege: "1 rue Exemple, Paris",
    rcs: "RNE 000 000 000", siret: "00000000000000", directeurPublication: "Personne fictive",
    email: "contact@example.test", telephone: "01 00 00 00 00", localisationBan: "France", localisationAdeme: "France",
    ...Object.fromEntries(PRESTATAIRES.map((p) => [cleCoordonnees(p), "Coordonnées fictives"])),
  };
});

/**
 * La date de /confidentialite et l'empreinte de son texte rendu, relevées ensemble (défaut d'écran E056).
 * 26/11/2026 : relevées de nouveau ensemble après l'espace rétablie dans « 24 mois après » (E057 = E170, règle Q99).
 * 29/11/2026 : relevées de nouveau ensemble après l'ajout de l'ADEME à la liste des services (lecture d'un DPE par son
 * numéro, décision du dirigeant).
 * 01/12/2026 : relevées de nouveau ensemble après « Elles sont stockées à Paris (France). » ajouté au chapeau (audit
 * « concurrent hostile » : l'argument « vos données partent aux États-Unis » était trompeur, la réponse est en tête).
 * 06/12/2026 : relevées de nouveau ensemble après le changement de nom du service (Gerimmo devient Thira, mission du
 * dirigeant) ; date provisoire, à confirmer le jour de la mise en ligne.
 * 07/12/2026 : relevées de nouveau ensemble après « La mesure de fréquentation du site » (compteur interne et Vercel Web
 * Analytics, mission Thira, phase 4) ; même date provisoire. La ligne Vercel du tableau des prestataires est inchangée :
 * elle figure aussi dans les conditions, versionnées.
 * 29/12/2026 : relevées de nouveau ensemble après la mise à jour des informations sur la vérification des adresses.
 */
const DATE_ET_EMPREINTE_CONFIDENTIALITE = {
  date: "29 décembre 2026",
  empreinte: "c006d22e4ce6b056c67c802c9a190d9e1ef1239cc16c21ec89cd521f57a42cb3",
};

async function confidentialite() {
  return texte(renderToStaticMarkup(await Confidentialite()));
}

describe("/confidentialite (lot 4)", () => {
  it("ne cite plus gerimmo_inscription ni Yousign, et nomme les trois témoins déposés (R63)", async () => {
    const page = await confidentialite();
    expect(page).not.toContain("gerimmo_inscription");
    expect(page).not.toMatch(/yousign|youtrust/i);
    for (const temoin of ["sb-…-auth-token", "gerimmo-derniere-activite", "gerimmo_confirmation"]) expect(page).toContain(temoin);
    expect(page).toContain("jusqu'à 400 jours");
    expect(page).toContain("15 minutes");
    expect(page).toContain("Aucun témoin publicitaire ni de mesure d'audience n'est déposé.");
  });

  it("dit qu'aucun DPO n'est désigné et que le dirigeant est le référent", async () => {
    const page = await confidentialite();
    expect(page).toContain("L'Éditeur n'a pas désigné de délégué à la protection des données");
    expect(page).toContain("son dirigeant est le référent");
    expect(page).toContain("contact@example.test");
  });

  it("donne les bases légales du plan : preuve du contrat (L. 213-1), suivi commercial (deux régimes), artisans", async () => {
    const page = await confidentialite();
    expect(page).toContain("Obligation légale de conserver les contrats conclus par voie électronique d'au moins 120 € (art. L. 213-1 du code de la consommation) ; intérêt légitime dans les autres cas");
    expect(page).toContain("Suivi commercial des professionnels qui nous interrogent sur nos offres, et des particuliers qui l'ont accepté");
    expect(page).toContain("Intérêt légitime (professionnels) ; consentement (particuliers)");
    expect(page).toContain("Base légale : exécution des conditions de l'espace artisan.");
    expect(page).toContain("nous n'adressons aucun courriel commercial à un particulier sans son consentement");
    // Le commentaire « à confirmer par le juriste et le DPO » de la liste d'attente des agences est retiré (plan, lot 4).
    expect(lire("app/confidentialite/page.tsx")).not.toContain("à confirmer par le juriste et le DPO");
  });

  // Lot T4 du 24/11/2026 (écart R31-A1). Ce test affirmait « six ans au moins, jamais dix » : c'était la règle du 23/10
  // (éditeur non commerçant, ancien délai de l'article L. 102 B du livre des procédures fiscales). Le recueil fourni par
  // le dirigeant contient l'article 36 de la loi n° 2026-534 du 25 juin 2026, qui porte ce délai à dix ans pour les
  // pièces dont la conservation expire après le 1er janvier 2027 — toutes les factures de Gerimmo. Le test dit dix ans.
  it("factures de Thira dix ans au moins (L. 102 B), plus jamais six ; preuve du contrat dix ans après le dernier abonnement payé", async () => {
    const page = await confidentialite();
    expect(page).toContain("Au moins 10 ans (obligation fiscale : livre des procédures fiscales, art. L. 102 B), chez notre prestataire de paiement, selon sa propre politique de conservation");
    // La copie jointe à l'archive d'un compte fermé est retirée dix ans après la fin de l'exercice de la facture, à
    // défaut après la fin du dernier abonnement payé (echeance_facture_archivee, migration 20261125103000).
    expect(page).toContain("la copie jointe à la preuve du contrat d’un compte fermé est supprimée dix ans après la fin de l’exercice de la facture");
    expect(page).toContain("Émission ; pour la copie jointe à la preuve du contrat, fin de l’exercice de la facture (à défaut, fin du dernier abonnement payé)");
    expect(page).toContain("avec la copie de vos factures, dix ans après la fin de leur exercice");
    expect(page).toContain("où votre fiche de client est supprimée au terme de la conservation de vos factures");
    expect(page).toContain("les factures d'abonnement, au moins dix ans, chez notre prestataire de paiement");
    expect(page).toContain("Les factures d'abonnement émises par Thira sont conservées au moins dix ans");
    expect(page).not.toMatch(/factures[^.;]{0,80}(?:six ans|6 ans)/i);
    expect(page).not.toContain("10 ans (obligation légale)");
    expect(page).not.toContain("conservation comptable obligatoire des factures est de dix ans");
    expect(page).toContain("dix ans après la fin de votre dernier abonnement payé");
    expect(page).toContain("supprimée avec le compte si aucun abonnement payant n’a été souscrit");
  });

  it("décrit la fermeture du compte et la suppression après vingt-quatre mois sans connexion ni abonnement", async () => {
    const page = await confidentialite();
    expect(page).toContain("Fermeture de votre compte.");
    expect(page).toContain("quatorze jours après votre confirmation, avec le remboursement de la part non utilisée");
    expect(page).toContain("en cas de restauration, la fermeture est appliquée de nouveau");
    // Relecture du 23/10 : les dossiers ne partent que si le compte est le seul membre (lot 1E) ; tout ce qui survit à
    // la fermeture dans le tableau est dans la liste « Nous conservons seulement ».
    expect(page).toContain("si vous êtes le seul membre de votre espace, nous effaçons aussi ses dossiers");
    expect(page).toContain("sinon, seule votre adhésion à cet espace est retirée");
    for (const reste of [
      "la preuve d'une éventuelle rétractation, dix ans",
      "la liste des effacements à rejouer après la restauration d'une sauvegarde, quatre mois",
      "l'empreinte de votre adresse, trois ans",
    ]) expect(page).toContain(reste);
    // L'article 9 n'est cité qu'une fois dans « Votre compte ».
    const votreCompte = page.slice(page.indexOf("Votre compte. Comme le prévoit"), page.indexOf("Fermeture de votre compte."));
    expect(votreCompte.match(/article 9/g)).toHaveLength(1);
    expect(page).toContain("rien n'est supprimé du seul fait de l'arrêt");
    expect(page).toContain("après vingt-quatre mois sans connexion ni abonnement, le compte est fermé après deux avertissements");
    expect(page).not.toContain("rien n'est supprimé automatiquement");
    // Article 9 de la V1 : la plus tardive des deux dates.
    expect(page).toContain("suppression vingt-quatre mois après la plus tardive de ces deux dates");
    expect(page).toContain("La plus tardive des deux : dernière connexion d’un utilisateur du compte, fin du dernier abonnement payé");
  });

  it("préavis : seulement ceux que le code prévoit (J-30 par bail, J-15 par personne sans bail, article 9 de la V1)", async () => {
    const page = await confidentialite();
    expect(page).toContain("trente jours avant la suppression des pièces rattachées à un bail, et quinze jours avant celle des pièces d'une personne rattachée à aucun bail");
    const autres = page.slice(page.indexOf("Autres documents non rattachés à un bail"), page.indexOf("Quittances"));
    expect(autres).not.toMatch(/prévenu/);
  });

  it("listes d'attente : aucune purge « à l'ouverture » promise ; la liste des propriétaires a sa base et sa description", async () => {
    const page = await confidentialite();
    expect(page).not.toContain("Jusqu’à ce que nous vous ayons prévenu de l’ouverture");
    expect(page).toContain("Au plus trois ans, puis suppression ; dans le mois de votre demande de retrait ; trois mois après la souscription si votre agence devient cliente");
    expect(page).toContain("Liste d'attente des propriétaires : vous prévenir de l'ouverture du service, à votre demande");
    expect(page).toContain("La liste d'attente des propriétaires.");
  });

  it("suivi commercial : la recommandation est un canal de la demande, pas une demande", async () => {
    const page = await confidentialite();
    expect(page).toContain("que vous nous interrogez sur nos offres, par le formulaire de contact, lors d'un échange direct ou après la recommandation d'un tiers");
    expect(page).not.toContain("échange direct ou recommandation)");
  });

  it("transferts hors UE : ne se prévaut d'aucune certification d'OpenAI ni de GitHub", async () => {
    const page = await confidentialite();
    expect(page).toContain("clauses contractuelles types de la Commission européenne");
    expect(page).toContain("Pour OpenAI et GitHub, le transfert repose sur les clauses contractuelles types de la Commission européenne, intégrées à leurs accords de traitement des données.");
    expect(page).not.toMatch(/OpenAI[^.]{0,60}certifi|n'avons pas vérifié/);
    expect(page).not.toContain("Data Privacy Framework UE–États-Unis, selon le prestataire");
  });

  // Défauts d'écran E057 = E170 : la durée des demandes de contact, insérée par une expression JSX en fin de ligne,
  // se collait au mot suivant (« 24 moisaprès leur dernier traitement »).
  it("formulaire de contact : la durée de conservation est séparée du mot qui la suit (E057 = E170)", async () => {
    const page = await confidentialite();
    expect(page).toContain("Les demandes sont conservées 24 mois après leur dernier traitement, ou après leur dépôt");
    expect(page).not.toMatch(/mois(?:après|aprés)/);
  });

  it("violation de données : « dans les meilleurs délais », sans engagement de 48 heures", async () => {
    const page = await confidentialite();
    expect(page).toContain("dans les meilleurs délais");
    expect(page).not.toMatch(/quarante-huit heures|48 heures|48 h\b/);
  });

  it("la signature : Zoho Sign garde le cautionnement et l'état des lieux ; la caution saisit elle-même son mobile", async () => {
    const page = await confidentialite();
    expect(page).toContain("actes de cautionnement et états des lieux");
    expect(page).toContain("ce numéro est celui que la caution a saisi elle-même");
    expect(page).toContain("certificat de réalisation, commun à tous les signataires");
    // Rôle de Zoho Sign : la conservation des documents signés (la fermeture du compte en demande la suppression).
    expect(page).toContain("conservation des documents signés et de leur certificat jusqu'à leur suppression");
    expect(page).toContain("Base Adresse Nationale (Géoplateforme IGN, data.geopf.fr)");
    expect(page).toContain("votre navigateur envoie le texte saisi au service de géocodage de l'IGN, qui reçoit aussi l'adresse IP de votre connexion");
    expect(page).toContain("Quand vous créez un bien ou modifiez son adresse, Thira transmet la voie, le code postal et la ville à ce même service pour vérifier leur correspondance");
    expect(page).toContain("Pour vérifier une adresse nouvelle ou modifiée, Thira transmet la voie, le code postal et la ville");
    // L'ADEME : service public interrogé par le serveur pour lire un DPE par son numéro (décision du dirigeant du 29/11/2026).
    expect(page).toContain("ADEME (data.ademe.fr)");
    expect(page).toContain("Service public interrogé par Thira, à votre demande, pour retrouver un diagnostic de performance énergétique à partir de son numéro ; il reçoit ce seul numéro, jamais votre identité ni l'adresse de votre connexion");
  });

  it("l'offre est réservée aux propriétaires : plus d'agence cliente ni de gestionnaire dans les rôles", async () => {
    const page = await confidentialite();
    expect(page).not.toMatch(/votre agence ou (?:à )?votre propriétaire/);
    expect(page).not.toContain("gestionnaire");
    expect(page).toContain("propriétaires bailleurs qui gèrent eux-mêmes leurs biens");
  });

  // Défaut d'écran E056 (passe 1) : ce test figeait « Dernière mise à jour : CONDITIONS_DATE », date de la version des
  // conditions. Modifiée le 22/11 sans nouvelle version, la page affichait encore le 15 novembre ; à l'inverse, une
  // version des conditions qui ne la touche pas l'aurait datée à tort. Elle porte désormais sa propre date.
  it("porte sa propre date de mise à jour, qui ne suit pas la version des conditions", async () => {
    vi.resetModules();
    vi.doMock("@/lib/editeur", async (original) => ({ ...(await original<typeof import("../src/lib/editeur")>()), CONDITIONS_DATE: "1er janvier 2099" }));
    try {
      const { default: Page } = await import("../src/app/confidentialite/page");
      const { CONFIDENTIALITE_DATE } = await import("../src/lib/editeur");
      const page = texte(renderToStaticMarkup(await Page()));
      expect(page).toContain(`Dernière mise à jour : ${CONFIDENTIALITE_DATE}.`);
      expect(page).not.toContain("1er janvier 2099");
    } finally {
      vi.doUnmock("@/lib/editeur");
      vi.resetModules();
    }
  });

  // E056 : la date ne reste vraie que si elle change avec la page. L'empreinte du texte rendu (identité fictive
  // ci-dessus, durées de conservation par défaut) est relevée avec la date : un texte modifié échoue ici, tant que la date
  // et l'empreinte n'ont pas été relevées de nouveau ensemble.
  it("une modification de son texte demande une nouvelle date (empreinte relevée avec la date)", async () => {
    const empreinte = createHash("sha256").update(await confidentialite()).digest("hex");
    expect(
      { date: CONFIDENTIALITE_DATE, empreinte },
      `Le texte de /confidentialite a changé (empreinte ${empreinte}) : mettez CONFIDENTIALITE_DATE (lib/editeur.ts) à la date du jour, puis relevez ici la date et l'empreinte.`,
    ).toEqual(DATE_ET_EMPREINTE_CONFIDENTIALITE);
  });
});

// Lot D7 (décision du dirigeant du 24/11/2026, Q7) : ce test figeait « Adhésion à venir : aucun organisme n'est désigné
// à ce jour. ». Le texte change : il ne suppose plus une adhésion, il dit qu'aucun médiateur n'est désigné, que ses
// coordonnées seront publiées à sa désignation, et où adresser une réclamation en attendant.
describe("mentions légales (lot D7 : le médiateur non désigné)", () => {
  it("le médiateur manquant s'y dit « aucun organisme n'est désigné », sans fermer la vente ni promettre un recours", async () => {
    const page = texte(renderToStaticMarkup(await Mentions()));
    expect(page).toContain("Médiateur de la consommation : aucun organisme n’est désigné à ce jour. Ses coordonnées seront publiées sur cette page dès sa désignation.");
    expect(page).not.toContain("Adhésion à venir");
    expect(page).not.toContain("peut recourir gratuitement à un médiateur compétent");
    expect(page).not.toMatch(/vente (?:est )?fermée|fermée faute de médiateur/i);
  });
});

describe("pages publiques (lot 4)", () => {
  it("l'accueil réserve l'offre à vos propres biens (V1, articles 1 et 2)", () => {
    const t = source("app/page.tsx");
    expect(t).not.toMatch(/bien d'un proche|gérer pour quelqu'un d'autre/);
    // Audit Codex du 02/12/2026 (SP-09) : la réponse dit aussi le modèle d'espace unique (« …, dans un même espace où chaque
    // bien dit qui le détient ») ; l'offre reste réservée à vos propres biens.
    expect(t).toContain("Oui, pour vos propres biens : en nom propre, en SCI ou en indivision, dans un même espace où chaque bien dit qui le détient.");
  });

  it("l'accueil et /tarifs disent la suppression après vingt-quatre mois et le renvoi à la confidentialité", () => {
    const attendu = "Le compte est supprimé après vingt-quatre mois sans connexion ni abonnement, après deux avertissements par courriel ; certaines pièces suivent leur propre durée (page";
    for (const fichier of ["app/page.tsx", "app/tarifs/page.tsx"]) {
      const t = source(fichier);
      expect(t, fichier).toContain(attendu);
      expect(t, fichier).toContain("Vous pouvez aussi demander la suppression après export. Aucun frais de sortie.");
      expect(t, fichier).not.toMatch(/rien n'est supprimé automatiquement/i);
    }
  });

  it("/tarifs : l'impayé (article 15) et la signature comprise, cautionnement et état des lieux gardés", async () => {
    // Pendant le lancement gratuit (décision du dirigeant du 07/12/2026), /tarifs ne montre pas l'abonnement : on lit la
    // page des prix telle qu'elle revient à la fin du lancement. La page du lancement : tests/site-lancement-gratuit.test.ts.
    vi.resetModules();
    vi.doMock("@/lib/lancement", async (original) => ({ ...(await original<typeof import("../src/lib/lancement")>()), LANCEMENT_GRATUIT: false }));
    try {
      const { default: PageTarifsApresLancement } = await import("../src/app/tarifs/page");
      const html = texte(renderToStaticMarkup(createElement(PageTarifsApresLancement)));
      expect(html).toContain("Si un prélèvement échoue, vous êtes prévenu le jour même.");
      expect(html).toContain("la saisie reste ouverte quinze jours, puis le compte passe en lecture seule jusqu’au paiement");
      expect(html).toContain("Rien n’est supprimé du fait de l’impayé (article 15 des conditions générales).");
      for (const doc of ["du bail et de ses avenants", "acceptation des devis", "acte de cautionnement", "état des lieux"]) expect(html).toContain(doc);
      expect(html).toContain("comprise dans l’abonnement et dans l’essai, sans supplément pour vous ni pour les signataires");
    } finally {
      vi.doUnmock("@/lib/lancement");
      vi.resetModules();
    }
    // Pendant le lancement : la même règle de conservation que l'accueil, sans prix ni prélèvement.
    const pendant = texte(renderToStaticMarkup(createElement(PageTarifs)));
    expect(pendant).toContain("Le compte est supprimé après vingt-quatre mois sans connexion ni abonnement");
    expect(pendant).not.toContain("prélèvement");
  });

  it("« Mon abonnement » : lecture seule après la résiliation, signature dans ce qui est compris (abonnement-2026.tsx)", () => {
    const t = source("app/agence/[orgId]/abonnement/abonnement-2026.tsx");
    expect(t).toContain("Ensuite, votre compte passe en lecture seule : vos données restent consultables et exportables ; rien n'est supprimé du seul fait de la résiliation (article 9 des conditions générales).");
    expect(t).not.toContain("rien n'est supprimé automatiquement");
    expect(t).toContain("<strong>La signature électronique</strong>");
    expect(t).toContain("actes de cautionnement et états des lieux");
    // Mêmes réserves que /tarifs et l'article 4.7 : essai compris, suspension possible, dans les deux affichages.
    expect(t.match(/essai compris/g)?.length).toBe(2);
    expect(t.match(/elle peut être momentanément suspendue/g)?.length).toBe(2);
    // « Services facturés à part ou non inclus » ne parle plus de la signature.
    const precisions = t.slice(t.indexOf("Services facturés à part ou non inclus"), t.indexOf("</details>"));
    expect(precisions).not.toMatch(/Zoho Sign|signature des documents/);
  });

  it("liste d'attente des agences : opposition, trois ans après l'inscription, retrait dans le mois (R44)", () => {
    const t = source("app/agences/formulaire-liste-attente-agences.tsx").replace(/’/g, "'");
    expect(t).toContain("Vos coordonnées servent uniquement à vous prévenir de l'ouverture de l'offre aux agences et à donner suite à vos réponses.");
    expect(t).toContain("Vous pouvez vous y opposer à tout moment, en répondant à l'un de nos messages ou en nous écrivant ; elles sont supprimées au terme du délai indiqué dans notre politique, compté depuis votre inscription, ou dans le mois de votre demande de retrait");
  });
});
