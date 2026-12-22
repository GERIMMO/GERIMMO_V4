# Preuves de la phase 1 · 21 décembre 2026

Ce relevé porte sur [la révision 166dc0b](https://github.com/GERIMMO/GERIMMO_V4/commit/166dc0b160b50e0179f79eff67f5bed5ef063af1) et les tâches déjà fusionnées dans `socle`. La [suite complète de cette révision](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50871871852/job/157020577093) a passé ses 36 étapes. Pour une révision ultérieure, vérifier les résultats du nouveau passage.

Chaque ligne relie un critère à son test principal et à l’exécution GitHub réussie de la demande d’origine. La conversation de chaque demande contient le verdict de Claude sur sa dernière révision. Sur la copie locale jetable de ce relevé, les 57 fichiers des sept domaines, du contrat et du registre totalisent 724 tests réussis, aucun ignoré. Une même suite peut vérifier plusieurs tâches. L’encaissement et la livraison sont deux tests différents du même fichier.

**52 tâches intégrées sur 53.** La tâche 01-28 reste en attente. Les tâches 01-45 et 01-46 relèvent de la phase 3. Le [bilan pour le propriétaire](../RAPPORT.md) distingue les essais automatisés, les exemples en mémoire et l’essai sur téléphone qui reste à faire. La mise à niveau de la base hébergée reste à vérifier séparément.

## Contrôles communs de 00

- **Événements et journal** — [Contrat SQL](../app/tests/socle-evenements.test.ts) vérifié sur la copie jetable. Champs en trop, UUID absents ou invalides, doubles émissions concurrentes, mauvais destinataire, échec sans écriture partielle et reprise par ticket. Le journal de l’échec doit rester limité à ses états. [Contrat des 20 événements](EVENEMENTS.md).
- **Isolation** — [Accès au schéma privé](../app/tests/socle-evenements.test.ts), [droits en base](../app/tests/socle.test.ts), refus entre organisations et contrôles de RLS dans les tests des tâches 01-05, 01-09, 01-23, 01-31, 01-34, 01-37, 01-39, 01-42, 01-43, 07, 08 et 09. Le [parcours de l’intervention](../app/tests/socle/recette-intervention.ts) vérifie aussi le refus d’une confirmation par un tiers.
- **Base de données** — [Manifeste](../app/tests/relais-migrations-manifeste.test.ts), [procédures et limites des retours](../app/supabase/retours-arriere/LISEZ-MOI.md) et [exercice de restauration](../app/tests/exercice-restauration.test.ts). Les tests du contrat éprouvent les retours du journal et des évolutions du contrat, puis leur réapplication. Le succès de la construction des 637 migrations sur copie jetable ne garantit pas un retour automatique de toute la base.
- **Parcours** — [Inventaire](../app/tests/inventaire-ecrans.test.ts), [essai guidé et refus hors recette](../app/e2e/socle-navigation.spec.ts), [audit des écrans](../app/e2e/audit-ecrans.spec.ts) et [étapes de la CI](CI.md). Aucune opération réelle sur un dossier.
- **Demandes antérieures** — Les tests [02, portefeuille](../app/tests/domaines/02-agences/portefeuille.test.ts), [03, vacance](../app/tests/domaines/03-mise-en-location/vacance.test.ts) et [04, sélection](../app/tests/domaines/04-garanties/selection.test.ts) font partie du contrôle de non-régression. [Relecture documentaire](DEMANDES_SOCLE.md) validée dans la [n° 522](https://github.com/GERIMMO/GERIMMO_V4/pull/522).

## Cas laissés en attente

Les sources et les réserves sont conservées dans [QUESTIONS.md](../QUESTIONS.md). Aucun de ces tests ne décide de la réponse juridique.

- **Q135** — Une reprise par une SCI familiale pour son associé en meublé est [bloquée dans le test du congé](../app/tests/domaines/01-location/conge-bailleur.test.ts#L101).
- **Q136** — La seule usure [ne justifie ni retenue ni attribution automatique d’un délai de deux mois](../app/tests/domaines/01-location/depot.test.ts#L58).
- **Q137** — Si deux restitutions sont tardives, le [test des majorations](../app/tests/domaines/01-location/retard.test.ts#L136) exige un cumul à examiner et un montant indéterminé.

## 01 · [Suivi des tâches](domaines/01-gestion-locative/BACKLOG.md)

| Tâche | Critère contrôlé | Fichier de test | Résultat et contrôles GitHub |
|---|---|---|---|
| 01-01 | Refuser un bail sans droit actif dans la bonne organisation | [acces.test.ts](../app/tests/domaines/01-location/acces.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50592381660) · [n° 454](https://github.com/GERIMMO/GERIMMO_V4/pull/454) |
| 01-02 | Calculer le terme au centime, y compris un mois incomplet | [terme.test.ts](../app/tests/domaines/01-location/terme.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50612485220) · [n° 461](https://github.com/GERIMMO/GERIMMO_V4/pull/461) |
| 01-03 | Conserver un seul appel pour un même mois | [echeancier.test.ts](../app/tests/domaines/01-location/echeancier.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50620382021) · [n° 462](https://github.com/GERIMMO/GERIMMO_V4/pull/462) |
| 01-04 | Affecter le versement sans doubler une imputation | [imputation.test.ts](../app/tests/domaines/01-location/imputation.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50627781998) · [n° 463](https://github.com/GERIMMO/GERIMMO_V4/pull/463) |
| 01-05 | Écrire le paiement et son événement dans la même transaction | [encaissement.test.ts](../app/tests/domaines/01-location/encaissement.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50634331411) · [n° 464](https://github.com/GERIMMO/GERIMMO_V4/pull/464) |
| 01-06 | Délivrer un reçu pour le montant partiel | [recu.test.ts](../app/tests/domaines/01-location/recu.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50640800437) · [n° 465](https://github.com/GERIMMO/GERIMMO_V4/pull/465) |
| 01-07 | Distinguer le loyer et les charges sur la quittance au solde | [quittance.test.ts](../app/tests/domaines/01-location/quittance.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50647524956) · [n° 466](https://github.com/GERIMMO/GERIMMO_V4/pull/466) |
| 01-08 | Reprendre des versements livrés dans le désordre sans perdre leur affectation | [encaissement.test.ts](../app/tests/domaines/01-location/encaissement.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50657994381) · [n° 467](https://github.com/GERIMMO/GERIMMO_V4/pull/467) |
| 01-09 | Retrouver une seule pièce après une panne | [archivage.test.ts](../app/tests/domaines/01-location/archivage.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50665221690) · [n° 468](https://github.com/GERIMMO/GERIMMO_V4/pull/468) |
| 01-10 | Conserver la saisie du bailleur après un échec | [loyers.test.ts](../app/tests/domaines/01-location/loyers.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50675325268) · [n° 469](https://github.com/GERIMMO/GERIMMO_V4/pull/469) |
| 01-11 | Limiter les pièces téléchargeables au locataire autorisé | [mes-loyers.test.ts](../app/tests/domaines/01-location/mes-loyers.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50681875927) · [n° 470](https://github.com/GERIMMO/GERIMMO_V4/pull/470) |
| 01-12 | Obtenir une seule quittance après deux paiements et une reprise | [recette-paiement.test.ts](../app/tests/domaines/01-location/recette-paiement.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50692702816) · [n° 472](https://github.com/GERIMMO/GERIMMO_V4/pull/472) |
| 01-13 | Partager l’adresse du bien en gardant les lots distincts | [parc.test.ts](../app/tests/domaines/01-location/parc.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50701192071) · [n° 473](https://github.com/GERIMMO/GERIMMO_V4/pull/473) |
| 01-14 | Vérifier le pouvoir du signataire du bail | [bailleur.test.ts](../app/tests/domaines/01-location/bailleur.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50730492033) · [n° 474](https://github.com/GERIMMO/GERIMMO_V4/pull/474) |
| 01-15 | Contrôler la durée et le plafond du dépôt selon le régime | [regime.test.ts](../app/tests/domaines/01-location/regime.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50731900322) · [n° 475](https://github.com/GERIMMO/GERIMMO_V4/pull/475) |
| 01-16 | Distinguer contrats communs et individuels en colocation | [colocation.test.ts](../app/tests/domaines/01-location/colocation.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50711238111) · [n° 477](https://github.com/GERIMMO/GERIMMO_V4/pull/477) |
| 01-17 | Bloquer la préparation si une pièce obligatoire manque | [pieces.test.ts](../app/tests/domaines/01-location/pieces.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50712740537) · [n° 478](https://github.com/GERIMMO/GERIMMO_V4/pull/478) |
| 01-18 | Préremplir le modèle de bail nu et signaler les obstacles | [modele-nu.test.ts](../app/tests/domaines/01-location/modele-nu.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50733402689) · [n° 481](https://github.com/GERIMMO/GERIMMO_V4/pull/481) |
| 01-19 | Vérifier l’inventaire du meublé | [modele-meuble.test.ts](../app/tests/domaines/01-location/modele-meuble.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50734968585) · [n° 482](https://github.com/GERIMMO/GERIMMO_V4/pull/482) |
| 01-20 | Isoler les signataires de chaque contrat de colocation | [modele-colocation.test.ts](../app/tests/domaines/01-location/modele-colocation.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50738156012) · [n° 483](https://github.com/GERIMMO/GERIMMO_V4/pull/483) |
| 01-21 | Rattacher la caution au garant et au locataire désigné | [caution.test.ts](../app/tests/domaines/01-location/caution.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50741487922) · [n° 485](https://github.com/GERIMMO/GERIMMO_V4/pull/485) |
| 01-22 | Conserver la version signée malgré les doubles réponses | [signature.test.ts](../app/tests/domaines/01-location/signature.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50743200644) · [n° 486](https://github.com/GERIMMO/GERIMMO_V4/pull/486) |
| 01-23 | Activer le bail et ses archives une seule fois | [activation.test.ts](../app/tests/domaines/01-location/activation.test.ts) et [recette-activation.test.ts](../app/tests/domaines/01-location/recette-activation.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50745605460) · [n° 488](https://github.com/GERIMMO/GERIMMO_V4/pull/488) |
| 01-24 | Suspendre la relance quand le solde est réglé | [relances.test.ts](../app/tests/domaines/01-location/relances.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50747370630) · [n° 489](https://github.com/GERIMMO/GERIMMO_V4/pull/489) |
| 01-25 | Retrouver la dette exacte après répartition en tranches | [plan.test.ts](../app/tests/domaines/01-location/plan.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50749152434) · [n° 490](https://github.com/GERIMMO/GERIMMO_V4/pull/490) |
| 01-26 | Détecter le retard du plan après prise en compte du paiement | [suivi-plan.test.ts](../app/tests/domaines/01-location/suivi-plan.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50750993979) · [n° 491](https://github.com/GERIMMO/GERIMMO_V4/pull/491) |
| 01-27 | Proposer 824 € pour 800 € et des indices 100 puis 103, maintenir 800 € sans clause | [irl.test.ts](../app/tests/domaines/01-location/irl.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50752855606) · [n° 492](https://github.com/GERIMMO/GERIMMO_V4/pull/492) |
| 01-28 | Après une demande le 16 avril, conserver avril et commencer le 1er mai sans prorata | [Q133 et Q134](../QUESTIONS.md) | [N° 493](https://github.com/GERIMMO/GERIMMO_V4/pull/493) en attente, hors de cette révision |
| 01-29 | Exclure les postes non récupérables de la facture | [facture.test.ts](../app/tests/domaines/01-location/facture.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50778382732) · [n° 494](https://github.com/GERIMMO/GERIMMO_V4/pull/494) |
| 01-30 | Répartir la charge sur la durée d’occupation | [prorata.test.ts](../app/tests/domaines/01-location/prorata.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50780599791) · [n° 495](https://github.com/GERIMMO/GERIMMO_V4/pull/495) |
| 01-31 | Limiter les justificatifs aux destinataires du décompte | [decompte.test.ts](../app/tests/domaines/01-location/decompte.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50782778753) · [n° 496](https://github.com/GERIMMO/GERIMMO_V4/pull/496) |
| 01-32 | Conserver le solde au départ sans créer une seconde dette | [solde-charges.test.ts](../app/tests/domaines/01-location/solde-charges.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50784906901) · [n° 497](https://github.com/GERIMMO/GERIMMO_V4/pull/497) |
| 01-33 | Retrouver le brouillon de visite après interruption | [visite-mobile.test.ts](../app/tests/domaines/01-location/visite-mobile.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50787078269) · [n° 498](https://github.com/GERIMMO/GERIMMO_V4/pull/498) |
| 01-34 | Remettre une copie du constat sans écraser l’original | [entree.test.ts](../app/tests/domaines/01-location/entree.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50793361814) · [n° 499](https://github.com/GERIMMO/GERIMMO_V4/pull/499) |
| 01-35 | Calculer le préavis à partir de la réception justifiée | [conge-locataire.test.ts](../app/tests/domaines/01-location/conge-locataire.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50804401879) · [n° 500](https://github.com/GERIMMO/GERIMMO_V4/pull/500) |
| 01-36 | Écarter le projet de congé si les conditions manquent | [conge-bailleur.test.ts](../app/tests/domaines/01-location/conge-bailleur.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50806964550) · [n° 501](https://github.com/GERIMMO/GERIMMO_V4/pull/501) |
| 01-37 | Attendre la dernière remise prouvée avant le fait de congé | [notification.test.ts](../app/tests/domaines/01-location/notification.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50810112207) · [n° 502](https://github.com/GERIMMO/GERIMMO_V4/pull/502) |
| 01-38 | Borner la fin de solidarité du colocataire sortant | [sortant.test.ts](../app/tests/domaines/01-location/sortant.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50812418513) · [n° 503](https://github.com/GERIMMO/GERIMMO_V4/pull/503) |
| 01-39 | Comparer l’entrée et la sortie, puis tracer la dernière signature | [sortie.test.ts](../app/tests/domaines/01-location/sortie.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50814699356) · [n° 504](https://github.com/GERIMMO/GERIMMO_V4/pull/504) |
| 01-40 | Ne retenir que les sommes justifiées après prise en compte de l’usure | [depot.test.ts](../app/tests/domaines/01-location/depot.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50817010771) · [n° 505](https://github.com/GERIMMO/GERIMMO_V4/pull/505) |
| 01-41 | Suivre chaque retard sans cumuler des majorations incertaines | [retard.test.ts](../app/tests/domaines/01-location/retard.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50819508336) · [n° 506](https://github.com/GERIMMO/GERIMMO_V4/pull/506) |
| 01-42 | Attendre les preuves de règlement complet avant la restitution | [restitution.test.ts](../app/tests/domaines/01-location/restitution.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50822025844) · [n° 507](https://github.com/GERIMMO/GERIMMO_V4/pull/507) |
| 01-43 | Signaler la vacance après la dernière occupation et la remise des clés | [vacance.test.ts](../app/tests/domaines/01-location/vacance.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50824522730) · [n° 508](https://github.com/GERIMMO/GERIMMO_V4/pull/508) |
| 01-44 | Reprendre la sortie et retrouver une seule restitution de 710 € | [recette-depart.test.ts](../app/tests/domaines/01-location/recette-depart.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50827013072) · [n° 509](https://github.com/GERIMMO/GERIMMO_V4/pull/509) |

## 07 · [Suivi des tâches](domaines/07-incidents/BACKLOG.md)

| Tâche | Critère contrôlé | Fichier de test | Résultat et contrôles GitHub |
|---|---|---|---|
| 07-01 | Éviter le double signalement et limiter les pièces aux personnes autorisées | [signalement.test.ts](../app/tests/domaines/07-incidents/signalement.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50838239365) · [n° 512](https://github.com/GERIMMO/GERIMMO_V4/pull/512) |
| 07-02 | Rejouer les étapes sans rouvrir une mission ni doubler la facture | [suivi.test.ts](../app/tests/domaines/07-incidents/suivi.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50840853429) · [n° 513](https://github.com/GERIMMO/GERIMMO_V4/pull/513) |

## 08 · [Suivi des tâches](domaines/08-artisans/BACKLOG.md)

| Tâche | Critère contrôlé | Fichier de test | Résultat et contrôles GitHub |
|---|---|---|---|
| 08-01 | Conserver le choix humain entre deux devis malgré les doubles confirmations | [choix.test.ts](../app/tests/domaines/08-artisans/choix.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50843765660) · [n° 514](https://github.com/GERIMMO/GERIMMO_V4/pull/514) |
| 08-02 | Réserver la réponse et la fin de mission à l’artisan retenu | [mission.test.ts](../app/tests/domaines/08-artisans/mission.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50846401341) · [n° 515](https://github.com/GERIMMO/GERIMMO_V4/pull/515) |
| 08-03 | Refuser une version et valider une seule fois la facture corrigée | [facture.test.ts](../app/tests/domaines/08-artisans/facture.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50849237894) · [n° 516](https://github.com/GERIMMO/GERIMMO_V4/pull/516) |

## 09 · [Suivi des tâches](domaines/09-rendez-vous/BACKLOG.md)

| Tâche | Critère contrôlé | Fichier de test | Résultat et contrôles GitHub |
|---|---|---|---|
| 09-01 | Empêcher deux réservations simultanées du même artisan | [reservation.test.ts](../app/tests/domaines/09-rendez-vous/reservation.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50851818859) · [n° 517](https://github.com/GERIMMO/GERIMMO_V4/pull/517) |
| 09-02 | Conserver le rendez-vous initial en cas de refus ou de conflit | [report.test.ts](../app/tests/domaines/09-rendez-vous/report.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50854407667) · [n° 518](https://github.com/GERIMMO/GERIMMO_V4/pull/518) |
| 09-03 | Revérifier les droits et la date avant toute simulation de rappel | [rappels.test.ts](../app/tests/domaines/09-rendez-vous/rappels.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50856964617) · [n° 519](https://github.com/GERIMMO/GERIMMO_V4/pull/519) |
| 09-04 | Reprendre après une panne et retrouver une seule facture validée | [recette.test.ts](../app/tests/domaines/09-rendez-vous/recette.test.ts) | [Réussi](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50863425737) · [n° 521](https://github.com/GERIMMO/GERIMMO_V4/pull/521) |

## R4 sur trois comptes

Essais du 22/12/2026, Chrome sur Windows. Écrans vérifiés sur l’application compilée et l’émulateur Supabase local. Téléphone simulé à 390 × 844, tablette à 768 × 1 024, ordinateur à 1 366 × 844. Le parcours et les actions sont réalisés à 390 pixels. Les deux autres dimensions couvrent l’affichage et les débordements horizontaux.

| Espace | Action | Résultat vérifié après rechargement |
| --- | --- | --- |
| Locataire, Mes demandes | Signaler avec photo, renseigner ses disponibilités | Suivi de la demande, horaire commun, puis mention de la validation sans montant ni PDF |
| Propriétaire, Incidents | Examiner la photo, imputer au bailleur, consulter un artisan, retenir le devis et valider la facture | Même créneau, même version de facture à 110 €, même contenu à la relecture |
| Artisan, Demandes de devis | Chiffrer, accepter, déposer une plage, commencer, joindre le compte rendu avec photo et déposer le PDF fictif | Même créneau de 10 h à 11 h, puis statut de la facture déposée et validée |

Le [test](../app/tests/domaines/09-rendez-vous/parcours-espaces.ts) est importé par [recette.test.ts](../app/tests/domaines/09-rendez-vous/recette.test.ts). Deux passages sont complémentaires.

1. En CI, les trois sessions de navigateur appellent les composants et services du socle sur PostgreSQL. L’identité de chaque page est fixée par le banc. Une panne volontaire chez 07 laisse une trace d’échec et 01 conserve sa référence. Après reprise avec ticket et deux distributions, 07 et 01 ne portent chacun qu’une seule référence à la facture. Les tests refusent aussi l’accès depuis une seconde organisation, la substitution de bail, une fausse image et la lecture directe du coffre.
2. En local, compiler avec l’adresse Supabase `http://127.0.0.1:54321` et le site sur la boucle locale. Utiliser uniquement la base jetable `gerimmo_ci_socle` préparée par le banc de CI. Donner à `SOCLE_TEST_DB` et `SUPALOCAL_DB` la même adresse locale de test, sans mot de passe ni paramètre. Activer `GERIMMO_PARCOURS_LOCAL=1` pour l’émulateur, le serveur local et le test. Démarrer l’émulateur avec `npm run e2e:emulateur` puis le site avec `npm run start -- -H 127.0.0.1 -p 3199` pour un site configuré sur `http://127.0.0.1:3199`. Depuis `app/`, lancer `npm test -- tests/domaines/09-rendez-vous/recette.test.ts -t "R4 • trois espaces"`. Ce passage crée trois comptes fictifs, les connecte par le formulaire et utilise les vraies pages et actions serveur, sans panne provoquée. Arrêter les deux serveurs et désactiver le réglage après l’essai.

Deux problèmes repérés au premier passage ont été corrigés. Le compte artisan de test devait respecter le même prérequis que celui du jeu de données de démonstration. Sur téléphone, le formulaire de signalement repoussait le suivi sous le premier écran. Il se replie maintenant dès qu’un dossier existe. La rubrique de report de l’artisan ne s’ouvre que si une décision est attendue.

Hors de cette preuve, le téléphone physique, les échanges d’argent, l’envoi de messages réels et l’hébergement du coffre pour de vrais comptes. La [prévisualisation guidée](RECETTE_PHASE_1.md) reste sans persistance.

### Reprise du signalement · 07-03

Dans le [même essai R4](#r4-sur-trois-comptes), le locataire choisit une photo, attend « Photo enregistrée », puis recharge la page. L’assistant retrouve la photo privée. Le passage sur le site compilé emprunte aussi « Signaler un problème » avant de confirmer, puis revient à « Mes demandes ». À 390, 768 et 1 366 pixels, les contrôles de largeur couvrent la demande et sa reprise. Le refus des autres comptes, le remplacement, la double confirmation et le rejeu après ouverture du dossier suivant sont vérifiés dans [les tests du bot](../app/tests/domaines/07-incidents/bot.ts), importés par [signalement.test.ts](../app/tests/domaines/07-incidents/signalement.test.ts).
