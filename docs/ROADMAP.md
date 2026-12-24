# Feuille de route

| Phase | Discussions | Parcours à valider avant la suite |
|---|---|---|
|1|01 gestion locative, 07 incidents, 08 artisans, 09 rendez-vous|Encaissement et quittance uniques. Incident, choix humain de l’artisan, créneau confirmé et facture validée.|
|1 bis|07 incidents, 08 artisans, 09 rendez-vous|Réaliser les 20 tâches du [bilan](ECARTS_PHASE1.md) ou consigner les décisions en attente dans QUESTIONS.md.|
|1-audit|Propriétaire bailleur, locataire, artisan, super admin|Rejouer les parcours principaux sur la recette avec des données fictives, à 390 px puis sur ordinateur. Corriger les problèmes qui empêchent la publication.|
|2|05 fiscalité particulier, 06 SCI|Un encaissement génère une écriture, réconciliée par exercice et par structure.|
|3|03 mise en location, 04 garanties, 12 recherche|De la vacance à la candidature retenue par une personne, puis au bail.|
|4|02 agences|Même parcours sous mandat avec contrôle par rôle et portefeuille.|
|5|10 copropriété, 11 déménagement|Lecture du décompte sans syndic et suivi des contrats au départ.|

Une discussion par numéro. Avant chaque branchement, 00 complète le contrat, vérifie les données nécessaires et prépare les migrations. Sortie de phase après test de double envoi, panne et reprise, refus interorganisation, contrôle Claude Code et validation humaine de l’aperçu isolé.

## Étape 1-audit

Étape 1-audit : audit visuel complet. Elle se fait juste après la phase 1 bis, avant la publication de la n° 447 et avant toute autre phase.

Pour chaque écran, comparer le résultat au style validé et aux règles des lots C, D et E de décembre. Vérifier la lisibilité, les textes, les commandes, les espacements, les contrastes et les libellés, y compris pendant le chargement, en cas d’erreur et quand aucune donnée ne figure à l’écran.

Dans `docs/AUDIT_VISUEL.md`, commencer par cinq lignes de synthèse. Joindre une capture à chaque problème et le classer « À corriger avant publication », « À corriger ensuite » ou « Idée d’amélioration ». Reporter les corrections indispensables dans un `BACKLOG.md` dédié. Les traiter une par une, sans refonte, avec une branche, des tests et une demande vérifiée par Claude avant fusion dans `socle`.

Après ces corrections seulement, mettre à jour la n° 447, exécuter la suite intégrale et demander une nouvelle validation de Claude. Le propriétaire décide de la publication.
