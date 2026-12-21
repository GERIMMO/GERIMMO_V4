# 09 · Ordre de réalisation

21 décembre 2026 · Phase 1 de [la feuille de route](../../ROADMAP.md). Les repères renvoient aux scénarios de la [spécification](SPEC.md). Attendre la validation de cette demande documentaire et le contrat de 00 avant le premier raccordement.

Une ligne par branche et demande de fusion vers `socle`, avec ses tests dans `app/tests/domaines/09-rendez-vous` ou `app/e2e/domaines/09-rendez-vous`. Les mentions **00** réservent les migrations, les droits et les raccordements partagés à la discussion socle. Relire AGENTS.md et cette liste à chaque tâche. Cocher après validation de la dernière révision par Claude, contrôles verts et fusion.

- [x] 01-reservation **00** · R1 — Proposer et confirmer. Éprouver deux réservations concurrentes en base, le chevauchement, une mauvaise mission et le double envoi.
- [x] 02-report **00** · R2 — Déplacer et annuler. Tester l’accord, le refus, l’expiration, les bornes, le conflit et le rejeu après annulation.
- [x] 03-rappels **00** · R3 — Préparer les rappels sur horloge simulée. Tester l’arrêt des envois, un congé, le changement de date et la reprise.
- [x] 04-recette **00** · R4 — Vérifier sur base jetable et téléphone le parcours complet 07 → 08 → 09 → 08 → 07 et 01. Fournir au propriétaire les étapes de l’aperçu isolé.

Le propriétaire vérifie [la recette isolée](../../ROADMAP.md) avant publication. Aucun envoi réel ni accès à la production.
