# Tira • activer la vérification automatique

**Après activation, c’est la [demande nº 457](https://github.com/GERIMMO/GERIMMO_V4/pull/457) que vous devez fusionner dans `main`** pour que GitHub puisse lancer la vérification sur commentaire. La [nº 456](https://github.com/GERIMMO/GERIMMO_V4/pull/456) vise `socle` et contient ce guide et les tests. Laissez-la ouverte pendant cette étape.

## À faire une seule fois

1. **Installer Claude sur GitHub.** Ouvrez [l’application officielle Claude](https://github.com/apps/claude), cliquez sur **Install** ou **Configure**, choisissez **GERIMMO**, puis **Only select repositories** et **GERIMMO_V4**. Vérifiez les autorisations affichées avant de confirmer. Si le dépôt est déjà sélectionné, passez à la suite.
2. **Obtenir votre code privé.** Sur votre ordinateur, ouvrez le Terminal ou PowerShell depuis le menu Démarrer. Avec Claude Code installé, tapez `claude setup-token` et appuyez sur Entrée. Connectez-vous dans le navigateur avec le compte Claude qui dispose de votre abonnement. Copiez le jeton obtenu. Gardez-le privé, même vis-à-vis de Codex. Si un achat vous est proposé, arrêtez-vous avant de payer.
3. **Enregistrer le secret.** Ouvrez [les secrets GitHub du dépôt](https://github.com/GERIMMO/GERIMMO_V4/settings/secrets/actions). Cliquez sur **New repository secret**. Dans **Name**, écrivez exactement `CLAUDE_CODE_OAUTH_TOKEN`. Dans **Secret**, collez uniquement le jeton. Cliquez sur **Add secret**. Si le nom existe déjà, utilisez **Update** uniquement pour remplacer un jeton expiré. Ne mettez jamais ce code dans un commentaire ni dans un fichier.
4. **Vérifier la nº 457.** Ouvrez [la nº 457](https://github.com/GERIMMO/GERIMMO_V4/pull/457), puis **Checks**. Si « Vérification automatique par Claude » a échoué avant l’enregistrement du secret, ouvrez son exécution dans **Actions** et cliquez sur **Re-run all jobs**. Attendez la fin des contrôles.
5. **Lire le résultat et fusionner la nº 457.** Dans **Conversation**, ouvrez le dernier « Rapport de Claude » et lisez la partie B. Si le rapport de la dernière révision se termine par **VERDICT : VALIDÉ** et que les contrôles GitHub sont verts, cliquez sur **Merge pull request**, puis confirmez sur la nº 457. Si le rapport manque ou signale un problème, laissez la demande ouverte. Cette fusion ne change que trois fichiers de vérification. Comme tout changement de `main`, elle peut déclencher une nouvelle publication du site.

## Pour les prochaines demandes

Après la fusion de la nº 457, ajoutez un nouveau commentaire `@claude` dans **Conversation** sur [la nº 456](https://github.com/GERIMMO/GERIMMO_V4/pull/456) pour vérifier le déclenchement. Faites de même pour les demandes déjà ouvertes ou après chaque correction. La vérification démarre aussi à l’ouverture des nouvelles demandes internes par les personnes autorisées à écrire dans le dépôt. Aucune fusion n’est automatique.

La revue utilise votre abonnement Claude et les minutes GitHub Actions, y compris pendant l’attente des tests. Le code à examiner est transmis à Claude. Les tests s’exécutent séparément sur les bases fictives de GitHub. Aucun accès à Supabase ou Vercel n’est à ajouter. Voir les [instructions d’Anthropic](https://code.claude.com/docs/en/github-actions) et les [déclencheurs GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#issue_comment).

# Tira • socle du 19 décembre 2026

**À relire avant publication. La prévisualisation est disponible.** Pendant la préparation, aucune modification du site ni de la base de production. Aucun achat.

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
