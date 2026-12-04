# Isoler les secrets Supabase et vérifier la restauration

Procédure du dirigeant pour AUD-022 et la réserve N10. Le dirigeant fixe le créneau de bascule et l’effectue avec Claude. Prévoir les deux relectures de sécurité et vérifier que la CI est verte sur la tête exacte de la PR. Faire les opérations dans le même créneau, en dehors d’une sauvegarde ou d’une migration en cours.

| Environnement GitHub | Branche autorisée | Approbation | Secrets Supabase |
| --- | --- | --- | --- |
| `gerimmo-donnees` | `main` | Aucune, aucun délai | `SUPABASE_DB_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY` |
| `gerimmo-production` | `main` | Approbation du dirigeant | `SUPABASE_DB_PASSWORD` |

## 1. Préparer GitHub avant la fusion

1. Ouvrir **Settings → Environments** dans [GERIMMO/GERIMMO_V4](https://github.com/GERIMMO/GERIMMO_V4). Si `gerimmo-donnees` figure déjà dans la liste, l’ouvrir pour poser la règle de branche de l’étape suivante. Sinon, cliquer **New environment**, saisir `gerimmo-donnees`, puis cliquer **Configure environment**.
2. Dans **Deployment branches and tags**, choisir **Selected branches and tags**, puis **Add deployment branch or tag rule**. Sélectionner **Branch**, saisir exactement `main`, puis cliquer **Add rule**. Vérifier que la liste contient uniquement cette règle de branche, sans règle de tag. Laisser **Required reviewers**, **Wait timer** et les protections personnalisées désactivés pour cet environnement.
3. Dans Supabase, ouvrir le projet **Gerimmo V4**. Cliquer **Settings** (roue dentée), **API Keys**, puis l’onglet des clés historiques **Legacy anon, service_role API keys**. Sur la ligne `service_role`, afficher la clé si nécessaire et la copier directement vers le champ **Secret** de l’étape suivante. La sauvegarde et la recette utilisent cette clé comme jeton serveur.
4. Dans GitHub, revenir sur `gerimmo-donnees`. Sous **Environment secrets**, cliquer **Add environment secret**. Saisir `SUPABASE_SERVICE_ROLE_KEY` dans **Name**, coller la valeur dans **Secret**, puis cliquer **Add secret**. Vérifier le nom du secret dans la liste.
5. Dans **Settings → Environments**, ouvrir `gerimmo-production`. Vérifier **Required reviewers**, le compte approbateur du dirigeant et la règle de branche `main`. Si la restriction de branche manque, ajouter la règle **Branch → main** comme à l’étape 2.
6. Dans **Settings → Secrets and variables → Actions → Secrets**, vérifier que `SUPABASE_DB_PASSWORD` est disponible pour la première sauvegarde après fusion. Examiner **Repository secrets** et **Organization secrets**. Si l’accès manque, arrêter la préparation et le faire confirmer avant la fusion. Si l’organisation fournit l’un des trois noms à retirer, examiner **Repository access** pour préparer son retrait du périmètre de `GERIMMO_V4` à l’étape 3.4.

[Réglages des environnements GitHub](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) · [Clés API Supabase](https://supabase.com/docs/guides/getting-started/api-keys)

## 2. Relire les droits d’écriture

1. Dans le dépôt, cliquer **Settings → Collaborators & teams**. Examiner **Direct access** puis **Organization access**. Relever les personnes et équipes ayant **Write**, **Maintain**, **Admin** ou un rôle personnalisé équivalent. Dans l’organisation **GERIMMO**, ouvrir **Teams**, puis **Members** pour chaque équipe qui peut écrire. Vérifier les accès hérités sous **Settings → Member privileges → Base permissions**.
2. Dans le dépôt, ouvrir **Settings → Deploy keys** et relever les clés avec accès en écriture. Dans les réglages de l’organisation, ouvrir **Installed GitHub Apps**, puis **Configure** pour contrôler les installations qui couvrent ce dépôt et peuvent modifier son contenu ou ses workflows.
3. Sous **Settings → Rules → Rulesets** et **Settings → Branches**, vérifier la protection de `main`, les contrôles obligatoires et les personnes ou applications qui peuvent contourner ces règles. Faire confirmer chaque accès privilégié. Consigner la date, les accès confirmés et les retraits à décider dans le registre privé du dirigeant.

Décisions à prendre par le dirigeant avant ou pendant la séance prévue.

- Rendre la PR et la CI obligatoires sur `main`, sans droit de contournement.
- Déplacer `GERIMMO_BACKUP_KEY` et les clés `SCW_*` dans `gerimmo-donnees`, après avoir recensé les workflows de sauvegarde et de restauration qui en dépendent.
- Fixer la procédure et le créneau de rotation de la clé `service_role`.
- Réviser les droits associés à `GERIMMO_CODE_WRITER_TOKEN`.

[Accès au dépôt GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/managing-teams-and-people-with-access-to-your-repository) · [Droits de base de l’organisation](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/setting-base-permissions-for-an-organization)

## 3. Basculer et faire tourner le mot de passe le même jour

1. Dans **Actions**, vérifier si **Sauvegarde quotidienne**, **Recette de production avec nettoyage** ou **Migrations Supabase** est en cours ou en attente. Attendre la fin et identifier les autres consommateurs du mot de passe PostgreSQL, y compris les connexions directes et via le pooler. Préparer leur mise à jour. Garder les workflows de production au repos pendant le changement.
2. Le dirigeant fusionne la PR pendant le créneau prévu. Vérifier que **Sauvegarde quotidienne** sur `main` utilise `gerimmo-donnees`. Dans **Actions → Sauvegarde quotidienne**, cliquer **Run workflow**, choisir `main`, puis lancer la sauvegarde. Attendre sa réussite et vérifier la relecture chez Scaleway avant de changer le mot de passe.
3. Dans Supabase, ouvrir **Gerimmo V4 → Database → Settings → Reset database password**. Générer un mot de passe dans le gestionnaire du dirigeant, le saisir et confirmer **Reset database password**. Mettre immédiatement à jour `SUPABASE_DB_PASSWORD` dans **Environment secrets** pour `gerimmo-donnees` et `gerimmo-production`. Créer une entrée absente avec **Add environment secret** ou modifier l’entrée existante avec **Edit → Update secret**. Mettre à jour les autres connexions PostgreSQL identifiées. Si le pooler rejette brièvement le nouveau mot de passe, attendre la propagation et vérifier de nouveau.
4. Dans GitHub, ouvrir **Settings → Secrets and variables → Actions → Secrets → Repository secrets**. Cliquer sur l’icône corbeille de chacune des lignes `SUPABASE_DB_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY` et `GERIMMO_BACKUP_SERVICE_KEY` présentes, puis confirmer. Vérifier que ces noms ont disparu du dépôt. Si l’organisation les fournit aussi, appliquer le retrait de l’accès de `GERIMMO_V4` préparé à l’étape 1.6.
5. Relancer immédiatement **Sauvegarde quotidienne** à la main sur `main`. Attendre sa réussite et vérifier la relecture distante du nouveau préfixe daté. En cas d’échec, conserver la dernière copie saine et vérifier la règle `main`, les deux secrets de `gerimmo-donnees` et la propagation du mot de passe. Corriger les réglages des environnements avant de relancer.
6. Lancer l’exercice de restauration de la section 4 sur cette nouvelle sauvegarde. Contrôler son résultat et les réglages GitHub avant de reprendre les workflows de recette et de migration. La recette réelle crée puis nettoie des comptes en production. La vérification de cette PR utilise le banc fictif.

La rotation du mot de passe PostgreSQL est indépendante des clés API. La clé de service historique reste celle du projet. Conserver les valeurs dans les champs secrets et le gestionnaire du dirigeant. [Rotation du mot de passe Supabase](https://supabase.com/kb/troubleshooting/how-do-i-reset-my-supabase-database-password-oTs5sB)

## 4. Exercice de restauration lancé par le dirigeant

1. Dans **Actions → Sauvegarde quotidienne**, ouvrir le dernier passage réussi. Relever son URL, son préfixe UTC et la preuve de relecture Scaleway. La sauvegarde doit être postérieure à la fin du lot du 25 novembre à 22 h 09 UTC. Le passage préalable `20261125-2201` est trop ancien. [Application des migrations du 25 novembre](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/45710263565)
2. Dans **Actions**, ouvrir **Vérifier la restauration de la sauvegarde réelle → Run workflow**. Choisir **main**, cocher **Vérifier les dossiers et pièces après les migrations du 25 novembre**, puis cliquer **Run workflow**. Le chantier prend le dernier préfixe disponible chez Scaleway. Il restaure dans un PostgreSQL 17 jetable et relit les fichiers extraits. Il contrôle leur empreinte, leur correspondance avec le catalogue et la présence de pièces rattachées aux dossiers reconstruits (bien, lot, bail et document dans le même espace).
3. Ouvrir le passage terminé, puis **Summary → Artifacts → bilan-restauration**. Ouvrir `bilan-restauration.json`. Comparer `sauvegarde` au préfixe relevé. Si un passage plus récent a pris sa place, rapprocher le préfixe de son propre passage de sauvegarde et de sa preuve de relecture. En cas d’échec ou de préfixe partiel, conserver le constat et établir la cause avant de conclure.
4. Remplir le compte rendu ci-dessous avec les nombres et les liens des passages. Conserver uniquement le bilan agrégé. Les copies déchiffrées et la base jetable sont supprimées par l’exercice. Le catalogue et les octets prouvent la récupération des pièces associées aux dossiers au niveau des données. La reconnexion via Supabase Auth, le téléchargement via son API Storage et l’ouverture dans Gerimmo exigent un essai séparé sur un banc applicatif hors production. Les tâches planifiées sont vérifiées sur un planificateur de façade.

### Compte rendu à remplir après exécution

| Preuve | Résultat |
| --- | --- |
| Dirigeant, date UTC, lien de l’exécution GitHub | À renseigner |
| Passage de sauvegarde, préfixe, date UTC du manifeste | À renseigner |
| Dernière migration restaurée exigée `20261125154000` | À renseigner d’après `dossiers_restaures.migration` |
| Tables et lignes restaurées, protections | À renseigner d’après `tables`, `lignes`, `protections` |
| Dossiers bien–lot–bail retrouvés, dossiers avec au moins une pièce restaurée | À renseigner d’après `dossiers_restaures.dossiers` et `dossiers_restaures.dossiers_avec_piece` |
| Pièces de dossier absentes, fichiers relus et fichiers manquants | À renseigner d’après `dossiers_restaures.pieces_manquantes`, `fichiers` et `fichiers_manquants` |
| Durée de l’exercice et état des tâches planifiées | À renseigner d’après `duree_secondes` et `taches_planifiees` |
| Verdict, écarts et portée | En attente d’exécution |

Le verdict est positif si le passage a réussi, si la copie est postérieure aux migrations, si au moins un dossier a une pièce reconstituée et si aucun fichier ni aucune pièce de dossier contrôlée ne manque. [Procédure de reprise complète](../app/docs/sauvegarde-et-restauration.md) · [Périmètre des sauvegardes natives Supabase](https://supabase.com/docs/guides/platform/backups)
