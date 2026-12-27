# Corrections visuelles avant publication

[Constats, captures et critères](../AUDIT_VISUEL.md) · [Grille des écrans](COUVERTURE.md)

Une branche par ligne de correction, depuis la dernière version de `socle`. Conserver le style, les droits et les traitements existants. Joindre les preuves avant et après correction. Vérifier le téléphone à 390 px puis l’ordinateur. Exiger les tests au vert et le verdict VALIDÉ de Claude sur la dernière révision. Mettre à jour ce suivi par 00 après intégration.

- [ ] **V01a · 07 — Adapter les messages de la photo au mode d’utilisation.** Dans l’assistant, distinguer une image temporaire et un dépôt qui peut être repris. Tester les textes initiaux, le remplacement et l’échec dans chaque mode. Conserver la reprise du dossier privé par défaut. [Photo dans le guide](captures/assistant-390.png) · [Photo dans le dossier](captures/assistant-dossier-390.png).
- [ ] **V01b · 00 — Utiliser le mode temporaire dans l’essai guidé.** Après V01a, vérifier le dessin, le choix d’une autre image et l’actualisation. Aucune promesse de reprise dans l’essai. Vérifier sur trois comptes locaux que la reprise privée fonctionne encore. [Constat](captures/assistant-390.png).
- [x] **V02 · 00 — Garder le formulaire et le nom de l’attestation lisibles.** Corriger le champ commun. Avec un nom long, y compris sans espaces, vérifier la largeur réelle, le début et la fin du nom, le clavier, un remplacement et un fichier vide. À 390 px, la largeur de mise en page doit rester de 390 px. [Téléphone](captures/attestation-390.png) · [Ordinateur](captures/attestation-1440.png).
- [x] **V03 · 00 — Rendre les actions d’un compte compréhensibles.** Dans le résumé destiné à la supervision, distinguer contrôle du SIRET, visibilité et état de validation. Tester les valeurs connues et inconnues, le masquage des identifiants et la conservation des filtres. Aucune écriture supplémentaire dans les journaux. [Exemple](captures/compte-390.png).

La vérification distante des quatre comptes et le second passage sur ordinateur restent nécessaires avant mise à jour de la n° 447. Aucune correction de ce carnet n’autorise le déploiement du parcours privé d’essai.

## Après publication

- [ ] **V09 · 00 — Texte brut réservé au super admin.** Corriger les libellés, identifiants, montants et dates relevés dans les rapports `texte-brut-superadmin-*.html` de l’archive navigateur, dont la recherche, les actions du compte et les détails de notifications. Rejouer les trois largeurs avec `E2E_AUDIT_V09=1` pour faire échouer le contrôle sur ces cas, puis retirer le report. Les occurrences des autres espaces restent bloquantes.
