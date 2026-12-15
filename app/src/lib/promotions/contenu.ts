import { LANCEMENT_GRATUIT } from "@/lib/lancement";
import { ORIGINE_DEFINITIVE_SITE } from "@/lib/site";

type Theme = {
  id: string;
  titre: string;
  accroche: string;
  texte: string;
  question: string;
  details: readonly [string, string, string];
  gratuit?: true;
  signature?: true;
  nouveauDepuis?: string;
};

// Chaque entrée décrit un écran ou un parcours réellement disponible.
// Les thèmes conditionnels sont relus avant diffusion.
export const THEMES: readonly Theme[] = [
  { id: "thira", titre: "Vos locations au même endroit", accroche: "🏠 Où est passée la dernière quittance ?", texte: "Quand le bail est dans un dossier et le dernier échange dans un autre, chercher une information prend vite du temps. Thira rassemble les logements, les locataires et les documents associés. Vous pouvez commencer par renseigner un seul logement et retrouver son dossier au prochain échange.", question: "Chez vous, quel document est le plus difficile à retrouver ?", details: ["Logement", "Locataire", "Documents"] },
  { id: "lancement", titre: "Gratuit pendant le lancement", accroche: "🌿 Testez votre organisation avec un seul logement.", texte: "Thira est gratuit pendant son lancement pour la gestion locative des propriétaires particuliers et des SCI. Vous pouvez ouvrir un espace sans carte bancaire, retrouver vos baux et suivre vos loyers. Ajoutez votre premier logement et voyez si cette façon de ranger vos informations vous convient.", question: "Quelle action voudriez-vous essayer en premier ?", details: ["Gestion locative", "Sans carte bancaire", "Pendant le lancement"], gratuit: true },
  { id: "parc", titre: "Un dossier par logement", accroche: "🔑 Deux logements, deux histoires.", texte: "Un diagnostic à renouveler, un changement de locataire, un bail à retrouver : chaque bien a sa propre chronologie. Thira permet de renseigner les logements et les personnes, puis de retrouver les informations au niveau du bon dossier. Commencez par le bien dont vous vous occupez cette semaine.", question: "Vous classez vos dossiers par adresse ou par locataire ?", details: ["Caractéristiques", "Occupants", "Historique"] },
  { id: "bail", titre: "Préparez votre bail", accroche: "📝 Un bail commence par les bonnes informations.", texte: "Dans Thira, vous associez le logement et les personnes concernées, puis renseignez les dates, le loyer et les clauses nécessaires à votre dossier. Vous pouvez relire les informations avant de générer le document. Garder la préparation dans le même espace facilite ensuite le suivi de la location.", question: "Quelle étape vous prend le plus de temps quand vous préparez un bail ?", details: ["Logement", "Dates et loyer", "Document à relire"] },
  { id: "quittance", titre: "Une quittance, depuis le loyer", accroche: "🧾 Un loyer reçu, une quittance à retrouver.", texte: "Enregistrez l’encaissement dans Thira, puis retrouvez la quittance depuis le dossier concerné quand le loyer est soldé. Un versement partiel garde son propre suivi. Vous pouvez retrouver le document plus tard sans refaire le calcul ni chercher le bon modèle dans vos fichiers.", question: "Vous préparez vos quittances chaque mois ou à la demande ?", details: ["Encaissement", "Quittance", "Historique"] },
  { id: "impayes", titre: "Repérez les loyers à suivre", accroche: "📅 Quand un loyer manque, la date compte.", texte: "La vue Finances de Thira aide à repérer les échéances et les montants restant à encaisser. Avant une relance, vous pouvez vérifier les paiements déjà enregistrés et retrouver le dossier du bail. Pour un versement partiel, le solde reste visible et vous gardez le fil du suivi.", question: "Comment vérifiez-vous les loyers à la fin du mois ?", details: ["Échéance", "Versement partiel", "Solde à suivre"] },
  { id: "irl", titre: "Vérifiez votre révision de loyer", accroche: "📐 Quel indice utiliser pour une révision ?", texte: "Le calculateur de Thira permet de comparer les indices à partir du loyer et des paramètres que vous renseignez. C’est un point de départ pour vérifier votre calcul avant de relire le bail et les conditions qui s’appliquent à votre location. Vous pouvez essayer le simulateur sans ouvrir de compte.", question: "Quelle information cherchez-vous en premier au moment d’une révision ?", details: ["Loyer de référence", "Indices", "Simulation à vérifier"] },
  { id: "charges", titre: "Suivez vos charges", accroche: "📂 Vous préparez la régularisation des charges ?", texte: "Thira aide à distinguer les provisions versées et les dépenses que vous enregistrez pour le logement. Retrouver les pièces dans le même dossier facilite la vérification des montants et la préparation du décompte. Vous restez libre de reprendre les chiffres avec vos justificatifs avant de communiquer le résultat.", question: "Quelle pièce vous demande le plus de recherches pendant cette préparation ?", details: ["Provisions", "Dépenses", "Décompte"] },
  { id: "etat-des-lieux", titre: "Préparez l’état des lieux", accroche: "📷 Une pièce à la fois, le jour de la remise des clés.", texte: "Préparez l’état des lieux dans Thira et retrouvez les informations du logement, les observations et les éléments utiles au dossier. Cette trace aide à retrouver ce qui a été noté à l’entrée lorsque vient la sortie. Vous pouvez préparer le document en amont et le compléter pendant le rendez-vous.", question: "Qu’est-ce que vous oubliez le plus facilement le jour de l’état des lieux ?", details: ["Pièces", "Observations", "Remise des clés"] },
  { id: "sci", titre: "Organisez le patrimoine de votre SCI", accroche: "🏘️ Une SCI, plusieurs biens, des dossiers à tenir.", texte: "Avec Thira, vous pouvez ouvrir un espace pour une SCI, renseigner la détention des logements et retrouver les informations associées aux locations. Les personnes, les documents et les éléments financiers restent reliés au bon dossier. Cela aide à préparer la revue du patrimoine et les échanges entre associés.", question: "Quel dossier aimeriez-vous retrouver plus facilement entre associés ?", details: ["SCI", "Détention", "Dossiers des logements"] },
  { id: "fiscal", titre: "Préparez votre dossier annuel", accroche: "📚 Les chiffres de l’année, bien rangés avant de déclarer.", texte: "Le dossier annuel de Thira rassemble des montants et des pièces à vérifier avant de préparer votre déclaration. Retrouvez les recettes et dépenses enregistrées et les repères correspondant au dossier disponible. L’aide vous accompagne dans la préparation des chiffres. Vous gardez la main sur leur contrôle et leur déclaration.", question: "Quel montant vous coûte le plus de temps à retrouver en fin d’année ?", details: ["Recettes", "Dépenses", "Dossier à vérifier"] },
  { id: "meuble", titre: "Location meublée ou nue", accroche: "🪑 Vous gérez à la fois du nu et du meublé ?", texte: "Dans Thira, le dossier locatif conserve les éléments propres au logement et au bail choisi. Pour les situations couvertes, le module comptable permet également de préparer un dossier de location meublée au réel. Vous pouvez suivre vos informations par bien et relire le dossier qui correspond à votre situation.", question: "Vous gérez plutôt du nu, du meublé ou les deux ?", details: ["Bail nu", "Bail meublé", "Dossier par bien"] },
  { id: "locataire", titre: "Un espace pour votre locataire", accroche: "💬 « Pouvez-vous me renvoyer ma quittance ? »", texte: "Avec son accès Thira, le locataire peut retrouver les documents mis à sa disposition, déposer son assurance et consulter ses demandes. Côté bailleur, les échanges restent associés au logement. C’est pratique quand une question revient plusieurs semaines après ou lorsque vous gérez plusieurs dossiers en parallèle.", question: "Quel document vous demande-t-on le plus souvent de renvoyer ?", details: ["Documents", "Assurance", "Demandes"] },
  { id: "tableau", titre: "Les prochaines actions en un regard", accroche: "⏱️ Que faut-il regarder en arrivant lundi ?", texte: "Le tableau de bord de Thira donne des repères sur les logements et les actions à traiter. Vous pouvez ouvrir le dossier lié à une demande, vérifier les loyers à suivre et retrouver les documents au même endroit. Une façon de faire le point avant de se plonger dans les détails.", question: "Quelle information devrait toujours être visible sur votre tableau de bord ?", details: ["À faire", "Loyers", "Incidents"] },
  { id: "incidents", titre: "Gardez le fil des incidents", accroche: "🛠️ Une fuite signalée mardi. Où en est-elle vendredi ?", texte: "Dans Thira, le signalement reste lié au logement avec ses échanges et son avancement. Vous pouvez retrouver le dossier de l’intervention et vérifier la prochaine étape. Si un devis ou une facture est ajouté au dossier, vous pouvez revenir sur cette pièce plus tard, même après la clôture.", question: "Comment notez-vous les prochaines étapes quand plusieurs incidents sont ouverts ?", details: ["Signalement", "Intervention", "Suivi"] },
  { id: "nouveaute", titre: "Le dossier comptable annuel", accroche: "🗂️ Le dossier annuel prend forme au fil des opérations.", texte: "Le module Comptabilité de Thira rassemble les recettes et dépenses saisies, ainsi que les éléments de préparation fiscale selon le dossier. Vous pouvez revenir sur les informations à vérifier et consulter les pièces liées avant de préparer votre déclaration. Commencez par ouvrir le dossier associé à un bien.", question: "Quel libellé ou quelle information faciliterait votre revue annuelle ?", details: ["Comptabilité", "Pièces liées", "Préparation fiscale"], nouveauDepuis: "2026-12-11" },
  { id: "signature", titre: "Préparez la signature du bail", accroche: "✍️ Votre bail est relu. Et après ?", texte: "Thira permet de constituer le dossier du bail et de préparer le parcours de signature électronique lorsqu’il est disponible pour votre espace. Vous voyez les documents et les personnes concernées avant l’envoi. Les éventuelles conditions du service s’affichent au moment de préparer la demande.", question: "Vous faites signer vos baux sur place ou à distance ?", details: ["Dossier à relire", "Signataires", "Suivi du parcours"], signature: true },
  { id: "retours", titre: "Votre avis sur la gestion locative", accroche: "💡 Quelle petite tâche vous prend toujours trop de temps ?", texte: "Rechercher un justificatif, refaire un tableau de loyers, vérifier qu’une intervention a bien été suivie : les gestes les plus simples sont souvent ceux qui se répètent. Thira réunit plusieurs de ces tâches dans votre espace propriétaire. Nous aimerions savoir où une étape plus claire vous ferait gagner du temps.", question: "Si vous deviez simplifier une seule action cette semaine, laquelle choisiriez-vous ?", details: ["Vos habitudes", "Vos difficultés", "Vos suggestions"] },
];

export const GABARITS = ["fonction", "tableau", "gratuit", "appareils", "solution", "nouveaute"] as const;
export type GabaritPromotion = typeof GABARITS[number];
export const NOMS_GABARITS: Record<GabaritPromotion, string> = {
  fonction: "Fonctionnalité", tableau: "Tableau de bord", gratuit: "Offre et lancement", appareils: "Ordinateur et téléphone",
  solution: "Situation et solution", nouveaute: "Nouveauté",
};
export const GRATUITE_PROMOTION = "Gratuit pendant le lancement";
export const joursPromotions = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
export const UUID_PROMOTION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CAMPAGNE_PROMOTION = "thira_promotions";
export const CHAMP_ATTRIBUTION_PROMOTION = "promotion_facebook";
export type AudiencePromotion = "page" | "groupe";

export function lireAttributionPromotion(value: unknown): { audience: AudiencePromotion; id: string } | null {
  if (typeof value !== "string") return null;
  const [audience, id, autre] = value.split("_");
  return !autre && (audience === "page" || audience === "groupe") && UUID_PROMOTION.test(id ?? "") ? { audience, id } : null;
}

export function lienPromotion(id: string, audience: AudiencePromotion) {
  if (!UUID_PROMOTION.test(id)) throw new Error("Identifiant de promotion invalide.");
  const adresse = new URL("/inscription", ORIGINE_DEFINITIVE_SITE);
  adresse.search = new URLSearchParams({
    utm_source: "facebook", utm_medium: "organic_social", utm_campaign: CAMPAGNE_PROMOTION, utm_content: `${audience}_${id}`,
  }).toString();
  return adresse.toString();
}

export const texteAvecLien = (texte: string, id: string, audience: AudiencePromotion) => `${texte.trim()}\n\n${lienPromotion(id, audience)}`;
export const compterMotsPromotion = (texte: string) => texte.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
const normaliser = (texte: string) => texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function erreurTextePromotion(texte: string, gratuit = LANCEMENT_GRATUIT) {
  if (texte.length > 1300 || compterMotsPromotion(texte) < 50 || compterMotsPromotion(texte) > 100) return "Écrivez entre 50 et 100 mots.";
  if (/(https?:|www\.|@|(?:\d[ .-]?){9,})/i.test(texte)) return "Gardez le texte sans coordonnées ni autre lien. Le lien officiel est ajouté automatiquement.";
  const simple = normaliser(texte);
  if (/(gratuit.{0,30}a vie|a vie|deux mois|2 mois|fin du lancement|essai gratuit|ancien.{0,12}tarif|parrainage|temoignage|100\s*%)/.test(simple)) return "Retirez les promesses, durées et mentions commerciales qui ne correspondent pas à l’offre.";
  if (!gratuit && /\bgratuit(?:s|e|es|ement)?\b|sans carte bancaire|sans engagement/.test(simple)) return "L’offre a changé. Vérifiez le texte commercial avant de le valider.";
  return null;
}

function empreinte(texte: string) {
  return new Set(normaliser(texte).match(/[a-z0-9]{4,}/g) ?? []);
}

export function tropSimilaire(a: string, b: string) {
  const x = empreinte(a), y = empreinte(b);
  const commun = [...x].filter(mot => y.has(mot)).length;
  return commun > 0 && commun / (x.size + y.size - commun) >= 0.72;
}

type Historique = { theme: string; texte: string; inscriptions?: number; interactions?: number | null };
export type CapacitesPromotion = { gratuit: boolean; signature: boolean };
export function themeDisponible(theme: Theme, capacites: CapacitesPromotion, date: string) {
  return (!theme.gratuit || capacites.gratuit) && (!theme.signature || capacites.signature) && (!theme.nouveauDepuis || date >= theme.nouveauDepuis);
}

const fins = [
  "Ouvrez votre espace et commencez par le dossier que vous suivez en ce moment.",
  "Découvrez l’espace propriétaire et essayez avec un dossier qui vous parle.",
  "Découvrez le parcours dans Thira et faites-nous part de votre expérience.",
  "Vous gérez en direct ? Découvrez comment organiser votre prochain dossier dans Thira.",
] as const;
const transitions = ["Pour en discuter", "Question aux bailleurs", "Dans votre gestion au quotidien", "Curieux de vos habitudes"] as const;

export function composerPromotion(jour: string, historique: readonly Historique[], capacites: CapacitesPromotion, variante = 0, eviter?: string) {
  const disponibles = THEMES.filter(t => t.id !== eviter && themeDisponible(t, capacites, jour));
  const recents = historique.slice(0, 8);
  const notes = new Map<string, number>();
  const dernier = new Map<string, number>();
  for (const [index, post] of historique.entries()) {
    if (!dernier.has(post.theme)) dernier.set(post.theme, index);
    if (index < 30) notes.set(post.theme, (notes.get(post.theme) ?? 0) + Math.min(post.inscriptions ?? 0, 4) + Math.min(post.interactions ?? 0, 12) / 30);
  }
  const ordre = (theme: Theme) => {
    const age = dernier.get(theme.id) ?? 40;
    return age * 2 + (theme.gratuit ? 1 : 0) + (theme.nouveauDepuis && Date.parse(jour) - Date.parse(theme.nouveauDepuis) < 30 * 86_400_000 ? 2 : 0) + Math.min(notes.get(theme.id) ?? 0, 12);
  };
  disponibles.sort((a, b) => ordre(b) - ordre(a));
  const position = Math.floor(Date.parse(jour) / 86_400_000) + variante + historique.length;
  for (const theme of disponibles) {
    const fin = fins[position % fins.length];
    const texte = `${theme.accroche}\n\n${theme.texte}\n\n${position % 3 === 0 ? theme.question : fin}`;
    const groupe = `${theme.accroche}\n\n${theme.texte}\n\n${transitions[position % transitions.length]} — ${theme.question}`;
    if (erreurTextePromotion(texte, capacites.gratuit) || erreurTextePromotion(groupe, capacites.gratuit) || recents.some(p => tropSimilaire(texte, p.texte))) continue;
    const parTheme: Record<string, GabaritPromotion> = {
      lancement: "gratuit", nouveaute: "nouveaute", thira: "appareils", parc: "tableau", tableau: "tableau", bail: "fonction", quittance: "solution",
    };
    const gabarit = parTheme[theme.id] ?? GABARITS.filter(g => g !== "gratuit")[position % (GABARITS.length - 1)];
    return { theme: theme.id, titre: theme.titre, texte, texte_groupe: groupe, gabarit, variante_visuelle: position % 360, gratuit: capacites.gratuit };
  }
  return null;
}
