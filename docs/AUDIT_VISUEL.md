# Audit visuel avant publication

La simulation du loyer et celle de la fuite aboutissent sur l’aperçu au format téléphone.<br>
Les quatre espaces ont été examinés avec des comptes fictifs sur une copie locale de la même version.<br>
Trois corrections sont prioritaires pour la photo, l’attestation et le journal de supervision.<br>
En gestion directe, l’application trouve un créneau commun. L’ancienne mission d’agence garde ses trois dates.<br>
Attendez la vérification des espaces privés sur l’aperçu et les corrections avant de publier la n° 447.

## Périmètre du 25 décembre 2026

**Version.** [Socle après la n° 563](https://github.com/GERIMMO/GERIMMO_V4/commit/6c1444b72863e7943addae727c4733d8310d4907) et [déploiement de recette](https://vercel.com/gerimmo/gerimmo-v4/HhYvLPyKi99MTndCrWYxt3wbCH5a). La base de la [n° 447](https://github.com/GERIMMO/GERIMMO_V4/pull/447) est [020d6ce](https://github.com/GERIMMO/GERIMMO_V4/commit/020d6ce1320189b827e835a617c4a881e6cd8174), qui enregistre la publication des lots C, D et E. Aucun accès au site public ou à ses données pour cet audit.

**Aperçu protégé.** Dans Chrome sous Windows à 390 × 844, le contrôle sur téléphone simulé a couvert [les deux essais](https://gerimmo-v4-env-recette-gerimmo.vercel.app/outils/recette-phase-1) et la connexion de recette. Sur la page de connexion, les libellés des deux champs sont lisibles. Un envoi à vide affiche « Veuillez renseigner ce champ ». Aucune donnée réelle saisie. Le contrôle sur ordinateur de l’aperçu distant reste à faire.

**Copie locale.** Chromium 156.0.8078.4 et Playwright 1.64.1 sous Linux. Application compilée, comptes de démonstration, authentification locale et base PostgreSQL jetable. D’abord 390 × 844 avec écran tactile simulé, puis 1 440 × 1 000, puis une passe intermédiaire à 768 × 844. Les captures jointes proviennent de cette copie. L’essai guidé y utilise le même composant et un navigateur configuré pour refuser les requêtes vers l’extérieur du banc. Aucun téléphone physique testé, ni opération réelle, ni envoi de message.

**Limite de recette.** L’accès Vercel ouvre la prévisualisation. Le connecteur Supabase ne voit pas le projet Tira Tests. [L’installation initiale](../RAPPORT.md#L56) n’avait laissé aucun compte dans cette base. Aucun identifiant de test distant n’a été confirmé pour les quatre rôles. Les mots de passe des exemples locaux restent sur le banc. Le [garde des interventions](../app/src/socle/interventions/banc.ts) interdit d’activer le banc privilégié sur Vercel. L’[essai simulé](RECETTE_PHASE_1.md) y reste distinct du dossier persistant.

## Ce que chaque personne peut vérifier

| Personne | Chemin avec données fictives | Résultat et portée |
|---|---|---|
| Propriétaire bailleur | Sur l’aperçu, **Loyer et quittance**, enregistrer les deux versements proposés puis rejouer le dernier | Après 300 €, il reste 600 €. Après le solde, le rejeu ne crée pas une deuxième quittance. Sur le banc, fiche de bien, agenda, saisie refusée, historique et navigation au clavier contrôlés. |
| Locataire | **Incident et facture** puis **Démarrer avec l’assistant**. Conserver le dessin. Signaler, puis déposer les disponibilités de Lou après celles de l’artisan. | Sur téléphone, le premier dépôt ne réserve rien. De 10 h à 12 h et de 9 h à 11 h donnent 10 h à 11 h. Sur le banc, une photo refusée conserve la saisie et le lien vers les documents ouvre la bonne rubrique. |
| Artisan | Dans l’essai, choisir explicitement Plomberie Alpha à 110 € en tant que propriétaire. Passer côté artisan, déposer les horaires puis simuler la fin des travaux. | Aucune entreprise choisie d’avance. Le créneau est confirmé après les deux réponses. Sur la copie, mission, devis, photo, dépôt de facture fictive, refus motivé et correction ont été rejoués. |
| Super admin | Sur le banc, franchir le second facteur de démonstration. Ouvrir une organisation puis un compte. Examiner le réseau d’artisans et le motif d’un refus. Revenir aux alertes du client. | Fiche du compte, rôles, historique et retour de décision consultables. La consultation du client ne propose ni création d’alerte ni invitation d’artisan. La commande d’exclusion reste réservée au banc tant que [Q149](../QUESTIONS.md) est ouverte. |

Dans l’essai mobile, ne pas remplir le constat. À six jours et vingt-trois heures, la réponse reste attendue. Une heure plus tard, la validation tacite d’essai apparaît. **Examiner la facture** exige toujours une décision et sa confirmation. Après la panne simulée, **Reprendre le suivi** affiche une seule validation. Actualiser revient au choix des deux essais. Le délai de [Q143](../QUESTIONS.md) est une hypothèse de simulation, sans paiement ni effet juridique.

Sur la copie compilée, le [scénario à trois comptes](../app/tests/domaines/09-rendez-vous/parcours-espaces.ts) a été rejoué deux fois avec des connexions distinctes. Premier passage avec les actions à [390 px](audit-visuel/planches/interventions-390.png), second à [1 440 px](audit-visuel/planches/interventions-1440.png). Treize étapes avec mesures complémentaires à 768 et [1 366 px](audit-visuel/planches/interventions-1366.png). Le locataire retrouve sa photo. Le propriétaire lit la contestation sans en transmettre le motif à l’artisan. L’artisan absent ne peut pas être choisi. Chaque compte retrouve le créneau commun et l’état de la facture après rechargement. Le locataire ne reçoit pas le montant ni la référence de la facture. Une autre organisation ne peut ni qualifier le dossier ni lire la facture. Le carré noir des captures est l’image factice de cet essai.

**Les trois dates.** La [mission d’agence à 390 px](audit-visuel/captures/agence-390.png) contient déjà trois dates proposées. Elle vient du [jeu historique](../app/e2e/parcours-artisan.spec.ts) de l’agence Alpha. La [gestion directe](domaines/09-rendez-vous/SPEC.md) réserve l’intersection dès que les deux plages sont connues, sans proposer trois dates au premier rendez-vous. Le report ultérieur suit une règle distincte. Préserver les missions engagées. Cette différence de périmètre doit rester visible lors de la recette.

## Étendue des vérifications

[Voir les 144 vues et leurs preuves par rôle](audit-visuel/COUVERTURE.md). Chaque ligne correspond à une page ou à un onglet. Un même bouton peut être compté sur plusieurs vues. Les comptes ont été ouverts séparément. Les valeurs sont des mesures d’affichage de la copie locale.

| Vues | Nombre | Commandes à 390 px | À 1 440 px |
|---|---:|---:|---:|
| Propriétaire bailleur | 40 | 277 | 239 |
| Locataire | 16 | 65 | 53 |
| Artisan | 22 | 116 | 95 |
| Super admin | 42 | 404 | 604 |
| Accès et pages publiques | 24 | 57 | 41 |
| Total | 144 | 919 | 1 032 |

- **Affichage stabilisé.** 432 observations aux trois largeurs. Aucun débordement horizontal global ni bouton sans nom détecté dans ces états initiaux. Les essais après saisie ont montré V02. Les contrôles prennent aussi en compte les titres, les renvois, les erreurs de page et la perte de session. Les cinq renvois sont détaillés dans le relevé.
- **Style.** Fond ivoire, cartes blanches arrondies, titres à empattements et maison-clé dorée retrouvés dans les espaces. La barre latérale encre laisse place au menu compact sur téléphone. Le dessin du lavabo permet de tester le dépôt sans photo personnelle. Les pictogrammes complètent les libellés de navigation. Aucun changement de marque ni nouvelle animation proposé.
- **Références.** [Lot C](../app/tests/lot-c-visuel-regle-de-dessin.test.ts) pour la hiérarchie, les espacements, les actions principales et secondaires, les cibles de 44 px et les états vides. [Lot D](../app/tests/lot-d-visuel-formulaires.test.ts) pour la légende des champs requis, les mentions facultatives, les étapes et les fichiers. [Lot E](../DECISIONS-2026-11-24.md#L798) pour les mots courants, « e-mail », « et », l’ordre prénom puis nom et les intitulés adaptés à chaque lecteur.
- **Clavier et lecture.** Lien d’évitement, onglets du logement et historique testés au clavier. Focus doré visible sur la confirmation du devis dans le guide. Recherche des champs sans libellé et du contraste des textes sur fonds opaques simples. Sur 27 vues ou états aux deux largeurs principales, l’outil axe a contrôlé notamment les noms accessibles et les contrastes avec la préférence de réduction des animations. Aucune violation signalée dans cette sélection. Ce contrôle ne mesure pas tous les fonds illustrés, les interactions possibles ni la lecture avec une synthèse vocale.
- **Attente, vide et erreur.** Les 25 vues privées de cette sélection ont annoncé un chargement aux deux largeurs. Pas de conclusion sur sa durée en réseau mobile. Liste vierge des incidents, demandes sans devis, absence de relevés et file de validation vide examinées. Messages contrôlés après fichier vide, localisation incomplète, refus de saisie et panne fictive. Pour la [page d’erreur générale](../app/src/components/ecran-erreur.tsx), seule la présence d’un message et d’une action de reprise dans le code a été vérifiée.
- **Essais de parcours.** Une première sélection a donné 67 réussites et deux échecs sur l’historique, à 390 et 1 440 px. Le [test du bailleur](../app/e2e/contre-audit-proprietaire.spec.ts#L143) ouvre le premier incident. Il a trouvé [une intervention déjà réalisée](audit-visuel/captures/dossier-390.png) ou une mission en attente de l’artisan. Le lien attendu sert aux dossiers à qualifier. Les 13 contrôles du fichier ont ensuite réussi seuls, sans changer l’application. À fiabiliser en utilisant un dossier réservé au scénario. Dans la passe ordinateur, 55 autres scénarios ont réussi. La recherche d’un incident par numéro, ignorée faute de référence unique, a ensuite réussi seule sur un jeu distinct. Certains scénarios fixent eux-mêmes leur largeur. Ces sélections se recoupent.
- **Limites des captures.** La navigation fixe peut se superposer au contenu dans une capture de page entière. Un recouvrement sur cette seule image n’a pas été retenu comme défaut. Les preuves locales ne couvrent ni la configuration des comptes Vercel ni chacun des états d’erreur sur chaque écran.

## À corriger avant publication

### V01 · Locataire — la photo est-elle conservée ?

Dans l’[assistant à 390 px](audit-visuel/captures/assistant-390.png), lire l’introduction, puis le texte juste avant **Envoyer le signalement**. « Actualiser efface aussi l’image » et « seule la photo sera conservée pour la reprise » se contredisent. L’essai affiche aussi « J’ai retrouvé la photo » alors que le dessin était fourni. Un utilisateur peut croire à tort que son image est enregistrée. Constat sur Vercel, reproduit localement.

**Résultat attendu.** Dire avant le choix de l’image et en cas d’erreur qu’une actualisation remet l’essai à zéro. Conserver la [vraie reprise dans le dossier du banc](audit-visuel/captures/assistant-dossier-390.png). Tester les deux modes avec et sans remplacement de photo. Impact élevé sur la confiance, effort limité. Deux demandes successives pour séparer le composant de 07 et son utilisation par 00.

### V02 · Locataire — une attestation décale tout le formulaire

Ouvrir **Mes documents → À transmettre**, puis choisir le fichier fictif `Attestation-assurance-logement-nouveau-contrat-2027.pdf` sans le déposer. [Avant le choix](audit-visuel/captures/attestation-vide-390.png), le texte « Aucun fichier choisi » est déjà raccourci. [Après le choix à 390 px](audit-visuel/captures/attestation-390.png), le début des libellés disparaît quand on centre le nom. Le navigateur mobile étend la largeur de mise en page de 390 à 505 px. Dans la zone du nom, 259 px sont disponibles pour 433 px de texte. [À 1 440 px](audit-visuel/captures/attestation-1440.png), la zone de 327 px cache encore l’année et l’extension. Deux versions peuvent devenir impossibles à distinguer.

**Résultat attendu.** Autoriser le retour à la ligne, y compris sans espaces. Préserver la largeur de l’écran, le nom entier, l’extension, le libellé et l’accès au clavier. Vérifier la sélection, le remplacement et le [refus d’un fichier vide](audit-visuel/captures/vide-390.png). Impact élevé sur le choix du bon document, effort limité dans le [champ commun](../app/src/components/champ-fichier.tsx). Le contrôle doit comparer à la largeur demandée au navigateur. Comparer uniquement la largeur du document à celle de la fenêtre élargie manquerait le défaut.

### V03 · Super admin — le journal d’un compte affiche des codes

Dans **Utilisateurs**, ouvrir le compte fictif qui a modifié les métiers d’un artisan, puis **Actions faites par ce compte**. Le [journal à 390 px](audit-visuel/captures/compte-390.png) contient « siret etat », « non_verifie », « privee » et « en_attente ». Ces mots confondent l’état du contrôle du SIRET, la visibilité de la fiche et l’état de l’inscription.

**Résultat attendu.** Lire en français les trois notions séparément, sans déduire qu’une inscription est refusée quand elle est en attente. Tester les valeurs connues et inconnues, les accents et l’absence d’identifiants. Garder les mêmes filtrages du [résumé de journal](../app/src/lib/libelles-journaux.ts) et les mêmes données enregistrées. Impact sur l’interprétation des contrôles, effort limité à l’affichage.

## À corriger ensuite

### V04 · Super admin — les détails d’une notification sont difficiles à exploiter

Dans **Santé et connexions → Notifications → Détails techniques**, le [volet à 390 px](audit-visuel/captures/notifications-390.png) expose des identifiants, « organization_id », « devis_demande » et « a_preparer ». Le résumé fermé donne déjà l’état en français. Dans le volet, nommer l’événement et le dossier avec des mots courants, conserver les références nécessaires au diagnostic dans le journal protégé. Vérifier la compréhension sur deux événements distincts sans révéler d’adresse ni de contenu. Gêne ponctuelle, effort moyen, rôle 00.

### V05 · Propriétaire et artisan — les cartes d’essai et les listes historiques se contredisent

Sur le banc à trois comptes, **Incidents** affiche [un dossier à qualifier et « Aucun incident déclaré »](audit-visuel/captures/incident-390.png). Dans **Demandes de devis**, [un prix est demandé au-dessus de « À chiffrer (0) »](audit-visuel/captures/devis-390.png). Les deux listes sont indépendantes. Distinguer leurs périmètres dans les titres et les messages vides. Une personne doit savoir quelle liste contient la demande à traiter sans additionner des dossiers de natures différentes. Effort moyen pour 00, à régler avant toute ouverture du parcours persistant hors du banc.

### V06 · Les trois espaces — des références internes servent de titres

Dans le même dossier local, [l’artisan voit « Demande · 7deedb61 »](audit-visuel/captures/artisan-390.png), [le propriétaire « Test · 24f14daf »](audit-visuel/captures/incident-390.png) et [l’occupant une troisième référence](audit-visuel/planches/interventions-390.png). Un lecteur ne peut pas rapprocher ces repères. Préférer la nature des travaux et l’horaire connus du rôle. Pour une récidive, conserver le lien vers le précédent dossier autorisé. Vérifier deux interventions le même jour et la confidentialité du logement. Effort moyen, à traiter avant ouverture du parcours persistant. Séparer [00](../app/src/socle/interventions/parcours.tsx), [07](../app/src/domaines/07-incidents/fil.tsx) et [09](../app/src/domaines/09-rendez-vous/dates-partagees.tsx).

### V07 · Propriétaire — le bandeau des filtres coupe le mot « Garants »

Dans **Personnes** à 390 px, [le troisième filtre sort de la carte](audit-visuel/captures/personnes-390.png). La rangée défile horizontalement, sans indication claire. Le document lui-même garde sa largeur. Autoriser les filtres à passer à la ligne sur téléphone sans réduire les cibles. Tous les intitulés et compteurs doivent rester entiers, y compris au clavier. Gêne modérée, effort limité pour 00.

## Idée d’amélioration

### V08 · Locataire — annoncer le lien entre la pièce et l’élément

Avec une photo, saisir uniquement « Salle d’eau » puis confirmer. Les deux champs sont indiqués comme facultatifs. [Le message après validation](audit-visuel/captures/piece-390.png) explique correctement qu’il faut renseigner les deux ou les laisser vides, sans effacer la pièce. Ajouter cette précision avant les champs limiterait les essais inutiles. Conserver l’envoi avec la seule photo et le refus d’une localisation à moitié remplie. Faible effort, domaine 07.

## Avant de publier

1. Traiter le [carnet de corrections](audit-visuel/BACKLOG.md) et rejouer chaque preuve sur la révision corrigée.
2. Sur l’environnement [recette uniquement](PREVISUALISATIONS.md), confirmer les quatre comptes fictifs, refaire les parcours accessibles à chaque rôle à 390 px puis sur ordinateur. Refaire aussi les deux essais guidés sur ordinateur. Garder les protections du banc et ne jamais utiliser les accès du site public.
3. Revoir les suites de [Q142, Q145, Q148 et Q150](../QUESTIONS.md) sans considérer les formulaires en attente comme intégrés. Après les corrections et la recette, remettre la n° 447 à jour, lancer la suite intégrale et attendre le nouveau verdict de Claude. La mise en ligne appartient au propriétaire.
