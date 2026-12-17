import { MARQUE } from "../../../../lib/marque";
import { LANCEMENT_GRATUIT, TEXTE_LANCEMENT } from "../../../../lib/lancement";
export type QuestionAide = { question: string; reponse: string; theme: string; lien: string | null };

/** « Combien ça coûte ? » une fois le lancement fini (l'abonnement et l'essai de deux mois). */
export const REPONSE_COUT_ABONNEMENT =
  "Le tarif dépend du nombre de biens en gestion et de votre choix entre paiement mensuel et annuel. Les fonctionnalités restent les mêmes dans toutes les formules. L’essai gratuit est sans carte — 2 mois pour toute inscription. Votre page Abonnement présente les prix, les jours d’essai restants et le montant exact avant paiement. Un bien retiré n’est plus comptabilisé ; une formule inférieure s’applique à la prochaine échéance lorsque votre nombre de biens le permet.";

/** Rubriques de l'aide, dans l'ordre du filtre ; « Tout » les réunit. */
export const THEMES_AIDE = ["Tout", "Prise en main", "Locataires", "Biens", "Incidents", "Finances", "Abonnement"] as const;

/** Le lien de chaque réponse, nommé comme l'écran qu'il ouvre (« Ouvrir … »). */
export const LIBELLES_LIEN_AIDE: Record<string, string> = {
  loyers: "mes finances",
  messages: "mes messages",
  abonnement: "mon abonnement",
  incidents: "mes incidents",
  parc: "mes biens",
  personnes: "mes locataires",
};

// Audit de la PR #264, FL-12 : les réponses ajoutées le 27/10 ne reprennent que ce que l'application dit déjà sur ses
// écrans (déclaration et décision d'un incident, colocation par chambre, bail en préparation, invitation du
// locataire) et les règles du wiki (concepts/Incident : RM-7.2.1, 7.2.4, 7.2.5, 7.2.7 ; concepts/Bail : contrats
// individuels de colocation, 9 m² et 20 m³ — Service Public F34661, loi du 6 juillet 1989, art. 8-1).
// E026 (relevé du 26/11) : cette aide n'est servie qu'au propriétaire direct (faq/page.tsx). Son locataire lit
// « Mon bailleur » dans son menu (lib/identite-contact-locataire.ts) ; « Mon gestionnaire » est le titre d'un espace d'agence.
export const QUESTIONS: QuestionAide[] = [
  {
    "question": `Que fait ${MARQUE.nom} tout seul, et que me reste-t-il ?`,
    "reponse": "Les quittances s’émettent à l’encaissement, les écritures de loyer s’inscrivent seules au livre, les échéances (assurance du locataire, diagnostics, révision IRL) déclenchent des alertes. Vous ne gardez que les décisions : encaisser, valider, signer.",
    "theme": "Prise en main",
    "lien": "loyers"
  },
  {
    "question": "Comment mes locataires me joignent-ils ?",
    "reponse": "Chaque locataire a son espace, dès qu’il a accepté votre invitation : il vous écrit depuis « Mon bailleur » (vous répondez depuis « Messages »), signale un incident photo à l’appui, dépose ses pièces quand vous les réclamez, et peut vous annoncer son départ (cette annonce ne remplace pas son congé) — vous êtes alerté à chaque fois.",
    "theme": "Locataires",
    "lien": "messages"
  },
  {
    "question": "Pourquoi ne puis-je pas écrire à un locataire ?",
    "reponse": "Il n’a pas encore d’espace locataire. Sur sa fiche, la carte « Messages » vous mène à « Accès locataire » : l’invitation part par e-mail, valable 30 jours. Dès qu’il l’accepte, vous échangez avec lui depuis sa fiche ou depuis « Messages ».",
    "theme": "Locataires",
    "lien": "personnes"
  },
  {
    "question": "Un locataire me signale un problème : qui paie ?",
    "reponse": "C’est vous qui décidez, en écrivant pourquoi : à votre charge, à la charge du locataire (réparation locative) ou dégradation de sa part. Le repère affiché sous la catégorie est indicatif : la catégorie ne suffit pas à déterminer qui paie. Le locataire voit votre décision avant toute sollicitation d’un artisan ; s’il la conteste, vous en êtes alerté, sans que la réparation soit suspendue. Vous pouvez aussi déclarer l’incident vous-même, après son appel.",
    "theme": "Incidents",
    "lien": "incidents"
  },
  {
    "question": "Je loue chambre par chambre : comment faire ?",
    "reponse": "Le logement reste un seul lot. Sur sa fiche, « Configurer une colocation » : indiquez le loyer maximal applicable au logement entier, hors charges, après vérification de l’encadrement local, puis préparez une chambre par contrat (au moins 9 m² et 20 m³ privatifs). Chaque chambre reçoit son propre bail : son locataire, son loyer, son dépôt, son état des lieux et son congé. La somme des loyers ne peut pas dépasser ce montant. Pour un incident, dès que plusieurs chambres sont louées, indiquez la chambre concernée : seul son locataire le suit.",
    "theme": "Biens",
    "lien": "parc"
  },
  {
    "question": "Où reprendre un bail commencé ?",
    "reponse": "Un bail commencé et pas encore signé reste « en préparation » : ouvrez la fiche du lot dans « Biens et locations », puis « Reprendre le bail ».",
    "theme": "Biens",
    "lien": "parc"
  },
  // Audit Codex du 02/12/2026 (SP-09) : la réponse d'avant (« Jamais : chaque espace (votre SCI, votre nom propre) a ses
  // lots, son livre et sa fiscalité ») décrivait des espaces séparés. Un espace réunit plusieurs titulaires : section
  // « Détention & quotes-parts » du lot, filtre « Patrimoine » et « Détail par propriétaire et SCI » de Finances
  // (components/page-finances.tsx), déclaration par propriétaire (components/recapitulatif-fiscal.tsx). Le sélecteur
  // d'espace n'est cité que pour qui en a plusieurs. Même modèle que l'accueil public et la page Tarifs.
  {
    "question": "Ma SCI et mon nom propre sont-ils mélangés ?",
    "reponse": "Non, si chaque lot dit qui le détient. Vos biens en nom propre et ceux de votre SCI peuvent être gérés dans ce même espace, sans deuxième abonnement : sur la fiche de chaque lot, « Détention et quotes-parts » indique son propriétaire. Dans Finances, le choix « Patrimoine » isole vos biens ou ceux de la SCI, et le détail par propriétaire et SCI range chaque opération selon la détention du lot à sa date ; une opération partagée ou sans rattachement certain reste à vérifier. La déclaration se prépare par propriétaire : fiche 2044 pour vous, 2072 pour une SCI à l’impôt sur le revenu. Si vous avez ouvert plusieurs espaces, vous passez de l’un à l’autre par le sélecteur d’espace (en haut de la barre de gauche sur ordinateur, dans « Menu » sur téléphone).",
    "theme": "Prise en main",
    "lien": "parc"
  },
  {
    "question": "Le meublé est-il dans le récapitulatif fiscal ?",
    "reponse": "Non : les revenus d’une location meublée relèvent des BIC, pas des revenus fonciers. Le récapitulatif 2044 les écarte et vous en donne le total à part ; la gestion (bail, quittances, incidents, livre) reste complète.",
    "theme": "Finances",
    "lien": "loyers"
  },
  {
    "question": "Un lot en indivision, comment je déclare ?",
    "reponse": "Le récapitulatif ajoute une colonne « votre quote-part » : chaque rubrique est ventilée à votre pourcentage de détention — c’est cette colonne qui se recopie sur votre 2044, chaque indivisaire déclarant la sienne.",
    "theme": "Finances",
    "lien": "loyers"
  },
  {
    "question": "Combien ça coûte ?",
    // Décision du dirigeant du 07/12/2026 : pendant le lancement, son texte mot pour mot (lib/lancement.ts).
    "reponse": LANCEMENT_GRATUIT ? TEXTE_LANCEMENT : REPONSE_COUT_ABONNEMENT,
    "theme": "Abonnement",
    "lien": "abonnement"
  },
  {
    "question": `${MARQUE.nom} lit-il mes comptes bancaires ?`,
    "reponse": "Non, jamais : la comptabilité est déclarative. Vous enregistrez l’encaissement en un clic, l’écriture s’inscrit — et une écriture validée ne se modifie plus, elle se corrige par une écriture rectificative, visible.",
    "theme": "Finances",
    "lien": "loyers"
  }
];
