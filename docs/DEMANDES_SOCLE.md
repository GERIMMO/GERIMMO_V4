# Demandes au socle

## 03 · Mise en location · 19 décembre 2026 · Phase 3

Demandes à 00 avant raccordement, détaillées dans la [spécification](domaines/03-mise-en-location/SPEC.md). Aucun changement du contrat v1 dans le domaine.

- [ ] **Cycles de vacance (01)**. Fournir par contrat versionné la corrélation organisation, lot, événement de vacance et bail, ainsi que la révision source. Permettre de reprendre une livraison reçue avant son cycle. Un bail tardif ne doit jamais clôturer une nouvelle offre.
- [ ] **Fiche et contrôles (01)**. Projeter les données publiques du lot, les médias autorisés, le DPE et les contrôles de loyer datés et sourcés. Livrer les corrections et échéances. Une révision dépassée ne remplace jamais la dernière fiche.
- [ ] **Visites (09)**. Prévoir disponibilités, réservation et déplacement atomiques, annulation et notifications dédupliquées. Deux demandes simultanées donnent une seule réservation.
- [ ] **Candidatures (12)**. Relier offre et candidature, transmettre les agrégats autorisés, corrections et retraits, garantir la fraîcheur au choix et un accès révocable aux pièces et partages DossierFacile. Une inscription seule ne donne aucun droit.
- [ ] **Persistance et accès**. Créer par migration les deux tables proposées avec unicités, RLS et contrôles serveur. Câbler routes et consommateurs transactionnels. Tester refus interorganisation, concurrence et reprise après panne.
- [ ] **Diffusion et conservation**. Fournir les intentions dédupliquées et adaptateurs fictifs, la journalisation et la purge. Porter dans QUESTIONS.md les bases juridiques et durées restant à confirmer par finalité avant activation.

## 04 · Garanties — 19 décembre 2026 — en attente de 00

Pour raccorder la [préparation de garantie](domaines/04-garanties/SPEC.md) en phase 3, prévoir un lien explicite et vérifié entre organisation, candidature, lot et bail. Les faits v1 candidature.retenue et bail.signe ne partagent que le lot dans une organisation. Prévoir un contrat versionné et le rejeu des faits reçus avant le lien. Vérifier deux baux successifs sur le même lot et refuser tout rapprochement entre organisations.

Pour les raccordements suivants, prévoir avec les producteurs concernés :

- profil minimal et barèmes datés, accès encadré aux calculs existants, contrôles de l’acte, bornes de solidarité et corrections sans motif sensible ;
- contrats versionnés pour loyer.impaye, actualisation du solde et garantie.activee, avec déduplication et reprise ;
- migration de garanties_location avec unicité et RLS, droits documentaires par rôle, routes, abonnements et déclenchement aux dates futures sur banc isolé.

Aucun changement de v1 ni branchement dans la tâche 01.
