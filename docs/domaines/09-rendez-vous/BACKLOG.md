# 09 · Ordre de réalisation

21 décembre 2026 · Phase 1 de [la feuille de route](../../ROADMAP.md). Les repères renvoient aux scénarios de la [spécification](SPEC.md). Attendre la validation de cette demande documentaire et le contrat de 00 avant le premier raccordement.

Une ligne par branche et demande de fusion vers `socle`, avec ses tests dans `app/tests/domaines/09-rendez-vous` ou `app/e2e/domaines/09-rendez-vous`. Les mentions **00** réservent les migrations, les droits et les raccordements partagés à la discussion socle. Relire AGENTS.md et cette liste à chaque tâche. Cocher après validation de la dernière révision par Claude, contrôles verts et fusion.

- [x] 01-reservation **00** · R1 — Proposer et confirmer. Éprouver deux réservations concurrentes en base, le chevauchement, une mauvaise mission et le double envoi.
- [x] 02-report **00** · R2 — Déplacer et annuler. Tester l’accord, le refus, l’expiration, les bornes, le conflit et le rejeu après annulation.
- [x] 03-rappels **00** · R3 — Préparer les rappels sur horloge simulée. Tester l’arrêt des envois, un congé, le changement de date et la reprise.
- [x] 04-recette **00** · R4 — Vérifier sur base jetable et téléphone le parcours complet 07 → 08 → 09 → 08 → 07 et 01. Fournir au propriétaire les étapes de l’aperçu isolé.

Le propriétaire vérifie [la recette isolée](../../ROADMAP.md) avant publication. Aucun envoi réel ni accès à la production.

## Phase 1 bis · Raccorder les rendez-vous et le parcours partagé

Les numéros sur 20 donnent l’ordre commun du [bilan des écarts](../../ECARTS_PHASE1.md). Respecter la [fiche d’origine](FICHE.md). Réserver à 00 les évolutions communes et les échanges du [contrat](../../EVENEMENTS.md). Pour chaque tâche, tester le refus entre organisations et la reprise sans double effet. Consigner dans [QUESTIONS.md](../../../QUESTIONS.md) tout point juridique ou contesté deux fois.

- [x] **01/20 · 09-05 · Disponibilités croisées** — Décision du 28/08. Remplacer les trois propositions de l’artisan dans R1 par le croisement des plages de l’artisan et du locataire. Recueillir les disponibilités séparément, dans les deux ordres. Réserver automatiquement un créneau commun, même unique. Vérifier deux réservations concurrentes, une absence et l’absence de double confirmation. Préserver R2.
- [x] **02/20 · 09-06 · Désaccord** — Le propriétaire intervient uniquement en cas de désaccord. Deux calendriers renseignés sans intersection déclenchent une seule alerte au propriétaire. Aucune alerte tant qu’une réponse manque. Tracer son arbitrage, puis fermer l’alerte.
- [ ] **03/20 · 09-07 · Agendas** — Répercuter confirmation, report et annulation dans les trois espaces autorisés. Faire obstacle au chevauchement avec un chantier externe dans les deux sens. Aucun nom de client privé visible ailleurs.
- [ ] **04/20 · 09-08 · Rappels** — Conserver le calcul des jours à Paris et la reprise manuelle. Relier R3 au service d’envoi sous interrupteur. Sur destinataires fictifs, prouver J−7 et veille, aucun rappel après annulation, aucun doublon après report ou panne.
- [ ] **05/20 · 00 · Parcours dans les espaces habituels** — Tâche du socle pour 07, 08 et 09, suivie ici une seule fois. Relier les écrans aux traitements éprouvés. Refaire R4 depuis des comptes de test distincts, recharger chaque écran, refuser une autre organisation et retrouver la même réservation et la même facture.
- [ ] **20/20 · 09-09 · Visites avec 03** — Préparer la demande de visite et `visite.planifiee` côté 09 avec 00. Le raccordement des annonces de 03 relève de la phase 3. Avec 00 et 03, distinguer visite et intervention. Tester deux candidats pour la même place et la libération après annulation.
