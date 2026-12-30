# Demandes au socle

## Arbitrage du 20 décembre 2026

La discussion unique assure le rôle de 00 pour les services partagés. La [feuille de route](ROADMAP.md) place les parcours de paiement et d’intervention en phase 1, puis la mise en location et les garanties en phase 3. Les demandes de 03 et 04 restent ouvertes jusqu’à leur recette. Les règles isolées des nº 452 et 453 ne valent pas raccordement.

Chaque demande se traite dans sa propre branche à partir de `socle`. Avant tout raccordement, 00 vérifie les droits sur les objets dans l’organisation et les limites des tables historiques, complète le [contrat](EVENEMENTS.md) si nécessaire et prépare la migration avec son retour. Prouver sur données fictives le refus entre organisations, l’absence de doublon et la reprise après panne. Cocher avec la preuve de la livraison validée.

## Phase 1 · Gestion locative

Les références reprennent les tâches confiées à 00 dans le [suivi de 01](domaines/01-gestion-locative/BACKLOG.md) et les scénarios de sa [spécification](domaines/01-gestion-locative/SPEC.md). Commencer par les droits et la transaction de paiement. Chaque ligne indique le résultat à vérifier.

- [x] `05-encaissement` — Reconstruire côté serveur le compte, l’adhésion active et le lien au bail pour le contrôle de 01. Enregistrer ensemble le paiement et `loyer.recu`. Deux requêtes concurrentes de même clé dans une organisation donnent un seul encaissement. Refuser un montant différent ou un bail étranger. [Preuve SQL sur données fictives](../app/tests/domaines/01-location/encaissement.test.ts).
- [x] `08-livraison` — Raccorder le traitement de `loyer.recu` aux imputations par appel. Rejouer les versements dans le désordre, y compris un versement couvrant deux termes. Chaque centime est affecté une fois. [Preuve SQL sur données fictives](../app/tests/domaines/01-location/encaissement.test.ts).
- [x] `09-archivage` — Archiver les reçus et la quittance finale. À solde nul, émettre `quittance.emise` une seule fois. Respecter le canal choisi et retrouver le même document après une panne du fournisseur fictif. [Preuve SQL du parcours de remise](../app/tests/domaines/01-location/archivage.test.ts).
- [x] `12-recette-paiement` — Vérifier R1 à R4 du navigateur au journal SQL. Deux versements de 300 € et 600 € laissent le reçu initial et une quittance de 900 €. Le garant et un autre bailleur ne peuvent ni lire ces loyers ni modifier le solde. [Preuve du navigateur au journal PostgreSQL](../app/tests/domaines/01-location/recette-paiement.test.ts).
- [x] `17-pieces` — Exposer les justificatifs autorisés et les références datées. Expliquer tout blocage avant signature, notamment une pièce requise manquante. [Contrôle du brouillon et des justificatifs sur PostgreSQL jetable](../app/tests/domaines/01-location/pieces.test.ts).
- [x] `22-signature` — Figer le document, les pouvoirs et les preuves par version. Invalider les invitations périmées. Une preuve incomplète empêche la signature définitive. [Preuves SQL de version, de refus et de reprise](../app/tests/domaines/01-location/signature.test.ts).
- [x] `23-activation` — Rejouer la dernière preuve. Un seul `bail.signe`, un exemplaire par partie, un seul appel pour la période et aucune fausse vacance au renouvellement. [Activation et reprise](../app/tests/domaines/01-location/activation.test.ts) et [parcours des signataires](../app/tests/domaines/01-location/recette-activation.test.ts).
- [x] `26-suivi-plan` — Suivre les paliers, la dette couverte et les tranches du plan signé. Rejouer les paiements sans double déduction. [Rejeu, simulation R6 et parcours sur téléphone](../app/tests/domaines/01-location/suivi-plan.test.ts).
- [x] `28-validation-irl` — Conserver clause, indices, demande et décision. Vérifier R7 et R7 bis, y compris le loyer inchangé sans clause de révision. Décision du propriétaire en [Q133](../QUESTIONS.md). La [n° 493](https://github.com/GERIMMO/GERIMMO_V4/pull/493) est intégrée. [Vérification de Claude](https://github.com/GERIMMO/GERIMMO_V4/pull/493#issuecomment-7997544404) sur la révision de la suite intégrale, [Q134](../QUESTIONS.md) résolue.
- [x] `31-decompte` — Projeter localement `facture.validee` par organisation et facture. Une référence seule ne justifie aucune charge. Vérifier les postes, preuves, délais et accès au décompte avant tout appel. [Projection, accès, délais et reprise du décompte sur le banc.](../app/tests/domaines/01-location/decompte.test.ts)
- [x] `34-entree` — Versionner les observations, photos privées, compteurs, clés et copies signées. Préserver le constat initial lors d’un complément. [Constat, copies, droits et compléments sur le banc.](../app/tests/domaines/01-location/entree.test.ts)
- [x] `37-notification` — Distinguer présentation et réception effective du congé. Conserver les preuves, le sortant et le remplacement. Une seule émission de `conge.enregistre`. [Destinataires, dernières preuves et reprise du congé.](../app/tests/domaines/01-location/notification.test.ts)
- [x] `39-sortie` — Comparer les constats et rejouer la dernière signature. Un seul `edl_sortie.signe`, aucun à l’entrée. [Comparaison, exemplaires privés et preuve finale rejouée.](../app/tests/domaines/01-location/sortie.test.ts)
- [x] `42-restitution` — Conserver le décompte et la preuve du règlement. La seule signature de sortie ne déclenche aucun paiement ni `depot.restitue`. [Décompte, justificatifs et enregistrement du règlement R10.](../app/tests/domaines/01-location/restitution.test.ts)
- [x] `43-vacance` — Identifier chaque cycle d’occupation. Rejouer clés et départ dans les deux ordres. Un seul `lot.vacant` par cycle, même si le dépôt reste en attente. Conserver la référence pour 03. [R9, clés, départ et cycles successifs.](../app/tests/domaines/01-location/vacance.test.ts)
- [x] `44-recette-depart` — Vérifier R9 et R10 sur mobile avec deux organisations, panne et reprise. Contrôler le journal et l’accès aux pièces. [R9 et R10, parcours mobile et reprise avec ticket.](../app/tests/domaines/01-location/recette-depart.test.ts)

## Phase 1 · Incident et intervention

- [x] **07 et 08** — Après `incident.signale`, vérifier le choix explicite de l’artisan par une personne avant toute attribution. Prévoir le fait de choix et le lien à l’intervention dans le contrat avant raccordement. Une répétition ne doit pas créer un second chantier. [Choix en concurrence, rejet des doublons et livraison à 07.](../app/tests/domaines/08-artisans/choix.test.ts)
- [x] **09** — Garantir la réservation d’un créneau par une seule intervention, même en concurrence. Un rejeu de la confirmation conserve la réservation et émet `intervention.planifiee` une seule fois. Vérifier déplacement, annulation et rappels sur banc isolé. La réservation de visites de 03 attend la phase 3. [Réservation](../app/tests/domaines/09-rendez-vous/reservation.test.ts), [report et annulation](../app/tests/domaines/09-rendez-vous/report.test.ts) et [rappels](../app/tests/domaines/09-rendez-vous/rappels.test.ts).
- [x] **08, 07 et 01** — Rattacher la facture à l’intervention vérifiée. Après validation, rejouer `facture.validee` sans doubler le suivi de 07 ni la dépense de 01. Aucun virement. Tester la chaîne complète après panne. [Parcours mobile du signalement à la validation, panne et reprise avec ticket](../app/tests/socle/recette-intervention.ts).

## Phase 3 · Ordre de raccordement de 03 et 04

| Demande en attente | Responsable et dépendance | Preuve attendue sur banc isolé |
|---|---|---|
| Cycle et fiche de 03 | 00 et 01 après `43-vacance`. Distinguer le cycle, sa révision et le bail qui le clôt. Prévoir un contrat versionné pour les données publiables et les contrôles datés. | Scénarios A à C et L de 03. Ancienne révision ignorée, ancienne signature sans effet sur la nouvelle offre. |
| Visites et diffusion de 03 | 00 reprend avec 09 la réservation éprouvée en phase 1 et ajoute la portée de la visite. Séparer chaque canal et chaque destinataire. | D, E et J de 03. Une confirmation concurrente au maximum et aucun second envoi après reprise. |
| Candidatures et accès de 03 | 00 prépare les tables proposées pour 03, les droits et les projections versionnées de 12. Vérifier la révocation et la fraîcheur des données au choix humain. Voir [Q127](../QUESTIONS.md) avant activation. | F à I et K de 03. Une seule sélection, retrait pris en compte et pièces inaccessibles hors périmètre. |
| Candidature, bail et garantie | 00 coordonne 03, 01 et 04. Prévoir une référence vérifiée liant organisation, candidature, lot et bail. Rejouer les faits antérieurs au lien. Pour `46-projections`, contrôler l’unicité par objet source et organisation. | C1 et C12 de 04 et R11 de 01. Deux baux successifs sur le même lot ne se confondent pas. Refuser aussi deux candidatures contradictoires pour un même bail, cas signalé sur la nº 453. |
| Profil, preuves et couverture de 04 | 00 prépare les droits de la table proposée, les accès aux calculs et les preuves par engagement. Définir sources, révisions et destinataires avant toute extension du contrat. | C2 à C9 et C12 de 04. Contrôler les bornes, refus, doubles activations et reprises avec des données fictives. |
| Impayé et dossier de 04 | 00 coordonne avec 01 la projection des échéances et corrections. Prévoir un identifiant stable par épisode et des accès révocables aux justificatifs. | C10 à C12 de 04. Épisode et solde uniques après rejeu, export refusé après révocation. |

Les demandes d’origine sont conservées ci-dessous. Les extensions envisagées restent à concevoir. Le [contrat v1](EVENEMENTS.md) reste inchangé.

## 03 · Mise en location · 19 décembre 2026 · Phase 3

Demandes à 00 avant raccordement, détaillées dans la [spécification](domaines/03-mise-en-location/SPEC.md). Aucun changement du contrat v1 dans le domaine.

- [x] **Cycles de vacance (01)**. Fournir par contrat versionné la corrélation organisation, lot, événement de vacance et bail, ainsi que la révision source. Permettre de reprendre une livraison reçue avant son cycle. Un bail tardif ne doit jamais clôturer une nouvelle offre. [Livraison des cycles](../app/src/socle/livraison-offres.ts).
- [ ] **Fiche et contrôles (01)**. Projeter les données publiques du lot, les médias autorisés, le DPE et les contrôles de loyer datés et sourcés. Livrer les corrections et échéances. Une révision dépassée ne remplace jamais la dernière fiche. [Copie v1 de 00](../app/src/socle/fiche-location.ts) disponible pour le raccordement. Les sources qualifiées des essais sont fictives.
- [x] **Visites (09)**. Prévoir disponibilités, réservation et déplacement atomiques, annulation et notifications dédupliquées. Deux demandes simultanées donnent une seule réservation. [Service isolé](../app/src/socle/visites.ts) et [essais SQL](../app/tests/socle/acces-visites.ts). Les avis restent dans le fil privé, sans envoi réel.
- [ ] **Candidatures (12)**. Relier offre et candidature, transmettre les agrégats autorisés, corrections et retraits, garantir la fraîcheur au choix et un accès révocable aux pièces et partages DossierFacile. Une inscription seule ne donne aucun droit. [Transmission et lecture sur banc isolé](../app/tests/socle/projections-candidatures.ts) disponibles pour 03-16. Le [choix sous verrou](../app/src/socle/selection-location.ts) est disponible pour 03-17 sur ce même banc. Le raccordement des pièces de 12 reste à vérifier séparément.
- [ ] **Persistance et accès**. Créer par migration les deux tables proposées avec unicités, RLS et contrôles serveur. Câbler routes et consommateurs transactionnels. Tester refus interorganisation, concurrence et reprise après panne.
- [ ] **Diffusion et conservation**. Fournir les intentions dédupliquées et adaptateurs fictifs, la journalisation et la purge. Porter dans QUESTIONS.md les bases juridiques et durées restant à confirmer par finalité avant activation. [Diffusion et reprise simulées](../app/src/socle/diffusion-location.ts) disponibles pour 03-18. [Effacement des agrégats](../app/src/socle/conservation-candidatures.ts) disponible sur le banc de 03-19. Les décisions de conservation restent en attente de Q127.

## 04 · Garanties — 19 décembre 2026 — en attente de 00

Pour raccorder la [préparation de garantie](domaines/04-garanties/SPEC.md) en phase 3, prévoir un lien explicite et vérifié entre organisation, candidature, lot et bail. Les faits v1 candidature.retenue et bail.signe ne partagent que le lot dans une organisation. Prévoir un contrat versionné et le rejeu des faits reçus avant le lien. Vérifier deux baux successifs sur le même lot et refuser tout rapprochement entre organisations.

Pour les raccordements suivants, prévoir avec les producteurs concernés :

- profil minimal et barèmes datés, accès encadré aux calculs existants, contrôles de l’acte, bornes de solidarité et corrections sans motif sensible ;
- contrats versionnés pour loyer.impaye, actualisation du solde et garantie.activee, avec déduplication et reprise ;
- migration de garanties_location avec unicité et RLS, droits documentaires par rôle, routes, abonnements et déclenchement aux dates futures sur banc isolé.

Aucun changement de v1 ni branchement dans la tâche 01.

## Relecture des phases suivantes · 21 décembre 2026

Les six documents existants hors phase 1 couvrent 37 scénarios et 75 tâches. Cette relecture vérifie le découpage et les limites du [contrat v1](EVENEMENTS.md). Elle n’ouvre aucun nouveau développement.

| Phase et domaine | Documents | Points à traiter par 00 avant raccordement |
|---|---|---|
| 3 · Mise en location | [Scénarios A à L](domaines/03-mise-en-location/SPEC.md) · [20 tâches](domaines/03-mise-en-location/BACKLOG.md) | Les cinq faits cités reprennent les producteurs, destinataires et identifiants de v1. Attendre la corrélation des cycles, les droits sur les dossiers et les échanges avec 09 et 12 détaillés ci-dessus. |
| 3 · Garanties | [Scénarios C1 à C12](domaines/04-garanties/SPEC.md) · [22 tâches](domaines/04-garanties/BACKLOG.md) | `candidature.retenue` et `bail.signe` ciblent 04. Relier la candidature au bon bail exige une preuve supplémentaire. `loyer.impaye` et `garantie.activee` restent des propositions. |
| 4 · Agences | [Scénarios C01 à C13](domaines/02-gestion-pro/SPEC.md) · [33 tâches](domaines/02-gestion-pro/BACKLOG.md) | Quatre faits ciblent 02 en v1. Pour `conge.enregistre`, `edl_sortie.signe` et `lot.vacant`, il faut encore ajouter 02 au contrat. Prévoir les dates et ventilations manquantes avant traitement. `rapport.envoye` et `versement.enregistre` restent des propositions. |

Les premières tâches déjà cochées dans ces trois listes correspondent aux demandes antérieures [n° 452](https://github.com/GERIMMO/GERIMMO_V4/pull/452), [n° 453](https://github.com/GERIMMO/GERIMMO_V4/pull/453) et [n° 455](https://github.com/GERIMMO/GERIMMO_V4/pull/455). La validation documentaire ne vaut ni branchement des services ni activation des abonnements.
