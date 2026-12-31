import path from "node:path";
import { configDefaults, defineConfig } from "vitest/config";

/**
 * Fichiers qui ont besoin de la base de test POUR EUX SEULS : ils tournent après tous les autres, un fichier à la fois.
 *
 * Les tests adossés à la base partagent une seule base locale, et vitest lance plusieurs fichiers en même temps. Trois
 * situations ne supportent pas ce voisinage (constat de relecture du 14/10/2026, boucle de 40 passes : 3 échecs de
 * reprise-comptable.test.ts, 1 blocage mutuel de correctifs-audit.test.ts) :
 *  - une fixture VALIDÉE (deux sessions ne se voient qu'après un commit) reste visible de toutes les sessions pendant
 *    l'essai, et fait échouer les tests qui comptent « toute la table » (reprise-comptable.test.ts compte les dépôts) ;
 *  - un DDL tenu pendant tout le fichier (rejeu de migration, `create trigger` d'essai) pose un verrou de table qui se
 *    croise avec les écritures des autres fichiers : blocage mutuel (`deadlock detected`), la base tue l'un des deux ;
 *  - un `alter table … disable trigger` tenu pendant le test (suspension d'un déclencheur pour fabriquer un état
 *    d'avant la capture, constat de relecture du 15/10/2026) : le DDL pose un verrou de table jusqu'à la fin de la
 *    transaction du test, et deux fichiers qui suspendent chacun un déclencheur de `ecritures` ou d'`encaissements`
 *    se croisent avec les écritures de l'autre (`deadlock detected`, 16 échecs sur 30 passes avec ces deux seuls fichiers) ;
 *  - les deux à la fois.
 *
 * La CI (`npm test -- --maxWorkers=1`) lance déjà tout en série : ce classement ne change rien pour elle. Il protège
 * `npm test` en local. Le test `tests/execution-en-serie.test.ts` garde cette liste cohérente avec les fichiers.
 */
export const FICHIERS_EN_SERIE = [
  "tests/validation-artisans-transition-base.test.ts",
  "tests/zone-tendue-bail-base.test.ts",
  "tests/caf-mois-base.test.ts",
  "tests/perimetre-pilote-base.test.ts",
  "tests/finalisation-courriels-base.test.ts",
  "tests/reprise-courriels-base.test.ts",
  "tests/fiabilite-priorites-base.test.ts",
  "tests/ar24-consentements-portefeuille-base.test.ts",
  "tests/consommations-portefeuille-agent-base.test.ts",
  "tests/restauration-archive.test.ts",
  "tests/factures-fourniture-journal-base.test.ts",
  "tests/patrimoine-finance-retours-base.test.ts",
  "tests/recommandes-ar24-base.test.ts",
  "tests/conversation-privee-base.test.ts",
  "tests/consommations-base.test.ts",
  "tests/consentements-relances-base.test.ts",
  "tests/profil-fiscal-base.test.ts",
  // Registre des immobilisations LMNP (29/11) : une transaction par fichier, annulée à la fin.
  "tests/lmnp-registre-base.test.ts",
  // Convention des jours du LMNP (30/11) : retour et rejeu de 20261130120000 (droits d'une fonction).
  "tests/lmnp-convention-jours-base.test.ts",
  // Loyers du mois et baux clôturés (30/11) : retour et rejeu de 20261130130000 (fonction réécrite, droits refermés).
  "tests/quittancement-mois-baux-termines-base.test.ts",
  // Loyers du mois, un calcul par bail quel que soit le plan (09/12) : retour et rejeu de 20261209100000 (fonction
  // réécrite, droits refermés) et réglages du planificateur changés dans la transaction du fichier.
  "tests/quittancement-mois-calcul-unique-base.test.ts",
  // Garde-fous de l'audit des gestes (30/11) : retour et rejeu de 20261130140000 dans la transaction du fichier (clé
  // étrangère posée sur `bien_infos_pratiques` vers `biens` : verrou sur les deux tables ; quatre fonctions réécrites).
  "tests/garde-fous-audit-gestes-base.test.ts",
  // Relevés et clés d'un état des lieux rangés sous son espace (03/12) : retour et rejeu de 20261203100000 dans la
  // transaction du fichier (clés étrangères posées et retirées sur `edl_compteurs` et `edl_cles` vers `etats_des_lieux`).
  "tests/edl-compteurs-cles-meme-espace-base.test.ts",
  // Audit des gestes de la console (30/11) : son essai `actualiserDossiers` prend le verrou global de l'orchestration,
  // qui peut croiser tests/jour-de-paris-loyers.test.ts lancé en parallèle.
  "tests/audit-gestes-console-relais.test.ts",
  // Services payants à l'acte (Thira, phase 2, 06/12) : retour et rejeu de 20261206200000 dans la transaction du fichier.
  "tests/services-payants-base.test.ts",
  // Garde-fous des e-mails et des fichiers (Thira, phase 3, 07/12) : retour et rejeu de 20261207100000 dans la
  // transaction du fichier.
  "tests/garde-fous-courriels-fichiers-base.test.ts",
  // Bloc « Activité » de la console (Thira, phase 4, 07/12) : retour et rejeu de 20261207200000 dans la transaction du
  // fichier.
  "tests/activite-console-base.test.ts",
  // Période de lancement gratuite (Thira, phase 5, 07/12) : retour et rejeu de 20261207300000 dans la transaction du
  // fichier.
  "tests/lancement-gratuit-base.test.ts",
  // Journal sous le nom Thira, sans prix ni essai (07/12) : migration et retour de 20261207400000 rejoués dans la
  // transaction du fichier.
  "tests/journal-thira-base.test.ts",
  "tests/identite-prestataire-ademe-base.test.ts",
  // Numéro du DPE (29/11) : retour et rejeu de 20261129140000 (retrait puis pose d'une colonne de `diagnostics`).
  "tests/diagnostic-numero-dpe-base.test.ts",
  // A01/A02 (23/10) : rejeu et retour de 20261023162446, pose complète des gardes, fixture validée (deux sessions).
  "tests/intention-souscription-base.test.ts",
  // Réseau d'artisans choisi par l'artisan (23/10) : rejeu de 20261023180000 et de son retour (index sur artisan_zones,
  // huit fonctions du réseau et artisan_definir_metiers_zones réécrites) dans la transaction du fichier.
  "tests/reseau-zone-artisan-rejeu.test.ts",
  // Relectures du 23/10 : verrous entre sollicitation du réseau et changement de zone, accès d'une agence revérifié sous
  // le verrou de la fiche ; fixture validée (deux sessions), nettoyée à la fin.
  "tests/reseau-zone-artisan-concurrence.test.ts",
  "tests/conservation-contacts-base.test.ts",
  "tests/reglage-souscription-base.test.ts",
  // Rejeu du compteur réservé au relais et fermeture des droits des fonctions.
  "tests/relais-agences-base.test.ts",
  "tests/relais-inscriptions-base.test.ts",
  "tests/decompte-sortie-echeancier-charges-base.test.ts",
  "tests/interrupteur-ia-base.test.ts",
  "tests/lien-garant-admis-base.test.ts",
  "tests/incident-urgence-corrigee-base.test.ts",
  "tests/evaluation-contestee-base.test.ts",
  "tests/signatures-electroniques-locataire-base.test.ts",
  "tests/facture-artisan-refus-base.test.ts",
  "tests/echanges-intervention-non-lus-base.test.ts",
  "tests/avenants-bail-base.test.ts",
  "tests/envois-suspendus-base.test.ts",
  "tests/decision-artisan-base.test.ts",
  "tests/relances-d4-base.test.ts",
  "tests/ancien-parcours-signature-manuelle-base.test.ts",
  "tests/accord-conditions-archivee-base.test.ts",
  // Audit palier 1, P1-19 : rejoue la migration et le retour de la déclaration d'incident depuis la fiche du bien.
  "tests/incident-bien-categorie-base.test.ts",
  // Audit palier 1, P0-03 : rejoue la migration et le retour de la validation des appels de charges.
  "tests/charges-proposees-a-confirmer-base.test.ts",
  // Audit palier 1, P2-02 : rejoue la migration et le retour des disponibilités du locataire.
  "tests/disponibilites-locataire-incident-base.test.ts",
  // Audit palier 1, P2-01 : rejoue la migration et le retour des photos d'état des lieux.
  "tests/edl-photos-base.test.ts",
  // Audit palier 1, P2-02 (seconde partie) : rejoue la migration et le retour de la garantie annoncée.
  "tests/devis-garantie-annoncee-base.test.ts",
  // Audit palier 1, P2-03 : rejoue la migration et le retour des absences et de la semaine type de l'artisan.
  "tests/artisan-absences-semaine-type-base.test.ts",
  "tests/artisan-relance-rdv-manque-base.test.ts",
  "tests/artisan-lignes-devis-base.test.ts",
  "tests/pointage-loyer-releve-base.test.ts",
  "tests/menage-droits-sans-politique-base.test.ts",
  "tests/reperes-fiscaux-base.test.ts",
  "tests/regularisation-premiere-mensualite-base.test.ts",
  "tests/contrat-individuel-message-plafond-base.test.ts",
  "tests/revision-loyer-delai-premier-terme-base.test.ts",
  // Reprise du lot D2 (24/11) : rejeu de 20261124130000 et de son retour (reviser_loyer change de signature, déclencheur
  // des appels réécrit) dans la transaction du fichier, et `aujourdhui_paris()` figée.
  "tests/revision-loyer-reprise-d2-base.test.ts",
  // Seconde reprise du lot D2 (24/11) : rejeu de 20261124150000 et de son retour (reviser_loyer et déclencheur des appels
  // réécrits) dans la transaction du fichier, et `aujourdhui_paris()` figée.
  "tests/revision-loyer-seconde-reprise-d2-base.test.ts",
  // Troisième reprise du lot D2 (24/11) : rejeu de 20261124170000, de son retour et de l'ordre complet des quatre retours
  // (reviser_loyer réécrite) dans la transaction du fichier, et `aujourdhui_paris()` figée.
  "tests/revision-loyer-troisieme-reprise-d2-base.test.ts",
  // Seconde reprise du lot D1 (24/11) : rejeu de 20261124140000 et de son retour (`lignes_lisibles_par` réécrite).
  "tests/export-droits-par-colonne-base.test.ts",
  // Lot D3 (24/11, Q38 et Q46) : rejeu de 20261124190000 et de 20261124180000, et de leurs retours, dans la transaction
  // de chaque fichier (colonne et fonctions du réglage fiscal ; valeur du type des documents).
  "tests/reperes-fiscaux-source-base.test.ts",
  "tests/notice-information-deposee-base.test.ts",
  // Reprise du lot D3 (24/11) : rejeu de 20261124200000 et de 20261124210000, et de leurs retours, dans la transaction de
  // chaque fichier (déclencheur de la table des retenues ; ancien réglage fiscal réécrit).
  "tests/justificatif-retenue-piece-existante-base.test.ts",
  "tests/reperes-fiscaux-ancien-reglage-base.test.ts",
  // Seconde reprise du lot D3 (24/11) : rejeu de 20261124220000 et de 20261124230000, et de leurs retours, dans la
  // transaction de chaque fichier (mêmes objets que les deux fichiers ci-dessus).
  "tests/justificatif-retenue-dossier-du-bail-base.test.ts",
  "tests/reperes-fiscaux-journal-source-base.test.ts",
  // Textes officiels, lot T1 (25/11) : rejeu de 20261125101500 et de son retour dans la transaction du fichier
  // (`enregistrer_conge` réécrite, même fonction que tests/conge-dernier-terme-base.test.ts).
  "tests/textes-t1-conges-base.test.ts",
  // Audit Codex du 02/12 (LA-01), 03/12 : rejeu de 20261203110000 et de son retour dans la transaction du fichier
  // (`mon_conge_locataire` et `enregistrer_conge` réécrites, mêmes fonctions que le fichier ci-dessus).
  "tests/textes-conge-modes-motifs-base.test.ts",
  // Textes officiels, lot T4 (24/11) : rejeu de 20261125103000 et de son retour dans la transaction du fichier
  // (trois fonctions de la conservation des factures réécrites).
  "tests/factures-conservation-dix-ans-base.test.ts",
  // Même lot : rejeu de 20261125104000 et de son retour (fonction de preuve des courriers d'incident de contrat).
  "tests/courrier-impaye-version-conditions-base.test.ts",
  // Seconde reprise du lot T4 (24/11) : rejeu de 20261125105000 (purge des archives de comptes) et de 20261125106000
  // (contraintes, colonne et déclencheur de supervision_identite) et de leurs retours, dans la transaction du fichier.
  "tests/archive-compte-apres-client-stripe-base.test.ts",
  "tests/type-vendeur-vente-sans-mediateur-base.test.ts",
  // Textes officiels, lot T3 : rejoue la migration 20261125111000 et son retour (trois fonctions) dans sa transaction.
  "tests/textes-t3-base.test.ts",
  // Reprise du lot T3 (T3R-1, 25/11) : rejoue 20261125151000 et son retour, puis le retour du lot T3, dans sa transaction
  // (mêmes fonctions que tests/textes-t3-base.test.ts).
  "tests/textes-t3-reprise-base.test.ts",
  // Case « mariés ou pacsés » (décision du 24/11, 25/11) : rejoue 20261125152000 et son retour, retire et rajoute la colonne
  // de `baux` dans sa transaction (verrou sur la table des baux).
  "tests/bail-epoux-pacses-base.test.ts",
  // Relecture de la fusion (A-01, 25/11) : rejoue 20261125153000 et son retour (déclencheurs de `bail_personnes` et de
  // `baux`, fonction du départ) dans sa transaction.
  "tests/bail-epoux-pacses-tiers-base.test.ts",
  // Reprise de la relecture de la fusion (X-01, 25/11) : rejoue 20261125154000 et son retour (déclencheurs de `baux` et de
  // `bail_personnes`) dans sa transaction.
  "tests/bail-epoux-pacses-nouvelle-signature-base.test.ts",
  // Essai de publication « retours » (RET-01, 25/11) : joue la chaîne des 52 retours du lot à publier (DDL sur tout le
  // schéma) dans la transaction du fichier, annulée à la fin.
  "tests/retours-lot-publication-registre.test.ts",
  // Réserve du relecteur du lot D2 : ces trois fichiers figent le jour de Paris (`create or replace` de
  // `aujourdhui_paris()` dans leur transaction, tests/fixtures/jour-de-paris-fige.ts) : le verrou pris sur la fonction
  // ferait attendre les fichiers lancés en parallèle.
  "tests/durcissement-audit-2026-09-10.test.ts",
  "tests/audit-baux-documents-2026-09-29-base.test.ts",
  "tests/audit-metier-2026-09-27.test.ts",
  "tests/publications-origine-base.test.ts",
  "tests/motif-retrait-auteur-base.test.ts",
  "tests/artisan-activation-securite.test.ts",
  "tests/retours-atomicite.test.ts",
  // Rejeu transactionnel des droits Stripe et de la lecture de session (DDL).
  "tests/audit-oct20-migrations-rejeu.test.ts",
  "tests/stockage-gabarits-roles.test.ts",
  "tests/signature-preparation-abandon-base.test.ts",
  "tests/signature-suivi-base.test.ts",
  "tests/depot-direct-base.test.ts",
  // Réécriture temporaire des fonctions d’abonnement et du jour de Paris, annulée après chaque cas.
  "tests/abonnement-jour-paris-migration.test.ts",
  // Audit du 19/10 (B5) : rejeu de 20261019124000 et de son retour (drop/create de l'index signature_devis_une_offre, verrou
  // exclusif sur bail_signature_circuits) et horloge de Paris figée (réécriture temporaire d'aujourdhui_paris()).
  "tests/devis-signes-sort-et-jour-de-paris-rejeu.test.ts",
  // Fixtures historiques de signature manuelle : suspension temporaire du garde des nouveaux envois.
  "tests/audit-securite-2026-09-27.test.ts",
  "tests/supprimer-bail-brouillon-base.test.ts",
  // Repose tous les triggers métier : verrou DDL incompatible avec les écritures parallèles.
  "tests/retours-utilisateurs.test.ts",
  // Mission du 16/10 : retours de migrations, DDL exclusif et fixtures validées de concurrence.
  "tests/devis-rdv-complements-rejeu.test.ts",
  "tests/rdv-relance-concurrence-oct16.test.ts",
  "tests/traversee-lecture-seule-base.test.ts",
  "tests/confirmation-auth-migration-rejeu.test.ts",
  "tests/retour-adresse-confirmee-migration.test.ts",
  "tests/retours-oct16-registre.test.ts",
  "tests/relais-retention-sentinelle-oct16.test.ts",
  // Fixtures validées (concurrence entre deux sessions) + rejeu des migrations (DDL tenu pendant le fichier).
  "tests/cle-envoi-encaissements.test.ts",
  // Fixture validée (deux envois simultanés de la même clé).
  "tests/encaissement-cle-envoi-action.test.ts",
  // `create trigger` sur biens, persons, detentions, lots : verrou de table tenu pendant tout le fichier, en blocage
  // mutuel avec les écritures de correctifs-audit.test.ts (reproduit le 14/10 avec ces deux seuls fichiers).
  "tests/creation-bien-reprise.test.ts",
  // Fixture validée qui encaisse un dépôt (encaisser_depot) : une ligne de depot_encaissements visible ~160 ms de toutes
  // les sessions, mesurée le 14/10 ; même effet sur reprise-comptable.test.ts que les fixtures du lot « encaissement ».
  "tests/restitution-impayes.test.ts",
  "tests/conge-dernier-terme-base.test.ts",
  // Le retour fiscal prend un verrou exclusif NOWAIT sur les écritures.
  "tests/avis-foncier-journal-base.test.ts",
  // Lot « finance-dates » (X09, X13, X14) : `alter table public.encaissements` (retirer puis reposer la contrainte de centime, pour essayer
  // un encaissement ancien hors centime) et rejeu des migrations dans la transaction du test : verrou de table sur les encaissements,
  // qui se croiserait avec les écritures des autres fichiers.
  "tests/finance-dates-centime-plancher.test.ts",
  "tests/finance-dates-rejeu.test.ts",
  // `alter table ecritures / encaissements disable trigger` (état « d'avant la capture ») tenu pendant le fichier, plus une
  // fixture validée (transactions distinctes) : en blocage mutuel avec fiscalite-persistance.test.ts, qui fait de même.
  "tests/fiscalite-capture-multilignes.test.ts",
  // Même motif : `alter table ecritures disable trigger z_capturer_fiscalite` dans la transaction de ses essais.
  "tests/fiscalite-persistance.test.ts",
  // Rejeu des cinq migrations du jour de Paris et de leurs retours : `alter table … set default` sur encaissements,
  // quittances et relances, verrou exclusif tenu pendant tout l'essai, qui bloquerait les écritures des autres fichiers.
  "tests/jour-de-paris-migrations-rejeu.test.ts",
  // Lot « fuseau-suite » : rejeu de ses deux migrations et de leurs retours, `alter table … set default` sur depot_encaissements,
  // ecritures et regularisations_charges (verrou exclusif tenu pendant l'essai, qui bloquerait les écritures des autres fichiers).
  "tests/jour-de-paris-suite-migrations-rejeu.test.ts",
  // Rejoue 20261014601000 (D18, devis révisable) : `alter type` et `alter table` sur incident_devis,
  // incident_sollicitations et incident_evenements, verrou exclusif tenu pendant l'essai, qui se croise avec les fichiers
  // parallèles écrivant des devis (« deadlock detected », relecture du 15/10).
  "tests/maintenance-artisans-planifiee.test.ts",
  // D18, décisions simultanées sur deux devis du même dossier : fixture VALIDÉE (trois sessions) et verrous de ligne
  // tenus exprès sur les incidents, demandes et devis le temps de l'essai.
  "tests/devis-decisions-concurrence.test.ts",
  // Rejeu de la migration D22 (report et annulation par le locataire) : `alter table incident_evenements`, `intervention_rappels`
  // et `create trigger` sur incident_interventions dans la transaction du test, verrous tenus pendant tout l'essai.
  "tests/rendez-vous-locataire-rejeu.test.ts",
  // ART004, deux vraies transactions qui confirment un créneau : organisation, incidents et missions VALIDÉS puis supprimés
  // à chaque essai. Pendant ce temps, actualiser_orchestration() (pilotage-dossiers.test.ts) parcourt les incidents de toutes
  // les organisations et voit disparaître celle de l'essai : violation de orchestration_cases_organization_id_fkey
  // (relecture du 15/10, deux fichiers seuls en parallèle).
  "tests/planning-conflits-concurrence.test.ts",
  // Invitation d'un artisan par un propriétaire (décision du 15/10) : rejeu de 20261014840000 et de son retour arrière,
  // qui créent et suppriment une table référençant organizations, accounts et artisans (verrous tenus pendant l'essai).
  "tests/invitation-artisan-migration-rejeu.test.ts",
  // Même décision : deux acceptations simultanées, et une acceptation pendant une annulation (fixture VALIDÉE, retirée en fin).
  "tests/invitation-artisan-concurrence.test.ts",
  // X16 (relances d'invitation) : remplace `aujourdhui_paris()` dans ses essais (jour de Paris figé), rejoue la
  // migration 20261014830000 et son retour arrière (`alter table` et `create trigger` sur invitations_locataires).
  "tests/relances-invitations-locataires.test.ts",
  // X19 (SA-10), limite quotidienne des appels à l'IA : fixture VALIDÉE (vingt sessions simultanées sur la ligne du jour,
  // remise en état à la fin) et rejeu de la migration (politiques et droits reposés) dans la transaction d'un essai.
  "tests/plafond-appels-ia-base.test.ts",
  // Lot « avoir-facture-externe » (D24-C) : le retour arrière joué dans la transaction de l'essai supprime puis recrée la table
  // des avoirs et modifie artisan_factures_externes (contrainte, index, colonne) : verrou exclusif tenu pendant tout l'essai.
  "tests/artisan-avoir-migration-rejeu.test.ts",
  // D46-B (15/10), e-mail immédiat des urgences du relais : deux sessions vident la file en même temps. Fixture VALIDÉE
  // (deux comptes, un plan terminé, deux alertes) puis supprimée ; la file est globale, une ligne validée serait prise
  // par les essais d'un autre fichier.
  "tests/relais-urgences-concurrence.test.ts",
  // Même lot : une contrainte posée sur la file et le retour arrière (déclencheur retiré de supervision_alertes_internes,
  // tables supprimées puis recréées) dans la transaction du test, verrous de table tenus pendant tout l'essai.
  "tests/relais-urgences-retour.test.ts",
  // Lot mineurs du 19/10 (f, i) : rejeu de 20261019121000 et de son retour dans la transaction de l'essai (clé étrangère
  // reposée sur supervision_prospects, qui verrouille demandes_devis ; droits par colonne sur publications) : blocage
  // mutuel avec les fixtures des autres fichiers (constaté le 19/10, deux fichiers seuls).
  "tests/publications-colonnes-anon.test.ts",
  "tests/supervision-prospects-purge.test.ts",
  // Même lot, passage fréquent des urgences (relecture du 15/10) : deux passages simultanés sur deux sessions, fixture
  // VALIDÉE (un plan ACTIF : tout traiter_vacances d'un autre fichier le traiterait) puis supprimée.
  "tests/relais-urgences-passage-concurrence.test.ts",
  // Même lot : rejeu de la migration 20261014812000 et de ses migrations d'origine, retour arrière (tables supprimées,
  // fonctions réécrites, tâche pg_cron retirée) dans la transaction du test, verrous tenus pendant tout l'essai.
  "tests/relais-urgences-passage-retour.test.ts",
  // D48 (16/10), règles de conservation des registres du relais et du compteur de l'IA : rejeu de 20261014850000, de son retour et
  // de celui de 20261014231000 (réécriture d'`appliquer_retention`, règles supprimées puis reposées, `drop table` d'essai) dans la
  // transaction du fichier : verrous tenus pendant l'essai, croisés avec faits-direction-sans-noms.test.ts, qui réécrit la même fonction.
  "tests/retention-registres-relais-ia.test.ts",
  // Restitution du dépôt au jour de Paris (20261014851000) : rejeu de la migration et de son retour, fonctions supprimées puis
  // recréées (dont `aujourdhui_paris()` en cascade, qui retire les valeurs par défaut d'ecritures et de depot_encaissements).
  "tests/jour-de-paris-restitution-migration-rejeu.test.ts",
  "tests/jour-paris-complements-oct16.test.ts",
  // Identité de l'éditeur, clés des prestataires (19/10) : rejeu de 20261019123000 et de son retour (`alter table` sur
  // supervision_identite, déclencheur de traçage suspendu le temps du retour) dans la transaction du test.
  "tests/identite-prestataires-migration-rejeu.test.ts",
  // Lot « supervision et signatures » (17-18/10) : les huit retours arrière puis les huit migrations rejoués dans la transaction
  // du test (`drop function`, `drop trigger`, `drop policy`, `revoke`, `drop index`, puis `drop table … cascade` et `create table`
  // sur bail_signature_circuits, signature_budget, signature_consommations et les cinq tables de supervision) : verrous exclusifs
  // tenus pendant tout l'essai, croisés avec les fichiers parallèles qui écrivent des circuits de signature.
  "tests/retours-oct18-registre.test.ts",
  // Audit du 23/10, A03 : rejeu de 20261023161500 et de son retour (`create or replace` de charges_recuperables_exercice et
  // provisions_charges_annee) dans la transaction du fichier, tenue pendant tous ses essais ; regulariser_charges y est appelée.
  "tests/charges-agregats-portefeuille-base.test.ts",
  // Relecture adverse du 23/10 : rejeu de 20261023184512 et de son retour (`create or replace` de mes_annonces_locataire)
  // et `aujourdhui_paris()` figée au lendemain, dans la transaction du fichier tenue pendant tous ses essais.
  "tests/annonces-locataire-jour-paris-base.test.ts",
  // Plan de conformité du 24/10 (lot 1A) : rejeu de 20261024090000 et de son retour (alter table acceptations_cgu, tables
  // versions_conditions et archives_comptes supprimées puis recréées) dans la transaction du fichier.
  "tests/versions-conditions-base.test.ts",
  // Même lot (acceptation selon l'espace, R10/R19) : rejeu de 20261024100000 et de son retour (réécriture de
  // artisans_disponibles_bien, fonctions créées puis supprimées) et `artisan_note` d'essai dans la transaction du fichier.
  "tests/acceptation-conditions-base.test.ts",
  // Plan de conformité du 24/10 (lots 1B et 1C) : rejeu de 20261024110000 et de son retour (DROP/CREATE de
  // abonnements_a_relancer et abonnements_avis_reconduction_dus, contrainte des natures de retours) dans la transaction
  // du fichier, et `aujourdhui_paris()` figée le temps d'un cas.
  "tests/vente-impaye-base.test.ts",
  // Plan de conformité du 24/10 (lot 1D, décision du 23/10) : rejeu de 20261024120000 et de son retour (table
  // confirmations_mobile_caution supprimée puis recréée, déclencheur sur bail_signature_circuits) dans la transaction du fichier.
  "tests/signature-caution-edl-base.test.ts",
  // Plan de conformité du 24/10 (lot 1E) : rejeu de 20261024130000 et de son retour (tables, déclencheur sur accounts,
  // tâche pg_cron), et déclencheurs d'état suspendus (`alter table … disable trigger`) pendant chaque effacement, dans la
  // transaction du fichier.
  "tests/fermeture-comptes-base.test.ts",
  // Plan de conformité du 24/10 (lot 2, lot 1F) : rejeu de 20261024140000 et de son retour (appliquer_retention réécrite,
  // colonnes de baux et des prospects, table des oppositions) dans la transaction du fichier.
  "tests/conservation-prospection-base.test.ts",
  // Intégration des textes de la V1 (24/10) : rejeu de 20261024150000 et de son retour (create or replace de
  // comptes_inactifs_a_prevenir et fermetures_comptes_programmer_inactifs, règle compte:inactif) dans la transaction du
  // fichier.
  "tests/activation-inactivite-v1-base.test.ts",
  "tests/conservation-reglages-base.test.ts",
  // Audit de la PR #264 (27/10, LAT-01) : rejeu de 20261027100000 (déclencheur recréé sur encaissements) dans la
  // transaction du test.
  "tests/alerte-impaye-encaissement-base.test.ts",
  // Audit de la PR #264, FL-01 (27/10) : rejeu de 20261027100100 et de son retour (drop/create de
  // ouvrir_incident_agence, create or replace des fonctions locataire des incidents) dans la transaction du fichier.
  "tests/incident-gerant-colocation-base.test.ts",
  // Audit de la PR #264, ED-01 (27/10) : rejeu de 20261027100300 (déclencheur recréé sur baux) dans la transaction du test.
  "tests/assurance-locataire-activation-base.test.ts",
  // Décision B du 20/11 : rejeu de 20261120190000 et de son retour (create or replace de controler_mise_en_location,
  // verifier_transition_lot et parcours_demarrage, que d'autres fichiers rejouent aussi) dans la transaction du test.
  "tests/bail-deja-en-cours-base.test.ts",
  // Date de bascule du 20/11 : rejeu de 20261120200000 et de son retour (colonne de baux retirée puis reposée,
  // create or replace de generer_appels_loyer_interne) dans la transaction du test.
  "tests/loyers-suivis-depuis-base.test.ts",
  // Décisions 2B et 3A du 22/11 : rejeu de 20261122090000 et de son retour (create or replace de
  // bail_blocages_mise_en_location et de activer_bail, que les deux fichiers ci-dessus rejouent aussi).
  "tests/bail-repris-dpe-g-edl-base.test.ts",
  // Lot 61 (reprise) : ce fichier a échoué une fois en parallèle (« orchestration_cases violates foreign key constraint
  // orchestration_cases_organization_id_fkey ») puis réussi seul. Cause reproduite à deux sessions : il appelle
  // actualiser_orchestration(), qui parcourt les dossiers de TOUTE la base, donc aussi ceux qu'un autre fichier a validés
  // puis retire au même moment (l'espace disparaît entre la lecture du dossier et le contrôle de la clé étrangère). La
  // même fonction rend 0 sans rien faire tant qu'un autre fichier tient son verrou consultatif dans une transaction
  // ouverte. Il passe donc après les fichiers parallèles, seul sur la base.
  "tests/pilotage-dossiers.test.ts",
];

// Les tests qui se désactivent déjà eux-mêmes sans base restent découverts. Ceux-ci exigent un service dès
// l’import ou dans une préparation globale. La CI courante ne passe pas GERIMMO_TEST_HORIZON et les exécute tous.
const servicesRequis = {
  GERIMMO_AUTH_REEL_URL: ["tests/lot2-auth-reel.test.ts"],
  POSTGREST_REEL_URL: ["tests/auto-relation-documents-postgrest.test.ts", "tests/rattachement-documents-agent-postgrest.test.ts"],
  GERIMMO_PILOTE_DB: ["tests/lot3-notifications-base.test.ts"],
  SUPABASE_DB_URL: [
    "tests/abonnement-lecture-seule.test.ts",
    "tests/abonnement-stripe.test.ts",
    "tests/alertes-reports-integration.test.ts",
    "tests/avantage-parrainage.test.ts",
    "tests/embeds-ambigus.test.ts",
    "tests/fiabilite-priorites-base.test.ts",
    "tests/finalisation-courriels-base.test.ts",
    "tests/grille-agence.test.ts",
    "tests/lot2-acces-notifications-base.test.ts",
    "tests/parrainage.test.ts",
    "tests/perimetre-pilote-base.test.ts",
    "tests/relance-paiement.test.ts",
    "tests/reprise-courriels-base.test.ts",
    "tests/session-supervision-artisan.test.ts",
  ],
};
const servicesAbsents = process.env.GERIMMO_TEST_HORIZON === "1"
  ? Object.entries(servicesRequis).flatMap(([service, fichiers]) => process.env[service] ? [] : fichiers)
  : [];

export default defineConfig({
  resolve: {
    // L'alias `@/` de tsconfig, pour que les tests importent le code applicatif
    alias: {
      "@": path.resolve(__dirname, "src"),
      // `server-only` n'est pas un paquet installé : Next le résout lui-même à
      // la compilation (et refuse tout import côté navigateur). Sous vitest,
      // le code serveur est testé côté serveur : la version neutre de Next.
      "server-only": path.resolve(__dirname, "node_modules/next/dist/compiled/server-only/empty.js"),
    },
  },
  test: {
    setupFiles: ["tests/fixtures/effets-fictifs.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // `include` se pose dans chaque projet, jamais ici : un `include` de la racine s'ajouterait à celui des projets
    // et ferait rejouer toute la suite dans le groupe en série.
    projects: [
      {
        extends: true,
        test: {
          name: "parallele",
          include: ["tests/**/*.test.ts"],
          exclude: [...configDefaults.exclude, ...FICHIERS_EN_SERIE, ...servicesAbsents],
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        test: {
          name: "serie",
          include: FICHIERS_EN_SERIE,
          exclude: [...configDefaults.exclude, ...servicesAbsents],
          fileParallelism: false,
          sequence: { groupOrder: 2 },
        },
      },
    ],
  },
});
