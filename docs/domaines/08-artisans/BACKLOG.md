# 08 · Ordre de réalisation

21 décembre 2026 · Phase 1 de [la feuille de route](../../ROADMAP.md). Les repères renvoient aux scénarios de la [spécification](SPEC.md). Attendre la validation de cette demande documentaire et le contrat de 00 avant le premier raccordement.

Une ligne par branche et demande de fusion vers `socle`, avec ses tests dans `app/tests/domaines/08-artisans` ou `app/e2e/domaines/08-artisans`. Les mentions **00** réservent les migrations, les droits et les raccordements partagés à la discussion socle. Relire AGENTS.md et cette liste à chaque tâche. Cocher après validation de la dernière révision par Claude, contrôles verts et fusion.

- [x] 01-choix **00** · A1 — Comparer les devis et enregistrer le choix humain. Tester l’expiration, une habilitation retirée, deux choix concurrents et une seule mission.
- [x] 02-mission **00** · A2 — Accepter ou refuser, contrôler la réservation, le compte rendu et la photo. Tester le mauvais artisan et une ancienne mission après refus.
- [x] 03-facture **00** · A3 — Déposer, refuser puis valider la bonne version. Vérifier les pièces, le montant, un autre bailleur, une panne et l’unicité du fait émis.

Le propriétaire vérifie [la recette isolée](../../ROADMAP.md) avant publication. Aucun envoi réel ni accès à la production.

## Phase 1 bis · Compléter le parcours artisan

Les numéros sur 20 donnent l’ordre commun du [bilan des écarts](../../ECARTS_PHASE1.md). Respecter la [fiche d’origine](FICHE.md). Réserver à 00 les évolutions communes et les échanges du [contrat](../../EVENEMENTS.md). Pour chaque tâche, tester le refus entre organisations et la reprise sans double effet. Consigner dans [QUESTIONS.md](../../../QUESTIONS.md) tout point juridique ou contesté deux fois.

- [x] **13/20 · 08-04 · Attestations** — Contrôler la décennale et la responsabilité civile professionnelle à l’inscription. Tester J−60, J−30, J−7 et le jour même. Alerter la supervision une fois par seuil, annuler les rappels après renouvellement, vérifier la nature des travaux et préserver les missions en cours.
- [ ] **14/20 · 08-05 · Réseau** — Viser les profils publics de la fiche en préservant les droits sur les coordonnées, la validation humaine et les motifs de blocage. Résoudre la divergence sur la publication des profils. Distinguer visibilité et aptitude à intervenir. Tester profil invité, métier, zone et absence Q30 dès la nouvelle demande.
- [ ] **15/20 · 08-06 · Liste noire globale** — Ne pas interrompre une mission en cours. Donner au seul super admin la décision motivée, la levée et leur historique. Vérifier deux organisations, la portée locale et la différence avec une suspension.
- [ ] **16/20 · 08-07 · Devis modifiable** — Compter les devis distincts, sans révéler leurs auteurs. Préremplir les postes depuis la demande. Définir les comparables, ne proposer aucun prix à quatre, calculer la médiane à cinq avec une valeur extrême et à six avec deux valeurs centrales. Préserver le prix corrigé par l’artisan.
- [ ] **17/20 · 08-08 · Délégation** — Enregistrer le seuil fixé par le propriétaire et maintenir le maximum de deux devis. Tester juste en dessous, au seuil et juste au-dessus. Exiger l’accord du propriétaire au-dessus, garder le choix humain de l’artisan et préciser le plafond en testant une troisième demande après refus.
- [x] **18/20 · 08-09 · Devis signé et facture** — Garder la validation de la facture indépendante de la réception des travaux. Reprendre les lignes et la version signée dans un brouillon unique. Justifier un écart, contrôler le mandat et les validations de l’artisan puis du bailleur. Maintenir le verrou Q14 et le dépôt externe.
- [ ] **19/20 · 08-10 · Avis** — Retenir les avis non retirés. Relier la clôture à la demande d’avis. Vérifier le masquage à deux avis, la publication au troisième et le retrait qui ramène à deux. Respecter Q20 sur la confidentialité du motif.
