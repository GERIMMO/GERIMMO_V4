import type { SujetMarketing } from "./contenu-marketing";
import { deElide } from "./elision";

type Fiche = Pick<SujetMarketing, "cle" | "titre" | "chapo" | "facebook"> & {
  exemple: string;
  gestes: readonly [string, string, string];
  suivi: {
    nom: string;
    situation: string;
    verifications: readonly [string, string, string];
  };
  source?: readonly [libelle: string, url: string];
};

const PRATIQUES: readonly Fiche[] = [
  {
    cle: "pratique-dossier-entree",
    titre: "Préparer le dossier du logement avant la remise des clés",
    chapo: "Rassemblez les documents de la location et préparez le rendez-vous d’entrée dans un seul dossier. Vous pourrez le rouvrir au fil du bail.",
    exemple: "Le rendez-vous est vendredi. Le bail est dans vos e-mails, le diagnostic dans un dossier de téléchargement et la liste des clés dans vos notes. Rassemblez les versions datées avant le rendez-vous. Après la visite, ajoutez l’état des lieux signé à côté du bail signé.",
    gestes: ["Vérifiez que chaque pièce concerne le bon logement.", "Préparez la liste des clés et des accès à remettre.", "Enregistrez ensemble les documents signés et notez lesquels ont été transmis."],
    suivi: {
      nom: "Les dossiers des nouveaux baux",
      situation: "Prenez les baux qui commencent pendant la période et relevez les dossiers encore incomplets.",
      verifications: ["Vérifiez la présence du bail signé et de l’état des lieux d’entrée pour chaque remise de clés passée.", "Pour les remises à venir, préparez les pièces et la liste des accès à remettre.", "Donnez une date de suivi à chaque pièce qui manque."],
    },
    source: ["Service Public, documents remis par le propriétaire", "https://www.service-public.gouv.fr/particuliers/vosdroits/F2066"],
    facebook: "Vous remettez les clés bientôt ? Préparez un seul dossier avec les pièces du logement, le bail et la liste des accès pour garder une trace claire du rendez-vous.",
  },
  {
    cle: "pratique-etat-des-lieux",
    titre: "Photographier un logement pour un état des lieux utile",
    chapo: "De bonnes photos permettent de retrouver facilement la pièce et le point décrit dans l’état des lieux. Prenez une vue d’ensemble et détaillez les marques utiles.",
    exemple: "Le plan de travail présente un éclat près de l’évier. Une photo de toute la cuisine le situe, puis une photo rapprochée le montre. Une courte note dans l’état des lieux permet de retrouver les deux images lors de la comparaison avec la sortie.",
    gestes: ["Avancez pièce par pièce dans le même ordre que le document.", "Nommez les images par pièce et par détail pour les retrouver.", "Associez les photos à l’état des lieux correspondant et conservez sa version signée."],
    suivi: {
      nom: "La préparation des prochains états des lieux",
      situation: "Repérez les entrées et sorties du mois. Pour chaque sortie, retrouvez le document d’entrée et les photos associées avant le rendez-vous.",
      verifications: ["Préparez dans l’ordre les pièces à examiner et les clés à contrôler.", "Choisissez les points à reprendre en photo avec le même cadrage.", "Gardez séparés les documents des différents rendez-vous."],
    },
    source: ["Service Public, état des lieux d’entrée", "https://www.service-public.gouv.fr/particuliers/vosdroits/F31270"],
    facebook: "Une photo de près montre le défaut. Une photo large permet de le retrouver. Voici comment préparer des images utiles pour un état des lieux.",
  },
  {
    cle: "pratique-suivi-des-loyers",
    titre: "Faire le point sur les loyers reçus en fin de mois",
    chapo: "Comparez les paiements reçus aux montants attendus. Pour les écarts, gardez la date, le montant et la suite prévue dans le dossier du bail.",
    exemple: "Un virement arrive avec le nom d’un autre membre du foyer et un libellé peu clair. Rapprochez le montant des loyers attendus et demandez une confirmation au locataire en cas de doute. Un écart peut correspondre à un paiement partiel ou à une erreur de période.",
    gestes: ["Préparez une ligne par bail et par mois suivi.", "Séparez les paiements confirmés des paiements qui demandent un rapprochement.", "Notez les prochaines vérifications à faire et leur date."],
    suivi: {
      nom: "Le rapprochement des loyers reçus",
      situation: "Comparez les loyers attendus pour la période et les virements reçus à ce jour. Reprenez aussi les montants encore ouverts du mois précédent.",
      verifications: ["Vérifiez la période concernée avant d’attribuer un paiement à un bail.", "Isolez les paiements partiels pour leur donner une suite.", "Notez lesquels restent à confirmer et la date du prochain point."],
    },
    facebook: "Un virement sans libellé et un paiement partiel dans le même mois ? Quelques vérifications simples permettent de savoir quels loyers restent à rapprocher.",
  },
  {
    cle: "pratique-intervention-artisan",
    titre: "Préparer une intervention dans un logement occupé",
    chapo: "Donnez à l’artisan une description claire du problème et convenez du créneau avec le locataire. Gardez une trace de ce qui a été fait et de la suite prévue.",
    exemple: "Le locataire signale que le volet de la chambre se bloque à mi-hauteur. Une photo, la pièce concernée et deux propositions de créneau aident à organiser la visite. Après l’intervention, le compte rendu permet de voir si le volet a été réparé ou si une pièce doit encore être commandée.",
    gestes: ["Transmettez le symptôme, sa date et les photos utiles.", "Confirmez le créneau et l’accès avec le locataire et l’artisan.", "Rangez le compte rendu avec le devis et notez la prochaine action si nécessaire."],
    suivi: {
      nom: "Les interventions prévues dans les logements",
      situation: "Reprenez les rendez-vous de la période. Vérifiez lesquels sont confirmés et lesquels attendent toujours une réponse.",
      verifications: ["Confirmez l’accès pour les rendez-vous à venir.", "Vérifiez que chaque passage terminé a un compte rendu.", "Donnez une date aux travaux qui attendent un deuxième passage."],
    },
    facebook: "Le rendez-vous d’un artisan tient souvent à trois détails : le bon symptôme, le créneau confirmé et le compte rendu. Voici comment les garder ensemble.",
  },
  {
    cle: "pratique-releves-compteurs",
    titre: "Garder une trace des relevés de compteurs d’un logement",
    chapo: "Un relevé est plus facile à relire quand il indique la date, le compteur et l’index. Une photo nette aide à éviter de recopier le mauvais nombre.",
    exemple: "Deux compteurs d’eau se trouvent sur le palier. Repérez celui du logement avec sa référence, puis prenez une image qui montre le numéro et l’index. Inscrivez la date du relevé et conservez la photo avec le document de remise ou de restitution des clés.",
    gestes: ["Identifiez les compteurs individuels accessibles du logement.", "Notez l’index, l’unité et la date du relevé.", "Enregistrez les photos avec l’état des lieux correspondant."],
    suivi: {
      nom: "Les relevés des entrées et sorties de locataires",
      situation: "Avec les entrées et sorties de la période sous les yeux, retrouvez pour chacune les relevés individuels disponibles et les références correspondantes.",
      verifications: ["Vérifiez que la date et l’index sont lisibles sur chaque relevé enregistré.", "Comparez la référence du compteur à celle des relevés antérieurs.", "Notez les compteurs à identifier ou à faire relever lors des prochains rendez-vous."],
    },
    source: ["Service Public, état des lieux de sortie", "https://www.service-public.gouv.fr/particuliers/vosdroits/F33671"],
    facebook: "Deux compteurs sur le même palier ? Un relevé avec le numéro, la date et une photo lisible est plus facile à exploiter après la remise des clés.",
  },
  {
    cle: "pratique-archiver-travaux",
    titre: "Retrouver les travaux déjà réalisés dans un logement",
    chapo: "Classez les devis, factures et comptes rendus par intervention. Quand un problème revient, vous aurez sous la main le détail de la première visite.",
    exemple: "La chasse d’eau recommence à couler six mois après un dépannage. Le premier compte rendu précise que le mécanisme a été réglé et donne la référence de la pièce à remplacer si le problème revient. Le dossier permet de poser une question précise à l’artisan.",
    gestes: ["Donnez à chaque intervention un intitulé précis avec la pièce concernée.", "Conservez ensemble le devis accepté, la facture et le compte rendu.", "Notez la référence du matériel posé et les points à surveiller."],
    suivi: {
      nom: "Les justificatifs des travaux terminés dans les logements",
      situation: "Reprenez les interventions terminées pendant la période. Profitez du rapprochement des factures pour associer chaque pièce au bon logement et à la bonne intervention.",
      verifications: ["Repérez les interventions pour lesquelles la facture ou le compte rendu manque.", "Ajoutez les références des pièces remplacées quand elles sont disponibles.", "Notez les réserves qui demandent encore une vérification."],
    },
    facebook: "Un problème revient plusieurs mois après un dépannage ? Le détail des travaux passés vous aide à repartir de ce qui a été constaté et réparé.",
  },
  {
    cle: "pratique-contacts-logement",
    titre: "Préparer les contacts utiles pour chaque logement",
    chapo: "Rassemblez les coordonnées utiles quand une réparation ou une question survient. Une liste courte et à jour évite de chercher un numéro pendant un incident.",
    exemple: "Un bruit inhabituel vient du local de chauffage collectif. Le locataire attend de savoir à qui remonter le constat. Avec le contact de l’immeuble et le nom du prestataire habituel, vous pouvez situer le problème et transmettre une demande précise.",
    gestes: ["Retrouvez les coordonnées d’entretien, de l’immeuble et de votre assurance.", "Indiquez le motif de contact et gardez seulement les informations nécessaires.", "Vérifiez les numéros qui ont récemment changé avant de les transmettre."],
    suivi: {
      nom: "Les contacts utiles des logements en location",
      situation: "Reprenez les logements avec une entrée, une intervention ou un changement de syndic pendant la période. Ces événements sont l’occasion de mettre les contacts du dossier à jour.",
      verifications: ["Vérifiez les coordonnées qui restent à transmettre au nouvel occupant.", "Actualisez les contacts signalés comme injoignables pendant le mois.", "Indiquez la personne à contacter pour les interventions déjà programmées."],
    },
    facebook: "Qui appeler si le chauffage collectif pose problème ? Préparer les contacts de chaque logement vous donne un point de départ quand un incident survient.",
  },
  {
    cle: "pratique-logement-entre-deux-baux",
    titre: "Organiser le logement entre deux locations",
    chapo: "Entre la restitution et la prochaine remise des clés, répartissez les vérifications, les travaux et les documents sur un calendrier simple.",
    exemple: "Un locataire sort lundi et le prochain entre la semaine suivante. Notez le passage de l’artisan, le nettoyage et la vérification finale avec une marge de temps. La remise de clés se prépare sur les tâches réellement terminées.",
    gestes: ["Listez les actions à partir du constat de sortie.", "Affectez une personne et une date aux interventions essentielles.", "Prévoyez le dernier passage avant le rendez-vous d’entrée."],
    suivi: {
      nom: "Les logements entre deux locations",
      situation: "Recensez les logements disponibles pendant la période. Comparez les dates de sortie et d’entrée aux délais annoncés pour les interventions.",
      verifications: ["Repérez les travaux dont la fin approche de la date de remise des clés.", "Vérifiez les documents et les accès qui doivent être prêts à l’entrée.", "Fixez la date du dernier passage pour chaque logement concerné."],
    },
    facebook: "Le locataire sort lundi et les nouvelles clés sont remises la semaine suivante. Une liste datée aide à repérer les interventions qui risquent de prendre du retard.",
  },
];

const ALERTES: readonly Fiche[] = [
  {
    cle: "alerte-fuite-logement",
    titre: "Une petite fuite dans un logement peut devenir un dégât des eaux",
    chapo: "Quelques gouttes sous un évier peuvent finir par détériorer le meuble et atteindre les surfaces voisines. Un signalement précis aide à agir avant que les dégâts s’étendent.",
    exemple: "Le locataire envoie une photo d’une flaque qui revient après avoir essuyé le meuble. Demandez-lui où l’eau apparaît et si elle continue de couler. Faites vérifier rapidement l’origine de la fuite et conservez des photos datées pour le suivi du dossier.",
    gestes: ["Repérez l’origine apparente de l’eau et l’étendue des dégâts visibles.", "Faites arrêter l’écoulement et prévenez rapidement les interlocuteurs concernés.", "Conservez les traces du signalement, des réparations et des dégâts constatés."],
    suivi: {
      nom: "Les fuites et traces d’eau dans les logements",
      situation: "Reprenez les signalements d’eau ou d’humidité encore ouverts et ceux arrivés pendant la période. Un écoulement qui revient mérite une nouvelle vérification.",
      verifications: ["Vérifiez la date de la dernière photo ou du dernier passage.", "Pour chaque fuite encore active, confirmez qui intervient et quand.", "Demandez un retour après réparation si les traces continuaient à s’étendre."],
    },
    source: ["France Assureurs, les démarches en cas de dégât des eaux", "https://www.franceassureurs.fr/lassurance-protege-finance-et-emploie/lassurance-protege/les-demarches-en-cas-de-sinistre/assurance-habitation-le-reglement-un-degat-des-eaux/"],
    facebook: "Une flaque qui revient sous l’évier mérite votre attention. Voici les premières vérifications qui aident à agir avant que l’eau atteigne d’autres surfaces.",
  },
  {
    cle: "alerte-faux-rib-artisan",
    titre: "Un faux RIB peut détourner le paiement de travaux dans votre logement",
    chapo: "Un message peut reprendre le nom d’un artisan et demander de régler sa facture sur un nouveau compte. Vérifiez le changement par un moyen de contact connu avant tout virement.",
    exemple: "Le lendemain d’une réparation, un e-mail qui semble venir de l’artisan vous demande un acompte vers un compte différent. Retrouvez le numéro que vous utilisiez lors des rendez-vous et demandez directement à l’artisan de confirmer le message et le RIB.",
    gestes: ["Repérez les nouvelles coordonnées bancaires et les demandes urgentes inattendues.", "Vérifiez le changement auprès de l’artisan sur son numéro habituel.", "Si un virement suspect est déjà parti, contactez rapidement votre banque et conservez les échanges."],
    suivi: {
      nom: "Les changements de RIB des artisans du logement",
      situation: "Reprenez les factures restant à régler pendant la période. Isolez celles pour lesquelles vous avez reçu de nouvelles coordonnées bancaires ou des instructions de règlement inhabituelles.",
      verifications: ["Remontez au contact déjà utilisé pour joindre le créancier.", "Vérifiez avec lui les coordonnées avant d’enregistrer le bénéficiaire.", "Gardez la trace du contrôle associé à chaque changement confirmé."],
    },
    source: ["Cybermalveillance.gouv.fr, fraude au virement ou au faux RIB", "https://www.cybermalveillance.gouv.fr/tous-nos-contenus/fiches-reflexes/que-faire-en-cas-de-fraude-au-virement-ou-au-faux-rib"],
    facebook: "Vous recevez un nouveau RIB après des travaux ? Un appel au numéro habituel de l’artisan peut éviter d’envoyer le paiement au mauvais compte.",
  },
  {
    cle: "alerte-humidite-qui-revient",
    titre: "Une tache d’humidité qui revient peut masquer un problème dans le logement",
    chapo: "Une trace qui s’étend ou réapparaît mérite un suivi. Une photo datée permet de comparer son évolution et d’aider le professionnel qui cherchera la cause.",
    exemple: "Une auréole réapparaît au plafond après des pluies. Elle peut avoir plusieurs origines. Repérez sa position, les circonstances dans lesquelles elle apparaît et les autres traces visibles. Ce relevé aide la personne qui recherchera une infiltration, une fuite ou un problème de ventilation.",
    gestes: ["Prenez des photos datées du même point pour suivre l’évolution.", "Notez quand la trace apparaît et ce qui se passe autour.", "Demandez un diagnostic si la trace persiste ou s’étend."],
    suivi: {
      nom: "Les traces d’humidité signalées dans les logements",
      situation: "Comparez les signalements de la période aux incidents ouverts les mois précédents. Une même trace dans la même pièce après un passage mérite d’être rapprochée du dossier d’origine.",
      verifications: ["Vérifiez si le dernier constat a identifié une cause ou seulement décrit une trace.", "Demandez une observation datée quand le locataire signale un retour.", "Planifiez un contrôle pour les traces qui évoluent ou restent inexpliquées."],
    },
    source: ["Qualitel, signes et causes de l’humidité dans le logement", "https://www.qualitel.org/particuliers/conseils/humidite-quels-sont-les-risques-pour-votre-logement/"],
    facebook: "Une tache repeinte qui revient peut indiquer que la cause est toujours là. Voici comment documenter son évolution et préparer un diagnostic.",
  },
  {
    cle: "alerte-etat-des-lieux-vague",
    titre: "Un état des lieux trop vague complique la comparaison à la sortie du logement",
    chapo: "Une mention comme « bon état » aide peu à comprendre quand une marque est apparue. Une description localisée et des photos associées donnent une base de comparaison.",
    exemple: "À l’entrée, la mention « murs en bon état » figure pour tout l’appartement. À la sortie, une rayure est visible près de la fenêtre. Si la pièce, le mur et son aspect initial ont été documentés, les deux parties peuvent comparer les mêmes points et discuter sur des éléments précis.",
    gestes: ["Comparez les mentions d’entrée et de sortie pour la même pièce.", "Situez les points discutés et prenez des photos liées au constat.", "Conservez la description de l’écart et les documents qui permettent de l’examiner."],
    suivi: {
      nom: "Les constats à retrouver avant les sorties de logement",
      situation: "Pour les départs de la période, ouvrez le constat d’entrée avant de fixer le parcours de visite. Repérez les points qui étaient décrits sans détail et prévoyez de les examiner ensemble.",
      verifications: ["Préparez les anciennes images par pièce quand elles existent.", "Notez les éléments réparés ou remplacés pendant le bail.", "Séparez les observations de la visite des décisions qui demanderont un examen après le rendez-vous."],
    },
    source: ["Service Public, comparaison des états des lieux de sortie et d’entrée", "https://www.service-public.gouv.fr/particuliers/vosdroits/F33671"],
    facebook: "Une simple mention « bon état » peut laisser place à un désaccord au départ du locataire. Quelques détails dès l’entrée rendent la comparaison plus concrète.",
  },
  {
    cle: "alerte-attestation-a-verifier",
    titre: "Une ancienne attestation d’assurance du locataire peut laisser un doute",
    chapo: "L’adresse et la période inscrites sur l’attestation sont utiles pour savoir quel document vous avez. Demandez une version à jour quand la pièce du dossier date d’une période passée.",
    exemple: "Un dégât des eaux est signalé et la seule attestation du dossier a été remise lors de l’entrée. Retrouvez l’adresse et la période qu’elle indique, puis demandez au locataire son attestation à jour. Vous pourrez vous appuyer sur les informations actuelles pour les échanges sur le dossier.",
    gestes: ["Retrouvez l’attestation la plus récente pour le logement concerné.", "Vérifiez le nom, l’adresse et la période couverte telle qu’elle est indiquée.", "Demandez une pièce à jour au locataire si la période du dossier est passée."],
    suivi: {
      nom: "Les attestations d’assurance locative à vérifier",
      situation: "Repérez les attestations dont la période se termine ou s’est terminée récemment. Faites le point sur celles que vous avez déjà reçues pour éviter les demandes en double.",
      verifications: ["Vérifiez que l’adresse et la période correspondent au dossier.", "Consignez la date de votre demande et la date de réception.", "Programmez un nouveau point pour les pièces qui restent en attente."],
    },
    source: ["Service Public, assurance des risques locatifs", "https://www.service-public.gouv.fr/particuliers/vosdroits/F31300"],
    facebook: "La seule attestation d’assurance du logement date du début du bail ? Vérifiez l’adresse et la période indiquée avant de vous y référer en cas d’incident.",
  },
  {
    cle: "alerte-prise-odeur-brule",
    titre: "Une odeur de brûlé près d’une prise du logement demande une réaction rapide",
    chapo: "Une odeur inhabituelle ou des traces noires autour d’une prise sont des signaux à prendre au sérieux. Demandez une intervention professionnelle et signalez tout danger immédiat.",
    exemple: "Le locataire signale une odeur de brûlé et des traces sombres autour d’une prise. Demandez où le problème se situe et faites appel à un électricien. S’il y a de la fumée, un départ de feu ou un danger immédiat, la priorité est de s’éloigner et d’appeler les secours.",
    gestes: ["Laissez de côté la prise concernée et transmettez les symptômes observés.", "Demandez un contrôle par un électricien.", "En cas de danger immédiat, appelez les secours depuis un endroit sûr."],
    suivi: {
      nom: "Les signalements électriques dans les logements",
      situation: "Relisez les incidents électriques ouverts pendant la période. Regardez si les symptômes remontés nécessitent une intervention ou le compte rendu d’une intervention récente.",
      verifications: ["Traitez immédiatement les nouveaux signes de danger au moment du signalement.", "Confirmez le passage du professionnel pour chaque dossier encore ouvert.", "Consignez les suites préconisées par le professionnel dans le dossier du logement."],
    },
    source: ["Qualitel, pannes de courant et signes de danger", "https://www.qualitel.org/particuliers/conseils/coupure-de-courant/"],
    facebook: "Odeur de brûlé ou traces noires près d’une prise ? Faites vérifier l’installation et contactez les secours en cas de danger immédiat.",
  },
  {
    cle: "alerte-travaux-mal-definis",
    titre: "Un devis de travaux trop vague peut laisser une réparation du logement à moitié réglée",
    chapo: "Un montant global suffit rarement à savoir ce que l’artisan va faire. Vérifiez le travail prévu, les finitions et la suite avant de donner votre accord.",
    exemple: "Un devis indique « reprise plafond » après un problème d’humidité. Le séchage, la peinture et la recherche de la cause peuvent relever d’interventions différentes. Faites préciser ce qui est inclus et coordonnez la remise en état avec la réparation de l’origine du problème.",
    gestes: ["Repérez la cause constatée et ce que le devis prévoit de réparer.", "Faites chiffrer les finitions ou précisez qu’elles auront leur propre intervention.", "Notez les réserves et vérifiez l’ordre des interventions."],
    suivi: {
      nom: "Les devis de travaux en attente pour les logements",
      situation: "Reprenez les devis reçus au cours du mois qui attendent encore une décision. Vérifiez les interventions liées au même incident pour repérer les travaux qui se recouvrent ou les finitions qui restent à prévoir.",
      verifications: ["Vérifiez le logement, les prestations et leur périmètre sur chaque devis.", "Faites préciser les réserves ou les points mal décrits avant d’accepter.", "Confirmez l’ordre des interventions qui dépendent les unes des autres."],
    },
    facebook: "« Reprise plafond » sur un devis : de quels travaux parle-t-on ? Faites préciser la réparation et les finitions pour que le dossier aille jusqu’au bout.",
  },
  {
    cle: "alerte-loyer-ecart-cumule",
    titre: "Un petit écart sur un loyer peut se cumuler de mois en mois",
    chapo: "Un paiement partiel peut passer inaperçu quand les virements se ressemblent. Reprenez les montants période par période avant d’engager les échanges avec le locataire.",
    exemple: "Vous retrouvez deux virements rapprochés dont l’un correspond au loyer du mois précédent. Un total global donne l’impression que le mois est réglé. En rapprochant la date, le montant et le mois concerné, vous retrouvez l’écart et pouvez demander une confirmation sur une base précise.",
    gestes: ["Listez les paiements encaissés et la période attribuée à chacun.", "Vérifiez les écarts qui se répètent plusieurs mois de suite.", "Préparez un relevé clair des montants à vérifier avec le locataire."],
    suivi: {
      nom: "Les écarts de loyer qui reviennent sur plusieurs mois",
      situation: "Comparez les montants du mois aux écarts des périodes précédentes. Un même écart récurrent peut signaler une différence dans la façon dont le paiement est calculé ou enregistré.",
      verifications: ["Préparez l’historique des montants attendus et reçus pour chaque bail concerné.", "Identifiez les paiements dont l’attribution reste à confirmer.", "Gardez le détail transmis au locataire et la date du prochain rapprochement."],
    },
    facebook: "Deux virements le même mois peuvent masquer un paiement partiel. Vérifiez à quelle période chacun correspond pour repérer un écart qui se cumule.",
  },
];

const FICHES_PAR_CRENEAU = [PRATIQUES, ALERTES];

function contenuArticle(fiche: Fiche, section: string, situation: string, gestes: Fiche["gestes"]): string {
  const etapes = gestes.map(geste => `- ${geste}`).join("\n");
  const source = fiche.source ? `\n\n[${fiche.source[0]}](${fiche.source[1]})` : "";
  return `## ${section}\n\n${situation}\n\n## En pratique\n\n${etapes}${source}`;
}

function candidats(rang: number, jour?: string): SujetMarketing[] {
  const fiches = FICHES_PAR_CRENEAU[rang];
  if (!fiches) return [];

  const articles: SujetMarketing[] = fiches.map(fiche => ({
    cle: fiche.cle,
    audience: "particuliers",
    titre: fiche.titre,
    chapo: fiche.chapo,
    corps: contenuArticle(fiche, rang === 0 ? "Un exemple" : "Le signal à repérer", fiche.exemple, fiche.gestes),
    facebook: fiche.facebook,
  }));

  if (!jour || !/^\d{4}-\d{2}-\d{2}$/.test(jour)) return articles;
  const date = new Date(`${jour}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== jour) return articles;

  const mois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" }).format(date);
  const premier = ((date.getUTCFullYear() * 12 + date.getUTCMonth()) * 5) % fiches.length;
  const rotation = [...fiches.slice(premier), ...fiches.slice(0, premier)];
  return articles.concat(rotation.map((fiche): SujetMarketing => ({
    cle: `${fiche.cle}-suivi-${jour.slice(0, 7)}`,
    audience: "particuliers",
    titre: `${fiche.suivi.nom} en ${mois}`,
    chapo: fiche.suivi.situation,
    corps: contenuArticle(fiche, `Votre point ${deElide(mois)}`, fiche.suivi.situation, fiche.suivi.verifications),
    facebook: `${fiche.suivi.nom} en ${mois}. ${fiche.suivi.situation}`,
  })));
}

export function titresHebdomadairesCandidats(rang: number, jour?: string): string[] {
  return candidats(rang, jour).map(sujet => sujet.titre);
}

export function prochainSujetHebdomadaire(rang: number, titresUtilises: ReadonlySet<string>, jour?: string): SujetMarketing | undefined {
  return candidats(rang, jour).find(sujet => !titresUtilises.has(sujet.titre));
}
