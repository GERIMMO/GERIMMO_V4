# 07 · Ordre de réalisation

21 décembre 2026 · Phase 1 de [la feuille de route](../../ROADMAP.md). Les repères renvoient aux scénarios de la [spécification](SPEC.md). Attendre la validation de cette demande documentaire et le contrat de 00 avant le premier raccordement.

Une ligne par branche et demande de fusion vers `socle`, avec ses tests dans `app/tests/domaines/07-incidents` ou `app/e2e/domaines/07-incidents`. Les mentions **00** réservent les migrations, les droits et les raccordements partagés à la discussion socle. Relire AGENTS.md et cette liste à chaque tâche. Cocher après validation de la dernière révision par Claude, contrôles verts et fusion.

- [x] 01-signalement **00** · I1, I2 — Déclarer et qualifier sur mobile. Vérifier la photo seule, le mauvais lot, le bail ambigu, le double envoi et le refus sans justification.
- [x] 02-suivi **00** · I3 — Construire le fil privé par dossier avec les événements du contrat. Tester un refus, un nouveau choix, des livraisons inversées et le rejeu de facture.

Le propriétaire vérifie [la recette isolée](../../ROADMAP.md) avant publication. Aucun envoi réel ni accès à la production.

## Phase 1 bis · Compléter le parcours de l’incident

Les numéros sur 20 donnent l’ordre commun du [bilan des écarts](../../ECARTS_PHASE1.md). Respecter la [fiche d’origine](FICHE.md). Réserver à 00 les évolutions communes et les échanges du [contrat](../../EVENEMENTS.md). Pour chaque tâche, tester le refus entre organisations et la reprise sans double effet. Consigner dans [QUESTIONS.md](../../../QUESTIONS.md) tout point juridique ou contesté deux fois.

- [ ] **06/20 · 07-03 · Bot photo** — Le signalement avec photo passe uniquement par le bot. Prévoir le bot intégré permis par la fiche, sans dépendance à WhatsApp. Fixer la place des deux entrées Q26 et de la description C-25. Tester photo seule, accès refusé, interruption et reprise du même dossier.
- [ ] **07/20 · 07-04 · Localisation et récidive** — Vérifier l’isolement entre lots et entre baux successifs. Conserver lot, pièce et élément. Rapprocher deux pannes du même équipement après clôture, écarter un autre équipement identique dans une autre pièce et distinguer un double envoi.
- [ ] **08/20 · 07-05 · Imputation** — Après changement de cause, le compte rendu de l’artisan ne vaut pas décision du bailleur. Distinguer conseil, décision motivée, contestation et requalification après diagnostic. Conserver les deux motifs et prévenir les parties, sans dette automatique. Arbitrer R-INC-08 et C-24 avant activation.
- [ ] **09/20 · 07-06 · Locataire autonome** — Vérifier aussi le choix d’un artisan, le rendez-vous et la clôture sans intervention du bailleur. Après clarification du donneur d’ordre et des droits Q29, permettre au locataire de piloter le travail à sa charge et de joindre la preuve de son propre artisan. Tester l’inversion d’imputation et la confidentialité des devis du bailleur.
- [ ] **10/20 · 00 · Contrat de fin de travaux et de devis** — Tâche du socle pour 07 et 08, suivie ici une seule fois. Prévoir `devis.envoye` et `intervention.terminee`. Spécifier l’envoi du devis et le passage du compte rendu de 08 à 07, puis le retour de la validation de 07 à 08. Tester les arrivées inversées et rejouées, sans photo ni donnée personnelle dans le journal.
- [ ] **11/20 · 07-07 · Réponse du locataire** — Prévoir la validation tacite au septième jour en l’absence de réponse, sous réserve du cadrage juridique. Définir le départ des sept jours. Tester accord, réserves, silence avant et à l’échéance et reprise après panne. Une réserve empêche la validation tacite. Aucun effet sur l’autorisation de payer.
- [ ] **12/20 · 07-08 · Garanties** — Distinguer parfait achèvement (1 an), biennale (2 ans) et décennale (10 ans) des pièces de l’artisan. Après validation des règles applicables, suivre séparément les trois échéances et leurs justificatifs. Tester une récidive avant et après chaque échéance, et des travaux sans garantie applicable.
