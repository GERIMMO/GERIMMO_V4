# Audit visuel et de cohérence de Gerimmo — 4 et 5 décembre 2026

**Révision examinée** `d187ab3eaac743b141fe82e93f4ddf4b8577f4a4`, issue de `7aa99a2b` et incluant la correction de la fenêtre d’alerte par Claude. L’examen s’est déroulé sur le banc local avec 593 migrations rejouées, des comptes fictifs et des demandes réseau limitées au banc. Les preuves sont issues de Chromium à **1440, 768 et 390 px**. Les captures versées au dossier montrent des défauts. Les captures des autres observations restent sur le banc de travail.

Le relevé des routes et des commandes d’ouverture a précédé la navigation. L’inventaire initial du code contient **127 entrées classées par rôle**, dont des pages communes. Un onglet, un volet ou un menu vu ouvert est distingué d’un écran simplement chargé. Les listes natives ont été lues via leurs options rendues dans le navigateur lorsque leur fenêtre système ne pouvait pas figurer dans le PNG. Les contrôles de contraste portent sur des textes et des fonds précis. Les pourcentages calculés sur l’inventaire du code ne mesureraient pas l’exhaustivité des ouvertures ou de leurs états.

**Lecture du rapport.** « Bloquant » désigne un parcours essentiel impossible dans l’état reproduit. « Important » signale une décision susceptible d’être retardée ou mal comprise. « Confort » signale une difficulté de lecture ou un geste évitable. Dans les matrices, **V** signifie vérifié visuellement pour l’état et la largeur indiqués, **D** défaut observé, **NT** non testé ou preuve encore insuffisante. Une cellule V ne valide ni une soumission, ni une règle de droit, ni le résultat d’un paiement.

## Propriétaire

### Comptes joués et calibrage

- **Neuf** — un appartement vacant en nom propre, aucun loyer appelé.
- **En cours** — un studio meublé avec bail actif, premier mois appelé et rappel à venir.
- **Rempli** — trois biens et cinq lots en nom propre ou dans une SCI familiale, bail commun de colocation, contrats individuels par chambre, bail terminé, deux loyers avec des états différents, fuite avec devis et rappels en retard et à venir.
- **Lecture seule** — essai expiré sur un compte propriétaire. L’accueil et la création de bien ont été ouverts avec ce même compte.

L’alerte du propriétaire seul a été ouverte en retard et à venir aux trois largeurs. Le champ « Confier à », l’option « Toute l’agence » et la reprise de son adresse dans le surtitre sont absents de la révision examinée. L’alerte permet toujours d’accéder à son détail et à la commande de traitement. Le seuil de contraste a fait ressortir un défaut résiduel au même endroit (PRO-05).

### Défauts et corrections proposées

| Repère | Écran, état et largeur | Ce qu’on voit et pourquoi cela gêne | Correction proposée et preuve |
|---|---|---|---|
| PRO-01 · Important | Tableau de bord → Loyers du mois, premier lot vacant, 1440/768/390 | Le même état est exprimé cinq fois. Les trois montants sont à 0 €, puis viennent « Aucun loyer attendu ce mois-ci » et « 0,00 € reçus en décembre, toutes échéances confondues ». Le propriétaire doit parcourir cinq lignes alors que sa seule tâche utile est de préparer la location. | Afficher un seul état « Aucun loyer attendu ce mois-ci » et conserver le lien vers Finances. Garder les montants distincts dès qu’il y a une échéance, un reste dû ou un versement effectué sur un autre mois. [390 px](captures-codex/pro-01-accueil-vide-390.png) |
| PRO-02 · Important | Tableau de bord → Patrimoine et Locations en cours, vacant et rempli, surtout 768 | Avec le lot vacant, les deux cartes font chacune **201 × 536 px** pour quelques mots. La colonne Loyers reste si étroite que sa note se répartit sur plusieurs lignes courtes. Le même déséquilibre subsiste avec plusieurs lots et éloigne les actions utiles. | Donner toute la largeur aux loyers à cette taille, puis placer deux compteurs compacts dans un même rang. Les deux cartes retrouveraient une hauteur liée à leur propre contenu. [768 px](captures-codex/pro-02-accueil-vide-768.png) |
| PRO-03 · Important | Tableau de bord → À faire maintenant et Voir les 12 autres tâches, patrimoine rempli, 1440/768/390 | Le rappel d’assurance vieux de 39 jours indique seulement « Échéance : 26/10/2026 », alors qu’un relevé à venir utilise la même structure. Le rouge différencie les deux, sans mot « En retard » dans la ligne. Les trois priorités visibles — assurance, devis, impayé d’un bail clôturé — portent le même pictogramme de liste. Des pictogrammes distincts apparaissent plus bas pour le diagnostic ou la mise en location. | Indiquer « En retard de 39 jours » et « À faire avant le 22 décembre », avec une hiérarchie lisible sans couleur. Réserver les pictogrammes aux catégories réellement utiles. Afficher l’information de retard dès la liste. [Liste à 1440 px](captures-codex/pro-03-accueil-retards-1440.png) · [Tâches à venir à 390 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/pro-03-taches-a-venir-390.png) |
| PRO-04 · Confort | Tableau de bord → Mes automatismes et outils, 1440/768/390 | Le volet ressemble à un titre de pied de page avec une petite icône. Les volets juste au-dessus ont un triangle ou un chevron. Le réglage des envois et l’accès à l’import sont derrière ce titre. | Reprendre le motif de volet repliable utilisé sur la même page, avec une cible de 44 px et un état ouvert visible. [Fermé à 1440 px](captures-codex/pro-03-accueil-retards-1440.png) · [Ouvert à 768 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/pro-04-outils-deplies-768.png) |
| PRO-05 · Important | À faire → fenêtre d’une alerte critique, propriétaire seul, 1440/768/390 | Le surtitre « CRITIQUE » fait 12 px et son contraste calculé est de **3,99:1** sur son fond. La ligne « Dépassée de 39 j » atteint **4,75:1** sur le fond blanc de la même fenêtre. Le mot le plus fort est donc le moins lisible des deux. | Assombrir la couleur du surtitre sur ce fond et mesurer au moins 4,5:1 en conservant le mot « Critique ». [768 px](captures-codex/pro-05-alerte-critique-768.png) · [390 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/pro-05-alerte-critique-390.png) |
| PRO-06 · Important | Tableau de bord → Actions rapides → Ajouter un bien, essai expiré, 1440/768/390 | Le bandeau dit « Période d’essai terminée — lecture seule », mais le lien ouvre l’assistant de création. Le premier écran propose sept informations à compléter, un bouton « Suivant » et annonce la conservation de la saisie locale pendant sept jours. Le propriétaire risque de passer du temps à préparer une création inaccessible dans son état. Le formulaire n’a pas été soumis. | Conserver les liens vers les données consultables et expliquer depuis l’accueil et la route directe pourquoi une création est indisponible. Orienter vers « Mon abonnement » avant le premier champ. [Accueil à 768 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/pro-06-accueil-essai-termine-768.png) · [Assistant à 390 px](captures-codex/pro-06-ajout-essai-termine-390.png) |
| PRO-07 · Important | Tableau de bord → Réception des loyers et demandes prioritaires, incident urgent avec devis déposé, 1440/768/390 | Le volet répète les trois priorités affichées au-dessus. Sous « Donner suite au devis de plomberie », son bouton principal est « Clôturer l’incident ». La fiche du même incident dit « Devis reçu » et propose « Examiner les devis reçus ». Le volet met en avant une action différente de celle demandée par le dossier. | Donner au rappel la même action principale que la fiche dans cet état. Garder les actions de gestion dans le dossier. Dédier le volet de réception aux loyers à vérifier ou séparer les deux sujets. [Volet à 768 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/pro-07-volet-prioritaire-768.png) · [Fiche à 390 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/pro-07-prochaine-action-incident-390.png) |
| PRO-08 · Important | Fiche du bail commun → Contrat → Colocataires, 390 | « Perrin Samir » devient « Perrin Sa… » au profit du bouton « Départ du colocataire ». Le bouton déclenche un geste nominatif pour lequel le nom entier doit rester visible. Le nom est entier à 768 et 1440 px. | Faire passer la commande sous la ligne d’identité à 390 px si nécessaire. Le nom entier et la quote-part doivent rester lisibles avant d’ouvrir le formulaire de départ. [390 px](captures-codex/pro-08-colocataire-tronque-390.png) |
| PRO-09 · Confort | Contrat individuel par chambre → Garants, 1440/768/390 | « Couvre le locataire » ressemble à un choix alors que le seul choix disponible est déjà sélectionné. Les sélecteurs de personnes du dossier n’indiquent pas la qualité de chacune. L’utilisateur doit connaître les fiches de son parc pour comprendre la liste. | Afficher le nom en clair lorsqu’une seule personne est concernée. Quand plusieurs personnes peuvent être choisies, indiquer l’identité et le contexte utiles à la décision, selon les règles de sélection existantes. [768 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/pro-09-garant-chambre-768.png) |
| PRO-10 · Important | Tableau de bord → Toutes les demandes → À faire, patrimoine rempli, 1440/768/390 | L’accueil annonce « 15 tâches dans vos logements » puis renvoie à un écran « 13 à traiter ». À l’ouverture, cet écran montre « 3 actions prioritaires », puis les loyers à confirmer et les contrôles de location. La différence de périmètre reste implicite et donne l’impression que deux tâches ont disparu. | Aligner les compteurs si le lien prétend couvrir les mêmes tâches. Si la destination filtre un sous-ensemble, le nommer sur le lien et rendre la différence lisible dans chaque en-tête. [Accueil à 1440 px](captures-codex/pro-03-accueil-retards-1440.png) · [Destination à 390 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/pro-10-a-faire-390.png) |
| PRO-11 · Confort | Les Trois Balcons → Logements, SCI avec un lot vacant, 1440/768/390 | Sous l’avertissement « aucun lot ne peut passer en disponible », le logement vacant porte la pastille « Disponible ». Deux liens « Régler » désignent des tâches différentes, diagnostics et répartition. L’utilisateur doit deviner quel réglage conditionne la mise en location et lequel concerne le bâtiment. | Nommer séparément l’occupation et la possibilité de proposer le logement, puis donner un intitulé précis à chaque accès, par exemple « Ajouter les diagnostics » et « Valider la répartition ». [768 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/pro-11-immeuble-sci-768.png) |
| PRO-12 · Confort | Documents → filtres des biens et Personnes → filtres de rôle, patrimoine rempli, 768/390 | Les boutons des biens forment un ruban coupé au bord droit. À 390 px, le début du bouton suivant apparaît sans son nom, et le dernier bien reste hors du premier écran. Le défilement horizontal se devine et le patrimoine à sélectionner reste caché. Le même motif coupe « Garants » sur Personnes à 390 px. | Proposer un filtre « Tous les biens » qui ouvre une liste complète aux deux petites largeurs, ou ajouter un signe de continuation visible et accessible au clavier. [390 px](captures-codex/pro-12-documents-390.png) |

**Contrôles croisés utiles.** Dans le patrimoine rempli, l’accueil et Finances donnent les mêmes montants mensuels, soit **1 695 € attendus, 825 € reçus, 870 € à encaisser**. Le volet « D’où vient ce total ? » permet de retrouver les deux lignes, dont le loyer soldé de 825 €. Le filtre affiche le nom entier de la SCI sur téléphone. Le bail terminé et l’accueil affichent tous deux l’impayé distinct de 740 €. La fiche de la fuite indique le devis reçu, l’action d’examen et l’échéance du 25 décembre. La quittance de la SCI retrouvée depuis Finances affiche 760 € de loyer et 65 € de provision, soit 825 €. Son bandeau reprend cependant « Patrimoine de Éloïs… », même à 1440 px, alors que le document identifie la SCI. Ce constat rejoint LOC-06. Les fichiers d’export et la suite des opérations restent à vérifier.

## Locataire

Sur le banc fictif du 4 décembre, le locataire d’un propriétaire direct ou d’une SCI retrouve le logo Gerimmo, son bailleur et ses quatre accès mobiles principaux. L’espace en préparation indique qui doit agir. Le loyer partiellement payé de 640 € reste compréhensible entre l’accueil et les paiements, avec 300 € reçus et 340 € restant dus, et distingue le forfait de charges dans le meublé. Le besoin principal est maintenant de **nommer exactement le dossier ou la pièce concernés**, surtout lorsqu’il y a plusieurs demandes et lorsque la location commence ou se termine.

Les preuves des défauts ont été relues individuellement dans Chromium.

| Repère | Écran et situation | Constat et conséquence | Correction proposée et preuve |
|---|---|---|---|
| LOC-01 · Important | Mes demandes, colocation à bail commun, deux incidents dont l’un attend une date, 390/768/1440 px | La page met en tête « Rendez-vous confirmé », puis « Un rendez-vous attend votre choix ». Ces cartes parlent de deux incidents distincts, mais aucune ne nomme l’incident. En haut de la page, celle qui demande d’agir arrive après le rendez-vous déjà fixé. La carte « Nouveau message sur votre intervention » du 390 px était aussi sans intitulé. Le locataire doit ouvrir les dossiers pour savoir s’il doit encore agir sur son robinet ou son lavabo. | Écrire « Lavabo de la salle de bains — choisissez votre créneau » et « Robinet de cuisine — rendez-vous mercredi 9 ». Mettre la tâche à faire avant la simple information et nommer le dossier de l’échange. Réussite attendue — deux rendez-vous, deux noms visibles, une seule action prioritaire compréhensible sans ouvrir les dossiers. [390 px](captures-codex/loc-01-demandes-390.png) |
| LOC-02 · Important | Mon logement, contrat individuel de colocation pour « Chambre bleue », 390/768/1440 px | La fiche affiche « Bail colocation », le nom et les **48 m² du logement entier**. Aucun repère ne distingue le contrat individuel de la colocation commune ou ne nomme la chambre attribuée. Le locataire ne peut pas savoir si la surface affichée concerne sa chambre ou les espaces partagés. | Afficher « Contrat individuel · Chambre bleue (14 m²) » et identifier séparément le logement commun et sa surface. Reprendre le repère dans l’en-tête de la fenêtre. Réussite attendue — la chambre du compte connecté est identifiable sans ouvrir le contrat PDF. [768 px](captures-codex/loc-02-chambre-768.png) |
| LOC-03 · Important | Mon bailleur, préparation du bail, 390/768/1440 px | « Pour un problème dans le logement, préférez Signaler un problème » conduit à une page où « La déclaration nécessite un bail actif ». La messagerie existe sur l’écran de départ. Le conseil envoie donc le locataire s’arrêter dans une autre page. Les numéros d’urgence restent accessibles. | Au stade de préparation, placer l’écriture au bailleur en premier et expliquer que le suivi des interventions s’ouvrira à l’activation. Garder les consignes d’urgence. Réussite attendue — l’action proposée permet effectivement de communiquer dans ce dossier. [Conseil à 1440 px](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/loc-03-conseil-1440.png) · [Destination à 390 px](captures-codex/loc-03-destination-390.png) |
| LOC-04 · Important | Mes paiements, bail terminé, aucun dépôt enregistré, restitution en préparation, 390/768/1440 px | La carte indique « votre dépôt de 0,00 € doit vous être restitué » et « des écarts ont été relevés à l’état des lieux ». Le dossier fictif n’a ni dépôt encaissé ni état des lieux saisi. Le délai et l’état du traitement se lisent comme une somme à recevoir et une retenue déjà motivée. L’accueil dit aussi « 0,00 € dépôt versé ». | Afficher « Décompte de départ en préparation » et « Aucun dépôt enregistré » si le fait est établi. Montrer les écarts seulement à partir d’un état des lieux réellement renseigné. Réussite attendue — un dossier à 0 € avec remise des clés conserve le suivi de son décompte et ne promet aucun virement. [1440 px](captures-codex/loc-04-sortie-1440.png) |
| LOC-05 · Important | Mes documents → À transmettre, bail en préparation, assurance demandée sous « Justificatif », 390/768/1440 px | Deux cartes portent « à déposer » et invitent à remettre une attestation d’assurance. La première correspond au justificatif nommé par le bailleur. La deuxième ouvre un formulaire différent avec une date d’expiration obligatoire. Aucun texte n’indique si un seul dépôt satisfait les deux ou dans lequel déposer la pièce. L’accueil et la pastille comptent une seule demande dans cet état. | Aider le bailleur à choisir le type « attestation d’assurance » ou distinguer clairement l’objet du justificatif de celui du dépôt d’assurance lié à l’occupation. Réussite attendue — le locataire sait avant de choisir un fichier s’il doit le déposer une ou deux fois. [768 px](captures-codex/loc-05-assurance-768.png) |
| LOC-06 · Important | Reçu depuis Mes paiements, bailleur en nom propre, 390/768/1440 px | Le bandeau du reçu affiche le nom du patrimoine « Parc de Hugo » alors que le document nomme le bailleur « Gauthier Hugo ». La même personne voit le nom civil sur Mon bailleur et une autre identité d’en-tête après ouverture du reçu. Le symbole « – » reste visible après l’adresse électronique quand le téléphone n’est pas renseigné. | Reprendre Gerimmo ou l’identité d’émetteur affichée au locataire. Garder la marque d’agence lorsque applicable. Masquer un séparateur sans valeur. Réussite attendue — ni nom interne de patrimoine ni séparateur seul sur le reçu d’un bailleur particulier. [390 px](captures-codex/loc-06-recu-390.png) |
| LOC-07 · Confort | Mon logement → Tout mon logement en un coup d’œil, fenêtre meublée, 390 px | L’onglet Historique atteint le bord droit et est coupé dans le premier écran de la fenêtre. Les onglets prennent toute la largeur alors que l’action « Voir les détails de mon bail » reste fixée en bas. Le résumé affiche « Fin — Non renseignée » pour un bail en cours sans date de fin enregistrée. | Faire tenir les quatre onglets, par exemple sur deux lignes à 390 px, ou rendre la suite du ruban perceptible. Remplacer « Non renseignée » par une explication liée au bail. Réussite attendue — le quatrième onglet est reconnaissable sans geste horizontal et la ligne de fin n’évoque pas une pièce manquante. [390 px](captures-codex/loc-07-fenetre-390.png) |

### Autres détails observés

- **Mes paiements après le départ.** À 390/768/1440 px, la carte historique annonçait des quittances « après votre premier loyer réglé » et l’attestation « du bail en cours », alors que l’écran indique que le bail est terminé. Préférer « Aucun justificatif enregistré pour cet ancien bail » et donner une raison adaptée à l’attestation. Preuve commune LOC-04.
- **Navigation mobile et liste des demandes.** Le total « 2 en cours » et la pastille « 3 » correspondent à deux demandes et un échange non lu lors du premier passage. La pastille revient à 2 après consultation, comme sur la capture LOC-01. Exposer la différence dans le texte visible au lieu de laisser le locataire déduire une incohérence.
- **Relevé de compteur à 390 px.** Avec une photo facultative, « Aucun fic… » est coupé. Le même espace insuffisant peut masquer une partie du nom sélectionné. Empiler le statut du fichier sous le bouton et garder le contenu d’entrée en entier. La date native s’affiche en français lorsque Chromium est lancé en français. Aucune anomalie de jour ou de mois n’est retenue.
- **Mes relevés sans demande.** Le lien « ← Accueil » et le bouton « Revenir à l’accueil » ont la même destination sur le même premier écran. Garder le lien d’en-tête et utiliser l’espace de la carte pour indiquer où apparaîtra la demande.
- **Contact en préparation.** Les propositions préécrites parlent de provision et de retard de loyer alors que le dossier n’a aucun bail actif. Préférer une proposition « Quand mon bail sera-t-il activé ? » dans cet état et tenir compte du forfait pour les propositions des locations meublées.
- **Libellé d’attente.** Mes demandes précise que le formulaire sera ouvert quand le contrat signé aura été déposé. L’accueil parle de l’activation par le bailleur. Un seul libellé d’activation rendrait la condition plus compréhensible dans les deux écrans.

### Couverture du banc locataire

Le tableau compte les vues ouvertes et enregistrées dans le journal. Seules les preuves relues autorisent un verdict visuel. Les ouvertures d’onglets, de volets et de formulaires sont indiquées séparément. Les clics qui écrivent, envoient ou engagent n’ont pas été confirmés.

| État | 390 px | 768 px | 1440 px | Périmètre exercé |
|---|---:|---:|---:|---|
| Bail en préparation, pièce demandée | 16 | 16 | 16 | Accueil, logement, documents, paiements, demandes, incident, contact, règles, FAQ, relevés, attestation, sécurité, données, assistance, espaces et 404. |
| Meublé actif, paiement partiel et relevé demandé | 17 | 17 | 17 | Les 16 mêmes entrées et le reçu. Fenêtre de logement, onglets de documents, annonce de départ, plan et suggestions ouverts. |
| Colocation active, deux demandes | 17 | 17 | 17 | Les 16 mêmes entrées et la quittance. Contre-proposition et rendez-vous confirmé, report, annulation et menus ouverts. |
| Bail terminé, décompte en préparation | 16 | 16 | 16 | Les 16 mêmes entrées. Vues historiques et absence des commandes de dépôt ou de signalement observées. |
| Contrat individuel par chambre | 7 | 7 | 7 | Accueil, logement, documents, paiements, demandes, incident et contact. |
| SCI familiale, deux lots | 8 | 8 | 8 | Les sept écrans essentiels et la quittance autorisée. Nom SCI correct sur le portail et dans la messagerie. |
| Cotitulaire du bail commun | 6 | 6 | 6 | Logement, documents, paiements, demandes, contact et quittance. Les trois créneaux, la contre-proposition et le rendez-vous étaient visibles par le cotitulaire autorisé. |

Les 261 situations écran × état × largeur saisies dans le journal incluent les refus d’attestation attendus et les 404 de contrôle. Huit captures de défauts sont proposées après relecture individuelle. Les menus de compte et de navigation s’ouvrent. Les six questions de la FAQ ont été dépliées dans les quatre situations principales. Dans la colocation, cocher une date active « Confirmer ce rendez-vous » sans confirmer à lui seul. Les données visibles n’ont produit aucun débordement horizontal du document. La fenêtre signalée au LOC-07 possède son propre ruban défilable. Les contrastes des textes échantillonnés sur fond uni se situaient au-dessus de 4,5:1. Le bouton Urgence a mesuré 4,75:1 et une hauteur de 44 px. Les dégradés, fonds illustrés, états au survol et l’ensemble des couples de couleurs n’ont pas été mesurés.

**Non testés ou partiels** : le premier lien d’invitation par e-mail, une signature, des notifications envoyées et consultées, le consentement confirmé, les soumissions de départ, de décompte, de rendez-vous ou d’incident, les retenues accompagnées d’un état des lieux signé, la clôture d’une intervention avec note, une panne provoquée et le navigateur d’un téléphone physique. L’attestation de bon paiement a pu être ouverte comme page, sans contrôle de génération ou d’impression ; le reçu a été visualisé à l’écran, sans impression. La couverture ne valide pas les règles métier ou les droits interorganisations.

## Artisan

### Défauts et améliorations proposées

| ID | Où et comment retrouver le problème | Ce qui se passe et pourquoi cela gêne | Correction, effort et critère de réussite | Preuve |
|---|---|---|---|---|
| AR-D01 · **important** | « Aujourd’hui », artisan validé, interventions AUD-AR-03 et AUD-AR-04 commencées sans rendez-vous. Ouvrir le bilan du dossier 04, dont la photo existe déjà. Rejoué à 390, 768 et 1440 px. | Les deux cartes affichent « Rendez-vous à fixer » et « Photo du travail réalisé, puis compte rendu ». Le bilan 04 confirme « Photo du travail réalisé : envoyée ». L’artisan peut croire qu’il doit renégocier un rendez-vous ou refaire une photo alors qu’il peut terminer le bilan. | Déterminer le libellé et le lien à partir du statut et de la photo disponible. Avant démarrage sans créneau, « Proposer un rendez-vous ». Après démarrage, « Ajouter la photo » ou « Terminer le bilan ». Ne plus afficher « Rendez-vous à fixer » sur une intervention commencée. Effort faible à moyen. Tester les deux missions de la capture. | [AR-D01-tableau-390.png](captures-codex/AR-D01-tableau-390.png), [AR-D01-tableau-768.png](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/AR-D01-tableau-768.png), [AR-D01-tableau-1440.png](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/AR-D01-tableau-1440.png), [AR-D01-photo-deja-envoyee-390.png](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/AR-D01-photo-deja-envoyee-390.png) |
| AR-D02 · **important** | « Aujourd’hui », fiche nouvellement déposée et non validée, 390 px. | Deux grands encarts jaunes à la suite annoncent notamment la validation par Gerimmo. Les quatre compteurs à zéro prennent ensuite la place du geste utile. « Voir le détail » mène aux renseignements de l’entreprise, alors que le premier encart envoie verbalement chercher « Mes attestations ». La différence entre validation, vérification du SIRET et visibilité dans le réseau est difficile à démêler. | Concentrer l’essentiel dans une carte. Attente du contrôle de Gerimmo, documents que l’artisan peut déposer, et visibilité publique expliquée à part. Donner directement accès à l’attestation effectivement manquante. Reléguer les compteurs sans urgence sous cette carte. Effort faible à moyen. Au premier écran, identifier qui doit agir et avoir un lien utile. | [AR-D02-validation-390.png](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/AR-D02-validation-390.png) |
| AR-D03 · **confort** | Compte confirmé sans fiche, ouvrir `/artisan/inscription` à 390 px puis cliquer « Revenir à mon espace artisan ». | Le navigateur passe par `/artisan` et revient à `/artisan/inscription`. Le bouton n’apporte aucune autre destination et occupe le premier niveau visuel pendant l’inscription. | Retirer ce retour du parcours tant que la fiche n’existe pas. Garder un accès utile à l’aide ou au compte. Effort faible. Le premier écran ne comporte plus de lien qui ramène immédiatement à lui-même. | [AR-D03-inscription-retour-390.png](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/AR-D03-inscription-retour-390.png) et journal du clic |
| AR-D04 · **important** | Depuis « Ma facturation », ouvrir la facture externe AUD-FA-2026-012 avec règlement partiel, à 390 px. | « Clients externes », « Nouveau chantier et devis » et « Exporter mon activité (fichier JSON…) » se placent avant le solde de la facture. Le montant utile est rejeté tout en bas du premier écran et l’action de règlement vient ensuite. | Afficher d’abord le client, le solde et l’action de déclaration s’il reste un montant, puis le PDF et l’historique. Ranger les liens transversaux et l’export dans « Mon registre » ou un menu. Effort faible. Le solde et l’action utile apparaissent dans le premier écran à 390 px avec cette facture. | [AR-D04-facture-390.png](captures-codex/AR-D04-facture-390.png) |
| AR-D05 · **confort** | Invitation en attente, artisan inscrit et encore non validé, 390 px. | Le premier écran montre une longue phrase sur le partage des données et la validité, mais aucun choix de réponse. Il faut défiler pour retrouver les décisions. L’objectif précis de l’expéditeur est plus difficile à lire que la liste du partage. | Commencer par « Qui vous invite », « Ce que cela permet », l’échéance et les choix. Préserver les explications et rendre le détail des données consultable à proximité. Effort faible. Sur mobile, identifier l’expéditeur, la conséquence de l’accord et les options de réponse sans lire d’emblée le paragraphe entier. | [AR-D05-invitation-390.png](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/AR-D05-invitation-390.png) |

### Contrôles utiles

- La liste et la fiche de la facture fictive affichent 150,00 € facturés, 50,00 € déclarés et un solde de 100,00 €. L’en-tête rappelle que le règlement déclaré ne vaut pas confirmation bancaire. Le clic « Voir la facture » a obtenu un PDF HTTP 200. La réception éventuelle d’un paiement externe ne fait pas partie de cette preuve.
- Le menu à 390 et 768 px s’ouvre au clavier, affiche les six rubriques secondaires, distingue l’attestation manquante, se ferme avec Échap et rend le focus au bouton. Le menu latéral est visible à 1440 px. « Vérifier ma fiche entreprise » a bien ouvert l’onglet « Mes devis » depuis Facturation dans les trois formats.
- Le bilan est accessible après la photo. Avant celle-ci, la commande ramène à la photo en expliquant la raison. La facture est accessible après compte rendu et photo, puis renvoie à la mission avec un motif lorsqu’il est trop tôt ou que la facture existe. Les trois modes de facture s’ouvrent. La publication n’a pas été déclenchée depuis les formulaires de cette visite.
- Les chantiers externes donnent une étape suivante et isolent les autres actions. Le dossier terminé rappelle qu’un dépôt ne prouve pas la réception du règlement. Le retour après une lecture rétablie et la page « Cette page est introuvable » ont été vus dans les trois formats. La page absente rendait HTTP 200 dans le banc malgré son libellé d’erreur.

### Couverture et limites

**22 routes d’écran inventoriées et ouvertes, 66 combinaisons écran × état, 198 mesures aux trois largeurs.** Le premier passage contient 183 affichages directs et 15 renvois vers l’écran prévu. Le retour après panne a ensuite été affiché directement avec `?essai=1`. Aucun débordement horizontal du document supérieur à 1 px parmi ces instantanés. La couverture des ouvertures et de leurs états dynamiques reste partielle.

| Cas affichés | Nombre de mesures | Statut |
|---|---:|---|
| Inscription publique et compte sans fiche | 6 | Vérifié. Retour inutile constaté sur le compte sans fiche. |
| Fiche en attente, invitation valable ou expirée, listes vides | 42 | Vérifié. Hiérarchie et longueur sur mobile à corriger. |
| Fiche refusée | 9 | Affichage et motif vérifiés. Les effets du refus lors d’une écriture restent non testés. |
| Artisan validé, demandes, missions, créneaux, bilan et facture | 72 | Écrans, volets et gardes visibles vérifiés. Deux consignes incorrectes sur l’accueil. |
| Artisan avec devis, client externe, chantiers et facture partielle | 69 | Affichages, ouvertures et consultation du PDF vérifiés. Hiérarchie de la facture sur mobile à corriger. |

Le relevé contient 219 occurrences d’onglets, de volets, de sélecteurs et d’autres ouvertures réversibles sur les différentes tailles. Les opérations **non testées** depuis le navigateur comprennent l’ acceptation ou refus effectif d’une invitation, envoi d’un devis, remplacements d’attestation, reports/annulations confirmés, écritures de règlement, litiges et notification au destinataire. Les fixtures d’intervention ont néanmoins été préparées dans le banc en passant par les actions de photo, de compte rendu et de dépôt de facture. L’émission d’un PDF par le formulaire, le changement de compte, la lecture seule de supervision, la panne réelle, les réseaux lents, le multigeste, le lecteur d’écran et les animations sans réduction des mouvements restent à éprouver. Aucun numéro de performance n’est attribué à la production.

## Super admin

Connexion avec le deuxième facteur du banc. Trois états de supervision ont été préparés, du jeu de données initial au jeu enrichi avec des organisations, une demande commerciale et des signalements de gravité différente.

### Défauts constatés

| ID | Écran, état, taille | Geste et résultat observé | Conséquence et correction proposée | Priorité et preuve |
|---|---|---|---|---|
| SA-01 | Aujourd’hui, banc en démarrage et dossier bloquant, 390 et 1440 px | Ouvrir la vue d’ensemble en haut. À 390 px, les avertissements et les indicateurs occupent tout le premier écran. À 1440 × 900, le titre « À traiter » arrive en bas et la première action est sous le premier écran. Dans l’état avec un nouveau signalement bloquant, la file contient six demandes et la hiérarchie reste la même. | Le dirigeant lit l’état général avant d’avoir la suite à donner. Placer les un à trois gestes de la file immédiatement après le titre. Relier ce bloc à l’alerte de service détaillée. Réussite attendue — le premier bouton utile est visible en arrivant à 390 et 1440 px. | Important · [Accueil 390](captures-codex/sa-aujourdhui-390.png), [accueil 1440](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-aujourdhui-1440.png) |
| SA-02 | En-tête commun, 390 px | Ouvrir la supervision à 390 px. Un chiffre jaune apparaît seul, puis une cloche avec un chiffre rouge. À 1440, les mêmes repères disent « À traiter » et « Alertes critiques des clients ». La cloche et la file donnent deux listes aux contenus différents. | Le premier nombre ressemble à un indicateur décoratif et la différence des files demande une découverte par clic. Marquer visuellement les décisions et les alertes, avec un libellé mobile bref ou deux pictogrammes différents accompagnés d’un mot. Réussite attendue — une personne peut nommer les deux destinations avant de les ouvrir. | Important · [Accueil 390](captures-codex/sa-aujourdhui-390.png) |
| SA-03 | En-tête et Développement commercial, demande en cours, 768 px | Ouvrir Croissance à 768 px. L’en-tête occupe deux rangs : le courriel et l’avatar passent seuls sous le logo, les alertes et la recherche. À 390 px, le logo est compact et l’avatar revient dans le rang principal. | La présentation des espaces change au format intermédiaire et ajoute de la hauteur à chaque page. Utiliser le logo compact, le menu et l’avatar seuls à ce palier, en gardant le nom dans le panneau du compte. Réussite attendue — un rang à 768 px sans couper recherche ou alertes. | Important · [Croissance 768](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-croissance-768.png) |
| SA-04 | Développement commercial, vide puis une demande, 390 et 768 px | L’onglet « Demandes de contact », le bouton de titre « Demandes de contact » et le lien « Examiner les demandes » pointent tous vers la même file. À 390, les trois onglets s’étendent sur trois lignes avant le titre. | Le dirigeant revoit trois fois la même destination et perd la place qui pourrait afficher le contact ou la relance. Conserver un lien de rubrique et une action utile sur le contact en attente. Donner au sélecteur d’onglets une présentation qui garde le titre près du haut. | Confort · [Croissance 390](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-croissance-390.png), [Croissance 768](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-croissance-768.png) |
| SA-05 | Assistance clients, un signalement bloquant, 390 et 1440 px | Avec « 1 Blocages à traiter », l’en-tête, deux raccourcis, trois cartes de chiffres et la première ligne de filtres passent avant le dossier lui-même. Le chiffre reste une statistique sans lien vers le dossier. À 1440 px, la première carte de la file est une contestation de niveau majeur alors qu’un signalement bloquant est présent. | Un signal critique se lit mais ne donne pas une façon immédiate d’agir. Corriger le singulier et relier « 1 blocage à traiter » à la première demande critique ou activer une vue filtrée correspondante. Garder les idées et les demandes sur les données dans les accès secondaires. Réussite attendue — ouvrir le premier blocage en un geste depuis ce repère. | Important · [Assistance 390](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-assistance-390.png) |
| SA-06 | Abonnements et finances, services prestataires non reliés, 390 et 1440 px | La carte « 0 Abonnements actifs » porte « État confirmé par Stripe ». Le volet « Comprendre les chiffres » indique que la source est le dernier état enregistré dans Gerimmo. Dans Santé, la facturation apparaît comme service à relier. L’heure en tête correspond à l’ouverture de la page. | La page peut suggérer une confirmation récente que son propre détail ne garantit pas. Écrire « Dernier état enregistré dans Gerimmo » et afficher la date connue de synchronisation ou « Synchronisation à vérifier » si elle manque. La lecture du banc ne révèle aucune erreur de paiement réelle. | Important · [Finances 390](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-finances-390.png), [Santé 1440](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-sante-1440.png) |
| SA-07 | Santé et connexions, services fictifs non reliés, 1440 px | La même carte indique « Les nouveaux envois ponctuels sont bloqués », « Aucun courriel bloqué dans les résultats consultés » et « 17 notifications à préparer ou vérifier ». Les deux premiers textes désignent respectivement une protection et la file de suivi. | La décision « puis-je envoyer ? » et le diagnostic des éléments bloqués se lisent avec le même vocabulaire. Afficher deux statuts nommés « Nouveaux envois : suspendus » et « File existante : aucun courriel en échec détecté », puis donner l’action pour les notifications. | Important · [Santé 1440](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-sante-1440.png) |
| SA-08 | Santé et connexions, services non configurés du banc, 390 et 1440 px | Le résumé cite « 19 points » comme un nombre unique bien qu’il regroupe 6 connexions manquantes, 12 tâches sans passage enregistré et un dossier légal incomplet. Une autre connexion à vérifier est ajoutée dans la phrase à la suite. Sous « Connexions des services », l’audit a pu ouvrir de nombreux volets identiquement intitulés « Détails techniques ». | Un service absent et un incident qui doit être traité aujourd’hui se retrouvent dans le même nombre sans ordre de résolution. Séparer « À traiter maintenant » de « À configurer ou à vérifier » et donner un sujet à chaque titre de détail, par exemple « Détails de la facturation ». | Important · [Santé 390](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-sante-390.png), [Santé 1440](https://github.com/GERIMMO/GERIMMO_V4/blob/20b54d413f35d4ba3314e65db73bc78f176a59af/audit-ecrans/captures-codex/sa-sante-1440.png) |

### Contrôles utiles

- Les cinq groupes s’ouvrent. Les 17 entrées sont présentées avec des libellés complets dans le menu. Le raccourci de recherche existe aussi à 390 px, dans le menu. Le focus arrive dans le champ et Échap rend le focus au bouton de menu. La recherche d’un nom inexistant affiche « Aucun résultat ».
- La cloche de supervision ouvre une liste annoncée comme en lecture seule. Sur le banc, les deux alertes critiques présentent la durée de retard et un lien « Voir le client ». L’alerte de 39 jours et celle d’un jour affichent chacune leur valeur.
- La page Développement commercial distingue la demande de contact de l’inscription. Le prospect fictif dont l’échéance est le 30 novembre reçoit un badge « En retard » et le compteur indique une action en retard. Le caractère vide de la première visite est annoncé correctement.

### Couverture et limites

- **34 modèles de route ouverts au moins une fois.** Le premier passage a relevé 240 réponses HTTP 200, puis le support interne a été atteint aux trois largeurs depuis la fiche d’une organisation fictive et le lien « Ouvrir le support » de son espace en lecture seule. La page indiquait « Aucun reste à encaisser sur cette période ». Le cas avec un reste et la saisie d’un virement restent NT. Une adresse inconnue rend l’écran d’erreur aux trois largeurs. Les états initiaux comprennent des objets du jeu de recette.
- **279 PNG générés, 27 regardés individuellement et 8 retenus.** La matrice marque `NT` les prises non relues, y compris si le navigateur a chargé la page. Les volets ont été ouverts dans le navigateur, et les libellés de leurs choix relus dans l’interface et dans le relevé DOM. Les changements de filtres et les onglets secondaires d’Encaissements et coûts restent à exercer dans une passe dédiée.
- **Contrastes.** L’échantillon automatisé des textes sur fonds opaques uniformes ne remplace pas une mesure d’accessibilité des icônes ou des fonds illustrés. Des libellés de 12 px apparaissent sur la finance, l’assistance et la santé. Le rendu à 200 %, les préférences de réduction du mouvement et un téléphone physique restent non testés.
- **Exploitation.** Le banc montre le cas de services non reliés. La santé opérationnelle avec tous les prestataires et des abonnements payants synchronisés reste non testée. Les déclenchements de sauvegarde, de purge, d’ouverture commerciale, de publication, d’envoi, de retrait de droit et de fermeture n’ont pas été exécutés. Les deux routes techniques d’export et de pièce d’artisan restent non testées.

## Ordre proposé après le premier passage

| Rang | Travail | Vérification de sortie |
|---|---|---|
| 1 | Aligner les actions des accueils sur l’état du dossier et sur les droits visibles (PRO-06, PRO-07, AR-D01) | L’essai expiré explique la lecture seule avant une saisie. Un devis reçu ouvre l’examen du devis. Une intervention commencée mène à la photo ou au bilan selon ce qui manque. |
| 2 | Identifier les demandes et les personnes sans détour (LOC-01, LOC-02, LOC-05, PRO-08) | Deux incidents affichent deux noms. Le contrat individuel nomme la chambre. Un dépôt demandé expose le bon formulaire. Le nom du colocataire reste entier avant un départ. |
| 3 | Exposer les montants selon leur sens et leur provenance (LOC-04, LOC-06, SA-06) | Un dossier à 0 € expose l’état de son décompte. Le document et son bandeau nomment l’émetteur utile. La facturation indique quand et où l’information a été obtenue. |
| 4 | Mettre le retard et la décision utile au premier écran (PRO-03, PRO-05, PRO-10, SA-01, SA-02, SA-05) | Le retard se lit dans le texte, avec un contraste d’au moins 4,5:1. L’action de supervision prioritaire est accessible dès l’ouverture. |
| 5 | Redonner de la place aux éléments utiles sur tablette et téléphone (PRO-01, PRO-02, PRO-04, PRO-12, LOC-07, AR-D04, SA-03, SA-04) | Les cartes épousent leur contenu à 768 px. Un onglet ou filtre se découvre à 390 px. Le solde d’une facture est visible dès l’ouverture de sa fiche. |

## Limites du premier passage

La couverture visuelle est **partielle**. Les pages, variantes et commandes restantes sont indiquées NT, y compris les écrans capturés qui n’ont pas bénéficié d’une relecture visuelle démontrée. Les prises de vue utilisent un navigateur d’ordinateur. Les téléphones physiques, l’accessibilité complète au clavier et au lecteur d’écran, les animations, la fatigue visuelle à 200 % et les situations de panne provoquée ou de connexion instable restent à éprouver. Les mesures de contraste concernent les emplacements explicitement mesurés. Les effets des gestes qui écrivent ou engagent restent hors des constats d’affichage.

Le présent dossier porte sur le banc. Il ne contient aucun examen d’un compte réel, audit juridique ou comparatif commercial. La branche ne modifie aucun fichier d’application.

## Matrices du premier passage

Ces relevés datés gardent la trace de l’étendue initiale. Les matrices de la deuxième passe, en fin de rapport, complètent les entrées NT* qui ont depuis été relues.


<details>
<summary>Matrice propriétaire, routes et vues relues</summary>

Dans chaque cellule, les largeurs sont **1440 / 768 / 390**. **NT\*** indique une prise obtenue dont la revue visuelle reste à faire. Pour les pages longues, V porte sur la première vue et les contrôles décrits ci-dessous. La suite de l’écran reste à examiner si elle n’est pas citée. Les routes communes et les refus attendus font partie de l’inventaire.

| Écran | Neuf | En cours | Rempli | Essai expiré |
|---|---|---|---|---|
|  `abonnement` | NT* / NT* / NT* | NT* / NT* / NT* | V / V / V | V / V / V |
|  `abonnement/resiliation` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `abonnement/retractation` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `administration` | NT / NT / NT | NT / NT / NT | V / V / V | NT / NT / NT |
|  `agenda` | NT / NT / NT | NT / NT / NT | V / V / V | NT / NT / NT |
|  `alertes` | V / V / V | V / V / V | D / D / D | NT* / NT* / NT* |
|  `artisans` | NT / NT / NT | NT / NT / NT | V / V / V | NT / NT / NT |
|  `baux/[bailId]/edl/[edlId]` | NT / NT / NT | NT / NT / NT | NT / NT / NT | NT / NT / NT |
|  `baux/[bailId]` | NT / NT / NT | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT |
|  `comptabilite/fiscal` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `comptabilite/lmnp` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `comptabilite` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `comptabilite/reprise` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `diagnostics/[diagnosticId]` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `documents/catalogue` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `documents` | NT* / NT* / NT* | NT* / NT* / NT* | V / D / D | NT / NT / NT |
|  `faq` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `incidents/[incidentId]` | NT / NT / NT | NT / NT / NT | V / V / V | NT / NT / NT |
|  `incidents/nouveau` | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT |
|  `incidents` | V / V / V | NT* / NT* / NT* | V / V / V | NT / NT / NT |
|  `journal/[slug]` | NT / NT / NT | NT / NT / NT | V / V / V | NT / NT / NT |
|  `journal` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `lots/[lotId]` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `loyers` | V / V / V | V / V / V | V / V / V | NT* / NT* / NT* |
|  `loyers/pointage` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `mandats` | NT / NT / NT | NT / NT / NT | V / V / V | NT / NT / NT |
|  `messages` | NT / NT / NT | NT / NT / NT | V / V / V | NT / NT / NT |
|  `Tableau de bord` | D / D / D | D / D / D | D / D / D | D / D / D |
|  `parc/[bienId]/lots/[lotId]` | NT* / NT* / NT* | NT* / NT* / NT* | V / V / V | NT / NT / NT |
|  `parc/[bienId]` | NT* / NT* / NT* | NT* / NT* / NT* | D / D / D | NT / NT / NT |
|  `parc/import` | NT / NT / NT | NT / NT / NT | V / V / V | NT / NT / NT |
|  `parc/nouveau` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | D / D / D |
|  `parc` | V / V / V | NT* / NT* / NT* | V / V / V | NT* / NT* / NT* |
|  `personnes/[personId]` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `personnes` | NT* / NT* / NT* | NT* / NT* / NT* | V / V / D | NT / NT / NT |
|  `profil` | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT |
|  `regles` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `renovation` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `reseau` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `statistiques` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `/compte/donnees` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `/compte` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `/espaces` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `/quittance/[quittanceId]` | NT / NT / NT | NT / NT / NT | D / D / D | NT / NT / NT |
|  `/securite` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |
|  `/veille` | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT / NT / NT |

| Variante ou ouverture | État | 1440 / 768 / 390 | Périmètre |
|---|---|---|---|
| Fenêtre de traitement | Alerte critique, retard de 39 jours | D / D / D | Surtitre, échéance, note, fermeture et option d’affectation absente |
| Fenêtre de traitement | Alerte à venir | NT* / NT* / NT* | Texte et options vérifiés via le navigateur, finition visuelle à relire |
| Tâches supplémentaires | Rempli | D / D / D | Échéance des actions à venir et iconographie |
| Réception des loyers et demandes prioritaires | Rempli | D / D / D | Volet ouvert, ordre des actions et incident avec devis |
| Mes automatismes et outils | Rempli | D / D / D | Volet ouvert, état des envois et accès outils |
| Finances filtrées par SCI, provenance du total | Rempli | V / V / V | Filtre sélectionné, cartes et deux lignes du détail |
| Fiche bail commun | Rempli | V / V / D | Contrat et liste des colocataires, départ affiché |
| Fiche bail individuel par chambre | Rempli | D / D / D | Identité de la chambre et choix de bénéficiaire du garant |
| Fiche bail terminé | Rempli | V / V / V | Statut, impayé et prochaine action |
| Fiches logement en colocation | Commun et chambre | NT* / NT* / NT* | Prises générées, revue à compléter |
| Fiche logement introuvable | Identifiant fictif absent | V / V / V | Accueil de l’erreur, sans soumission |
| Tableau de bord en chargement | Essai expiré | V / NT / NT | Passage spontané vu à 1440 px, durée et réseau lent non mesurés |

Les ouvertures consignées couvrent notamment Recherche et Compte, le menu bas mobile, les trois rubriques de Finances, le formulaire de dépense, la provenance du loyer, les quatre onglets de l’incident et les volets de prise en charge. La route de dépôt de document, les étapes profondes d’inscription ou d’import, les options de chaque formulaire et les mutations restent à vérifier systématiquement. Les appels à « Administration » et « Mandats » ont rendu le 404 prévu pour le propriétaire direct. La page d’état des lieux reste **non testée**. L’article du journal et la quittance de décembre ont été ouverts depuis leurs liens à chaque largeur. La quittance a été lue à l’écran, sans impression ni comparaison des fichiers d’export financier.

</details>


<details>
<summary>Matrice locataire, routes et cas</summary>

Chaque cellule suit l’ordre **1440 / 768 / 390**. **NT\*** indique une vue ouverte et capturée dont la revue visuelle individuelle n’est pas établie. Les défauts D localisent les états et tailles cités et prouvés dans les constats. L’absence de V n’annule pas les mesures de navigation et de lecture des contrôles du tableau ci-dessus.

| Écran | Préparation | Meublé | Colocation commune | Départ | Par chambre | SCI | Cotitulaire |
|---|---|---|---|---|---|---|---|
| Accueil | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT |
| Mon logement | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / D / NT* | NT* / NT* / NT* | NT* / NT* / NT* |
| Mes documents | NT* / D / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* |
| Mes paiements | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | D / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* |
| Mes demandes | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / D | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* |
| Signaler un problème | NT* / NT* / D | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT |
| Mon bailleur | D / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* |
| Les règles à connaître | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Questions fréquentes | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Mes relevés | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Attestation de loyer | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Reçu ou quittance | NT / NT / NT | D / D / D | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT* / NT* / NT* | NT* / NT* / NT* |
| Sécurité du compte | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Mes données | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Aide et retours | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Mes espaces | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Page inconnue | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT* / NT* / NT* | NT / NT / NT | NT / NT / NT | NT / NT / NT |

Ouvertures documentées. La fenêtre « Tout mon logement » sur meublé présente le défaut LOC-07 à 390 px. Les menus de compte et de navigation, les propositions de créneau, l’annonce de départ, le plan de paiement, le formulaire de signalement et ses menus ont été exercés dans les cas nommés au bilan locataire. Les autres variantes et les soumissions restent NT.

</details>


<details>
<summary>Matrice artisan, routes et variantes capturées</summary>

Ordre des verdicts **1440 / 768 / 390**. **NT\*** indique une capture ou un renvoi enregistré dans le navigateur dont la revue visuelle restait insuffisante. Tous les états absents du tableau sont NT.

| Route et variante | État du compte ou dossier | 1440 / 768 / 390 |
|---|---|---|

| `/artisan` | attente | NT* / NT* / D |
| `/artisan` | cours | D / D / D |
| `/artisan` | refus | NT* / NT* / NT* |
| `/artisan` | rempli | NT* / NT* / NT* |
| `/artisan/agenda` | attente | NT* / NT* / NT* |
| `/artisan/agenda` · a-organiser | attente | NT* / NT* / NT* |
| `/artisan/agenda` | cours | NT* / NT* / NT* |
| `/artisan/agenda` · a-organiser | cours | NT* / NT* / NT* |
| `/artisan/agenda` | rempli | NT* / NT* / NT* |
| `/artisan/agenda` · a-organiser | rempli | NT* / NT* / NT* |
| `/artisan/devis` | attente | NT* / NT* / NT* |
| `/artisan/devis` | cours | NT* / NT* / NT* |
| `/artisan/devis` | rempli | NT* / NT* / NT* |
| `/artisan/devis/[sollicitationId]` · brouillon | cours | NT* / NT* / NT* |
| `/artisan/devis/[sollicitationId]` · envoyee-1 | rempli | NT* / NT* / NT* |
| `/artisan/devis/[sollicitationId]` · envoyee-2 | rempli | NT* / NT* / NT* |
| `/artisan/devis/[sollicitationId]` · retenue-3 | rempli | NT* / NT* / NT* |
| `/artisan/entreprise` | attente | NT* / NT* / NT* |
| `/artisan/entreprise` | cours | NT* / NT* / NT* |
| `/artisan/entreprise` | refus | NT* / NT* / NT* |
| `/artisan/entreprise` | rempli | NT* / NT* / NT* |
| `/artisan/attestations` | attente | NT* / NT* / NT* |
| `/artisan/attestations` | cours | NT* / NT* / NT* |
| `/artisan/attestations` | rempli | NT* / NT* / NT* |
| `/artisan/attestations` · depot | rempli | NT* / NT* / NT* |
| `/artisan/facturation` | attente | NT* / NT* / NT* |
| `/artisan/facturation` | cours | NT* / NT* / NT* |
| `/artisan/facturation` | rempli | NT* / NT* / NT* |
| `/artisan/facturation/[factureId]` | rempli | NT* / NT* / D |
| `/artisan/clients` | attente | NT* / NT* / NT* |
| `/artisan/clients` | cours | NT* / NT* / NT* |
| `/artisan/clients` | refus | NT* / NT* / NT* |
| `/artisan/clients` | rempli | NT* / NT* / NT* |
| `/artisan/clients/[clientId]` | rempli | NT* / NT* / NT* |
| `/artisan/devis/nouveau` | attente | NT* / NT* / NT* |
| `/artisan/devis/nouveau` | rempli | NT* / NT* / NT* |
| `/artisan/chantiers/[chantierId]` · brouillon | rempli | NT* / NT* / NT* |
| `/artisan/chantiers/[chantierId]` · planifie | rempli | NT* / NT* / NT* |
| `/artisan/chantiers/[chantierId]` · termine | rempli | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]` · acceptee | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]` · bilan | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]` · en_cours | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]` · facture | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]` · facturee | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]` · proposee | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]` · acceptee-2 | rempli | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]` · planifiee-1 | rempli | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]/creneaux` | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]/compte-rendu` | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]/compte-rendu/bilan` · bilan-ouvert | cours | NT* / NT* / V |
| `/artisan/missions/[interventionId]/compte-rendu/bilan` · photo-manquante | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]/facture` · deja-deposee | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]/facture` · depot-disponible | cours | NT* / NT* / NT* |
| `/artisan/missions/[interventionId]/facture` · trop-tot | cours | NT* / NT* / NT* |
| `/artisan/note` | attente | NT* / NT* / NT* |
| `/artisan/note` | cours | NT* / NT* / NT* |
| `/artisan/note` | rempli | NT* / NT* / NT* |
| `/artisan/regles` | attente | NT* / NT* / NT* |
| `/artisan/regles` | cours | NT* / NT* / NT* |
| `/artisan/regles` | rempli | NT* / NT* / NT* |
| `/artisan/inscription` · entreprise | neuf | NT* / NT* / D |
| `/artisan/inscription` · compte | public | NT* / NT* / NT* |
| `/artisan/invitation/[invitationId]` | attente | NT* / NT* / D |
| `/artisan/invitation/[invitationId]` · expiree | attente | NT* / NT* / NT* |
| `/artisan/panne` | attente | NT* / NT* / NT* |
| `/artisan/panne` | rempli | NT* / NT* / NT* |

</details>



<details>
<summary>Matrice super admin, routes et état des relectures</summary>

Le menu et l’en-tête ont également été ouverts séparément. Les quatre vues « Utilisateurs », « Organisation », « Paramètres » et « Support interne » partagent les défauts de l’en-tête à 390 et 768 px (SA-02, SA-03). Les fonctions du support ont été vues sur un dossier sans reste à encaisser.

| Route écran | neuf | en-cours | rempli |
|---|---|---|---|
| `/admin/artisans` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/autonomie` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/brief/[equipe]` | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/brief` | 390 D, 768 V, 1440 D | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/clients/artisans/[artisanId]` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/clients` | NT (aucune capture) | NT (aucune capture) | 390 D, 768 D, 1440 V |
| `/admin/clients/personnes/[personId]` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/comptes/[accountId]` | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/conservation` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/consignes` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/couverture` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/devis` | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/donnees` | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/equipes` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/journaux` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/liste-attente` | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/marketing` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/marque-blanche` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/organisations/[orgId]` | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 D, 768 D, 1440 V |
| `/admin/organisations/[orgId]/support` | NT (aucune capture) | NT (aucune capture) | 390 D, 768 D, 1440 V |
| `/admin/organisations/nouvelle` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin` | NT (aucune capture) | NT (aucune capture) | 390 D, 768 V, 1440 D |
| `/admin/parametres` | NT (aucune capture) | NT (aucune capture) | 390 D, 768 D, 1440 V |
| `/admin/publications/[id]` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/publications/nouvelle` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/publications` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/relais` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/retours/[retourId]/evaluations` | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/retours` | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 D, 768 V, 1440 D | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/sante` | NT (aucune capture) | NT (aucune capture) | 390 D, 768 V, 1440 D |
| `/admin/securite` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/territoire` | 390 D, 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 D, 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/territoire/prospects/[id]` | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/veille` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |
| `/admin/ecran-inexistant-audit` | NT (aucune capture) | NT (aucune capture) | 390 (introuvable) NT, 768 (introuvable) NT, 1440 (introuvable) NT |
| `/compte` | NT (aucune capture) | NT (aucune capture) | 390 NT (capturé), 768 NT (capturé), 1440 NT (capturé) |

</details>

## Mission 2 — Contre-vérifications du 5 décembre

Même révision applicative, même banc local de 593 migrations, jeux fictifs indépendants du banc de Claude. Les navigateurs étaient en français, à l’heure de Paris. Les relevés du 4 décembre restent datés du premier passage. Lorsqu’une preuve de ce passage quitte la sélection courante de 40 PNG, son lien pointe vers le premier commit de la PR.

### Les onze constats demandés par Claude

| Constat | Verdict et portée | Écart, effet et correction à vérifier |
|---|---|---|
| P-19 · Important | **Reproduit**, propriétaire seul, À faire, 390/768/1440. | Le bouton « Clore ou confier » est présent sur l’alerte « Devis reçu, à décider ». Sa fenêtre propose « Examiner le devis reçu » et « Clore à la main ». Le champ d’affectation est absent. Utiliser le même critère que la fenêtre pour le libellé et laisser l’examen du devis comme action principale. [Bouton à 390](captures-codex/m2-p19-liste-390.png) · [Fenêtre à 390](captures-codex/m2-p19-fenetre-390.png) |
| P-13 · Important | **Reproduit**, propriétaire, Finances, 390/768/1440. | Le total « À encaisser » de 870 € porte sur décembre. Le loyer de 870 € de novembre, échu, n’est indiqué qu’en « dette antérieure » après ouverture du volet des loyers. Les 740 € du bail terminé figurent dans À faire et sur le bail, sans ligne dans la synthèse de décembre. Montrer les arriérés par bail, avec leurs périodes, et séparer les sommes échues des prochaines échéances. [Finances à 1440](captures-codex/m2-p13-finances-1440.png) |
| P-08 · Important | **Reproduit**, propriétaire, Biens & locations, 390/768/1440. | Dans la liste, « Les Trois Balcons » affiche son adresse et « 3 lots ». Il faut ouvrir la fiche pour comprendre l’occupation et aller plus loin pour voir qui détient le bien ou quel logement a un impayé. Montrer le détenteur, l’occupation et l’action utile à chaque ligne. [Liste à 768](captures-codex/m2-p08-biens-768.png) |
| L-01 · Important | **Reproduit**, locataire en colocation à bail commun, 390/768/1440. | Trois cotitulaires, 1 800 € appelés, 1 200 € reçus, 600 € encore dus sur le bail. L’accueil dit « Il reste 600,00 € à régler par virement à votre bailleur » sans préciser la portée commune. Nommer « Reste à régler sur le bail commun » et expliquer la répartition disponible sans inventer une part personnelle. [Paiements à 390](captures-codex/m2-l01-paiements-390.png) |
| L-06 · Important | **Reproduit**, bail terminé avec adhésion encore active, 390/768/1440. | L’accueil dit « Votre bail n’est pas encore actif » pour un bail terminé le 31 octobre avec 560 € d’octobre à régler. Le texte persiste après finalisation du décompte. Le départ individuel d’un bail commun et le bail terminé avec adhésion inactive rendent une vue de départ distincte. Fonder l’accueil sur l’occupation enregistrée et garder un accès direct à l’ancien dossier. [Accueil après finalisation à 390](captures-codex/m2-l06-apres-finalisation-390.png) |
| P-28 · Important | **Reproduit**, propriétaire, Documents et Finances, 390/768/1440. | La quittance de décembre à 825 € s’ouvre depuis Finances. Dans le même périmètre, Documents indique « Aucun document pour l’instant ». Intégrer le type « Quittance et reçu » ou fournir le lien vers le bon endroit dans l’état vide. [Documents à 390](captures-codex/pro-12-documents-390.png) |
| P-42 · Important | **Reproduit**, propriétaire, trois formats avant décision, action exécutée à 1440. | Une activation de « Retenir ce devis » retient **240 €**, crée une mission et ferme l’alerte. La décision et l’unique mission persistent. À 1440 et 768 la fiche relue affiche « Devis retenu — 240,00 € » et à 390 la carte de mission affiche « Confiée ». Proposer une confirmation qui reprend le montant, l’artisan et la prise en charge. [Commande à 390](captures-codex/m2-p42-avant-390.png) |
| P-44 · Important | **Reproduit** sur une clôture distincte, 390/768/1440 avant clôture, geste confirmé à 1440. | L’artisan a terminé l’intervention le 5 décembre pour un rendez-vous confirmé le 12 à 9 h. Le formulaire de clôture est accessible aux trois formats et l’avertissement lié à ces dates y est absent. Le propriétaire a choisi « Résolu ». L’état « Incident clos » et le commentaire ont persisté. Sur la recette facture distincte, le contrôle du travail est explicitement demandé à la validation. Montrer le même repère de dates au moment de clore. [Formulaire de clôture à 390](captures-codex/m2-p44-cloture-390.png) |
| P-46 · Bloquant pour la fiabilité du décompte | **Reproduit**, confirmation propriétaire à 1440. | Le bail prévoit **520 €** de dépôt, le dossier contient **0 € enregistré** et le décompte affiche **−560 €**. La fenêtre indique que la finalisation fige le solde. Elle n’expose pas les 520 € prévus au contrat. Présenter les deux valeurs et demander une vérification explicite avant de rendre le décompte définitif. Un montant non enregistré doit rester distinct d’un non-versement confirmé. [Confirmation à 1440](captures-codex/m2-p46-confirmation-1440.png) |
| P-47 · Important | **Reproduit**, décompte en préparation à 1440. | Le 5 décembre, un terme à échéance du 6 décembre est repris pour **667,74 €** après prorata et titré « Impayés imputés ». Ce libellé et le montant persistent dans le brouillon. Distinguer « Loyers échus non payés » de « Sommes restant dues à une date future ». La vérification établit le libellé et les dates du banc. [Montant dans le brouillon à 1440](captures-codex/m2-p47-impayes-1440.png) |
| A-06 · Important | **Reproduit**, artisan, dépôt de facture après un compte rendu anticipé, 390/768/1440. | Gerimmo dit « l’agence le lira avant de la valider » alors que le donneur d’ordre est un propriétaire particulier. Utiliser « votre client » dans ce contexte. [Facture à 390](captures-codex/m2-a06-facture-390.png) |

### Enregistrements vérifiés chez les deux rôles

**Facture artisan → propriétaire → artisan.** Dans le dossier fictif AUD-AR-04, l’artisan a soumis son compte rendu puis déposé un PDF de **203,50 €** à 390 px. L’enregistrement subsiste après rechargement. « Ma facturation » affiche **333,40 € sur deux factures à valider**, dont une autre à 129,90 €. Le propriétaire à 1440 px a ouvert le détail et téléchargé les **620 octets** d’origine, contrôlés par empreinte. Après validation, le dossier proposait **203,50 € à régler** et aucun règlement n’existait. La déclaration fictive de règlement produit **une** écriture « Dépense / travaux » de **203,50 €**, revue dans le journal après rechargement. L’artisan voit ensuite **203,50 € annoncés réglés par son client**, **0 € déclarés reçus par lui** et une autre facture à 129,90 € toujours en attente. L’encadré « contrôlez le travail avant de valider » reste affiché dans la facture réglée (P-49). Le compteur artisan intermédiaire entre validation et déclaration n’a pas été relevé. [Facture réglée et avertissement périmé](captures-codex/m2-p49-facture-reglee-1440.png)

**Décompte → locataire parti.** Le propriétaire à 1440 px a saisi la remise des clés du **31 octobre**, démarré la restitution, puis finalisé. L’état finalisé, un seul événement et le solde de **−560 €** sont présents après rechargement. Aucun règlement ou envoi postal n’a été déclaré. Le locataire voit **560 € restants** et l’état « Décompte établi » aux trois dimensions. Le propriétaire a généré **un PDF**, puis l’a mis à disposition depuis « Documents → Partage et signatures ». Les deux pages sont consultables sur les trois formats. Le téléchargement depuis le portail à 1440 px donne le fichier identique de **97 213 octets**, vérifié par empreinte SHA-256. La carte Paiements donne le montant sans raccourci direct vers le PDF classé dans Mes documents. [Accueil qui reste en attente après finalisation](captures-codex/m2-l06-apres-finalisation-390.png)

### Autres défauts révélés par la passe élargie

| Rôle et état | Observation | Correction et preuve |
|---|---|---|
| Propriétaire, aucun bien, Incidents, 390/768/1440 · Important | « Déclarer un incident » ouvre un formulaire qui exige « Logement concerné ». Le menu ne contient que son invitation désactivée « Choisissez le logement… ». Le compte reçoit un bouton de déclaration alors qu’il lui manque le préalable. | Dire « Ajoutez d’abord un logement » et proposer l’accès correspondant depuis l’état vide. [Formulaire à 390](captures-codex/m2-pro-sans-bien-390.png) |
| Propriétaire, essai expiré, 390/768/1440 · Important | La famille PRO-06 dépasse l’assistant de création. « Inviter un artisan », « Déposer un document », « Déclarer un incident » et « Ajouter une dépense » restent visibles sous le bandeau lecture seule. La disponibilité des écritures n’a pas été éprouvée. | Faire parler un garde d’affichage commun à toutes ces entrées et conserver les actions de consultation permises. [Assistant](captures-codex/pro-06-ajout-essai-termine-390.png) |
| Propriétaire, confirmation du loyer au clavier, 390/768/1440 · Important | Après Entrée sur « J’ai reçu le loyer », le contrôle est remplacé par le formulaire et le focus retombe sur la page. « Annuler » supprime le formulaire et perd aussi le focus. Tab arrive ensuite sur un champ. Échap garde le formulaire ouvert. | Placer le focus sur le titre ou le premier champ utile, puis le rendre au bouton après annulation. Aucun règlement n’a été confirmé pendant ce test clavier. Mesure P-52 sur les trois formats. |
| Locataire, bail commun, Historique des paiements · Important | La pastille « Paiement partiel · à venir » couvre le montant à 390 et 1440 px. À 390 px, le mois est tronqué. L’état observé à 768 px est lisible. | Distribuer mois, statut et montant sur des rangées qui peuvent se replier. Les chiffres doivent rester entièrement visibles aux trois tailles. [Historique à 390](captures-codex/m2-l02-historique-390.png) |
| Locataire, bail terminé et adhésion encore active, 390/768/1440 · Important | « À transmettre » propose encore un dépôt d’assurance avec date de fin de validité sur ce dossier sans demande de pièce. La soumission n’a pas été testée. | Afficher les pièces conservées et distinguer un bail terminé d’un bail en préparation. [Assurance à 390](captures-codex/m2-l13-assurance-390.png) |
| Artisan, devis à chiffrer au clavier, 390/768/1440 · Important | Après ajout d’une prestation, le focus suit le bouton repoussé sous la fenêtre visible. Retirer la ligne rend le focus à la page. Dans les deux cas, l’artisan perd son point de reprise. | Focus sur le premier champ de la nouvelle ligne puis sur une commande voisine à la suppression. [Ajout à 390](captures-codex/m2-a09-ajout-390.png) |
| Super admin, Assistance, 390/768/1440 · Important | Une demande « En cours de traitement » ouvre son formulaire avec « En examen » présélectionné. Répondre sans examiner le sélecteur peut donc revenir à un état différent. | Préremplir l’état courant s’il est disponible, sinon demander un choix explicite. Formulaire observé sans soumission. [Assistance à 390](captures-codex/m2-sa-assistance-390.png) |
| Super admin, organisation dont l’essai a expiré, 390/768/1440 · Important | Le titre de la fiche porte « Essai », le résumé « Essai terminé ». À proximité, une fiche d’ancien locataire sans espace éligible développe un bloc « Offrir des mois d’abonnement » qui ne propose aucune action. | Conserver un statut commercial uniforme et conditionner le panneau d’offre à l’éligibilité du dossier. [Essai à 390](captures-codex/m2-sa-essai-expire-390.png) |
| Super admin, double authentification au clavier, 390/768/1440 · Important | Entrée sur « Configurer mon application » puis un code de test refusé rendent successivement le focus à la page. Après le refus, Tab atteint « Annuler la configuration ». Un code fictif valide mène ensuite à Aujourd’hui. | Placer puis maintenir le focus dans le champ et relier le texte d’erreur à ce champ. La capture masque le matériel d’authentification de test. [Focus à 390](captures-codex/m2-s07-mfa-390.png) |

La relecture des commandes ouvertes a fait ressortir les points suivants chez le propriétaire.

| Écran, état et priorité | Constat et correction proposée |
|---|---|
| Bail commun → Contrat, profil rempli, 390 et 768 px · Important | « Quote-part cumulée 050 % » au-dessus de la ligne à « 50 % ». Contrôler le type de la valeur avant de calculer le total affiché et éprouver les parts décimales. L’imputation comptable n’a pas été vérifiée sur ce cas. [Quote-part à 768](captures-codex/m2-pro-quote-part-768.png) |
| Personnes → Déposer moi-même, profil rempli, 390 et 1440 px · Confort | « Expire le (assurance) » reste affiché quand « Pièce d’identité » est sélectionné. Conditionner le champ au type de pièce et indiquer les champs facultatifs. [Justificatif à 390](captures-codex/m2-pro-justificatif-390.png) |
| Fiche colocation → Argent, profil rempli, 390/768/1440 · Important | Location dit « bail actif », 1 260 € par mois et échéance le 5. Argent indique « Aucun loyer prévu » et 0 € en décembre sans expliquer si l’échéance est absente. Expliquer l’absence d’appel et donner le lien vers le suivi du bail. La cause comptable de l’absence d’échéance reste à vérifier sur un jeu qui contient cet appel. |
| Bail terminé → Départ, profil rempli, 768 px · Confort | Le montant « −50,00 € » et « créance locataire » sont rangés sous « Délai légal (1 mois) ». « Créance » se coupe entre deux lignes. Présenter le délai et le solde séparément, en disant qui doit quoi. Le montant et le délai n’ont pas été validés par cet examen. [Bloc à 768](captures-codex/m2-pro-creance-768.png) |
| Finances → Voir les 2 loyers de décembre, patrimoine rempli, 768 px · Important | La dernière colonne déborde dans le volet de quittancement. Sur le premier écran, **116 px sur 210 px** du bouton « Encaisser 870,00 € » sont hors de la zone visible et le badge de la ligne suivante est coupé. Le défilement horizontal interne de 126 px rétablit la lecture. À 390 px les cartes tiennent et à 1440 px le tableau tient. Utiliser les cartes lorsque la largeur réelle du volet ne suffit pas au tableau, ou donner un repère de défilement explicite. Aucun encaissement exécuté. [Bouton coupé à 768](captures-codex/m2-pro-quittancement-768.png) |
| Fiche logement → Historique du lot, profil rempli, 768 px · Confort | Les mois « December », « November » et « October » subsistent en français navigateur. Le libellé « Terme appelé » n’identifie pas la nature de l’opération. Formater les mois à partir d’une date et dire « Échéance de loyer ». Le même écart se voit côté locataire. |

Les précisions de lecture du locataire couvrent aussi quatre cas.

- **Important · Pièces et quittances.** Dans la fenêtre du logement, l’onglet Documents dit « Aucun document partagé avec vous pour l’instant » alors que la quittance est disponible sous « Mes documents ». Préciser la portée de l’onglet et ajouter le lien vers les quittances. La phrase sur les droits d’accès et la conservation relève du gestionnaire. Vérifié sur le bail commun aux trois tailles.
- **Confort · Dates et mots.** En meublé et en colocation, l’historique du logement affiche « December 2026 » et « November 2026 » en français navigateur. « Terme appelé » et « Bail colocation pris d’effet » peuvent devenir « Échéance de loyer » et « Début du bail de colocation ». L’attestation d’une seule période dit « 1 mois (de novembre 2026 à novembre 2026) ». L’ancienne location a besoin d’un texte adapté à son historique.
- **Confort · Repère de dossier.** Aide et retours, puis Mes espaces après départ, réutilisent le nom interne du patrimoine. Nommer le logement ou le bailleur connu de l’occupant.
- **Important · PDF du décompte.** Le nom de patrimoine figure en ouverture et en pied. Le solde principal se trouve page deux après un en-tête très haut. Un tiret subsiste si le téléphone est absent. Placer l’identité du bailleur et le solde en tête, puis grouper le détail sur une deuxième page quand il en a réellement besoin. Deux pages ouvertes aux trois tailles. Le pied « localhost » provient du banc.

Dans l’espace artisan, **deux incohérences d’état supplémentaires** ressortent. « Mon agenda → À organiser » propose trois créneaux sur des dossiers déjà démarrés (important). Le compte refusé porte une bannière « inscription refusée » suivie d’une carte qui parle encore de validation manquante (important). Montrer le geste utile selon l’état réel et garder un statut unique. L’écriture de ce compte est NT. Le total « 2 factures à valider » laisse aussi croire que l’artisan a une action de validation (confort). Dire « 2 factures en attente de validation par vos clients ».

Les essais de lecture seule et de contraste portent sur l’interface. Les mesures d’authentification concernent le parcours nominal et ses retours visuels sur comptes de test.

## Couverture après la deuxième passe

Largeurs par cellule dans l’ordre **1440 / 768 / 390 px**. **V** confirme une vue ou une interaction relue. **D** signale un défaut associé à cet écran ou à l’un de ses contrôles. **R** désigne un renvoi ou un refus explicite observé. **NT** signifie non testé pour cette variante. **NT†** signifie que ce jeu de données ne fournit pas le dossier requis pour instancier la route. Un tableau d’ouvertures ne certifie pas la réussite d’une action d’écriture. Les planches servent à relire le premier écran et les surfaces ouvertes. Les montants, documents, erreurs et contrôles cités ont aussi des relevés ciblés à taille originale.

<details>
<summary>Propriétaire · 46 modèles de route, cinq profils</summary>

**621 premières vues relues** et **69 combinaisons non instanciées** faute de dossier dans le profil. Chaque modèle est couvert au moins dans un profil. « Neuf » a un bien vacant. « Aucun bien » permet de vérifier les débuts de parcours. « Essai expiré » couvre la lecture seule. La 404 volontaire de la fiche du logement ne constitue pas un test de permission inter-clients.

| Écran | Aucun bien | Neuf | En cours | Rempli | Essai expiré |
| --- | --- | --- | --- | --- | --- |
| `/espace/[orgId]/abonnement` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/abonnement/resiliation` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/abonnement/retractation` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/administration` | R / R / R | R / R / R | R / R / R | R / R / R | R / R / R |
| `/espace/[orgId]/agenda` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/alertes` | V / V / V | V / V / V | V / V / V | D / D / D | V / V / V |
| `/espace/[orgId]/artisans` | V / V / V | V / V / V | V / V / V | V / V / V | D / D / D |
| `/espace/[orgId]/baux/[bailId]/edl/[edlId]` | NT† / NT† / NT† | NT† / NT† / NT† | NT† / NT† / NT† | V / V / V | NT† / NT† / NT† |
| `/espace/[orgId]/baux/[bailId]` | NT† / NT† / NT† | NT† / NT† / NT† | V / V / V | D / D / D | NT† / NT† / NT† |
| `/espace/[orgId]/comptabilite/fiscal` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/comptabilite/lmnp` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/comptabilite` | V / V / V | V / V / V | V / V / V | V / V / V | D / D / D |
| `/espace/[orgId]/comptabilite/reprise` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/diagnostics/[diagnosticId]` | NT† / NT† / NT† | NT† / NT† / NT† | NT† / NT† / NT† | R / R / R | NT† / NT† / NT† |
| `/espace/[orgId]/documents/catalogue` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/documents` | V / V / V | V / V / V | V / V / V | D / D / D | D / D / D |
| `/espace/[orgId]/faq` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/incidents/[incidentId]` | NT† / NT† / NT† | NT† / NT† / NT† | NT† / NT† / NT† | D / D / D | NT† / NT† / NT† |
| `/espace/[orgId]/incidents/nouveau` | D / D / D | V / V / V | V / V / V | V / V / V | D / D / D |
| `/espace/[orgId]/incidents` | D / D / D | V / V / V | V / V / V | V / V / V | D / D / D |
| `/espace/[orgId]/journal/[slug]` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/journal` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/lots/[lotId]` | NT† / NT† / NT† | R / R / R | R / R / R | R / R / R | R / R / R |
| `/espace/[orgId]/loyers` | V / V / V | V / V / V | V / V / V | D / D / D | V / V / V |
| `/espace/[orgId]/loyers/pointage` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/mandats` | R / R / R | R / R / R | R / R / R | R / R / R | R / R / R |
| `/espace/[orgId]/messages` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]` | D / D / D | D / D / D | D / D / D | D / D / D | D / D / D |
| `/espace/[orgId]/parc/[bienId]/lots/[lotId]` | NT† / NT† / NT† | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/parc/[bienId]` | NT† / NT† / NT† | V / V / V | V / V / V | D / D / D | V / V / V |
| `/espace/[orgId]/parc/import` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/parc/nouveau` | V / V / V | V / V / V | V / V / V | V / V / V | D / D / D |
| `/espace/[orgId]/parc` | V / V / V | V / V / V | V / V / V | D / D / D | V / V / V |
| `/espace/[orgId]/personnes/[personId]` | NT† / NT† / NT† | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/personnes` | V / V / V | V / V / V | V / V / V | V / V / D | V / V / V |
| `/espace/[orgId]/profil` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/regles` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/renovation` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/reseau` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espace/[orgId]/statistiques` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/compte/donnees` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/compte` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/espaces` | R / R / R | R / R / R | R / R / R | R / R / R | R / R / R |
| `/quittance/[quittanceId]` | NT† / NT† / NT† | NT† / NT† / NT† | NT† / NT† / NT† | D / D / D | NT† / NT† / NT† |
| `/securite` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| `/veille` | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |

### Menus, volets, onglets et formulaires du propriétaire

Les **604 tentatives d’ouverture** ont produit **521 captures relues** (174 à 390, 173 à 768 et 174 à 1440 px), dont des états de transition. **83 tentatives du premier relevé** n’ont pas produit de preuve d’ouverture distincte. Les 223 inventaires d’états d’interface ont complété le relevé des sous-commandes. Les listes natives sont relevées par leurs options rendues dans le navigateur, pour **337 occurrences** contenant des options. Les choix sont également lus sur les vues dont la soumission est NT.

| Écran ou surface | 390 px | 768 px | 1440 px |
| --- | --- | --- | --- |
| `abonnement` | 19 sur 19 | 19 sur 19 | 19 sur 19 |
| `accueil` | 38 sur 38 | 33 sur 33 | 33 sur 33 |
| `alertes` | 16 sur 16 | 16 sur 16 | 16 sur 16 |
| `bail-chambre` | 5 sur 6 | 5 sur 6 | 5 sur 6 |
| `bail-commun` | 5 sur 6 | 5 sur 6 | 5 sur 6 |
| `bail-depart` | NT | 4 sur 5 | NT |
| `depenses` | 5 sur 8 | 5 sur 8 | 5 sur 8 |
| `faq` | 5 sur 14 | 5 sur 14 | 5 sur 14 |
| `finances` | 25 sur 33 | 24 sur 33 | 24 sur 33 |
| `fiscalite` | 2 sur 2 | 2 sur 2 | 2 sur 2 |
| `immeuble` | 6 sur 6 | 6 sur 6 | 6 sur 6 |
| `import` | 1 sur 1 | 1 sur 1 | 1 sur 1 |
| `incident` | 4 sur 8 | 6 sur 8 | 5 sur 8 |
| `incidents` | NT | NT | 6 sur 8 |
| `liste-artisans` | 3 sur 3 | 2 sur 2 | 2 sur 2 |
| `livre` | 2 sur 2 | 2 sur 2 | 2 sur 2 |
| `lmnp` | 3 sur 3 | 3 sur 3 | 3 sur 3 |
| `logement` | 5 sur 5 | 5 sur 5 | 5 sur 5 |
| `logement-colocation` | 5 sur 5 | 5 sur 5 | 5 sur 5 |
| `messages` | 2 sur 2 | 2 sur 2 | 2 sur 2 |
| `parc` | 5 sur 5 | 5 sur 5 | 5 sur 5 |
| `personne` | 3 sur 3 | 3 sur 3 | 3 sur 3 |
| `personnes` | 5 sur 6 | 5 sur 6 | 5 sur 6 |
| `profil` | 10 sur 10 | 10 sur 10 | 10 sur 10 |

Les chiffres donnent le premier relevé, sur l’ensemble des profils. Parmi les 83 tentatives sans preuve initiale, **80 ont été reprises et relues** (26 à chaque largeur, puis les onglets Suivi et Échanges à 1440 px). Les trois entrées restantes concernent deux accès à la clôture déjà jouée sur le dossier P-44 et un retrait de mission maintenu NT. **30 liens** de la navigation ont aussi été suivis par Entrée jusqu’à leur destination. Le sélecteur SCI a réellement changé le périmètre aux trois largeurs. Les **18 téléchargements** CSV et PDF pour SCI, nom propre et ensemble ont été ouverts et comparés. La SCI et l’ensemble donnaient **1 695 € appelés, 825 € reçus et 870 € à encaisser** sur ce mois du jeu d’essai. Le filtre nom propre donnait zéro sur les trois montants, en l’absence d’appel pour ce mois.

Le formulaire inline du loyer a été ouvert et annulé au clavier aux trois tailles. Aucun mouvement d’entrée n’a été mesuré pour ce formulaire. La fin de parcours d’import et de reprise comptable, les mutations d’abonnement et la plupart des confirmations d’écriture individuelles restent NT.

</details>

<details>
<summary>Locataire · 17 types d’écran, sept profils</summary>

**309 vues relues** sur 21 planches, dont 261 vues de routes et 48 variantes. **54 compléments relus**, dont 48 sélections des onglets de logement et 6 ouvertures de quittances chargées. Le relevé du premier passage contient aussi 423 ouvertures de contrôles, avec des preuves de profondeur inégale.

| Écran | Préparation | Meublé | Bail commun | Départ | Par chambre | SCI | Cotitulaire |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Accueil | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V | NT / NT / NT |
| Mon logement | V / V / V | V / V / V | V / V / V | V / V / V | V / D / V | V / V / V | V / V / V |
| Mes documents | V / D / V | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| Mes paiements | V / V / V | V / V / V | D / D / D | D / V / V | V / V / V | V / V / V | V / V / V |
| Mes demandes | V / V / V | V / V / V | V / V / D | V / V / V | V / V / V | V / V / V | V / V / V |
| Signaler un problème | V / V / D | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V | NT / NT / NT |
| Mon bailleur | D / V / V | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V | V / V / V |
| Les règles à connaître | V / V / V | V / V / V | V / V / V | V / V / V | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Questions fréquentes | V / V / V | V / V / V | V / V / V | V / V / V | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Mes relevés | V / V / V | V / V / V | V / V / V | V / V / V | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Attestation | V / V / V | V / V / V | V / V / V | V / V / V | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Reçu ou quittance | NT / NT / NT | D / D / D | V / V / V | NT / NT / NT | NT / NT / NT | V / V / V | V / V / V |
| Mon compte | V / V / V | V / V / V | V / V / V | V / V / V | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Mes données | V / V / V | V / V / V | V / V / V | V / V / V | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Aide et retours | V / V / V | D / D / D | V / V / V | V / V / V | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Mes espaces | R / R / R | R / R / R | R / R / R | D / D / D | NT / NT / NT | NT / NT / NT | NT / NT / NT |
| Page inconnue | R / R / R | R / R / R | R / R / R | R / R / R | NT / NT / NT | NT / NT / NT | NT / NT / NT |

Le bail terminé avec adhésion encore active étudié pour L-06 est un profil supplémentaire. Accueil, Mon logement, Mes paiements et Mes documents ont été rouverts aux trois tailles. Le lecteur PDF a montré le chargement, l’erreur simulée et la reprise aux trois tailles. Les animations du logement ont duré 320 ms à l’entrée et 240 ms pour la fenêtre. Aucune animation en cours n’a été mesurée sur les mêmes gestes avec le réglage de réduction des mouvements. La remise d’une attestation ou d’un congé et les notifications externes restent NT.

</details>

<details>
<summary>Artisan · 66 profils et variantes</summary>

Les **198 premières vues** ont été relues sur 45 planches. Le relevé contient **1 596 occurrences de commandes**, **216 ouvertures ou changements de panneau observés** et trois listes dont les options sont relevées mais inactives. Les variantes ci-dessous conservent les retours observés pour un prérequis manquant, une facture déjà déposée et la page de panne en service nominal.

| Route | Variante | Profil | 1440 / 768 / 390 |
| --- | --- | --- | --- |
| `/artisan/inscription` | AR-20-compte | public | V / V / V |
| `/artisan/inscription` | AR-20-entreprise | neuf | V / V / D |
| `/artisan` | AR-01 | attente | V / V / D |
| `/artisan/agenda` | AR-02 | attente | V / V / V |
| `/artisan/agenda` | AR-02-a-organiser | attente | V / V / V |
| `/artisan/devis` | AR-03 | attente | V / V / V |
| `/artisan/entreprise` | AR-05 | attente | V / V / V |
| `/artisan/attestations` | AR-06 | attente | V / V / V |
| `/artisan/facturation` | AR-07 | attente | V / V / V |
| `/artisan/clients` | AR-09 | attente | V / V / V |
| `/artisan/note` | AR-18 | attente | V / V / V |
| `/artisan/regles` | AR-19 | attente | V / V / V |
| `/artisan/devis/nouveau` | AR-11 | attente | V / V / V |
| `/artisan/invitation/[invitationId]` | AR-21 | attente | V / V / D |
| `/artisan/invitation/[invitationId]` | AR-21-expiree | attente | V / V / V |
| `/artisan/panne` | AR-22 | attente | R / R / R |
| `/artisan` | AR-01 | refus | D / D / D |
| `/artisan/entreprise` | AR-05 | refus | V / V / V |
| `/artisan/clients` | AR-09 | refus | V / V / V |
| `/artisan` | AR-01 | cours | D / D / D |
| `/artisan/agenda` | AR-02 | cours | V / V / V |
| `/artisan/agenda` | AR-02-a-organiser | cours | D / D / D |
| `/artisan/devis` | AR-03 | cours | V / V / V |
| `/artisan/entreprise` | AR-05 | cours | V / V / V |
| `/artisan/attestations` | AR-06 | cours | V / V / V |
| `/artisan/facturation` | AR-07 | cours | V / V / V |
| `/artisan/clients` | AR-09 | cours | V / V / V |
| `/artisan/note` | AR-18 | cours | V / V / V |
| `/artisan/regles` | AR-19 | cours | V / V / V |
| `/artisan/devis/[sollicitationId]` | AR-04-brouillon | cours | D / D / D |
| `/artisan/missions/[interventionId]` | AR-13-proposee | cours | V / V / V |
| `/artisan/missions/[interventionId]` | AR-13-acceptee | cours | V / V / V |
| `/artisan/missions/[interventionId]` | AR-13-en_cours | cours | V / V / V |
| `/artisan/missions/[interventionId]` | AR-13-bilan | cours | V / V / V |
| `/artisan/missions/[interventionId]` | AR-13-facture | cours | V / V / V |
| `/artisan/missions/[interventionId]` | AR-13-facturee | cours | V / V / V |
| `/artisan/missions/[interventionId]/creneaux` | AR-14 | cours | V / V / V |
| `/artisan/missions/[interventionId]/compte-rendu` | AR-15 | cours | V / V / V |
| `/artisan/missions/[interventionId]/compte-rendu/bilan` | AR-16-photo-manquante | cours | R / R / R |
| `/artisan/missions/[interventionId]/compte-rendu/bilan` | AR-16-bilan-ouvert | cours | V / V / V |
| `/artisan/missions/[interventionId]/facture` | AR-17-trop-tot | cours | R / R / R |
| `/artisan/missions/[interventionId]/facture` | AR-17-depot-disponible | cours | V / V / V |
| `/artisan/missions/[interventionId]/facture` | AR-17-deja-deposee | cours | R / R / R |
| `/artisan` | AR-01 | rempli | V / V / V |
| `/artisan/agenda` | AR-02 | rempli | V / V / V |
| `/artisan/agenda` | AR-02-a-organiser | rempli | V / V / V |
| `/artisan/devis` | AR-03 | rempli | V / V / V |
| `/artisan/entreprise` | AR-05 | rempli | V / V / V |
| `/artisan/attestations` | AR-06 | rempli | V / V / V |
| `/artisan/facturation` | AR-07 | rempli | V / V / V |
| `/artisan/clients` | AR-09 | rempli | V / V / V |
| `/artisan/note` | AR-18 | rempli | V / V / V |
| `/artisan/regles` | AR-19 | rempli | V / V / V |
| `/artisan/attestations` | AR-06-depot | rempli | V / V / V |
| `/artisan/devis/[sollicitationId]` | AR-04-envoyee-1 | rempli | V / V / V |
| `/artisan/devis/[sollicitationId]` | AR-04-envoyee-2 | rempli | V / V / V |
| `/artisan/devis/[sollicitationId]` | AR-04-retenue-3 | rempli | V / V / V |
| `/artisan/missions/[interventionId]` | AR-13-planifiee-1 | rempli | V / V / V |
| `/artisan/missions/[interventionId]` | AR-13-acceptee-2 | rempli | V / V / V |
| `/artisan/facturation/[factureId]` | AR-08 | rempli | V / V / D |
| `/artisan/clients/[clientId]` | AR-10 | rempli | V / V / V |
| `/artisan/devis/nouveau` | AR-11 | rempli | V / V / V |
| `/artisan/chantiers/[chantierId]` | AR-12-brouillon | rempli | V / V / V |
| `/artisan/chantiers/[chantierId]` | AR-12-planifie | rempli | V / V / V |
| `/artisan/chantiers/[chantierId]` | AR-12-termine | rempli | V / V / V |
| `/artisan/panne` | AR-22 | rempli | R / R / R |

Les liens Clients externes et devis PDF, l’export JSON et la commande de copie de l’invitation ont été réellement exercés aux trois tailles. La saisie du devis a été testée avec un prix négatif et une étape valide. L’ouverture du tiroir au clavier et sa réduction d’animation ont été vérifiées à 390 et 768 px. Un contexte navigateur hors ligne a été ramené à l’agenda. Les soumissions d’invitation, la création et l’envoi complet d’un devis, la confirmation des reports et les règlements déclarés par l’artisan restent NT dans cette passe.

</details>

<details>
<summary>Super admin · 34 modèles de route, 56 variantes rejouées</summary>

**300 images relues**. Les 56 variantes rejouées aux trois tailles ont donné 165 relevés complets. Le filtre d’Assistance, pour lequel la sonde a rencontré une ambiguïté aux trois tailles, a été repris manuellement. Le registre de la deuxième passe contient **765 vérifications** dont **549 V, 24 D et 192 NT**. Parmi les actes de navigation, 735 volets rouverts, six onglets actionnés et 1 517 options de filtres sélectionnées puis remises en place. Les 4 085 contrôles distincts par occurrence relevés ne sont pas 4 085 résultats métier.

| Écran | Neuf | En cours | Rempli |
| --- | --- | --- | --- |
| `/admin` | NT / NT / NT | NT / NT / NT | D / V / D |
| `/admin/artisans` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/autonomie` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/brief` | D / V / D | V / V / V | V / V / V |
| `/admin/brief/[equipe]` | V / V / V | V / V / V | V / V / V |
| `/admin/brief?vue=decisions` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/brief?vue=equipes` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/clients` | NT / NT / NT | NT / NT / NT | V / D / D |
| `/admin/clients/artisans/[artisanId]` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/clients/personnes/[personId]` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/comptes/[accountId]` | V / V / V | V / V / V | D / D / D |
| `/admin/conservation` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/consignes` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/couverture` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/devis` | V / V / V | V / V / V | V / V / V |
| `/admin/donnees` | V / V / V | V / V / V | V / V / V |
| `/admin/ecran-inexistant-audit` | NT / NT / NT | NT / NT / NT | R / R / R |
| `/admin/equipes` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/journaux` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/liste-attente` | V / V / V | V / V / V | V / V / V |
| `/admin/marketing` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/marque-blanche` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/organisations/[orgId]` | D / D / D | D / D / D | V / D / D |
| `/admin/organisations/[orgId]/support` | NT / NT / NT | NT / NT / NT | V / D / D |
| `/admin/organisations/nouvelle` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/parametres` | NT / NT / NT | NT / NT / NT | V / D / D |
| `/admin/publications` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/publications/[id]` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/publications/nouvelle` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/relais` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/retours` | V / V / V | D / V / D | V / V / V |
| `/admin/retours/[retourId]/evaluations` | V / V / V | V / V / V | V / V / V |
| `/admin/sante` | NT / NT / NT | NT / NT / NT | D / V / D |
| `/admin/securite` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/territoire` | V / V / D | V / D / V | V / V / V |
| `/admin/territoire/prospects/[id]` | NT / NT / NT | V / V / V | V / V / V |
| `/admin/territoire/prospects/nouveau` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/admin/veille` | NT / NT / NT | NT / NT / NT | V / V / V |
| `/compte` | NT / NT / NT | NT / NT / NT | V / V / V |

Les 17 liens principaux et 15 secondaires ont été suivis par Entrée jusqu’à leur URL et leur titre aux trois largeurs, soit **96 navigations confirmées**. La recherche a rendu chargement, erreur, reprise et résultats. Le refus puis l’acceptation d’un code du second facteur ont été vérifiés avec un compte fictif. La soumission d’une décision de support, les commandes tarifaires, la destruction de données, l’envoi ou la publication et les états de fournisseurs réels restent NT.

</details>

### Ce qui reste à couvrir

- Les écrans renseignés ci-dessus désignent des modèles et des variantes, pas un nombre de parcours aboutis. Les sections profondes et les commandes simplement identifiées restent NT pour leur résultat. Les erreurs, états vides et chargements sont documentés seulement dans les configurations effectivement observées.
- Les achats, les prestations réelles, les envois, les signatures, les gestes d’exploitation et leurs fournisseurs restent NT. Aucun compte réel ni donnée de production n’a été utilisé.
- Les mesures de contraste, de zoom, de clavier et d’animation portent sur les gestes décrits. La fatigue visuelle à 200 %, la lecture d’écran et les téléphones physiques restent NT. Les captures n’établissent pas les droits de tous les profils dans tous les cas.

### Priorités consolidées

1. **Avant de figer un montant**, rapprocher le dépôt prévu et enregistré, et séparer les termes échus de ceux à venir dans le décompte (P-46, P-47).
2. **Pour le locataire**, indiquer le solde du bail commun et rendre directement accessibles les sommes et documents après le départ (L-01, L-02, L-06, LOC-04).
3. **Pour le propriétaire et l’artisan**, afficher le vrai geste suivant, donner le montant à confirmer sur le devis et signaler un compte rendu anticipé avant la clôture (P-19, P-42, P-44, A-06).
4. **Sur Finances et Documents**, rendre visibles arriérés, détenteur et quittances sans détour (P-08, P-13, P-28).
5. **Au clavier et sur téléphone**, préserver le focus, les montants entiers et un statut unique dans la console (P-52, A-09, S-07).
