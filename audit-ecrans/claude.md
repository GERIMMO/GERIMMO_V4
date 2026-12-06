# Audit des écrans — rapport de Claude (04/12/2026)

> Version 3 (04/12, 19 h 15, Paris) : propriétaire (rempli, en cours, neuf), locataire, artisan, super admin, à 1440,
> 768 et 390 px, plus une première action vérifiée de bout en bout (confirmer un loyer reçu). L-03 était un défaut
> du banc : retiré des bloquants (voir plus bas). P-28 est confirmé.
>
> Ajouts de la nuit du 04 au 05/12 : actions de bout en bout (facture, décompte de sortie), clavier, panne, 768 px
> des locataires. La liste à décider ce matin est dans `synthese.md` (version 2.0 et suivantes).

## En deux phrases

Les écrans sont propres et soignés, mais ils **cachent ce qui compte le plus pour chaque rôle** : le propriétaire
ne voit ni ses impayés ni sa SCI là où il regarde, le locataire en colocation ne sait pas qu'il paie pour trois, et
le locataire parti lit « votre bail n'est pas encore actif ». Il reste aussi un bouton « Clore ou confier » chez le
propriétaire, cousin direct du « Confier à » de la photo.

## Comment l'audit a été fait

- **Version** : `main` `7aa99a2` (celle en production) plus la correction `8b60af31` (« Confier à » masqué quand on
  est seul), construite (`next build`) et lancée en local (`next start`). Base locale : les 593 migrations, puis un
  jeu de données fictif réaliste. Aucune écriture en production.
- **Navigateur** : Chromium (Playwright), 1440 × 900 (ordinateur), 768 (tablette, propriétaire seulement à ce stade)
  et 390 × 844 (téléphone). Simulation : ce n'est pas un vrai téléphone.
- **Données** (inventées) : Karim Benali, propriétaire direct, 5 biens : un T3 nu (Victor-Hugo), un studio meublé
  (Gambetta), une maison en colocation à bail commun (3 colocataires et un garant), un T4 loué par chambres
  (2 chambres louées, 1 vide), un immeuble de 4 lots **détenu par sa SCI familiale** (un T3 impayé en octobre et
  novembre, un T2 en préavis, un studio vide dont l'ancien locataire est parti en devant 560 €). Un incident de
  fuite avec un devis d'artisan en attente, quatre rappels (dont un en retard de 39 jours et un critique).
  Locataires : la colocataire référente, un locataire de chambre, un locataire de meublé, un locataire parti.
- **Méthode** : un robot ouvre chaque écran du rôle, prend la photo de la page entière (volets fermés, puis volets
  ouverts), relève le texte, chaque liste déroulante et ses options, les mots réservés aux agences, les débordements
  et les textes coupés, et passe le contrôle de contraste automatique (axe) à 1440 px. Chaque photo a ensuite été
  **regardée** ; les relevés ont servi à trouver ce que l'œil rate (options des listes, mots).
- **Ce qui n'est pas un défaut** (artefacts de la photo pleine page) : la barre latérale qui s'arrête à 900 px et la
  barre d'onglets du bas du téléphone qui apparaît au milieu de la page (éléments fixes) ; les champs de date en
  « mm/dd/yyyy » (langue du navigateur de test) ; les libellés « E2E … » chez l'artisan (données des tests
  automatiques).
- **Heure du navigateur** : jusqu'au 04/12 à 19 h, le navigateur d'essai était à l'heure UTC (une heure de moins
  qu'à Paris). Seules les heures calculées dans le navigateur peuvent en être décalées ; aucun constat de ce rapport
  ne repose sur une heure. Ensuite : navigateur à l'heure de Paris.

## Liste par priorité

Priorités : **bloquant** (le rôle prend une mauvaise décision ou ne voit pas l'essentiel), **important** (gêne
réelle, confusion), **confort** (finition). « À confirmer » : peut venir des données du banc.

### Bloquant

| N° | Rôle | Écran | En une ligne |
|---|---|---|---|
| P-19 | Propriétaire | À faire | Bouton « Clore ou confier » sur l'alerte d'incident : il ne peut confier à personne |
| P-20 | Propriétaire | Tableau de bord, À faire | Quatre compteurs différents pour la même liste : 24, 20, 2, 5 (+13) |
| P-30 | Propriétaire | À faire | Un retard de 39 jours a la même couleur qu'une échéance future (calibrage) |
| P-13 | Propriétaire | Finances | Les impayés (1 680 € + 560 €) ne sont résumés nulle part |
| P-08 | Propriétaire | Biens | La liste ne dit ni qui détient le bien (SCI), ni l'occupation, ni l'impayé |
| P-09 | Propriétaire | Fiche de l'immeuble | SCI absente de l'en-tête ; lot impayé affiché « Loué » sans signe |
| L-01 | Locataire colocation | Accueil, paiements, logement | Ne sait pas qu'il a deux colocataires ni que le reste dû est commun |
| L-06 | Locataire parti | Accueil | « Votre bail n'est pas encore actif » à quelqu'un qui est parti et doit 560 € |
| P-33 | Propriétaire qui démarre | Tableau de bord | « Loyers du mois » dit zéro cinq fois ; « Patrimoine » en grand cadre vide (calibrage) |

### Important

| N° | Rôle | Écran | En une ligne |
|---|---|---|---|
| P-01 | Propriétaire | Tableau de bord | Cartes « Patrimoine » et « Locations » quasi vides ; à 768 px « Loyers » écrasé sur 15 lignes (aussi chez celui qui démarre) |
| P-42 | Propriétaire | Incident | « Retenir ce devis » engage 203,50 € en un clic, sans rappel ni message ; refuser demande deux temps |
| P-44 | Propriétaire | Incident | Travaux déclarés faits 11 jours avant le rendez-vous, sans alerte avant la clôture |
| A-06 | Artisan | Facture | « l'agence le lira » alors que le client est un propriétaire direct |
| P-46 | Propriétaire | Départ, restitution | Décompte parti d'un dépôt à 0 € alors que le bail prévoit 640 €, sans avertissement — revu à la finalisation (irréversible) : **proposé en bloquant** |
| L-13 | Locataire parti | Mes documents, Mon logement | On lui demande de « déposer » son assurance habitation (« À faire : vérifiez les pièces attendues ») ; « votre logement apparaîtra après l'activation du bail » |
| T-01 | Tous les rôles | Toute page privée, pendant une panne | Renvoyé à la connexion comme si la session avait expiré (« Connectez-vous pour ouvrir la page demandée »), sans un mot sur la panne |
| P-52 | Propriétaire | Alertes, « J'ai reçu le loyer » | Au clavier, le focus se perd à l'ouverture du formulaire (un lecteur d'écran n'annonce rien) |
| A-09 | Artisan | Devis, lignes | Au clavier, « Ajouter une prestation » laisse le focus sur le bouton, poussé hors de l'écran ; « Retirer cette ligne » le perd (même famille que P-52) |
| S-07 | Super admin (et tout compte à double authentification) | Sécurité, configuration du code | Au clavier, le focus tombe sur la page après « Configurer mon application » et après un mauvais code ; le Tab suivant mène à « Annuler la configuration » (même famille que P-52) |
| P-50 | Propriétaire | Départ, restitution | Remise des clés proposée au jour même (04/12) pour un bail terminé le 31/10 : le délai légal en découle |
| P-47 | Propriétaire | Départ, restitution | Loyer de décembre pas encore échu appelé « impayé » dans le solde de tout compte |
| P-28 | Propriétaire | Documents | « Aucun document pour l'instant » alors que 53 quittances existent ; le locataire, lui, les voit dans « Mes documents » |
| P-02 | Propriétaire | Tableau de bord | « tâches », « demandes », « À faire » : trois mots pour la même liste |
| P-10 | Propriétaire | Logement loué par chambres | « Loué » alors qu'une chambre sur trois est vide ; chambres absentes du résumé |
| P-11 | Propriétaire | Bail | Textes techniques : « (Obligatoire en habitation (au lot)) », « (à l'immeuble) » pour un appartement |
| P-12 | Propriétaire | Bail de colocation | Référente absente de la liste des colocataires ; pavés juridiques SCI à un particulier |
| P-14 | Propriétaire | Bail | Le propriétaire lui-même, sa SCI et les locataires d'autres biens proposés comme garants |
| P-16 | Propriétaire | Meublé au réel | Un logement loué vide proposé dans la liste des meublés |
| P-17 | Propriétaire | Reprendre mes comptes | « agence = votre gestionnaire / proprietaire = vous » |
| P-21 | Propriétaire | À faire | 13 lignes DPE/ERP identiques ; sur téléphone, l'alerte critique arrive après 2 800 px |
| P-39 | Propriétaire | Bail terminé | La restitution du dépôt (délai que l'écran énonce) est cachée dans le 4e onglet |
| P-22 | Propriétaire | Incident | Un même état écrit de trois façons : « À organiser », « Devis à décider », « Devis reçu » |
| P-23 | Propriétaire | Personnes | 14 grandes cartes sans le logement ni la dette de chacun |
| P-24 | Propriétaire | Abonnement | « 8 biens » (il y en a 5) ; « signature électronique incluse » mais « en préparation » ailleurs |
| P-32 | Propriétaire | Plusieurs | Volets bruts avec le triangle ▶ du navigateur (calibrage) |
| L-02 | Locataire | Mes paiements, 390 px | « 1 200,00 € reçus sur » coupé ; pastille « Paiement partiel · à venir » qui déborde |
| L-04 | Locataire | Mon logement | « Dépôt de garantie — aucun versement enregistré à ce jour » |
| L-08 | Locataire d'une chambre | Accueil, Mon logement | Décrit tout le T4 ; sa chambre n'est jamais nommée |
| P-34 | Propriétaire qui démarre | Tableau de bord | Le guide « Les étapes de ma première location » est un volet fermé sous les zéros |
| A-01 | Artisan | Aujourd'hui, devis | Le client s'appelle « Parc de Karim Benali », pastille « PD » |
| S-01 | Super admin | Historique et sauvegardes | 20 lignes « Accès à une organisation accordé (le rôle est indiqué) » sans le rôle |

### Confort

P-03, P-04, P-06, P-07, P-15, P-18, P-25, P-26, P-27, P-31, P-35, P-36, P-37, P-38, P-41, P-43, P-45, P-48, P-49, P-51, P-53, L-03, L-05, L-07, L-09, L-10, L-11, L-12, A-02,
A-03, A-04, A-07, A-08, S-02, S-03, S-06 (détail plus bas).

### À confirmer

A-05 (la photo d'une mission ne répond jamais : stockage simulé du banc ou défaut ? L'envoi d'une photo de
compte rendu, lui, a fonctionné le 04/12 au soir).

Confirmé depuis par Codex (PRO-11) : dans P-09, le bandeau « aucun lot ne peut passer en disponible » à côté d'un
lot affiché « Disponible ».

## Détail — propriétaire (espace rempli, 1440 px)

**P-19 — Bloquant — À faire — ligne « Devis reçu, à décider — INC-2026-0001 »**
- On voit : à côté de « Traiter », un bouton « Clore ou confier ».
- Pourquoi : un propriétaire direct est seul dans son espace. Depuis la correction `8b60af31`, la fenêtre n'offre plus
  « Confier à » quand on est seul : le bouton promet donc une action qui n'existe pas. Vérifié en l'ouvrant (1440 et
  390 px) : la fenêtre ne propose que « Examiner le devis reçu » et « Clore à la main ». C'est le même défaut que la
  photo du dirigeant, sur un autre écran.
- Correction : chez le propriétaire seul, libellé « Clore » (ou rien), avec la même règle `confierPossible(membres)` ;
  `app/src/app/agence/[orgId]/alertes/liste-alertes.tsx:262-266`.
- Preuve : `captures-claude/P-19-clore-ou-confier-1440.png`, `captures-claude/P-19-fenetre-sans-confier-390.png`.

**P-20 — Bloquant — Tableau de bord et À faire — compteurs**
- On voit : tableau de bord « 24 tâches dans vos logements » et « Voir les 21 autres tâches » ; page À faire
  « 20 À TRAITER », « 2 actions prioritaires », « Toutes les alertes 5 », « Locations 13 ».
- Pourquoi : le propriétaire ne sait plus combien de choses il doit faire ; il ne peut pas vérifier qu'il a fini.
- Correction : un seul nombre, calculé au même endroit, affiché partout ; les sous-compteurs le décomposent (ex.
  « 20 à traiter : 2 loyers, 13 diagnostics, 5 rappels »).
- Preuve : `captures-claude/P-20-quatre-compteurs-1440.png`, `captures-claude/P-01-P-02-tableau-de-bord-1440.png`.

**P-30 — Bloquant (calibrage, toujours présent) — À faire — dates**
- On voit : « Dépassée de 39 j » (rappel d'assurance) et « 31/12/2026 » (relevé futur) dans la même couleur brune ; le
  retard de 39 jours vient sous un retard de 3 jours, sans le mot « en retard ».
- Pourquoi : c'est exactement la photo « retard de 39 jours pareil qu'une tâche future ».
- Cause : chez le propriétaire, la ligne ne garde que le texte de l'échéance et jette sa couleur
  (`liste-alertes.tsx:175`, `afficherEcheance(...)?.texte`), puis applique `.consequence-alerte` à tout.
- Correction : garder la couleur rouge des échéances dépassées, trier par retard décroissant, écrire « En retard de 39
  jours ».
- Preuve : `captures-claude/P-30-retard-et-futur-meme-couleur-1440.png`.

**P-13 — Bloquant — Finances › Loyers**
- On voit : « Attendu 6 677,74 € · Reçu 1 880,00 € · À encaisser 4 797,74 € » pour décembre, dont presque tout n'est pas
  encore dû (le 5). Les impayés réels — Sarah Roux octobre et novembre (1 680 €), Marc Lefebvre (parti) octobre
  (560 €) — n'apparaissent qu'en petit (« 1 680,00 € de dette antérieure ») sur une ligne cachée dans un volet ;
  Marc Lefebvre n'apparaît pas du tout.
- Pourquoi : la première question d'un bailleur est « qui me doit quoi, depuis quand » ; l'écran répond « combien en
  décembre ».
- Correction : en tête de Finances, un bloc « Impayés » (personne, logement, montant, depuis), y compris les baux
  terminés ; « À encaisser » séparé en « en retard » et « pas encore dû ».
- Aussi sur cet écran : la phrase « Ce bouton enregistre un virement. Pour la CAF ou la MSA… » répétée 7 fois ; statut
  « À échoir » (jargon) ; « Comment ça marche » parle de « promu en quittance au solde » et de « l'écriture de recette
  [qui] s'inscrit au livre » ; deux listes côte à côte de styles différents (Patrimoine / Bien) ; « Rénovation et aides »
  rangé sous « Pour mon comptable ».

**P-08 — Bloquant — Biens & locations**
- On voit : « 8 lots » au-dessus d'une liste de 5 biens ; chaque ligne donne le nom, l'adresse, « 1 lot » ou
  « 4 lots ». Rien sur la SCI, l'occupation, l'impayé, le préavis. « Maison des Lilas · 1 lot » sans « Colocation »
  alors que Voltaire l'affiche. Les cartes « Biens » et « Lots » sont de grands cadres pour un seul chiffre.
- Pourquoi : un propriétaire avec une SCI doit voir d'un coup d'œil quel bien est à qui et lequel pose problème.
- Correction : sur chaque ligne, « Détenu par SCI Les Tilleuls », « 3/4 loués », pastille « Impayé » / « Préavis ».
- Preuve : `captures-claude/P-08-biens-1440.png`.

**P-09 — Bloquant — Fiche « Immeuble des Tilleuls »**
- On voit : le détenteur (SCI) n'est pas dans l'en-tête (seulement dans le volet « Bâtiment et dossier ») ; le T3 de
  Sarah Roux est « Loué » sans aucun signe de ses deux mois impayés ; le studio vide ne dit rien de la dette de
  l'ancien locataire. Bandeau « La clé de répartition n'est pas validée : aucun lot ne peut passer en disponible »
  juste au-dessus d'un lot « Disponible » (à confirmer : l'état vient peut-être des données du banc).
- Correction : « Détenu par SCI Les Tilleuls » sous le titre ; pastille « Impayé 1 680 € » sur le lot ; reformuler le
  bandeau pour les lots déjà disponibles.
- Preuve : `captures-claude/P-09-immeuble-sci-1440.png`.

**P-01 — Important — Tableau de bord** : les cartes « Patrimoine » (5 biens) et « Locations en cours » (8) prennent la
hauteur de « Loyers du mois » et restent vides aux deux tiers. **À 768 px (tablette)**, c'est pire : les trois cartes
restent sur trois colonnes, « Loyers du mois » s'écrase sur une quinzaine de lignes (« reçus en / décembre, / toutes /
échéances / confondues ») pendant que les deux autres sont vides aux trois quarts. Correction : cartes courtes en
ligne, ou y mettre l'utile (« 1 lot vide, 1 préavis ») ; « Loyers » pleine largeur sous 1024 px. Preuve :
`captures-claude/P-40-loyers-ecrases-768.png`.

**P-02 — Important — Tableau de bord** : « 24 tâches dans vos logements », lien « Toutes les demandes », page
« À faire ». Correction : un seul mot (« À faire ») partout.

**P-10 — Important — T4 loué par chambres** : pastille « Loué » alors que la chambre 3 est vide ; le résumé ne cite
pas les chambres ; « Modifier le lot » à côté de « Logement » ; deux boutons empilés de largeurs différentes.
Correction : « 2 chambres sur 3 louées », liste des chambres dans le résumé.

**P-11 — Important — Fiche du bail nu** : « Prochaine action » affiche « DPE absent ou expiré (Obligatoire en
habitation (au lot)) » et « ERP … (État des risques, validité 6 mois (à l'immeuble)) » pour un appartement. Bloc
« Garants » : titre deux fois et même explication « carte Cautionnement » deux fois. Correction : « Déposez le DPE du
logement », « Déposez l'état des risques (valable 6 mois) ».

**P-12 — Important — Bail de colocation** : l'en-tête ne nomme que Nora Haddad ; la liste « Colocataires — quote-part
cumulée 0 % » ne contient que Paul et Inès (pas la référente) ; le bloc « Cautionnement » affiche des pavés juridiques
pour une SCI non familiale et l'article 22-1 à un particulier dont ce bien n'est pas en SCI ; bouton « Signature
électronique (en préparation) » visible mais inactif ; l'onglet « Contrat » fait 3 300 px. Correction : n'afficher les
règles SCI que si le bailleur du bail est une SCI ; masquer les boutons inactifs ; liste complète des colocataires.

**P-14 — Important — Listes « Garant » et « Personne » (ajout de colocataire)** : proposent Benali Karim (le
propriétaire), la SCI Les Tilleuls et les locataires des autres biens. Correction : ne proposer que les personnes
« garant » ou sans rôle, avec « Créer une fiche ».

**P-16 — Important — Meublé au réel (LMNP)** : la liste des logements propose « T3 au 2e étage » (loué vide) ; la liste
« Propriétaire » propose la SCI, qui ne détient aucun meublé. Correction : ne lister que les logements meublés et
leurs détenteurs.

**P-17 — Important — Reprendre mes comptes** : colonne « Détenteur du dépôt (agence = votre gestionnaire /
proprietaire = vous) » montrée à un propriétaire direct (`app/src/lib/reprise-soldes.ts:30`). Correction : chez le
propriétaire, pas de choix (c'est lui).

**P-21 — Important — À faire › Locations** : 8 lignes « DPE absent ou expiré » et 5 « ERP absent ou expiré », chacune
avec « Résoudre », surtitre « SUR UN BAIL » même pour « Immeuble des Tilleuls ». Les pastilles « Critiques / Normales /
Informatives » sont sous cette liste alors qu'elles ne filtrent que la liste du dessous. **À 390 px**, chaque ligne
fait environ 125 px : la mise en demeure **critique** du syndic n'arrive qu'à 2 800 px du haut d'une page de 3 700 px
(plus de trois écrans de défilement). Correction : une ligne « Diagnostics à déposer : 8 DPE, 5 états des risques »
qui s'ouvre, et les alertes critiques en tête. Preuve : `captures-claude/P-21-P-30-critique-a-2800px-390.png`.

**P-22 — Important — Incident** : pastille « À organiser », carte de liste « Devis à décider », bloc « Devis reçu »
pour le même état ; « Corriger l'urgence » et « Clôturer l'incident » en panneaux pleine largeur au même poids que
« Examiner les devis reçus ». Correction : un seul libellé d'état (« Devis à choisir ») ; actions secondaires en lien.

**P-23 — Important — Personnes** : une carte de 110 px par personne (14 fiches ≈ 2 000 px), sans le logement ni la
situation (Sarah Roux doit 1 680 €, Marc Lefebvre 560 € : rien). Correction : liste compacte « Nom — logement — à jour
/ doit X € ».

**P-24 — Important — Mon abonnement** : « Abonnement Gerimmo · 8 biens en gestion » (5 biens, 8 logements) sur l'écran
qui fixe le prix ; « Inclus : la signature électronique » alors que la fiche du bail dit « (en préparation) ».

**P-32 — Important (calibrage, toujours présent)** : volets avec le triangle ▶ brut du navigateur : « Réception des
loyers et demandes prioritaires » (tableau de bord), « D'où vient ce total ? », « Voir les 8 loyers de décembre »
(Finances), « Corriger l'urgence », « Clôturer l'incident » (incident).

**P-39 — Important — Bail terminé (Marc Lefebvre, fin le 31/10)** : « Prochaine action » ne cite que l'impayé, sans
bouton. La restitution du dépôt de garantie — l'écran dit lui-même « 1 mois si la sortie est conforme, 2 mois
sinon », à compter de la remise des clés — est dans le quatrième onglet « Départ » (« Démarrer la restitution »), et
n'apparaît pas dans À faire. Correction : en « Prochaine action », « Restituer le dépôt (520 €) avant le … », avec le
bouton.

**Confort**
- P-03 Tableau de bord : seul « Confirmer les loyers reçus » est souligné parmi les trois tâches.
- P-04 « Loyers du mois » : « Reçu 1 880,00 € » puis « 1880,00 € reçus en décembre, toutes échéances confondues ».
- P-06 « Nos articles et conseils » et carte « Journal — Actualités et conseils pour votre location » : deux entrées
  pour la même chose ; « votre location » s'adresse à un locataire.
- P-07 Menu : Incidents et Carnet d'artisans ont la même icône.
- P-15 Le même propriétaire s'écrit « Karim Benali », « Benali Karim » et « Benali » ; les locataires « Nom Prénom »
  (« Petit Julien » se lit mal) sauf sur À faire et Messages (« Sarah Roux », « Hugo Durand »).
- P-18 Sécurité du compte / Mes données : « Demandez-la à votre gestionnaire », « votre propriétaire ou gestionnaire
  reste le responsable de traitement » (écrit pour un locataire) ; Aide : « Mon compte / hors organisation ».
- P-25 Revenus 2026 : l'année se choisit deux fois (pastille et liste).
- P-26 Statistiques : trois cartes « Pas encore mesurable » ; « Qui paie — répartition des imputations ».
- P-27 Carnet d'artisans : « Historique des interventions » vide alors qu'un devis attend ; formulaire d'invitation
  affiché en entier sous un bouton « + Inviter un artisan ».
- P-31 (calibrage) Tableau de bord : même icône presse-papiers pour la mise en demeure, l'impayé et les loyers.
- P-37 Tableau de bord à 390 px : « À faire maintenant » sur deux lignes à côté d'une pastille « 24 tâches dans vos
  logements » elle aussi sur deux lignes ; la mise en demeure y affiche « Échéance : 01/12/2026 » quand À faire dit
  « Dépassée de 3 j ».
- P-38 Biens à 390 px : la liste des biens est entourée d'un épais trait doré absent à 1440 (à confirmer : trait de
  focus ?).

## Détail — propriétaire qui démarre (en cours : 1 bien, bail en brouillon ; neuf : rien)

**P-33 — Bloquant (calibrage, toujours présent) — Tableau de bord « en cours »**
- On voit : « Loyers du mois » : « Attendu 0,00 € », « Reçu 0,00 € », « À encaisser 0,00 € », « Aucun loyer attendu
  ce mois-ci », « 0,00 € reçus en décembre, toutes échéances confondues » ; à côté, « Patrimoine 1 bien · 1 lot » et
  « Locations en cours 0 · 0 lot occupé » en grands cadres vides. Finances : trois montants à 0,00 € puis
  « Exporter en PDF / en CSV » d'une période vide.
- Pourquoi : ce sont exactement deux photos du dirigeant (« zéro cinq fois », « Patrimoine en grand cadre vide »). Un
  propriétaire qui démarre voit d'abord des zéros au lieu de sa prochaine étape.
- Correction : sans loyer attendu, une seule ligne « Aucun loyer ce mois-ci — finalisez le bail pour lancer le
  premier » à la place des trois cartes ; masquer les exports d'une période vide.
- Preuve : `captures-claude/P-33-zeros-et-cadres-vides-en-cours-1440.png`.

**P-34 — Important — Tableau de bord « en cours »** : le guide « Les étapes de ma première location » (que le neuf
voit en tête, « 0 / 6 étapes ») devient un volet fermé sous les cartes à zéro dès le premier bien, alors que la
première location n'est pas finie. Correction : garder le guide en tête jusqu'à la première quittance.

**Confort**
- P-35 Neuf, 390 px : l'encadré ouvert « À savoir sur vos envois » occupe un écran entier alors qu'il n'y a encore ni
  bien ni locataire.
- P-36 Neuf : Finances montre les filtres Patrimoine / Bien / Année au-dessus de « Vos finances commencent avec votre
  premier bien » ; À faire renvoie à « Diagnostics et pièces à compléter : Mes lots » sans aucun lot.

Vérifié sans défaut notable : « Votre parc est vide », « Rien à traiter », « Commençons votre première location ».

## Détail — locataire (390 px d'abord, puis 1440)

**L-01 — Bloquant — Colocation à bail commun (Nora Haddad, référente)**
- On voit : « Il reste 600,00 € à régler », « Loyer 1 650 € + 150 € », « Mon logement » : la maison entière. Nulle part
  « vous êtes 3 colocataires (Paul Moreau, Inès Garcia) », ni la part de chacun, ni que le reste dû est commun.
- Pourquoi : la colocataire croit devoir 600 € seule, ou ne comprend pas pourquoi on lui réclame le loyer des autres.
- Correction : bloc « Votre colocation » (colocataires, part de chacun, reste dû commun et solidaire).
- Preuve : `captures-claude/L-01-L-02-colocation-paiements-390.png`.

**L-06 — Bloquant — Locataire parti (Marc Lefebvre, bail terminé il y a 34 jours, octobre impayé)**
- On voit : accueil « Votre bail n'est pas encore actif. Aucun bail actif n'est encore visible dans votre espace. Votre
  bailleur doit vérifier votre dossier et activer le bail quand il est prêt. » ; « Mes paiements » affiche pourtant
  « Loyer restant à régler 560,00 € ».
- Pourquoi : c'est le message d'un nouveau locataire. L'ancien locataire ne sait ni qu'il doit 560 €, ni où en est son
  dépôt de garantie. Le changement d'état « départ » fait partie des règles d'audit (AGENTS.md).
- Correction : accueil « Votre location est terminée depuis le 31/10 » + reste dû + état du dépôt de garantie +
  documents de fin de bail.
- Preuve : `captures-claude/L-06-locataire-parti-accueil-390.png`, `captures-claude/L-06-locataire-parti-paiements-390.png`.
- Relève de 22 h 31 : **inchangé après la finalisation du décompte** — le décompte (« Restant dû 560,00 € ») n'est
  visible que dans « Paiements », sous les quittances ; l'accueil dit toujours « pas encore actif »
  (`captures-claude/L-06-accueil-inchange-apres-decompte-390.png`).

**L-03 — Confort (n'est plus bloquant) — Mes paiements** : six mois « Payé », chacun avec « Document en préparation ».
- Cause trouvée : mon jeu de données avait créé l'espace du propriétaire **sans adresse e-mail**. À l'inscription
  réelle, l'e-mail est toujours enregistré (fonction de création d'espace). Après correction du banc, la locataire
  voit ses 6 quittances et son reçu, et « 7 documents disponibles » (vérifié à 390 px ;
  `captures-claude/L-03-quittances-visibles-apres-correction-du-banc-390.png`).
- Ce qui reste, en confort : si une information obligatoire manque un jour, le propriétaire ne reçoit **aucune tâche**
  ; il ne l'apprend qu'en ouvrant une quittance, qui dit « à renseigner dans profil de l'organisation » (mot
  d'agence, sans lien). Correction : une tâche « Complétez votre profil pour que vos quittances partent », avec lien.

**L-02 — Important — Mes paiements à 390 px** : « 1 200,00 € reçus sur » est coupé (le total disparaît) ; la pastille
« Paiement partiel · à venir » passe sur deux lignes et chevauche le montant ; « partiel » et « à venir » se
contredisent. Preuve : `captures-claude/L-01-L-02-colocation-paiements-390.png`.

**L-04 — Important — Mon logement** : « Dépôt de garantie 1 650,00 € — aucun versement enregistré à ce jour » pour un
dépôt versé en 2024, avant Gerimmo. Inquiétant et faux pour le locataire. Correction : ne rien dire tant que le
bailleur n'a pas repris l'historique, ou « versé à l'entrée ».

**L-08 — Important — Locataire d'une chambre (Thomas Nguyen)** : accueil et « Mon logement » décrivent le T4 entier
(82 m², 4 pièces, « Bail colocation ») ; sa chambre n'est jamais nommée. Preuve :
`captures-claude/L-08-chambre-logement-390.png`.

**Confort**
- L-05 Mes demandes : pastille et frise « Artisan recherché » alors que « 1 devis reçu » juste en dessous ;
  « (Joint vétuste : à la charge du bailleur.) » entre parenthèses doublées.
- L-07 Locataire parti : « Disponible dès que octobre 2026 sera soldé » (« dès qu'octobre »).
- L-09 Locataire chambre : « À faire en priorité : 540,00 € à régler » et plus bas « ✓ À jour » pour la même
  échéance pas encore due.
- L-10 1440 px : carte « Mon bailleur » seule sur sa rangée ; boutons « Mes documents » / « Écrire à mon bailleur » en
  double des cartes ; en-tête « Haddad Nora » et accueil « Bonjour Nora ».

## Détail — artisan (1440 px)

**A-01 — Important** : le client propriétaire direct s'appelle « Parc de Karim Benali » (nom interne de l'espace)
dans Aujourd'hui, Demandes de devis et le détail du devis, avec la pastille « PD » (initiales de « Parc De »).
Correction : « Karim Benali — propriétaire ». Preuve : `captures-claude/A-01-parc-de-1440.png`.

**Confort**
- A-02 Détail d'un devis envoyé : sous-titre « Votre demande de devis » alors que c'est la demande du client.
- A-03 Clients externes : « Exporter mon activité (fichier JSON, sans les discussions ni les pièces jointes) ».
- A-04 Aujourd'hui, Demandes de devis : cartes d'une demi-largeur, moitié droite vide.

**À confirmer** — A-05 Fiche d'une mission : la page s'affiche en 125 ms, mais la vignette photo
(`/artisan/missions/<id>/photos/<id>`) ne répond jamais (requête pendante plus d'une minute) ; la page ne finit donc
pas de charger. Peut venir du stockage simulé du banc ; sinon la route doit répondre une erreur au lieu de pendre.

## Détail — super admin (1440 et 390 px)

Hors défauts : le bandeau rouge « L'alerte quotidienne n'est jamais partie » et « 18 points nécessitent votre
attention » viennent du banc (aucun service externe branché). La bulle « Aide et retours » qui semble recouvrir les
cartes sur les photos pleine page est un artefact : vérifié sur un vrai écran 390 × 844, elle reste cachée tant qu'on
n'est pas en bas de page.

**S-01 — Important — Historique et sauvegardes › Actions sur les comptes** : une vingtaine de lignes identiques
« Accès à une organisation accordé (le rôle est indiqué) · Parc de Karim Benali » : la parenthèse annonce le rôle mais
ne le donne pas ; le journal ne permet pas de savoir qui a reçu quel accès. Correction : écrire le rôle et la personne.

**Confort**
- S-02 Clients et abonnements : un volet brut « ▶ Détails du client » sous chaque client (même défaut que P-32).
- S-03 Fiche d'une organisation : carte « Parrainage » vide à côté de « Parc immobilier » ouvert.
- S-06 « Comptes rattachés » : un « 7 » seul avant la liste ; Sécurité et conformité : 3 liens qu'on ne distingue pas
  du texte (contrôle automatique).

## Action vérifiée de bout en bout : « J'ai reçu le loyer » (propriétaire, 1440 px)

Le propriétaire confirme le loyer d'octobre de Sarah Roux (T3 1er étage, 840 €) depuis « À faire », puis je
recharge et je relis chaque compteur.

- Enregistrement : oui. Message « Paiement inscrit dans vos comptes. Quittance créée ». Après rechargement, la ligne
  d'octobre a disparu et novembre est proposé.
- Compteurs : « À faire » passe de 20 à 19, « 2 échéances » à « 1 échéance » ; la tâche du tableau de bord dit
  « 1 échéance à vérifier » ; Finances ajoute les 840 € aux « reçus en décembre », avec l'explication « D'où vient ce
  total ? ». Cohérent. Le total « 24 tâches » du tableau de bord ne bouge pas (une tâche reste une tâche) : c'est
  P-20, pas un nouveau défaut.
- Chez la locataire (colocation, même espace) : les quittances sont visibles une fois le banc corrigé (voir L-03).

**P-41 — Confort — formulaire de confirmation** : le bouton dit « Confirmer et envoyer la quittance » même quand la
quittance ne pourra pas partir (information manquante) ; on l'apprend après coup par « Informations à compléter
avant la mise à disposition », sans dire laquelle ni où. Correction : prévenir avant, nommer l'information, mettre
le lien.

**P-28 — Important (confirmé) — Documents du propriétaire** : « Aucun document pour l'instant. Baux, diagnostics et
justificatifs déposés ailleurs dans l'application se retrouvent ici tout seuls », alors que l'espace a 53
quittances. Cause (code) : la page lit seulement les fichiers déposés (`documents_courants`) ; les quittances n'y
sont jamais. Le locataire, lui, les voit dans « Mes documents ». Correction : lister les quittances et reçus dans
Documents (filtre « Quittances »), ou dire clairement « Vos quittances sont dans Finances », avec le lien. Preuve : `captures-claude/P-28-documents-vides-1440.png`.

## Action vérifiée de bout en bout : « Retenir ce devis » (propriétaire, artisan, locataire)

Le propriétaire ouvre l'incident de fuite (devis de 203,50 € reçu), clique « Examiner les devis reçus », puis
« Retenir ce devis ». Je recharge, puis je me connecte comme l'artisan et comme la locataire (390 px).

- Enregistrement : oui. Chez le propriétaire, « Devis retenu — 203,50 € », « Confiée — l'artisan n'a pas encore
  répondu », « À traiter » passe de 1 à 0.
- Chez l'artisan : « Missions à accepter (1) — Accepter ou refuser » et son devis marqué « Devis retenu ». Juste.
- Chez la locataire : « Artisan retenu — Il confirme sa venue. Vous recevrez ensuite des créneaux ». Juste.
- Les trois rôles disent la même étape avec des mots adaptés : bon point.

**P-42 — Important — Retenir un devis** : un seul clic engage 203,50 € ; aucune fenêtre ne rappelle le montant,
l'artisan et qui paie, et aucun message ne confirme (la page change, c'est tout). À l'inverse, **refuser** un devis
demande deux temps et un motif. Le geste qui engage de l'argent est donc le moins protégé. Correction : une
confirmation courte « Retenir le devis de 203,50 € de E2E Plomberie Dubois ? À votre charge. » puis un message
« Devis retenu, l'artisan est prévenu ». Code : `BoutonRetenirDevis`,
`app/src/app/agence/[orgId]/incidents/formulaires-artisan.tsx:247-266`.
Preuve : `captures-claude/P-42-retenir-le-devis-en-un-clic-1440.png`.

## Action vérifiée de bout en bout : l'incident jusqu'à la clôture (artisan 390 px, locataire 390 px, propriétaire 1440 px)

Suite du devis retenu : l'artisan accepte la mission, propose trois créneaux ; la locataire en choisit un ;
l'artisan démarre, envoie la photo et le compte rendu ; le propriétaire clôt ; l'artisan ouvre sa facture.

- Chaque étape s'enregistre et se relit après rechargement chez les trois rôles. Le rendez-vous (mardi 15/12,
  9 h – 11 h) est le même chez l'artisan, la locataire et le propriétaire. La locataire voit « Clos » et le compte
  rendu ; l'artisan peut encore déposer sa facture après la clôture. Le tableau de bord passe de 24 à 22 tâches.
- Un faux défaut écarté : une première fois, la locataire voyait « 10 h – 12 h » pour un créneau proposé à
  « 9 h – 11 h ». Cause : le navigateur d'essai était à l'heure UTC, et l'heure est convertie par le navigateur.
  Refait avec un navigateur à l'heure de Paris : « 9 h – 11 h » partout. Risque résiduel, faible : un artisan dont le
  téléphone n'est pas à l'heure de Paris décalerait ses créneaux.

**P-44 — Important — Travaux déclarés faits avant le rendez-vous** : l'artisan a pu démarrer, rendre compte et
facturer le 04/12 pour un rendez-vous fixé au 15/12. On le lui dit (« l'écart sera inscrit au dossier »), mais chez
le propriétaire rien ne le signale : il voit « Intervention réalisée », des dates en petit, et peut clore. Correction :
une ligne visible « Compte rendu déposé 11 jours avant le rendez-vous convenu : vérifiez avec le locataire avant de
clore ». Preuve : `captures-claude/P-44-travaux-declares-avant-le-rendez-vous-1440.png`.
*Nuance (relève de 21 h 39)* : au moment de **valider la facture**, le propriétaire est bien averti (« L'artisan a
déclaré l'intervention terminée avant le rendez-vous confirmé avec le locataire : contrôlez le travail avant de
valider ») — `captures-claude/P-44-alerte-a-la-validation-de-la-facture-1440.png`. L'argent est donc protégé ; reste
que la **clôture** de l'incident, elle, se fait sans cet avertissement. P-44 reste « Important », pour la clôture.

**A-06 — Important — « l'agence » chez l'artisan d'un propriétaire** : sur la facture, « l'écart … sera inscrit au
dossier, et l'agence le lira avant de la valider », alors que le client est Karim Benali, propriétaire direct.
Même famille que la photo du dirigeant. Code : `app/src/lib/rendez-vous-anticipe.ts:37`. Correction : « votre
client ». Preuve : `captures-claude/A-06-agence-chez-l-artisan-d-un-proprietaire-390.png`.

**A-07 — Confort — L'artisan lit son propre rôle à la troisième personne** : « Prochaine action : Déposer ma
facture — à faire par : Artisan ». Correction : « à faire par vous ».

**P-45 — Confort — Clôture sans retour** : « Clôturer l'incident » ne demande rien et n'affiche aucun message ; la
page change, c'est tout.

**P-43 — Confort — Libellé d'étape chez le propriétaire** : après avoir retenu le devis, la liste dit « Artisan
sollicité », le même mot qu'avant le devis ; le locataire lit « Artisan retenu ». Correction : « Devis retenu,
l'artisan doit confirmer ».

## Action vérifiée : départ du locataire, début de la restitution (propriétaire, 1440 px)

Bail du T2 2e étage (Léa Fontaine, 690 €, préavis jusqu'au 30/12). Onglet « Départ » : remise des clés le 04/12,
« Démarrer la restitution ». Enregistré et relu après rechargement ; la page propose ensuite les retenues et
« Finaliser le décompte » (non cliqué). La locataire n'a pas de compte dans le banc : sa vue n'est pas testée.

**P-46 — Important — Dépôt à 0 € sans avertissement** : le décompte part de « Dépôt encaissé 0,00 € » alors que le
bail prévoit 640 € (et que la fiche du bail demande d'« encaisser le dépôt »). Le 0 € vient de mon jeu de données
(bail de 2020, dépôt jamais saisi) ; mais l'écran ne signale pas l'écart avec le contrat, et le solde annoncé en
découle : « −667,74 € créance locataire » au lieu d'environ −27 €. Un propriétaire qui a repris un ancien bail
tombera dans ce cas. Correction : « Le bail prévoit 640 € de dépôt, aucun versement n'est enregistré : indiquez-le
avant de finaliser. » Code : `app/src/app/agence/[orgId]/baux/[bailId]/formulaire-restitution.tsx:186-189`.

**P-47 — Important — « Impayés » avant l'échéance** : les 667,74 € « impayés imputés » sont le loyer de décembre au
prorata (690 € × 30/31), dû le 5 décembre ; le 4, il n'est pas impayé. Dans un solde de tout compte remis au
locataire, le mot compte. Correction : séparer « Loyers échus non payés » et « Loyer restant dû jusqu'à la fin du
préavis ».

**P-48 — Confort — Le solde sous le mauvais titre** : la quatrième case s'intitule « Délai légal (2 mois) » et
affiche le solde (« −667,74 € créance locataire »). Correction : deux cases, « Solde » et « À restituer avant le … ».

Preuve des trois : `captures-claude/P-46-P-47-P-48-decompte-de-sortie-1440.png`.

## Action vérifiée de bout en bout : la facture de l'artisan jusqu'au règlement (artisan 390 px, propriétaire 1440 px)

Relève de 21 h 39, banc local, données fictives, aucun paiement réel. Mission 72adfb99 (incident INC-2026-0001, clos).

1. **L'artisan dépose sa facture** (n° AUD-F-0001, 203,50 € prérempli depuis le devis retenu, PDF fictif) :
   « Facture n° AUD-F-0001 enregistrée » ; « Ma facturation » affiche 203,50 € « En attente de validation ».
2. **Le propriétaire la voit** dans « Alertes » (« Facture à valider — INC-2026-0001 ») et sur l'incident, en tête :
   « Ce qu'il vous reste à faire : Vérifier la facture avant règlement ». Le bouton ouvre la bonne carte, avec
   l'avertissement de P-44, le lien vers la pièce, un champ « Résultat du contrôle » et « Valider » / « Refuser ».
   Le texte dit clairement que valider ne déclenche aucun paiement.
3. **Il valide** : la carte passe à « Validée, à régler » et propose « Déclarer un règlement » (montant prérempli,
   date du jour, moyen, référence visible de lui seul).
4. **Il déclare le virement** : « Règlement de 203,50 € enregistré et écrit au journal comptable. Aucun paiement
   bancaire n'a été effectué par Gerimmo ; l'artisan est prévenu. » La carte passe à « Réglée » ; Finances montre la
   dépense « Travaux −203,50 € » datée du règlement ; l'alerte disparaît ; il ne reste que « Noter E2E Plomberie
   Dubois ».
5. **L'artisan le lit** : « Réglée selon votre client — vérifiez la réception · Réglée le 04/12/2026 par virement
   (déclaré par votre client) ».

Verdict : **le parcours marche et les textes protègent bien l'argent**. Deux défauts mineurs :

**P-49 — Confort — Un conseil périmé sur une facture réglée** : après validation puis règlement, l'encadré jaune dit
toujours « contrôlez le travail avant de valider ». Correction : après la décision, le passer au passé (« Vous avez
validé le 04/12 malgré l'écart de dates ») ou le replier. Preuve :
`captures-claude/P-49-conseil-perime-sur-facture-reglee-1440.png`.

**A-08 — Confort — « 1 facture à valider » chez l'artisan** : sous « En attente de validation », la ligne « 1 facture
à valider » laisse croire que c'est à l'artisan d'agir, alors qu'il attend son client. Correction : « 1 facture en
attente de votre client ». Preuve : `captures-claude/A-08-facture-deposee-1-facture-a-valider-390.png`.

## Action vérifiée de bout en bout : finaliser le décompte de sortie, puis le lire chez le locataire parti

Relève de 22 h 31, banc local, données fictives, aucun envoi. La locataire du bail en préavis (5f2e933f) n'a pas de
compte : le parcours est fait sur le bail terminé de « locataire.parti » (1f6c778d, fin le 31/10/2026, 520 € de dépôt
prévu au bail, aucun versement enregistré, octobre impayé : 560 €).

1. **Démarrer la restitution** (onglet « Départ ») : le champ « Remise des clés » propose **la date du jour (04/12)**
   alors que le bail est fini depuis le 31/10 ; je l'ai corrigé à la main. Aucun message de confirmation ; la carte
   change. Décompte : Dépôt encaissé 0,00 € · Impayés imputés 560,00 € · Retenues 0,00 € · « Délai légal (2 mois) :
   −560,00 € créance locataire » (P-48 retrouvé). Le rappel de l'article 1731 du Code civil (pas d'état des lieux
   d'entrée) est clair.
2. **Finaliser le décompte** : une fenêtre claire (« Solde arrêté : −560,00 € … Une fois finalisé, le décompte est
   figé … Gerimmo ne produit pas de décompte rectificatif »). Mais **elle ne rappelle pas que le bail prévoit 520 € de
   dépôt, jamais enregistré** — la fiche « Dépôt de garantie » le dit pourtant (« Reste dû 520,00 € à percevoir »).
   C'est P-46, cette fois au moment **irréversible** (`captures-claude/P-46-finalisation-sans-rappel-du-depot-prevu-1440.png`).
3. **Après** : « Décompte finalisé le 04/12/2026. Solde de tout compte : −560,00 € », « Générer le décompte PDF »,
   « Envoyé au locataire le … / Décompte envoyé » ; alerte « Solde de tout compte : créance sur le locataire ». La date
   de suppression des pièces passe du 31/10/2030 au 04/12/2029 : c'est la règle (une restitution en cours retient le
   compteur jusqu'à douze mois ; finalisée, les trois ans partent de son émission), pas un défaut.
4. **Le locataire parti** voit, dans « Paiements », une carte nette « Votre dépôt de garantie · Décompte établi » :
   Dépôt versé 0,00 € · Loyers et charges restés dus − 560,00 € · Restant dû 560,00 € · vétusté jamais facturable ·
   « Écrivez à votre bailleur » (`captures-claude/L-11-decompte-lu-par-la-locataire-partie-390.png`). Son accueil, lui,
   ne bouge pas (L-06).

Verdict : **le parcours marche**, les textes juridiques sont justes ; trois risques ou défauts :

**P-46 — proposé en bloquant** : voir plus haut ; à la finalisation, le décompte se fige sur un dépôt à 0 € sans un mot
sur les 520 € prévus au bail. Correction : dans la fenêtre, « Le bail prévoit 520 € de dépôt ; aucun versement
n'est enregistré. Confirmez qu'il n'a jamais été versé, ou enregistrez-le avant de finaliser. »

**P-50 — Important — La remise des clés proposée au jour même** : pour un bail terminé, le champ propose aujourd'hui ;
le délai légal (et la date limite de restitution) en découle. Correction : proposer la date de fin du bail ou de
l'état des lieux de sortie, et l'écrire à côté.

**P-51 — Confort — Le propriétaire ne sait pas que le locataire voit déjà le décompte** : après la finalisation, il lit
« Envoyé au locataire le … / Décompte envoyé » comme si rien n'était parti, alors que la carte est déjà dans l'espace
du locataire. Correction : « Votre locataire le voit déjà dans son espace ; indiquez ici l'envoi du courrier
recommandé si vous en faites un » (`captures-claude/P-48-P-51-decompte-finalise-1440.png`).

**L-11 — Confort — « Attestation de bon paiement : disponible après le premier loyer réglé du bail en cours »** chez
une locataire qui n'a plus de bail en cours. Correction : la masquer, ou dire pourquoi elle n'est pas proposée.

## Clavier seul et réduction des animations (relève de 23 h 24)

Banc local, Chromium, Tab / Maj+Tab / Entrée / Échap / flèches, sans souris. Rien n'a été validé ni enregistré.

| Fenêtre | Résultat |
|---|---|
| Locataire, « Tout mon logement en un coup d'œil » (390 px) | **vérifié** : atteint au 10e Tab, anneau de focus visible ; à l'ouverture, le focus va sur « Fermer » ; 25 Tab sans jamais sortir de la fenêtre, anneau partout ; Échap ferme et rend le focus au bouton d'origine (`captures-claude/clavier-apercu-logement-focus-sur-fermer-390.png`). Le lien « Mon bailleur » (14 px de haut) est dans une phrase : admis. |
| Propriétaire, « J'ai reçu le loyer » dans Alertes (1440 px) | **défaut** P-52 : atteint au 18e Tab, anneau visible ; mais à l'ouverture le focus tombe sur la page (le bouton disparaît, rien ne prend sa place). Au clavier, Tab repart bien dans le formulaire ; un lecteur d'écran, lui, n'annonce rien. Échap ne referme pas le formulaire, « Annuler » oui (ce n'est pas une fenêtre : admis). |
| Propriétaire, fiche du bail, onglets (1440 px) | **vérifié** : l'onglet actif est atteint au 22e Tab, les flèches passent d'un onglet à l'autre (modèle attendu). |
| Propriétaire, « Finaliser le décompte » (1440 px) | **vérifié, exemplaire** : à l'ouverture, le focus va sur « Fermer », pas sur « Finaliser » ; Tab tourne entre Annuler, Finaliser et Fermer sans sortir ; Échap ferme et rend le focus au bouton (`captures-claude/clavier-finaliser-le-decompte-focus-sur-fermer-1440.png`). |
| Réduction des animations, accueil locataire (390) et propriétaire (1440) | **vérifié** : chez le locataire, quatre apparitions de 0,32 à 0,36 s ; avec « réduire les animations », aucune. Chez le propriétaire, aucune animation en cours. Aucune vidéo. |
| Locataire, formulaire « Signaler un problème » (390 px, relève de 02 h 43) | **vérifié, exemplaire** : le premier Tab montre « Aller au contenu » en haut à gauche, Entrée mène au contenu ; les sept champs puis le bouton d'envoi dans l'ordre de lecture, chacun nommé par son libellé, anneau de 3 px partout ; le choix des photos (champ caché) montre l'anneau sur tout son cadre ; listes déroulantes aux flèches ; Maj+Tab revient en arrière ; aucun champ ne passe sous la barre du bas. Aucun envoi (`captures-claude/clavier-signaler-aller-au-contenu-390.png`, `captures-claude/clavier-signaler-photos-focus-390.png`). Sans ce lien, huit Tab (logo, cinq onglets du bas, Urgence, Mon compte) précèdent le formulaire : admis, puisque le lien existe. Un écart vu au premier passage (« Dans quelle pièce ? » à moitié sous la barre du bas) venait d'une mesure prise pendant l'apparition de l'encart « Qui paiera » : écarté. |

**P-52 — Important (lecteur d'écran) — Le focus se perd à l'ouverture de « J'ai reçu le loyer »** : correction, à
l'ouverture, placer le focus sur le titre du formulaire ou sur le premier champ (« Montant reçu ») ; à « Annuler »,
le rendre au bouton. Preuve : `captures-claude/P-52-loyer-focus-perdu-a-l-ouverture-1440.png`. Non testé : un vrai
lecteur d'écran (NVDA, VoiceOver).

« Retenir ce devis » n'ouvre pas de fenêtre (un clic suffit, c'est P-42) : au clavier, il n'y a rien à essayer au-delà du
bouton lui-même.

**A-09 — Important (clavier et lecteur d'écran) — Ajouter ou retirer une ligne de devis** (relève de 03 h 32, artisan,
390 px, demande « à chiffrer » de l'agence Alpha, rien envoyé : aucune requête d'écriture pendant l'essai). Le
parcours jusqu'à la première ligne est bon (« Aller au contenu », étapes, diagnostic, « Mes lignes gardées », puis
« Ligne 1 : prestation », chaque champ nommé « Ligne 1 : quantité », « … : prix unitaire HT », « … : TVA », anneau de
3 px partout). Mais :
- **Ajouter** : Entrée sur « Ajouter une prestation ou fourniture » crée la ligne 2 et **laisse le focus sur le
  bouton**, que la nouvelle ligne pousse sous le bas de l'écran (à 1 169 px pour 844 de haut) : à l'écran, on voit
  encore la ligne 1 et pas d'anneau ; il faut cinq Maj+Tab pour atteindre « Ligne 2 : prestation ». Seul le total
  (« Total HT : À compléter… ») est annoncé, rien ne dit « ligne 2 ajoutée ».
- **Retirer** : Entrée sur « Retirer cette ligne » supprime la ligne et **perd le focus** (il tombe sur la page) ; Tab
  repart bien sur « Ajouter… », mais un lecteur d'écran n'annonce rien.
Correction : après l'ajout, placer le focus dans « Ligne N : prestation » de la nouvelle ligne ; après un retrait, sur
la prestation de la ligne précédente (ou sur « Ajouter… ») ; annoncer « Ligne 2 ajoutée » / « Ligne retirée ».
Critère : au clavier seul, saisir trois lignes et en retirer une sans Maj+Tab ni perte de focus. Preuve :
`captures-claude/A-09-ajout-de-ligne-focus-hors-ecran-390.png`.

**Assistant « Ajouter un bien », propriétaire (390 px, relève de 04 h 20)** — rien enregistré, aucune requête
d'écriture.
- Propriétaire **neuf** : l'assistant s'ouvre d'abord sur ses coordonnées de bailleur (adresse, code postal, ville,
  e-mail, puis « Enregistrer et créer mon bien »). Au clavier : ordre juste, libellés, anneau ; non enregistré, donc
  la suite n'a pas été vue avec ce compte.
- Propriétaire **en cours** : **vérifié, exemplaire** pour le passage d'étape. Les champs de l'étape 1 (nom, type,
  adresse, code postal, ville, commune, année, copropriété, zone tendue, parties communes, accès internet) sont nommés
  et entourés ; « Suivant » vérifie les champs, puis porte le focus sur le titre de l'étape 2 (« Le lot ») ; « Précédent »
  le ramène sur « Bâtiment » ; « Créer le lot et continuer » atteint, non pressé
  (`captures-claude/clavier-assistant-bien-etape-2-390.png`).

**P-53 — Confort — Le champ refusé passe sous l'en-tête** : avec un code postal mal saisi, « Suivant » renvoie bien
sur le champ, avec la bulle « Cinq chiffres, par exemple 75011 », mais la page le remonte tout en haut : le champ est
à moitié caché sous l'en-tête fixe, son libellé « Code postal » entièrement. Même effet en remontant avec Maj+Tab.
Correction : réserver la hauteur de l'en-tête lors des défilements automatiques (`scroll-padding-top` sur la page,
comme c'est déjà fait en bas pour la barre d'onglets). Critère : un champ refusé apparaît avec son libellé, sous
l'en-tête. Preuve : `captures-claude/P-53-champ-refuse-sous-l-en-tete-390.png` (la bulle est en anglais parce que le
navigateur d'essai l'est ; un navigateur français l'affiche en français).

**Double authentification du super admin (1440 et 390 px, relève de 05 h 10)** — connexion au clavier (e-mail, mot de
passe, Entrée : correct), puis configuration du code sur le banc local, avec une clé de test.
- **Vérifié** : chaque élément atteint avec l'anneau de 3 px ; le volet « Saisir une clé à la place du QR code » s'ouvre
  à Entrée ; le champ « Code à six chiffres » refuse les lettres (« 12ab » devient « 12 ») et le bouton reste
  désactivé tant qu'il n'y a pas six chiffres ; le message d'erreur est annoncé (« Ce code est incorrect ou a expiré.
  Utilisez le code actuel de votre application. », zone d'alerte) ; le bon code, validé par Entrée, ouvre l'espace.
- Le volet « Saisir une clé… » ne fait que 17 px de haut et « Se déconnecter » 20 px : cibles petites, admis pour des
  liens dans le texte, à agrandir si l'écran est repris.

**S-07 — Important (clavier et lecteur d'écran) — Le focus se perd pendant la configuration du code** :
- après Entrée sur « Configurer mon application », le bouton disparaît et le focus tombe sur la page ;
- après un **mauvais code**, le champ est vidé et le focus tombe aussi sur la page ; le **Tab suivant mène à « Annuler
  la configuration »** (le bouton « Activer » est désactivé, le champ est déjà passé) : un Entrée de trop annule toute
  la configuration.
Correction : après « Configurer », placer le focus sur le titre de l'étape (« Ajoutez Gerimmo à votre application ») ; après un mauvais
code, le remettre dans le champ du code, relié au message d'erreur. Critère : au clavier seul, se tromper de code puis
retaper le bon sans Maj+Tab. Preuve (clé de test masquée) : `captures-claude/S-07-mauvais-code-focus-perdu-390.png`.

## Panne et réseau lent (relève de 00 h 14, banc local uniquement)

Trois rôles connectés (propriétaire 1440, locataire 390, artisan 390), puis panne provoquée **sur le banc local** :
d'abord la base arrêtée (service d'accès en marche), ensuite le service d'accès arrêté. Rien n'a touché la production.

| Situation | Ce qu'on voit | Verdict |
|---|---|---|
| Base arrêtée, page privée ouverte (3 rôles) | Renvoi à `/connexion?suite=…` avec « Connectez-vous pour ouvrir la page demandée ; vous y serez ramené », en 2,6 s. Aucune page blanche, aucun « 0 » inventé, mais **rien ne dit qu'il y a une panne** : la personne croit avoir été déconnectée. | **défaut T-01** |
| Même chose, service d'accès arrêté | Identique. | **défaut T-01** |
| Tentative de connexion pendant la panne | « Le service de connexion ne répond pas. Réessayez dans un instant. » | **vérifié** |
| « Signaler un problème » (locataire, 390 px), requête retenue 6 s puis coupée | Pendant l'attente : bouton « Envoi… », désactivé, signalé occupé ; le **2e clic est refusé**, une seule requête part. Après la coupure : saisie conservée, « La réponse n'est pas arrivée. Réessayez : votre signalement ne sera pas créé une deuxième fois. » Aucun signalement créé. | **vérifié**, un détail (L-12) |

**T-01 — Important — Une panne déguisée en déconnexion** : le contrôle de session (`app/src/proxy.ts:227-259`) ne lit
pas l'erreur de `getUser()` ; sans réponse du service, `user` est vide et la personne est envoyée à la connexion comme
si sa session avait expiré. Elle retape son mot de passe, puis lit enfin « le service ne répond pas ». Correction :
quand le service ne répond pas (erreur réseau ou 5xx, pas un refus), afficher une page « Gerimmo est momentanément
indisponible, vos données ne sont pas perdues, réessayez » au lieu de déconnecter. Preuves :
`captures-claude/T-01-panne-renvoi-a-la-connexion-1440.png`, `captures-claude/T-01-panne-message-a-la-connexion-390.png`.
Limite : le banc simule le service ; en production, même chemin de code.

**L-12 — Confort — Deux messages pour la même coupure** : après la coupure, « La réponse de votre dernier envoi reste
à confirmer… » et « La réponse n'est pas arrivée… » disent la même chose à deux endroits. Correction : n'en garder
qu'un, près du bouton (`captures-claude/L-12-reseau-coupe-signaler-390.png`,
`captures-claude/reseau-lent-signaler-envoi-en-cours-390.png`).

Non rejoué : la **panne partielle** (connexion valide mais lecture des données en échec). Le code prévoit des messages
dédiés (« Connexion instable : cette page peut être incomplète » chez l'artisan, « Lecture impossible » chez le
locataire) ; ils n'ont pas été vus à l'écran.

## 768 px — locataires de chambre, de meublé et parti (relève de 01 h 04)

16 écrans (chambre : accueil, logement, paiements, documents ; meublé : les mêmes et « Mes demandes » ; parti : les
mêmes, « Signaler un problème » et « Mon bailleur »). Contrôles automatiques : aucun débordement, aucun texte coupé,
aucun mot réservé aux agences. À l'œil : la mise en page à 768 px tient (menu latéral étroit, cartes en une ou deux
colonnes) ; les défauts déjà notés se retrouvent (L-04 « aucun versement de dépôt enregistré », L-06, L-11). Un défaut
nouveau, chez le locataire parti :

**L-13 — Important — On demande au locataire parti de déposer son assurance** : « Mes documents » affiche « À
faire : vérifiez les pièces attendues » et, sous « À transmettre », « Votre assurance habitation · à déposer » avec le
formulaire ; « Mon logement » dit « Votre logement apparaîtra ici après l'activation du bail ». Même cause que L-06 :
le dépôt n'est fermé qu'après un **départ individuel** (`app/src/app/locataire/[orgId]/documents/page.tsx:84`), pas
quand le bail entier est terminé. Correction : traiter « bail terminé » comme un départ (dépôts fermés, « Votre
occupation est terminée, plus d'attestation à fournir »). Preuves :
`captures-claude/L-13-locataire-partie-assurance-a-deposer-768.png`, `captures-claude/planche-768-locataire-parti.png`.

## Ce que les contrôles automatiques n'ont pas trouvé

- Contraste (axe, 1440 px) : aucun défaut sur les 50 écrans du propriétaire, les écrans des locataires, de
  l'artisan et du super admin (sauf 3 liens dans Sécurité et conformité, S-06). Les cas « non concluants » de l'outil
  sont tous les libellés du menu sur le dégradé bleu nuit, lisibles à l'œil. Le « gris clair sur fond clair » du
  calibrage ne se reproduit plus sur ces écrans.
- Débordement horizontal : aucun, sur aucun écran, à 1440, 768 et 390 px. Les textes coupés existent
  quand même (L-02) : l'outil ne voit pas une coupe faite par un conteneur.
- Mots d'agence chez le propriétaire : seulement P-17 et P-18.

## Couverture (version 3)

| Rôle, état | Écrans | 1440 | 768 | 390 | Portée |
|---|---|---|---|---|---|
| Propriétaire rempli | 50 routes (dont 2 d'agence en « page introuvable », sans gravité) | vérifié, défauts | capturé ; 3 écrans regardés, défaut | vérifié (10 écrans principaux), défauts | affichage, listes, volets ouverts |
| Propriétaire en cours, neuf | 7 et 13 routes | vérifié, défauts | en cours : vérifié (planche), défaut P-01 ; neuf : non testé | vérifié, défauts | affichage |
| Locataire colocation | 14 | vérifié, défauts | vérifié (planche), rien de nouveau | vérifié, défauts | affichage |
| Locataire chambre, meublé, parti | 4, 5, 7 | vérifié, défauts | vérifié (05/12, 01 h 04), L-13 | vérifié, défauts | affichage |
| Artisan | 17 | vérifié, défauts (fiche mission : vérifiée à part, voir A-05) | vérifié (planche), rien de nouveau | capturé, non regardé une à une | affichage |
| Super admin | 37 | vérifié, défauts | vérifié (planche), rien de nouveau | vérifié (4 écrans principaux) | affichage |

Fenêtres ouvertes par clic : « Clore ou confier » et « Traiter » (mise en demeure) chez le propriétaire, à 1440 et
390 px — vérifiées. « Créer un rappel » s'ouvre dans la page (pas de fenêtre).

Actions de bout en bout vérifiées : « J'ai reçu le loyer » (enregistrement, rechargement, compteurs, locataire) ;
l'incident complet, du devis retenu à la clôture et à la facture (propriétaire, artisan, locataire) ; le début
de la restitution du dépôt (propriétaire seulement) ; la facture de l'artisan, du dépôt au règlement déclaré, lu par
l'artisan (relève de 21 h 39) ; la finalisation du décompte de sortie et sa lecture par le locataire parti (relève de
22 h 31). « Signaler un problème » par la locataire à 390 px : reçu chez le propriétaire
(« INC-2026-0002 · Nouveau », une tâche de plus au tableau de bord).

Clavier seul et réduction des animations : trois fenêtres et deux accueils (relève de 23 h 24), le formulaire
« Signaler un problème » du locataire (relève de 02 h 43), les lignes du devis chez l'artisan (relève de 03 h 32, A-09), l'assistant « Ajouter un bien » (relève de 04 h 20, P-53), la connexion et la double authentification du
super admin (relève de 05 h 10, S-07). Panne totale et
réseau lent : trois accueils, la connexion et « Signaler un problème » (relève de 00 h 14).

Non testé dans cette version : les autres fenêtres au clavier, un vrai lecteur d'écran, un vrai téléphone, la panne
partielle (connexion valide, données illisibles), les rôles agent et agence.
