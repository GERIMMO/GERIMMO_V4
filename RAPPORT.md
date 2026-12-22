# Tira • Bilan du 21 décembre 2026

**Vous pouvez essayer les deux parcours sur votre téléphone. Gardez la publication en attente.** Le travail est intégré dans la branche `socle`. Le site public et sa base n’ont pas été modifiés.

## Ce que vous pouvez vérifier

[Ouvrir l’essai guidé de la n° 521](https://gerimmo-v4-jjn2jv64d-gerimmo.vercel.app/outils/recette-phase-1) avec votre compte Vercel habituel. Vérifiez le titre **Essai guidé · Phase 1**. Tout est fictif et disparaît quand vous actualisez la page. Ne saisissez aucune information réelle.

1. **Loyer et quittance** — Enregistrez 300 € puis 600 €. Après le premier versement, il reste 600 € à payer. Après le second, la quittance indique 800 € de loyer et 100 € de charges. Rejouez le dernier versement. Vous devez toujours voir une seule quittance et un solde nul.
2. **Incident et facture** — Signalez la fuite, choisissez le devis et confirmez une date. Ouvrez la facture et vérifiez le montant. Refusez-la une fois, puis validez la version corrigée. La panne qui suit est volontaire. Appuyez sur **Reprendre le suivi**. La validation doit apparaître une seule fois.
3. **Navigation habituelle** — Revenez à l’accueil de la prévisualisation et essayez vos écrans habituels avec un compte d’essai. En cas de problème, relevez le bouton, le message et le modèle de téléphone. [Voir le guide détaillé](docs/RECETTE_PHASE_1.md).

## Ce qui est intégré

- **Gestion locative** — 43 tâches sur 44 de la phase 1, de la préparation du bail à la restitution du dépôt, avec les paiements, quittances, charges et états des lieux.
- **Incidents, artisans et rendez-vous** — Les 9 tâches sont intégrées. Le choix du devis et la validation de la facture restent entre vos mains.
- **Contrôles** — Sur la [n° 520](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50860702024), les contrôles vers `socle` ont pris 4 min 32 s, contre 52 min 22 s en moyenne avant l’accélération. La vérification complète reste obligatoire avant publication.

L’aperçu montre les deux parcours sur des exemples en mémoire. Les droits, les écritures et les reprises après une panne ont été testés séparément sur une base locale jetable. Les nouveaux services restent à raccorder aux dossiers réels. Aucun paiement, message ou acte de signature réel n’est déclenché par ces essais.

## Ce qui reste en attente

- **Révision du loyer** — Votre décision [Q133](QUESTIONS.md) est enregistrée. Pour une demande transmise le 16 avril, avril reste au loyer actuel. Le premier mois complet au nouveau loyer commence le 1er mai, sans prorata. La [n° 493](https://github.com/GERIMMO/GERIMMO_V4/pull/493) reste ouverte. Claude n’a pas reçu dans son rapport automatique toutes les preuves des tests réussis. Ce blocage technique est suivi en Q134. Vous n’avez pas à trancher de nouveau.
- **Trois cas juridiques particuliers** — Q135 à Q137 restent à confirmer par un professionnel. Ils portent sur la reprise d’un meublé par une SCI familiale, le délai de restitution en cas de doute sur l’état du logement et deux restitutions en retard. Les décisions incertaines restent suspendues.
- **Avant publication** — La dernière installation vérifiée sur la base hébergée Tira Tests compte 615 étapes. Les 637 étapes ont été éprouvées sur une base jetable. Il reste à vérifier la mise à niveau sur la base d’essai et les raccordements avant utilisation réelle.

**Votre décision** sera de valider les parcours après essai. La [n° 447](https://github.com/GERIMMO/GERIMMO_V4/pull/447) regroupe les changements. La fusion dans `main` redéploierait le site public. Vous seul décidez de la publication après vérification des prérequis, des contrôles verts et du dernier avis de Claude sur cette version.

## Vérification automatique déjà active

Les demandes [n° 457](https://github.com/GERIMMO/GERIMMO_V4/pull/457) et [n° 456](https://github.com/GERIMMO/GERIMMO_V4/pull/456) ont été fusionnées. Claude vérifie les nouvelles demandes internes à l’ouverture pour les personnes autorisées à écrire dans le dépôt. Après une correction, un nouveau commentaire `@claude revérifie selon docs/VERIFICATION.md` lance la relecture. Le rapport figure dans **Conversation** et les contrôles dans **Checks**. Vérifiez la dernière version des deux.

<details>
<summary>Aide en cas de réinstallation ou de renouvellement</summary>

1. **Installer Claude sur GitHub.** Ouvrez [l’application officielle Claude](https://github.com/apps/claude), cliquez sur **Install** ou **Configure**, choisissez **GERIMMO**, puis **Only select repositories** et **GERIMMO_V4**. Vérifiez les autorisations affichées avant de confirmer. Si le dépôt est déjà sélectionné, passez à la suite.
2. **Obtenir votre code privé.** Sur votre ordinateur, ouvrez le Terminal ou PowerShell depuis le menu Démarrer. Avec Claude Code installé, tapez `claude setup-token` et appuyez sur Entrée. Connectez-vous dans le navigateur avec le compte Claude qui dispose de votre abonnement. Copiez le jeton obtenu. Gardez-le privé, même vis-à-vis de Codex. Si un achat vous est proposé, arrêtez-vous avant de payer.
3. **Enregistrer le secret.** Ouvrez [les secrets GitHub du dépôt](https://github.com/GERIMMO/GERIMMO_V4/settings/secrets/actions). Cliquez sur **New repository secret**. Dans **Name**, écrivez exactement `CLAUDE_CODE_OAUTH_TOKEN`. Dans **Secret**, collez uniquement le jeton. Cliquez sur **Add secret**. Si le nom existe déjà, utilisez **Update** uniquement pour remplacer un jeton expiré. Ne mettez jamais ce code dans un commentaire ni dans un fichier.

La revue utilise votre abonnement Claude et les minutes GitHub Actions, y compris pendant l’attente des tests. Le code à examiner est transmis à Claude. Les tests s’exécutent séparément sur les bases fictives de GitHub. Aucun accès à Supabase ou Vercel n’est à ajouter. Voir les [instructions d’Anthropic](https://code.claude.com/docs/en/github-actions) et les [déclencheurs GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#issue_comment).

</details>

<details>
<summary>Repères de départ du 19 décembre 2026</summary>

Le [premier inventaire](docs/INVENTAIRE.md) et la [feuille de route](docs/ROADMAP.md) fixent le point de départ. Le mécanisme de reprise gérait alors 13 événements. Le [contrat actuel](docs/EVENEMENTS.md) en prévoit 20.

La base indépendante Tira Tests a été créée à Paris sur l’offre gratuite. Vercel utilise un environnement inclus dans le forfait actuel. Les 615 étapes ont été installées sans copier la production. Les 266 tables publiques ont leur protection d’accès activée. Deux propriétaires fictifs ont chacun vu uniquement leur organisation. L’essai a été annulé et la base ne contenait alors aucun compte ni organisation.

Les branches préfixées par `socle` utilisent la recette isolée. L’ancien environnement Preview partage des réglages avec la production et ne doit pas servir aux essais.

</details>
