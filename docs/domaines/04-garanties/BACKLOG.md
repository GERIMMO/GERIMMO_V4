# 04 · Ordre de réalisation

[Critères C1 à C12](SPEC.md#recette-sur-données-fictives) • Phase 3 • 19 décembre 2026

Attendre **VALIDÉ** de Claude Code sur cette proposition avant le premier développement, puis sur chaque demande avant la suivante. Une ligne correspond à une branche **socle-04-** suivie du suffixe indiqué, conformément à AGENTS.md et à la recette Vercel. Une journée maximum, tests compris. Cocher uniquement la ligne livrée dans sa demande de fusion.

## Point d’arrêt du 19 décembre 2026

**1 tâche livrée sur 22.** La tâche 01 (C1) est terminée sur `socle-04-selection`. La [demande de fusion nº 453](https://github.com/GERIMMO/GERIMMO_V4/pull/453) reste ouverte vers `socle`, en attente du verdict de Claude Code. Les tâches 02 à 22 restent à faire. La tâche 02 (Visale) n’a pas commencé.

- La logique locale produit une seule préparation par candidature retenue. Elle attend un lien vérifié pour associer un bail et refuse les références contradictoires ou étrangères à l’organisation.
- Aucun écran, abonnement ou stockage raccordé. Le lien candidature–bail manque au contrat v1. La [demande à 00](../../DEMANDES_SOCLE.md) est enregistrée.
- Sur la révision de code `8745278`, les 6 tests de sélection, le lint, le contrôle TypeScript et la compilation passent.
- Suite générale locale sous Windows avec services absents — 13 417 tests réussis, 37 échecs hors domaine dans 18 fichiers et 5 012 tests ignorés. Les parcours Playwright restent non vérifiés. La génération de la matrice des écrans a échoué car PostgreSQL local a refusé la connexion sur le port 55432.

## Logique locale

- [x] 01 · selection (½ j) — C1. Rejouer une candidature et inverser l’ordre des faits. Vérifier l’unicité et le refus d’une association par lot seul.
- [ ] 02 · visale (1 j) — C2. Tester 29, 30 et 31 ans, les deux côtés du plafond, les données manquantes et une règle périmée sur un barème fictif daté.
- [ ] 03 · comparaison (½ j) — C3. Vérifier la prime brute, l’absence de valeur par défaut et les points à contrôler pour un étudiant et un salarié en CDD.
- [ ] 04 · preuves (1 j) — C4 et C6. Distinguer visa, contrat et acte. Tester dates, mentions attestées, rattachement, personne morale et exceptions étudiant ou apprenti.
- [ ] 05 · cumul (½ j) — C5. Tester chaque paire interdite dans les deux sens, borne ouverte et périodes adjacentes.
- [ ] 06 · solidarite (1 j) — C7 et C8. Rejouer les dates de 01, la résiliation, le terme plus court et la fin spéciale. Préserver les dettes antérieures.
- [ ] 07 · activation (½ j) — C9. Simuler l’horloge de Paris avant et à la prise d’effet. Une seule intention locale à la première transition, aucune à la répétition.
- [ ] 08 · solde (1 j) — C10. Tester les révisions, deux échéances, le paiement partiel puis total et la couverture historique.
- [ ] 09 · pieces (1 j) — C11. Vérifier deux listes contractuelles distinctes, un mandat facultatif, la preuve provisoire Visale, le délai inconnu et l’urgence malgré une pièce absente.
- [ ] 10 · recapitulatif (½ j) — C10 et C11. Produire sur données fictives une chronologie et un inventaire exacts, sans justificatif étranger au dossier.

## Écrans du domaine sur données fictives

- [ ] 11 · proprietaire (1 j) — C2 à C5. Tester comparaison, liens neutres, états de couverture et motif de refus. Aucun bouton de vente ni profil dans les URL.
- [ ] 12 · locataire (½ j) — C4 et C12. Tester le chemin du visa jusqu’à la couverture, sans accès au contrat privé ni au sinistre.
- [ ] 13 · garant (½ j) — C6 à C8 et C12. Afficher uniquement l’acte autorisé et distinguer date prévue et constatée sans révéler le motif sensible.
- [ ] 14 · sinistre (1 j) — C10 et C11. Tester solde, manque précis, alerte de délai, accès externe simulé et disponibilité conditionnelle du téléchargement.

## Après mise à disposition des services par 00

Dès le premier besoin après validation, inscrire les dépendances décrites dans SPEC.md dans docs/DEMANDES_SOCLE.md via 00. Poursuivre les tâches indépendantes. Les migrations, contrats, abonnements, routes et changements historiques appartiennent à 00. Les questions juridiques incertaines passent par QUESTIONS.md via 00.

- [ ] 15 · projections (1 j) — C1 et C12. Tester les contrats publiés sur banc isolé, le rapprochement tardif et le refus de références d’une autre organisation.
- [ ] 16 · calculs (½ j) — C2 et C3. Vérifier les résultats des services historiques exposés par 00 face aux sources à jour. Désactiver tout résultat non vérifié.
- [ ] 17 · engagements (1 j) — C4, C6 à C8. Tester les références de preuves et les corrections de dates versionnées avec les services autorisés.
- [ ] 18 · transaction (1 j) — C5 et C9. Provoquer deux activations concurrentes, une panne et une reprise. Contrôler en base isolée l’absence de doublon et la trace de reprise.
- [ ] 19 · impayes (1 j) — C10. Rejouer le signalement avant la couverture puis les rectifications. Contrôler le rapprochement unique et la clôture.
- [ ] 20 · archive (1 j) — C11 et C12. Ouvrir l’archive de test, vérifier son contenu et refuser un export après révocation ou changement d’organisation.
- [ ] 21 · droits (1 j) — C12. Tester côté serveur et sous RLS lecture, écriture et téléchargement pour deux organisations, un compte multi-organisation et deux garants du même bail.
- [ ] 22 · parcours (1 j) — C1 à C12. Rejouer dans le navigateur les trois parcours reliés par 00, de la sélection au dossier puis à la régularisation. Vérifier l’absence de requête externe réelle.

Pour chaque livraison, limiter le code à app/src/domaines/04-garanties et les tests à app/tests/domaines/04-garanties et app/e2e/domaines/04-garanties. Exécuter lint, typecheck, tests, build et tests de bout en bout selon AGENTS.md sur banc isolé. Décrire en français le changement, les essais, les limites et le chemin de vérification sur recette protégée. Indiquer explicitement quand aucun écran n’est encore raccordé. Aucune fusion ou publication par le domaine.
