# Durée et périmètre de la CI

## Mesure de départ du 20 décembre 2026

Sur les quatre dernières demandes réussies vers `socle` au début du travail, le contrôle durait **52 min 22 s en moyenne**. Les parcours par profil, la logique et les PDF, WebKit mobile et les tests à J+60 représentaient ensemble 78,6 % de ce temps.

Durées en secondes d’après les heures de début et de fin de chaque étape fournies par GitHub. Une valeur de zéro signifie que les deux horodatages tombent dans la même seconde. Le total inclut les intervalles entre les étapes. Il exclut la file d’attente avant le premier démarrage, Vercel et la relecture de Claude.

| Étape | [n° 466](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50647524956) | [n° 467](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50657994381) | [n° 468](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50665221690) | [n° 469](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50675325268) | Moyenne |
|---|---:|---:|---:|---:|---:|
| Préparation du travail | 1 | 1 | 1 | 1 | 0 min 01 s |
| Démarrage des conteneurs | 15 | 16 | 11 | 15 | 0 min 14 s |
| Récupération du dépôt | 12 | 8 | 9 | 9 | 0 min 10 s |
| Configuration de Node et du cache npm | 4 | 3 | 4 | 2 | 0 min 03 s |
| Contrôles de publication | 4 | 3 | 3 | 3 | 0 min 03 s |
| Installation des dépendances | 48 | 51 | 40 | 57 | 0 min 49 s |
| Vérification automatique de Claude, sans jeton | 0 | 0 | 0 | 0 | 0 min 00 s |
| Audit des dépendances livrées | 0 | 1 | 1 | 0 | 0 min 01 s |
| Installation du client PostgreSQL 18 | 27 | 26 | 29 | 26 | 0 min 27 s |
| Préparation des bases isolées | 11 | 12 | 7 | 13 | 0 min 11 s |
| Événements et reprise | 2 | 2 | 2 | 2 | 0 min 02 s |
| Isolation de 300 lots fictifs | 7 | 7 | 5 | 8 | 0 min 07 s |
| Accès après changement de rôle | 6 | 4 | 2 | 4 | 0 min 04 s |
| Démarrage de l’API locale | 1 | 1 | 2 | 1 | 0 min 01 s |
| PostgREST sur la base migrée | 3 | 4 | 3 | 4 | 0 min 04 s |
| Activations concurrentes | 4 | 4 | 2 | 4 | 0 min 04 s |
| Démarrage de l’authentification isolée | 3 | 2 | 2 | 2 | 0 min 02 s |
| Lint | 88 | 101 | 76 | 105 | 1 min 33 s |
| Construction Next.js | 102 | 114 | 87 | 120 | 1 min 46 s |
| Types | 69 | 82 | 61 | 84 | 1 min 14 s |
| Installation de Chromium et WebKit | 57 | 51 | 37 | 38 | 0 min 46 s |
| Suite sans base à J+60 | 299 | 321 | 263 | 355 | 5 min 10 s |
| Logique et production des PDF | 614 | 676 | 546 | 729 | 10 min 41 s |
| Préparation des parcours | 0 | 1 | 1 | 1 | 0 min 01 s |
| Parcours par profil et audit mobile | 970 | 1022 | 876 | 1087 | 16 min 29 s |
| Envois avec boîte fictive | 87 | 87 | 81 | 95 | 1 min 28 s |
| Parcours WebKit mobile | 528 | 553 | 476 | 570 | 8 min 52 s |
| Dépôt et activation du bail | 55 | 58 | 53 | 60 | 0 min 57 s |
| Invitation artisan | 54 | 55 | 51 | 57 | 0 min 54 s |
| Archivage des résultats du navigateur | 6 | 6 | 5 | 6 | 0 min 06 s |
| Archivage des épreuves PDF | 2 | 1 | 1 | 1 | 0 min 01 s |
| Clôture du cache npm | 0 | 0 | 0 | 1 | 0 min 00 s |
| Clôture de la récupération du dépôt | 0 | 0 | 0 | 0 | 0 min 00 s |
| Arrêt des conteneurs | 2 | 2 | 2 | 2 | 0 min 02 s |
| Clôture du travail | 0 | 0 | 0 | 0 | 0 min 00 s |
| **Total du travail** | 3 086 | 3 277 | 2 743 | 3 463 | **52 min 22 s** |

Pendant cette mesure, la [n° 470](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50681875927) a terminé en 59 min 45 s, dont 13 min 52 s pour installer les navigateurs. Son journal montre plusieurs attentes sur les miroirs de paquets Ubuntu. Sur le parcours ciblé, chaque machine qui utilise Chromium installe la version de Playwright verrouillée par le projet et teste son démarrage. En cas d’échec, elle installe les bibliothèques système puis exige un nouveau démarrage réussi.

## Demandes vers socle

Trois machines travaillent simultanément. Pour mesurer la durée obtenue, compter du début du premier travail à la fin de `Lint, types, tests, build`. Additionner les minutes des machines donnerait le temps de calcul consommé. La description de la demande d’optimisation donne le résultat observé et le lien GitHub.

- **Qualité** exécute le lint complet, l’audit des dépendances, les contrôles de publication et les tests des workflows CI et Claude. Des tests historiques vérifient les formulaires, la lecture des nombres, les lots et les baux. Le registre et le manifeste sont aussi vérifiés. Le [contrôle des variables](../app/tests/env-example.test.ts) vérifie que chaque nom lu par le code ou les scripts figure dans `app/.env.example`, y compris quand GitHub fournit la valeur.
- **Compilation** construit l’application, vérifie les types générés et exige au moins trois parcours mobiles sur cette construction. Le comparateur, le refus de l’essai guidé hors recette et son ouverture sur une copie locale de recette sont vérifiés dans [la navigation du socle](../app/e2e/socle-navigation.spec.ts).
- **Domaines** prépare les bases PostgreSQL jetables à partir des migrations. Elle vérifie les événements, les droits et l’isolation, les retours arrière, les API et les tests des domaines concernés. Les tests SQL et les contrôles de sécurité du socle restent obligatoires, y compris pour les demandes documentaires.

Pour les domaines, Playwright lance le serveur de développement sur le port 3000 et exécute les parcours sélectionnés. En leur absence, il vérifie le comparateur et le refus hors recette. Le travail de compilation teste séparément la construction locale sur le port 3100. L’[inventaire des écrans](../app/tests/inventaire-ecrans.test.ts) est obligatoire dès le travail Qualité. Pour auditer l’essai guidé, Playwright lance le même build dans un processus séparé sur un port libre de 127.0.0.1. Le navigateur reste sur cette origine. La page doit présenter les deux choix et passer les contrôles d’affichage habituels, y compris le refus des pages introuvables.

La recette de paiement de 00 est obligatoire sur chaque demande. Elle exerce le navigateur, le journal PostgreSQL et les refus entre organisations. Le contrôle échoue si le test correspondant manque, même quand les autres tests passent.

La revue lancée sur commentaire reçoit les noms et conclusions des étapes de `Lint, types, tests, build`. La première étape identifie la révision proposée, la cible et l’exécution GitHub. Les trois suivantes indiquent le résultat de chaque travail rapide et vérifient ses [sorties GitHub Actions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/pass-job-outputs). Les nombres viennent des rapports TAP, Vitest et Playwright du passage. Une valeur manquante ou nulle bloque la fusion. Les rapports Playwright vides, ignorés, instables ou en échec sont refusés. Aucune publication sur la branche par défaut n’est nécessaire pour transmettre ces informations.

L’étape « Vitest · par domaine » précise les totaux de chaque domaine exécuté et le nombre d’assertions réussies de chaque fichier Vitest de domaine ajouté ou modifié. La recette de paiement de 00 sert de témoin sur chaque demande. Les fichiers inchangés restent inclus dans le total de la sélection. Par exemple, `tests/domaines/01-location/parc.test.ts=22` indique que les 22 assertions du fichier ont réussi. Les noms des deux suites de tests de workflows et leurs comptes figurent dans l’étape Qualité.

Le contrôle Qualité indique séparément combien de tests du manifeste ont réussi. Le contrôle Domaines compare tous les noms du manifeste avec la liste des migrations effectivement appliquées à la copie PostgreSQL jetable. Il publie leur nombre et le nombre de tests de `socle-evenements.test.ts` après vérification de la réussite du test du contrat SQL, retour et double application compris. Si une preuve manque, le contrôle obligatoire échoue. Ces deux fichiers ont leurs propres étapes et ne sont pas inclus dans le total Vitest de la sélection des domaines.

La preuve est calculée sur le rapport JSON de cette exécution. Le script refuse les fichiers sans résultats, les assertions ignorées ou en échec et les noms incompatibles avec la sortie GitHub. Les titres des assertions, journaux et chemins de machine ne sont pas transmis. Le contrôle final exige une preuve valide, même en cas d’absence de test de domaine modifié. Lorsque le workflow de vérification mis à jour sera actif, il joindra aussi les liens et la conclusion de chaque étape de chaque travail, sans leurs journaux.

La [sélection](../app/scripts/tests/ci-socle.mjs) compare la base déclarée par GitHub à la fusion d’essai, sans limiter le nombre de fichiers. Un déplacement compte à la fois pour l’ancien et le nouveau domaine. Un changement extérieur aux dossiers de domaine lance les essais de tous les domaines. Les dossiers de documentation et de code sont rapprochés par numéro. Une base introuvable, du code de domaine sans tests ou une preuve Vitest incomplète font échouer le contrôle.

Chaque machine conserve le cache des téléchargements npm associé au fichier de verrouillage et refait `npm ci`. La compilation peut restaurer uniquement les fichiers de travail de Turbopack sous `.next/cache/turbopack` en fonction du système, de l’architecture, de Node, des dépendances et de la configuration. Les résultats des tests et l’application livrable restent exclus. Une absence de cache entraîne une construction à froid. [Portée des caches de GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching) et [cache de construction Next.js](https://nextjs.org/docs/app/guides/ci-build-caching).

Le 21 décembre 2026, sur la [n° 483](https://github.com/GERIMMO/GERIMMO_V4/pull/483), la vérification locale incrémentale a laissé passer une lecture de propriété absente (TS2339). Le [build GitHub](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50736554270/job/156562001038) l’a bloquée. La commande `npm run typecheck -- --incremental false` a reproduit la même erreur sur `93a5377`, puis réussi avec le correctif `cf60c66`.

Sur les demandes vers `socle`, cette commande revérifie les types de toute l’application après le build. Les deux fichiers `.tsbuildinfo` sont exclus du cache GitHub. La nouvelle clé commence par `turbopack-socle-` pour exclure les anciennes archives. Les trois travaux parallèles, le contrôle final et la suite complète vers `main` sont inchangés dans leur périmètre.

## Contrôle obligatoire et publication

L’ouverture et le commentaire utilisent le même [workflow de vérification](../.github/workflows/verification-auto.yml). Claude reçoit le lien de l’exécution, son bilan et les noms et conclusions des étapes du contrôle final. Ces étapes indiquent la révision, la cible et le résultat de la suite complète. Vers `socle`, elles donnent aussi les résultats des trois travaux parallèles et les comptes de tests. Les journaux détaillés restent sur GitHub.

La n° 457 a installé ce workflow indépendamment de la n° 456. Tant que les historiques sont séparés, un changement divergent de ce fichier ajouté de chaque côté met la n° 447 en conflit. Vérifier la possibilité de fusion et la réussite des tests sur sa révision courante avant toute publication par le propriétaire.

Le [workflow CI](../.github/workflows/ci.yml) réserve le parcours rapide aux demandes visant `socle`. Les demandes vers `main`, les autres cibles, les poussées sur `main` et les exécutions manuelles conservent la suite complète.

Le contrôle final `Lint, types, tests, build` s’exécute [même après l’échec d’une dépendance](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idneeds). Il exige la réussite de chaque travail prévu pour la cible. Un travail obligatoire ignoré, annulé ou en échec bloque la fusion. Le contrôle final n’utilise aucun secret et ne récupère aucun code. La validation de Claude sur la dernière révision reste nécessaire pour fusionner dans `socle`.

## Restauration du planning · 21 décembre 2026

Le travail Domaines inclut `tests/exercice-restauration.test.ts` dans les tests communs à toutes les demandes vers `socle`. Le nombre de tests de ce fichier est compris dans le total Vitest et affiché séparément. L’absence de l’exercice réel ou son omission bloque la fusion. L’exercice restaure la copie jetable et compare aussi la contrainte d’exclusion des créneaux. Le programme prépare `btree_gist` sur la cible avant l’import car l’export limité aux schémas de l’application ne fournit pas cette extension. La suite intégrale exécute déjà cet exercice.

## Preuves de la suite complète · 21 décembre 2026

La revue sur commentaire reçoit dans `tests.txt` les intitulés et résultats du contrôle obligatoire. Pour une cible intégrale, chaque étape déclarée de la suite expose son [résultat GitHub avant toute tolérance d’erreur](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#steps-context). Le contrôle les compare aux succès attendus en quatre groupes. Un échec, un résultat vide ou une étape ignorée bloque le contrôle. Seuls les libellés fixés dans le workflow et les résultats GitHub sont transmis. Les commandes de la suite, les services et les permissions restent inchangés.

Vers `socle`, les quatre groupes de la suite intégrale sont ignorés et les preuves du parcours rapide restent obligatoires. Pour les autres cibles, c’est l’inverse. Les [preuves de phase 1](PREUVES_PHASE_1.md) relient chaque tâche à un test et à son contrôle d’origine.
