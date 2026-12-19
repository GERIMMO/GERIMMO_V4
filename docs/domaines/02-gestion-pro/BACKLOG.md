# 02 · Ordre de réalisation

[Spécification et scénarios C01 à C13](SPEC.md) · Phase 4 · 19 décembre 2026

Attendre le verdict **VALIDÉ** de Claude Code sur cette proposition. Chaque ligne représente au plus une journée, tests compris, hors attente de 00 et de revue. Les premières tâches utilisent des données fictives et des fonctions isolées. Si une dépendance manque, la consigner pour 00 et passer à la première tâche indépendante disponible. Aucune simulation ne vaut raccordement.

## Point d’arrêt du 19 décembre 2026

**1 tâche réalisée sur 33.** La [PR n°455](https://github.com/GERIMMO/GERIMMO_V4/pull/455) de la branche `socle-02-portefeuille` reste ouverte vers `socle`. Le verdict de Claude Code est attendu pour la tâche 01. Les tâches 02 à 33 ne sont pas commencées.

- **Livré pour la tâche 01** — La fonction serveur `peutVoirMandat` vérifie le compte, l’organisation, l’adhésion active, le rôle et l’affectation ou la délégation en cours. Seul l’administrateur de l’agence voit un mandat sans titulaire.
- **Vérifié** — Les 16 tests de `app/tests/domaines/02-agences/portefeuille.test.ts` passent, ainsi que le lint, TypeScript, la compilation Webpack et le test mobile de navigation publique. Ce dernier ne vérifie pas les droits.
- **Limites** — La suite Vitest générale a signalé 34 fichiers en échec hors domaine au premier passage. La suite Playwright complète reste bloquée faute de matrice des écrans, la base PostgreSQL locale étant indisponible. Le raccordement aux listes, URL directes, PDF et commandes attend 00 et la tâche 22. C01 est vérifié uniquement sur la règle isolée.

## Règles et calculs isolés

- [x] **01 · portefeuille** (½ j) — Tester la portée à partir des droits fournis par 00. Quand l’adhésion expire ou change d’organisation, aucun mandat ne remonte. Sans titulaire, seul l’administrateur voit le dossier (C01).
- [ ] **02 · couverture** (1 j) — Quand deux lots de biens différents appartiennent au mandant, les accepter. Refuser lot tiers, dates inversées, chevauchement et activation sans pièce. Sans autorisation de fonds, empêcher l’encaissement (C02).
- [ ] **03 · avenants** (½ j) — Quand un avenant signé change le taux, conserver l’historique à la veille. Refuser une modification rétroactive et un retrait isolé avec bail actif. À la fin du mandat, préparer les états finaux (C03).
- [ ] **04 · lecture-csv** (1 j) — Quand le modèle est relu, restituer dates et centimes exactement. Numéroter les lignes invalides, détecter les clés dupliquées et un centime d’écart (C04).
- [ ] **05 · bascule** (½ j) — Quand une ouverture précède la bascule, exclure les flux antérieurs et ne générer ni frais ni recette sur cette ouverture. Un même identifiant modifié échoue (C04, C11).
- [ ] **06 · projection-bail** (1 j) — Quand l’encaissement précède le bail, le laisser en attente. Après rattachement, rejouer une seule fois. La quittance reste un justificatif et le hors-mandat reste invisible (C05).
- [ ] **07 · projection-sortie** (½ j) — Quand congé, état des lieux et vacance sont permutés ou dupliqués, obtenir le même état sans débit. Seule la restitution documentée affecte le dépôt (C06, C12).
- [ ] **08 · honoraires** (½ j) — Quand les bases valent 1 000 € et 500 € aux taux de R5, obtenir 70 € et 25 €. Tester demi-centime, taux nul explicite, charges exclues et base absente (C03, C05).
- [ ] **09 · ventilation** (1 j) — Quand le cas R5 est ventilé, retrouver 1 800 € au total et 1 405 € disponibles. Refuser une TVA incohérente. Annuler une seule fois par mouvement inverse exact (C06).
- [ ] **10 · rapprochement** (½ j) — Quand un autre mandant a un excédent, le disponible du premier reste inchangé. Un écart bancaire, une réserve ou un solde négatif réduisent ou bloquent la proposition conformément à R5 (C10).
- [ ] **11 · mois** (1 j) — Quand le jour de Paris atteint la date prévue, préparer le mois précédent par lot, bien et mandat. Tester janvier, mois vide, mois ouvert et total consolidé (C07).
- [ ] **12 · annee** (1 j) — Quand date de pièce et imputation diffèrent, affecter chaque flux à la bonne période. Tester contre-écriture, année partielle, rubrique inconnue et exclusions R8 (C11).

## Interfaces du domaine

- [ ] **13 · liste-mandats** (½ j) — Quand l’agence est sélectionnée, afficher ses seuls mandats autorisés et les agents éligibles. Un changement de contexte efface la sélection (C01).
- [ ] **14 · fiche-mandat** (1 j) — Quand on ajoute deux lots, afficher chaque taux et sa période. Un champ manquant laisse le brouillon explicite. Afficher l’historique de l’avenant (C02, C03).
- [ ] **15 · reprise** (1 j) — Quand le CSV échoue, montrer ligne, cause et total par compte, sans import partiel. Après correction, afficher les ouvertures prévues (C04).
- [ ] **16 · journal** (1 j) — Quand un poste est déplié, montrer titulaire, pièce et ventilation. Une correction conserve l’original et exige un motif (C06, C09).
- [ ] **17 · identite** (½ j) — Quand l’administrateur change le logo et les deux couleurs, prévisualiser le rendu et conserver les mentions. Refuser un contraste invalide et l’accès agent (C01, C09).
- [ ] **18 · document-mensuel** (1 j) — Quand le rapport est rendu, vérifier une page par bien, détail par lot, total, annexe, commentaire et absence de coordonnées de tiers (C07, C08).
- [ ] **19 · document-annuel** (½ j) — Quand l’état est téléchargé ou joint, afficher année, limites de couverture, rubriques documentées et éléments à compléter (C11).
- [ ] **20 · apercu-envoi** (1 j) — Quand le destinataire ou le contenu change, invalider l’aperçu. Sans clic, aucun courriel. Une version envoyée ne propose que la consultation et le rectificatif motivé (C07 à C09).
- [ ] **21 · saisie-versement** (½ j) — Quand l’administrateur saisit une référence, une date et un montant partiel, montrer le reliquat. Interdire à l’agent la commande et ne produire aucun ordre bancaire (C10).

## Intégration après livraison des dépendances de 00

00 expose les services autorisés, prépare les migrations, les contrats et le câblage. Les tâches suivantes ne modifient que les gestionnaires de 02 et leurs tests.

- [ ] **22 · acces-serveur** (1 j) — Quand un agent force un UUID hors portefeuille, refuser lecture, export et commande. Tester deux organisations, la fin de délégation et la réaffectation immédiate (C01).
- [ ] **23 · sauvegarde-mandat** (1 j) — Quand deux demandes concurrentes couvrent le même lot, une seule aboutit. Vérifier la pièce, la propriété projetée et les bornes d’avenant (C02, C03).
- [ ] **24 · import-atomique** (1 j) — Quand la dernière ligne échoue, annuler tout le lot d’import. Après reprise, obtenir une seule ouverture par clé et un journal sans CSV brut (C04).
- [ ] **25 · livraisons-01** (1 j) — Quand les sept faits autorisés sont livrés, vérifier leur projection par organisation, le désordre, les rejeux et l’attente des données absentes (C05, C12).
- [ ] **26 · journal-atomique** (1 j) — Quand la transaction échoue au milieu d’une ventilation, vérifier le retour intégral puis la reprise avec ticket sur banc isolé (C06, C13).
- [ ] **27 · preparation** (1 j) — Quand 00 appelle deux fois la préparation, retrouver un seul brouillon mensuel, la charte de l’agence et l’annexe annuelle à échéance. Aucun envoi (C07, C11).
- [ ] **28 · reservation-envoi** (1 j) — Quand deux clics concurrents portent sur le même aperçu, réserver une seule version privée et une seule intention pour le destinataire vérifié (C08).
- [ ] **29 · preuve-envoi** (1 j) — Quand le fournisseur fictif accepte avant une panne, récupérer la preuve et émettre rapport.envoye une seule fois. Un échec certain reste reprenable sans statut envoyé (C08, C13).
- [ ] **30 · rectificatif** (½ j) — Quand une correction suit l’envoi, vérifier les octets originaux, le lien entre versions et le nouvel envoi humain distinct (C09).
- [ ] **31 · debit-versement** (1 j) — Quand deux débits visent le même disponible, refuser le dépassement. Un rejeu identique rend le même débit et le même versement.enregistre (C10).
- [ ] **32 · rappel** (½ j) — Quand quinze jours parisiens se sont écoulés depuis l’envoi, rappeler une seule fois le reliquat positif. Aucun rappel si soldé (C10).
- [ ] **33 · recette-agence** (1 j) — Sur l’aperçu isolé, rejouer R5 avec deux organisations, contrôler le courriel simulé sans compte mandant, la reprise après panne et le refus interorganisation. Joindre les résultats C01 à C13.

## Fin de chaque tâche

Une branche `socle-02-<sujet>` selon AGENTS.md et [la recette](../../PREVISUALISATIONS.md), une case cochée avec ses preuves et une demande de fusion. Code dans `app/src/domaines/02-agences`, tests sous `app/tests/domaines/02-agences` et `app/e2e/domaines/02-agences`. Depuis app, exécuter lint, typecheck, tests, build et test:e2e sur banc local isolé. Décrire le changement visible, les étapes de vérification sur recette, les limites et les résultats. Pour une tâche interne, préciser l’absence de changement visible et le test reproductible. Attendre **VALIDÉ** de Claude Code avant la tâche suivante. Aucune fusion ni publication par la discussion 02.
