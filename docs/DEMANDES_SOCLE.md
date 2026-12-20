# Demandes au socle

## 03 · Mise en location · 19 décembre 2026 · Phase 3

Demandes à 00 avant raccordement, détaillées dans la [spécification](domaines/03-mise-en-location/SPEC.md). Aucun changement du contrat v1 dans le domaine.

- [ ] **Cycles de vacance (01)**. Fournir par contrat versionné la corrélation organisation, lot, événement de vacance et bail, ainsi que la révision source. Permettre de reprendre une livraison reçue avant son cycle. Un bail tardif ne doit jamais clôturer une nouvelle offre.
- [ ] **Fiche et contrôles (01)**. Projeter les données publiques du lot, les médias autorisés, le DPE et les contrôles de loyer datés et sourcés. Livrer les corrections et échéances. Une révision dépassée ne remplace jamais la dernière fiche.
- [ ] **Visites (09)**. Prévoir disponibilités, réservation et déplacement atomiques, annulation et notifications dédupliquées. Deux demandes simultanées donnent une seule réservation.
- [ ] **Candidatures (12)**. Relier offre et candidature, transmettre les agrégats autorisés, corrections et retraits, garantir la fraîcheur au choix et un accès révocable aux pièces et partages DossierFacile. Une inscription seule ne donne aucun droit.
- [ ] **Persistance et accès**. Créer par migration les deux tables proposées avec unicités, RLS et contrôles serveur. Câbler routes et consommateurs transactionnels. Tester refus interorganisation, concurrence et reprise après panne.
- [ ] **Diffusion et conservation**. Fournir les intentions dédupliquées et adaptateurs fictifs, la journalisation et la purge. Porter dans QUESTIONS.md les bases juridiques et durées restant à confirmer par finalité avant activation.
