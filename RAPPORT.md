# Tira • socle du 18 décembre 2026

**À relire avant publication. La prévisualisation en ligne reste bloquée.** Aucune modification du site ni de la base de production. Aucun achat.

## Ce qui change

Les douze équipes ont chacune un dossier et des règles communes. L’[inventaire](docs/INVENTAIRE.md) indique ce qui existe et ce qui reste à vérifier. La [feuille de route](docs/ROADMAP.md) fixe l’ordre des travaux.

Le socle sait enregistrer treize événements, garder la trace de chaque traitement et reprendre une tentative ratée. Par exemple, si deux services reçoivent le même fait et qu’un seul échoue, on peut relancer celui-ci sans répéter le premier. La reprise se fait aujourd’hui par un développeur. Aucun domaine n’est encore raccordé. L’interface existante affiche déjà « Thira » et reste inchangée.

## Vérifications

- Les 615 étapes de construction de la base ont réussi en local sur des données fictives. La nouvelle étape peut être rejouée.
- Les contrôles du code et des types sont passés. Les 44 tests ciblés et les 8 contrôles de configuration ont réussi, y compris les refus d’accès, les doubles envois et la reprise. Un parcours sur Chrome au format mobile simulé a réussi.
- GitHub demande déjà le contrôle « Lint, types, tests, build » sur main. La demande ajoute à ce contrôle un essai du nouveau mécanisme sur une copie de test. Vérifier le résultat complet sur GitHub puis attendre la revue de Claude Code. Les essais locaux ne couvrent pas tous les écrans.

## Comment essayer l’aperçu

1. Attendre le raccordement à la base d’essai existante. Dans la demande de fusion, ouvrir uniquement le lien **Preview** de Vercel associé à la branche socle. En l’absence du lien, ne pas utiliser le site public pour cet essai.
2. Sur cette adresse, ouvrir `/outils/comparateur-gli-visale`. Vérifier que le loyer est demandé.
3. Saisir 950 dans le loyer. Le montant doit disparaître de la liste des renseignements manquants. Effacer la saisie et vérifier que la demande revient. Aucun compte, paiement ou envoi nécessaire.

## Ce qui reste

L’ancienne base d’essai a été supprimée en octobre. Seule la production apparaît dans le compte Supabase accessible. Le raccordement des branches, l’essai sur Vercel et la vérification des accès avec deux organisations fictives en ligne restent à faire. Les futures discussions raccorderont les domaines progressivement.

**Seule information manquante** — quelle est l’URL publique de la base de test existante retenue pour les aperçus ? Aucun mot de passe ni clé à transmettre.
