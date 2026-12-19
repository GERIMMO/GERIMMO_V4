# Tira • socle du 19 décembre 2026

**À relire avant publication. La prévisualisation est disponible.** Aucune modification du site ni de la base de production. Aucun achat.

## Ce qui change

Les douze équipes ont chacune un dossier et des règles communes. L’[inventaire](docs/INVENTAIRE.md) indique ce qui existe et ce qui reste à vérifier. La [feuille de route](docs/ROADMAP.md) fixe l’ordre des travaux.

Le socle sait enregistrer treize événements, garder la trace de chaque traitement et reprendre une tentative ratée. Par exemple, si deux services reçoivent le même fait et qu’un seul échoue, on peut relancer celui-ci sans répéter le premier. La reprise se fait aujourd’hui par un développeur. Aucun domaine n’est encore raccordé. L’interface existante affiche déjà « Thira » et reste inchangée.

## Vérifications

- Les 615 étapes de construction de la base ont réussi en local sur des données fictives. La nouvelle étape peut être rejouée.
- Les contrôles du code et des types sont passés. Les 44 tests ciblés et les 9 contrôles de configuration ont réussi, y compris les refus d’accès, les doubles envois et la reprise. Un parcours sur Chrome au format mobile simulé a réussi.
- GitHub demande déjà le contrôle « Lint, types, tests, build » sur main. La demande ajoute à ce contrôle un essai du nouveau mécanisme sur une copie de test. Vérifier le résultat complet sur GitHub puis attendre la revue de Claude Code. Les essais locaux ne couvrent pas tous les écrans.

La base indépendante Tira Tests a été créée à Paris sur l’offre gratuite. Vercel utilise un environnement inclus dans le forfait actuel. Les 615 étapes ont été installées sans copier la production. Les 266 tables publiques ont leur protection d’accès activée. Deux propriétaires fictifs ont chacun vu uniquement leur organisation. L’essai a été annulé et la base contient zéro compte et zéro organisation.

## Comment essayer l’aperçu

1. [Ouvrir le comparateur testé sur la branche socle](https://gerimmo-v4-eokc77bsv-gerimmo.vercel.app/outils/comparateur-gli-visale). Si Vercel demande une connexion, utiliser le compte Vercel du projet.
2. Vérifier que le loyer est demandé.
3. Saisir 950 dans le loyer. Le montant doit disparaître de la liste des renseignements manquants. Effacer la saisie et vérifier que la demande revient. Aucun compte, paiement ou envoi nécessaire.

## Ce qui reste

La [demande de fusion socle](https://github.com/GERIMMO/GERIMMO_V4/pull/447) attend les contrôles GitHub, la revue de Claude Code et votre validation. Les futures branches doivent commencer par « socle » pour avoir leur aperçu. Elles partagent la base d’essai. L’ancien environnement Preview reste à éviter, car il partage des réglages avec la production.

Les domaines seront raccordés dans les discussions suivantes. Les paiements, les signatures réelles et les envois automatiques ne font pas partie de cet essai. Aucun choix supplémentaire à faire pour la base de test.
