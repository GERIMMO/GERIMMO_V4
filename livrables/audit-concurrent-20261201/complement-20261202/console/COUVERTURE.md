# Super-administration · navigation et exploitation

Vérifications du 2 décembre 2026 sur `09599e7e`, dans Chromium. Les captures des actions montrent la même étape aux trois largeurs. Les cinq groupes du menu ont été parcourus séparément à chaque largeur.

Les 69 ouvertures de vues ci-dessous ont renvoyé HTTP 200. Le document principal n’a débordé horizontalement sur aucune de ces ouvertures. Aucune erreur JavaScript non interceptée relevée pendant ces ouvertures. Les temps locaux ne chiffrent pas la performance de la production.

## Vues et sous-vues

| Écran ou état | Route locale | 390 px | 768 px | 1440 px | Résultat |
|---|---|---:|---:|---:|---|
| Aujourd’hui | `/admin/brief` | [390](captures/accueil-390.jpg) | [768](captures/accueil-768.jpg) | [1440](captures/accueil-1440.jpg) | Affichage vérifié · HTTP 200 |
| Décisions à prendre | `/admin/brief?vue=decisions` | [390](captures/decisions-390.jpg) | [768](captures/decisions-768.jpg) | [1440](captures/decisions-1440.jpg) | Affichage vérifié · HTTP 200 |
| Équipes et comptes rendus | `/admin/brief?vue=equipes` | [390](captures/comptes-rendus-390.jpg) | [768](captures/comptes-rendus-768.jpg) | [1440](captures/comptes-rendus-1440.jpg) | Affichage vérifié · HTTP 200 |
| Équipe Exploitation locative | `/admin/brief/exploitation` | [390](captures/equipe-exploitation-390.jpg) | [768](captures/equipe-exploitation-768.jpg) | [1440](captures/equipe-exploitation-1440.jpg) | Affichage vérifié · HTTP 200 |
| Abonnements et finances | `/admin` | [390](captures/abonnements-finances-390.jpg) | [768](captures/abonnements-finances-768.jpg) | [1440](captures/abonnements-finances-1440.jpg) | Affichage vérifié · HTTP 200 |
| Activité et dossiers | `/admin/autonomie?vue=dossiers` | [390](captures/dossiers-390.jpg) | [768](captures/dossiers-768.jpg) | [1440](captures/dossiers-1440.jpg) | Affichage vérifié · HTTP 200 |
| Améliorations du produit | `/admin/autonomie?vue=ameliorations` | [390](captures/ameliorations-390.jpg) | [768](captures/ameliorations-768.jpg) | [1440](captures/ameliorations-1440.jpg) | Affichage vérifié · HTTP 200 |
| Marketing et contenus | `/admin/marketing` | [390](captures/marketing-390.jpg) | [768](captures/marketing-768.jpg) | [1440](captures/marketing-1440.jpg) | Affichage vérifié · HTTP 200 |
| Articles du site | `/admin/publications` | [390](captures/articles-390.jpg) | [768](captures/articles-768.jpg) | [1440](captures/articles-1440.jpg) | Affichage vérifié · HTTP 200 |
| Créer un article | `/admin/publications/nouvelle` | [390](captures/nouvel-article-390.jpg) | [768](captures/nouvel-article-768.jpg) | [1440](captures/nouvel-article-1440.jpg) | Affichage vérifié · HTTP 200 |
| Développement commercial | `/admin/territoire` | [390](captures/territoire-390.jpg) | [768](captures/territoire-768.jpg) | [1440](captures/territoire-1440.jpg) | Affichage vérifié · HTTP 200 |
| Réseau d’artisans | `/admin/couverture` | [390](captures/couverture-390.jpg) | [768](captures/couverture-768.jpg) | [1440](captures/couverture-1440.jpg) | Affichage vérifié · HTTP 200 |
| Personnalisation des agences | `/admin/marque-blanche` | [390](captures/marque-blanche-390.jpg) | [768](captures/marque-blanche-768.jpg) | [1440](captures/marque-blanche-1440.jpg) | Affichage vérifié · HTTP 200 |
| Santé et connexions | `/admin/sante` | [390](captures/sante-390.jpg) | [768](captures/sante-768.jpg) | [1440](captures/sante-1440.jpg) | Affichage vérifié · HTTP 200 |
| Automatismes et consignes | `/admin/equipes` | [390](captures/automatisations-390.jpg) | [768](captures/automatisations-768.jpg) | [1440](captures/automatisations-1440.jpg) | Affichage vérifié · HTTP 200 |
| Consignes du dirigeant | `/admin/consignes` | [390](captures/consignes-390.jpg) | [768](captures/consignes-768.jpg) | [1440](captures/consignes-1440.jpg) | Affichage vérifié · HTTP 200 |
| Vacances et relais | `/admin/relais` | [390](captures/relais-390.jpg) | [768](captures/relais-768.jpg) | [1440](captures/relais-1440.jpg) | Affichage vérifié · HTTP 200 |
| Sécurité et conformité | `/admin/securite` | [390](captures/securite-390.jpg) | [768](captures/securite-768.jpg) | [1440](captures/securite-1440.jpg) | Affichage vérifié · HTTP 200 |
| Demandes sur les données | `/admin/donnees` | [390](captures/demandes-donnees-390.jpg) | [768](captures/demandes-donnees-768.jpg) | [1440](captures/demandes-donnees-1440.jpg) | Affichage vérifié · HTTP 200 |
| Durées de conservation | `/admin/conservation` | [390](captures/conservation-390.jpg) | [768](captures/conservation-768.jpg) | [1440](captures/conservation-1440.jpg) | Affichage vérifié · HTTP 200 |
| Veille réglementaire | `/admin/veille` | [390](captures/veille-390.jpg) | [768](captures/veille-768.jpg) | [1440](captures/veille-1440.jpg) | Affichage vérifié · HTTP 200 |
| Historique et sauvegardes | `/admin/journaux` | [390](captures/journaux-390.jpg) | [768](captures/journaux-768.jpg) | [1440](captures/journaux-1440.jpg) | Affichage vérifié · HTTP 200 |
| Paramètres généraux | `/admin/parametres` | [390](captures/parametres-390.jpg) | [768](captures/parametres-768.jpg) | [1440](captures/parametres-1440.jpg) | Affichage vérifié · HTTP 200 |

## Actions exercées

Les trois liens secondaires hors cadre au premier passage mobile ont été vérifiés après avoir ouvert et fermé le menu principal, puis défilé la rangée et touché le lien dans le navigateur. Le résultat cumulé est de 78 destinations atteintes sur 78.

| Action | Statut | Résultat observé | Captures par largeur |
|---|---|---|---|
| Inscription du second facteur | Vérifié | Second facteur exigé à la connexion, accès après validation du code et session autorisée à la réouverture. | [390](captures/mfa-requis-390.jpg) · [768](captures/mfa-requis-768.jpg) · [1440](captures/mfa-requis-1440.jpg) |
| Accès aux détails des services | Vérifié | Ancre vers les services, détail replié puis ouvert et refermé. | [390](captures/sante-detail-ouvert-390.jpg) · [768](captures/sante-detail-ouvert-768.jpg) · [1440](captures/sante-detail-ouvert-1440.jpg) |
| Brouillon d’article et relecture | Vérifié | Validation du titre puis création et modification d’un brouillon sur un dossier fictif. Texte retrouvé après rechargement. Statut local brouillon et dates de publication absentes. | [390](captures/article-formulaire-vierge-390.jpg) · [768](captures/article-formulaire-vierge-768.jpg) · [1440](captures/article-formulaire-vierge-1440.jpg) / [390](captures/article-brouillon-relu-390.jpg) · [768](captures/article-brouillon-relu-768.jpg) · [1440](captures/article-brouillon-relu-1440.jpg) |
| Accès à la personnalisation d’agence | Vérifié | Le raccourci de personnalisation aboutit à la fiche de l’agence fictive. | [390](captures/marque-lien-agence-390.jpg) · [768](captures/marque-lien-agence-768.jpg) · [1440](captures/marque-lien-agence-1440.jpg) |
| Cinq catégories de navigation | Vérifié | Cinq catégories ouvertes et un lien de chaque catégorie activé aux trois largeurs. Les 15 clics aboutissent aux vues attendues. À 390 et 768 px, le panneau se referme après le choix. | 1 [390](captures/menu-1-390.jpg) · [768](captures/menu-1-768.jpg) · [1440](captures/menu-1-1440.jpg) / 2 [390](captures/menu-2-390.jpg) · [768](captures/menu-2-768.jpg) · [1440](captures/menu-2-1440.jpg) / 3 [390](captures/menu-3-390.jpg) · [768](captures/menu-3-768.jpg) · [1440](captures/menu-3-1440.jpg) / 4 [390](captures/menu-4-390.jpg) · [768](captures/menu-4-768.jpg) · [1440](captures/menu-4-1440.jpg) / 5 [390](captures/menu-5-390.jpg) · [768](captures/menu-5-768.jpg) · [1440](captures/menu-5-1440.jpg) |
| Filtre du journal et actualisation | Vérifié | Filtre de journal soumis par le formulaire et conservé après actualisation. | [390](captures/journal-filtre-390.jpg) · [768](captures/journal-filtre-768.jpg) · [1440](captures/journal-filtre-1440.jpg) |
| Prospect fictif et filtre des retards | Vérifié | Prospect local créé par le formulaire, fiche persistante. L’échéance de la veille figure dans le filtre des retards. Aucun envoi. | [390](captures/prospect-enregistre-390.jpg) · [768](captures/prospect-enregistre-768.jpg) · [1440](captures/prospect-enregistre-1440.jpg) / [390](captures/prospect-en-retard-390.jpg) · [768](captures/prospect-en-retard-768.jpg) · [1440](captures/prospect-en-retard-1440.jpg) |
| Activation et lecture d’une consigne seule | Vérifié | Consigne versionnée de lecture seule, activation explicite puis une lecture traçable et relue après actualisation. Aucun déclenchement de la mission elle-même. | [390](captures/consigne-resultat-390.jpg) · [768](captures/consigne-resultat-768.jpg) · [1440](captures/consigne-resultat-1440.jpg) |
| Filtres et détail des automatismes | Vérifié | Le filtre vide ramène à la liste de 10 tâches, et le détail de la première mission s’ouvre. Aucune exécution ni mise en pause. | [390](captures/automatisations-vide-filtre-390.jpg) · [768](captures/automatisations-vide-filtre-768.jpg) · [1440](captures/automatisations-vide-filtre-1440.jpg) / [390](captures/automatisations-mission-ouverte-390.jpg) · [768](captures/automatisations-mission-ouverte-768.jpg) · [1440](captures/automatisations-mission-ouverte-1440.jpg) |
| Onglets et état vide de la veille | Vérifié | Les trois onglets filtrent les états. L’état vide mène vers Santé, sans lancer de collecte. | [390](captures/veille-ecartees-390.jpg) · [768](captures/veille-ecartees-768.jpg) · [1440](captures/veille-ecartees-1440.jpg) |
| Simulation du nettoyage | Vérifié | Lien profond ouvert, bilan de 46 catégories dont 6 sans nombre calculé. Comptage identique avant et après : 27 objets stockés et 0 lignes dans la file. | [390](captures/conservation-bilan-390.jpg) · [768](captures/conservation-bilan-768.jpg) · [1440](captures/conservation-bilan-1440.jpg) |
| Onglets, filtre d’essai et clavier | Vérifié | Les deux onglets s’ouvrent ; retour avec la flèche gauche et focus conservé. Le filtre essais affiche 7 dossiers. Aucun paiement lancé. | [390](captures/abonnements-encaissements-390.jpg) · [768](captures/abonnements-encaissements-768.jpg) · [1440](captures/abonnements-encaissements-1440.jpg) / [390](captures/abonnements-filtre-essais-390.jpg) · [768](captures/abonnements-filtre-essais-768.jpg) · [1440](captures/abonnements-filtre-essais-1440.jpg) |
| Passage des entrées du menu et des onglets | Partiel | 75/78 vérifications de liens. 17 entrées latérales et 9 destinations secondaires essayées à chaque largeur. | — |
| Onglets à révéler à 390 px | Vérifié | 3/3 liens mobiles supplémentaires : la rangée interne est défilée horizontalement, puis le lien rendu visible est activé au toucher simulé. | territoire attente avant [390](captures/territoire-attente-avant-390.jpg) / territoire attente apres [390](captures/territoire-attente-apres-390.jpg) / securite conservation avant [390](captures/securite-conservation-avant-390.jpg) / securite conservation apres [390](captures/securite-conservation-apres-390.jpg) / securite veille avant [390](captures/securite-veille-avant-390.jpg) / securite veille apres [390](captures/securite-veille-apres-390.jpg) |

[Relevé des ouvertures](ecrans.json) · [Résultats des actions](actions.json)
