# Audit « concurrent hostile » — synthèse croisée Claude et Codex (1er décembre 2026)

Sources : `AUDIT-CONCURRENT-CLAUDE-2026-12-01.md` (site public, prix, mentions, marché) et le rapport de Codex,
`AUDIT-CONCURRENT-CODEX-2026-12-01.md`, PR #388 en brouillon, tête `ffa64381` (produit après inscription, banc neuf à
587 migrations, 390, 768 et 1 440 px). Les trois constats juridiques de Codex les plus graves ont été relus dans le code
par Claude (section 4).

## 1. Ce qui ferait le plus de tort, dans l'ordre

| Priorité | Argument du concurrent | Qui l'a trouvé | Dégâts / crédibilité | Correction | Effort |
|---|---|---|---|---|---|
| **P0** | « Vente aux particuliers sans médiateur de la consommation. » | Claude | 5 / 5 | Adhérer à un médiateur et publier ses coordonnées avant toute nouvelle souscription, ou suspendre la vente aux particuliers. **Juriste.** | Démarche du dirigeant, 1 à 2 semaines |
| **P0** | « Ce nom appartient déjà à une agence immobilière. » | Claude [à confirmer] | 5 / 4 | Recherche d'antériorité à l'INPI, avis du juriste, dépôt si libre. | Démarche du dirigeant |
| **P1** | « La révision d'un bail corse part de l'indice national. » | Codex, relu | 5 / 4 | La révision dans l'application lit toujours la série nationale ; prendre la série de la zone du bien (Corse, outre-mer), comme l'outil public le fait déjà. | 1 à 2 j |
| **P1** | « Un document dit “provisions versées” pour des provisions seulement appelées. » | Codex, relu | 5 / 4 | Aligner le décompte du catalogue sur le décompte guidé (« appelées », impayés à part). | 0,5 à 1 j |
| **P1** | « Le délai de restitution du dépôt part de l'état des lieux. » | Codex, relu | 4 / 5 | « À compter de la remise des clés », dans la fiche et la FAQ du locataire, avec le lien officiel. | 0,5 j |
| **P1** | « Hors zone tendue, trois mois de préavis, sans les exceptions. » | Codex, relu | 4 / 5 | Délai par défaut et accès aux motifs de réduction (santé, perte d'emploi, mutation…), dans la fiche et la FAQ. | 0,5 à 1 j |
| **P1** | « Le décompte oublie l'exception à la majoration de retard. » | Codex | 4 / 4 | Reprendre la mention de la notice (pas de majoration si le locataire n'a pas donné sa nouvelle adresse). | 0,5 j |
| **P2** | « Zéro avis, une personne seule, une adresse Gmail. » | Claude | 4 / 5 | Premiers avis et témoignages ; adresse sur le domaine ; rubrique « Et si Gerimmo s'arrêtait ? » (export, lecture seule, sans frais). | Dirigeant + 0,5 j |
| **P2** | « Vos données partent aux États-Unis. » (trompeur) | Claude | 3 / 2 | « Vos données sont stockées à Paris » en tête des mentions et de la Confidentialité. | 1 h |
| **P2** | « Signature électronique rationnée, qui peut être coupée. » | Claude | 3 / 5 | Reformuler en limite d'usage raisonnable chiffrée. | 0,5 j |
| **P2** | « Un loyer “à échoir” affiché sous “1 locataire à relancer”. » (agence) | Codex | 4 / 5 | Sommes du mois, puis un bloc « Retards à relancer » daté. | 0,5 à 1 j |
| **P2** | « Un total à payer affiché avant de dire que le paiement est fermé. » (agence) | Codex | 4 / 5 | Dire la fermeture avant le prix. | 0,5 j |
| **P3** | « Pas de banque : relevé à importer, loyer non encaissé en ligne. » | Claude et Codex | 4 / 4-5 | Expliquer le choix dans l'écran de pointage ; étudier une connexion bancaire seulement si la demande le justifie. | 0,5 j (texte) |
| **P3** | « Premier bail : deux assistants, six puis sept étapes. » | Codex | 3 / 5 | Annoncer d'emblée les pièces attendues ; revenir au bail après la fiche du locataire. | 2 à 3 j |
| **P3** | « Un ancien locataire invité à attendre l'activation de son bail. » | Codex | 3 / 5 | Écran propre au logement quitté, avec le bon contact. | 0,5 j |
| **P3** | « Pas d'application, peu d'automatismes. » | Claude | 3 / 4-5 | Site installable sur le téléphone ; rappel de révision IRL à date ; dire ce qui est déjà automatique. | 2 à 4 j |
| **P3** | Petits défauts de vitrine : « rapports de gestion » promis à la connexion, journal (image cassée, relais hors sujet, adresses techniques), pas de lien vers les réseaux, exemple de prélèvement daté, page 404, accueil très long sur téléphone, textes sous 16 px. | Claude | 1-2 / 5 | Lot de petites corrections. | 1 à 2 j |

## 2. Ce qu'un concurrent n'oserait pas attaquer

- Le prix de 8 à 20 biens (19,90 € plafonnés) et l'essai de 2 mois sans carte (Claude).
- La signature électronique comprise, essai compris (Claude).
- Le suivi locataire–bailleur–artisan : rendez-vous confirmé puis relu dans l'espace artisan (Codex) ; trois espaces
  reliés, qu'aucun concurrent lu ne met en avant (Claude).
- Les contrôles qui protègent : plafond du dépôt expliqué à la saisie, consentement du locataire avant tout envoi
  électronique, un seul courriel reçu, quittance juste (640 €) (Codex).
- Des conditions honnêtes, une base à Paris, un site rapide, sans lien cassé ni erreur d'accessibilité automatique (Claude).

## 3. Plan proposé

1. **Cette semaine, par le dirigeant** : médiateur (ou vente suspendue) ; recherche INPI et avis du juriste ; adresse
   de contact sur le domaine ; premiers avis.
2. **Lot « droit visible » (P1)**, 3 à 4 jours, en une PR puis une publication : IRL de la zone, provisions appelées,
   délai du dépôt, préavis, majoration. Chaque texte relu contre la source officielle et testé.
3. **Lot « confiance et clarté » (P2)**, 2 à 3 jours : données à Paris, signature, agence (retards, abonnement), petites
   corrections de la vitrine.
4. **Ensuite (P3)**, à arbitrer : premier bail plus fluide, ancien locataire, application installable, rappel IRL.

Préalable technique : la mise à jour de `ws` (faille signalée le 01/12) doit être fusionnée avant toute PR.

## 4. Relecture par Claude des constats juridiques de Codex

- **IRL** : `chercherIndiceRevision` (`src/app/actions/indice-revision.ts`) appelle `chargerSerieIrl()` sans zone ; la
  série nationale est donc proposée pour tout bail. L'outil public, lui, choisit la série selon le code postal
  (`src/lib/outils/irl-logement.ts`, `ZoneIrl`). Constat confirmé.
- **Provisions** : `src/lib/documents/modeles/catalogue-gestion.ts`, ligne 291, colonne « Provisions versées ».
  Libellé confirmé ; le calcul de la valeur n'a pas été relu.
- **Dépôt** : `src/app/locataire/[orgId]/faq/page.tsx`, ligne 61, « sous 1 mois après un état des lieux de sortie
  conforme ». Libellé confirmé.
- **Préavis** : `src/app/locataire/[orgId]/logement/page.tsx`, ligne 250, « 3 mois sinon » ; FAQ, ligne 70. Libellé
  confirmé.
- **Majoration** : non relu.
