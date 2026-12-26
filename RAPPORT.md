# Tira • Bilan du vendredi 25 décembre 2026

**Gardez la publication en attente.** Le travail de cette semaine est dans `socle`. La [n° 447](https://github.com/GERIMMO/GERIMMO_V4/pull/447) reste à publier par vous seul, après les essais et l’audit visuel.

## Ce qui est intégré au 25 décembre

- **Gestion locative.** Les 44 tâches de la première phase sont intégrées. La [n° 493](https://github.com/GERIMMO/GERIMMO_V4/pull/493) conserve le loyer si vous écartez la révision. Selon votre choix en Q133, une demande faite le 16 avril laisse avril inchangé. Le nouveau montant s’applique au premier mois complet, en mai.
- **Incidents et rendez-vous.** Le signalement avec photo, le repérage des récidives, le croisement des disponibilités et la réponse du locataire fonctionnent sur les dossiers d’essai. La [n° 530](https://github.com/GERIMMO/GERIMMO_V4/pull/530) relie les rappels à l’interrupteur d’envoi. Le réglage par défaut est « Fermé ». Les deux blocages de vérification Q134 et Q140 sont levés.
- **Artisans.** Les attestations, le seuil de délégation, la préparation d’une facture fictive et le prix médian modifiable sont intégrés. Vous gardez le choix de l’artisan et la décision sur la facture. [Essai du devis modifiable](https://github.com/GERIMMO/GERIMMO_V4/pull/553#issuecomment-8046655545).
- **Avis sur les artisans.** Le [service d’enregistrement](https://github.com/GERIMMO/GERIMMO_V4/pull/554) est prêt. Les quatre essais du [formulaire](https://github.com/GERIMMO/GERIMMO_V4/pull/555) ont réussi. Claude a demandé deux fois un contrôle supplémentaire pour cette modification d’affichage. La vérification reste ouverte en Q148. Le formulaire ne fait pas encore partie du parcours.
- **Accès au réseau.** L’exclusion d’un artisan et sa levée sont intégrées sur le banc d’essai. Le super admin doit motiver chaque décision. Une mission en cours est protégée. La [nouvelle commande](https://github.com/GERIMMO/GERIMMO_V4/pull/559#issuecomment-8071636828) reste fermée sur l’aperçu en attendant la vérification de l’information de l’artisan et du réexamen en Q149.
- **Visites de logement.** Le [service de réservation](https://github.com/GERIMMO/GERIMMO_V4/pull/560#issuecomment-8073553813) est intégré. Deux candidats fictifs ont demandé la même place et un seul a obtenu confirmation. Le [raccordement aux rendez-vous](https://github.com/GERIMMO/GERIMMO_V4/pull/561#issuecomment-8074211292) attend toujours le verdict VALIDÉ, comme le formulaire d’avis. Ce désaccord sur les contrôles est suivi en Q150. Les annonces restent en phase 3.
- **Phase 1 bis.** 16 des 20 tâches sont intégrées au soir du 25 décembre. Deux attendent votre décision, le [parcours du locataire](docs/domaines/07-incidents/BACKLOG.md) et la [visibilité des profils](docs/domaines/08-artisans/BACKLOG.md). Les deux autres, les avis et les [visites](docs/domaines/09-rendez-vous/BACKLOG.md), attendent la validation de Claude.

## Ce que vous pouvez essayer dès maintenant

[Ouvrir les deux exemples sur la recette](https://gerimmo-v4-env-recette-gerimmo.vercel.app/outils/recette-phase-1) avec votre compte Vercel habituel. Vérifiez le titre **Essai guidé · Phase 1**. Utilisez uniquement des données fictives. Actualisez pour repartir de zéro.

1. **Loyer et quittance** — Enregistrez 300 € puis 600 €. Après le premier versement, il reste 600 € à payer. Après le second, la quittance indique 800 € de loyer et 100 € de charges. Rejouez le dernier versement. Vous devez toujours voir une seule quittance et un solde nul.
2. **Incident et facture** — Choisissez **Démarrer avec l’assistant**. Utilisez l’image fournie, envoyez la demande et choisissez un artisan. Gardez 10 h à 12 h pour l’artisan et 9 h à 11 h pour Lou. Seule l’heure commune, de 10 h à 11 h, doit être réservée. Simulez la fin des travaux. Sans remplir le constat, avancez de six jours et 23 h, puis d’une heure. La validation d’essai apparaît seulement après sept jours. **Examiner la facture** laisse la décision au propriétaire. Refusez puis validez la version corrigée. Après **Reprendre le suivi**, vous devez voir une seule validation de facture.
3. **Rappels** — Avec le compte fictif de supervision, ouvrez **Paramètres** puis **Envois automatiques**. Vérifiez que **Rappel d’un rendez-vous d’intervention** reste fermé après actualisation. Ne l’activez pas.

Les deux exemples guidés fonctionnent en mémoire. Les essais de révision du loyer, de devis et de reprise après panne avec plusieurs comptes ont été joués sur une base locale jetable. Le [guide](docs/RECETTE_PHASE_1.md) permet d’essayer les écrans du parcours fictif. Il ne permet pas de vérifier les droits entre plusieurs comptes ni de modifier un dossier réel.

## Vos deux décisions en attente

- **Q142** — Quand les travaux sont à la charge du locataire, qui commande et reçoit la facture, le locataire ou le propriétaire ? Qui peut consulter la preuve si la responsabilité change ?
- **Q145** — Les nouveaux profils doivent-ils devenir publics par défaut ? Que faire des artisans qui ont choisi de rester privés, notamment après une invitation ? En attendant, leur choix est préservé.

## Avant de publier

Les deux décisions demandent aussi un éclairage juridique. [QUESTIONS.md](QUESTIONS.md) conserve les autres points à confirmer par un professionnel, dont Q135 à Q137, Q141, Q143 et Q144. Les simulations sur le délai de sept jours et les garanties ne déclenchent aucun effet juridique. L’équipe suit aussi les mises à jour de sécurité en Q146.

Rejouez le [parcours complet](docs/RECETTE_PHASE_1.md) en signalant une réserve. Après sept jours simulés, elle doit bloquer la validation tacite, même si vous examinez la facture. L’[audit visuel](docs/ROADMAP.md) couvrira les quatre rôles sur téléphone puis ordinateur. Les corrections indispensables précéderont la nouvelle vérification de la [n° 447](https://github.com/GERIMMO/GERIMMO_V4/pull/447). Attendez votre propre essai du parcours complet, la vérification de la base d’essai, la suite intégrale verte et le dernier verdict de Claude. La fusion dans `main` redéploierait le site public.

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

Le [premier inventaire](docs/INVENTAIRE.md) et la [feuille de route](docs/ROADMAP.md) fixent le point de départ. Le mécanisme de reprise gérait alors 13 événements. Le [contrat des événements](docs/EVENEMENTS.md) décrit les échanges ajoutés depuis.

La base indépendante Tira Tests a été créée à Paris sur l’offre gratuite. Vercel utilise un environnement inclus dans le forfait actuel. Les 615 étapes ont été installées sans copier la production. Les 266 tables publiques ont leur protection d’accès activée. Deux propriétaires fictifs ont chacun vu uniquement leur organisation. L’essai a été annulé et la base ne contenait alors aucun compte ni organisation.

Les branches préfixées par `socle` utilisent la recette isolée. L’ancien environnement Preview partage des réglages avec la production et ne doit pas servir aux essais.

</details>
