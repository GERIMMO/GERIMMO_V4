# Frontières de Tira

00 maintient app/src/socle, les adaptateurs historiques src/lib, src/app et src/components, l’authentification Supabase, les migrations et le câblage Next.js. Les domaines utilisent ses services pour accounts, persons, organizations, memberships, documents, document_liens, audit_log et les tables socle.*. Les anciens journaux automation_events et incident_evenements restent en place. Ne pas y dupliquer les nouveaux messages.

Chaque ligne désigne le propriétaire fonctionnel cible sous app/src/domaines. Toute table hors de la colonne centrale est interdite au domaine, y compris en lecture directe. Les tables non attribuées restent sous 00 jusqu’à décision datée. Les noms entre parenthèses sont proposés et n’existent pas encore. Le classement ne donne aucun droit SQL. Aucun déplacement de code existant dans ce lot.

| Dossier | Tables attribuées | Interdiction particulièrement importante |
|---|---|---|
|01-location|biens, lots, baux, bail_personnes, conges, etats_des_lieux, appels_loyer, encaissements, quittances, restitutions, retenues|écritures fiscales|
|02-agences|mandats, mandat_lignes, mouvements_mandants, comptes_fonds_mandants, rapports_gestion|baux et rôles|
|03-mise-en-location|(offres_location, selections_location)|dossiers candidats et lots|
|04-garanties|(garanties_location)|signatures et baux|
|05-fiscalite|ecritures, fiscal_*, lmnp_*|encaissements et droits SCI|
|06-sci|sci_*, compta_*|journal source de 05|
|07-incidents|incidents, incident_evenements, incident_consultations, incident_sollicitations, depots_photos_incident|agenda et factures|
|08-artisans|artisans, artisan_clients, artisan_chantiers, incident_devis, incident_interventions, intervention_factures, intervention_facture_reglements|créneaux et incidents|
|09-rendez-vous|intervention_creneaux, intervention_demandes_rdv, intervention_rappels, artisan_rendez_vous, artisan_absences, artisan_semaine_type|devis et interventions|
|10-copropriete|(decomptes_copropriete)|comptabilité et syndic|
|11-demenagement|contrats_fourniture, compteurs_consommation, releves_consommation, factures_fourniture|états des lieux et congés|
|12-recherche|(candidats, candidatures)|offres et sélection|

## Intégration progressive

Pour [préparer le dossier du bail](../app/src/socle/pieces-brouillon.ts), 00 rattache la session vérifiée au titulaire du lot et au brouillon de son organisation. La lecture PostgreSQL conserve une vue cohérente du dossier. Les rapports doivent être courants et les fichiers vérifiés. Le zonage, l’arrêté local, la justification du complément, le résultat du constat plomb et le rattachement de la pièce bruit proviennent d’une source serveur séparée, simulée pour la [recette](../app/tests/domaines/01-location/pieces.test.ts). 01 vérifie les dates, le logement, les diagnostics requis et le montant. En cas de blocage, seules les explications sortent. Sinon, le [service](../app/src/socle/pieces-bail.ts) fournit les références datées et les identifiants des pièces exigibles. Aucun chemin de stockage ne sort. Ce contrôle ne signe aucun document.

00 gère la table privée `socle.imputations_loyer` pour les livraisons de paiement à 01. Seul le serveur de confiance y accède avec l’organisation et les références du fait. Les rôles API en sont exclus. Les tables historiques d’encaissements, d’appels et de quittances restent attribuées à 01.

Pour la recette des loyers, 00 conserve dans `socle.archives_loyer` le texte imprimable préparé par 01. L’identifiant de la répartition et l’organisation désignent une seule pièce. Seul le serveur de confiance lit cette archive privée. Le journal séparé `socle.journal_archives_loyer` contient les références techniques, l’état, l’heure, l’opérateur SQL et le ticket de reprise éventuel. Les deux tables ont la RLS active et aucun droit pour les rôles API. Aucun fichier dans le stockage public et aucun envoi réel.

Le [service de lecture des loyers](../app/src/socle/loyers.ts) de 00 relie les écrans de 01 au banc PostgreSQL. Il retrouve le compte à chaque appel et vérifie les droits sur le bail avant de lire l’échéancier. Le locataire principal ne reçoit que les références de ses pièces. Un clic sur une pièce déclenche un nouveau contrôle et une lecture limitée au document demandé. Le test utilise deux fenêtres Chrome et une session fictive distincte pour chaque profil. Aucun identifiant de connexion à PostgreSQL ne passe dans le navigateur.

Une route historique continue de fonctionner jusqu’à sa reprise par 00. Pour chaque branchement, 00 vérifie le rôle, l’organisation et les références dans la transaction source, adapte la route, inscrit le consommateur et teste l’ancien chemin avant bascule. Les lectures interdomaines passent par des projections locales alimentées par événements. Un fait manquant exige une extension du contrat par 00. Les préfixes fiscal_*, lmnp_* et compta_* couvrent les tables actuelles de ces familles uniquement. Les comptes multi-organisations ne transportent aucun droit d’une organisation à l’autre.

## Parcours de départ sur le banc de 01

Le [test complet](../app/tests/domaines/01-location/recette-depart.test.ts) relie le congé, le constat signé, les départs, les clés, le décompte et la preuve du paiement. Les services de 00 vérifient les droits et appellent les règles de 01 dans la transaction de 01. Cela ne donne à aucun domaine accès au code ou aux tables des autres. Une seule preuve de clés sert au suivi de l’occupation et au calcul du délai. Les pièces et les adresses restent privées.

La signature de sortie émet `edl_sortie.signe`. La livraison à 01 ouvre un dossier de restitution par bail. En cas d’échec, les écritures partielles sont annulées et 00 peut [reprendre la livraison avec un ticket](EVENEMENTS.md). Seul un règlement effectif qui solde la restitution produit `depot.restitue`. Une pièce manquante ou une remise de clés non confirmée empêche l’émission du décompte.

Le dernier départ et la remise des clés sont contrôlés séparément. `lot.vacant` est indépendant de la restitution. La clé du fait est l’identifiant du cycle d’occupation du lot. La révision et le bail suivant sont conservés par 00 pour la future projection de 03. Le banc appelle ces services sur des données fictives. Les écrans historiques ne sont pas basculés.

### Signalement en gestion directe

Les [formulaires de 07](../app/src/domaines/07-incidents/formulaires.tsx) sont exercés sur le banc isolé de 00. Le [service serveur](../app/src/socle/signalements.ts) relit la session, vérifie le logement, le rôle et la pièce, puis conserve dans `socle.signalements` une seule déclaration par organisation, auteur et clé. Le dépôt privé vérifié est simulé. Le dossier ne conserve que sa référence. Le serveur vérifie de nouveau le droit du bailleur et le dépôt lors de la lecture de la photo. L’urgence marque une alerte prête, sans envoi externe.

Un dossier de lot sans bail certain reste visible du seul bailleur habilité. Une qualification exige une justification et ne choisit aucun artisan. Le bail et la qualification circulent par les [événements](EVENEMENTS.md) dans la même transaction que le dossier. Le serveur historique et ses écrans conservent leur fonctionnement actuel.

Le [suivi de 07](../app/src/socle/suivi-incidents.ts) construit son fil privé dans `socle.suivi_incidents` à partir des livraisons du contrat. Le choix crée le lien entre incident et intervention. La file suspend une réponse sans choix pour reprise avec ticket. Une libération est conservée même si elle arrive avant la confirmation. Le fil montre une date reprogrammée dès qu’un créneau confirmé en remplace un autre. Aucun motif privé, identifiant ni pièce comptable n’apparaît dans les libellés. Les tests simulent les émetteurs 08 et 09 jusqu’à la recette commune.

### Choix de l’artisan

Le serveur de 00 livre `incident.signale` et `incident.qualifie` à 08. Il ne consulte pas les dossiers de 07. Dans la copie isolée, `socle.consultations_artisans` rattache la qualification au lot. Le bailleur peut demander deux devis en parallèle. Le serveur réutilise le contrôle historique `public.artisan_affectable` avec le code postal du bien, le métier et la nature des travaux. Seul le compte de l’entreprise sollicitée dépose le montant et les dates dans `socle.devis_artisans`.

La [comparaison](../app/src/domaines/08-artisans/comparaison.tsx) ne présélectionne aucun devis. La confirmation du bailleur lie l’artisan, le devis et le montant. Le [serveur](../app/src/socle/choix-artisan.ts) relit les droits et la validité, verrouille la consultation et inscrit ensemble une seule mission active dans `socle.missions_artisans` et le fait `artisan.choisi`. Le destinataire 07 le reçoit sur le banc. La réponse appartient au seul artisan retenu.

La [mission de 08](../app/src/socle/missions.ts) lie la réponse au compte du déposant. `socle.dates_missions` conserve séparément la confirmation et la libération reçues de 09. Le [verrou de 00](../app/src/socle/confirmation-intervention.ts) sérialise démarrage et annulation sur la confirmation publiée, sans accès aux tables voisines. Un message de libération vers 08 ou de démarrage vers 09 suffit à bloquer l’action contraire, même avant sa livraison. La date de rendez-vous est simulée par événement sur ce banc jusqu’à la réalisation de 09.

`socle.suivi_missions` conserve la réponse, le démarrage et le [compte rendu](../app/src/socle/rapport-mission.ts). Le serveur vérifie la photo privée après travaux, dont le dépôt est simulé. Le bailleur peut consulter l’alerte si l’artisan déclare une cause différente. Sa décision sur l’imputation reste inchangée.

Le [contrôle de la facture](../app/src/socle/factures-missions.ts) conserve les versions et les décisions dans `socle.factures_missions`. Seul l’artisan ayant terminé la mission peut déposer sa facture privée. Le bailleur peut demander une correction motivée. L’accord porte sur la dernière version, après relecture de la pièce, de son empreinte et du montant du compte rendu. Le coffre de documents est simulé en recette. Seuls les identifiants de facture et d’intervention vont à 01, 05 et 07 par `facture.validee`. Aucun paiement ni changement d’imputation.

### Réservation de 09 · 21 décembre 2026

Les événements reçus par [le planning](../app/src/socle/planning-missions.ts) renseignent `socle.dossiers_planning` (lot et bail) puis `socle.missions_planning` (artisan et réponse). Après acceptation, l’artisan et le locataire peuvent renseigner leurs plages dans [le registre privé de 09](../app/supabase/migrations/20261222075349_socle_disponibilites_croisees.sql). Chaque nouveau dépôt remplace celui de son rôle. Le serveur vérifie de nouveau le bail du déposant avant de calculer le premier créneau commun libre. Il conserve la référence des deux dépôts ayant conduit à la réservation. Seule la confirmation publie `intervention.planifiee`. La réception de `intervention.demarree` fixe le lien avec le démarrage.

[Le service de réservation](../app/src/socle/reservations.ts) utilise les verrous de l’agenda existant et sa réponse oui/non à la question de l’occupation. Il vérifie également les absences et la semaine type. Une contrainte d’exclusion PostgreSQL sur `socle.creneaux_planning` garantit la disponibilité d’un même artisan entre organisations, sans exposer de détail sur la mission voisine. L’extension partagée `btree_gist` reste en place au retour à vide. Les quatre tables sont privées sous RLS. Le [retour des disponibilités](../app/supabase/retours-arriere/20261222075349_socle_disponibilites_croisees.retour.sql) précède celui des réservations et refuse toute perte de données. Les rendez-vous des parcours historiques restent gérés par leur circuit d’origine.

Le [report de 09](../app/src/socle/reports.ts) relit les paramètres de `public.parametres_rdv_locataire()` et compte les demandes par mission, retraits compris. Les trois disponibilités du locataire restent sans effet sur la réservation jusqu’à la décision de l’artisan. La lecture ou la réponse constate l’expiration. Le changement accepté associe en une transaction la libération, la nouvelle confirmation et les deux faits. Une annulation motivée est immédiate. La mention tardive n’entraîne aucune sanction. `socle.reports_planning` et `socle.liberations_planning` gardent les décisions sous RLS. Les motifs restent privés, en dehors du journal d’événements.

Les [rappels de 09](../app/src/socle/rappels-planning.ts) sont simulés sur horloge contrôlée. La date de Paris détermine J−7 pour une réservation confirmée avant ce jour et la veille pour une réservation déjà confirmée. Aucun rattrapage hors échéance. Chaque créneau a sa propre clé de simulation par destinataire et échéance dans `socle.rappels_planning`. La clé reste stable en reprise. L’interrupteur est fermé par défaut. Un arrêt général ou propre aux rappels suspend la simulation. Les autorisations, le contact confirmé et la présence après congé sont vérifiés avant la simulation. Le banc fournit les attestations et peut simuler le réglage sans modifier celui de l’application.

La réception de `conge.enregistre` alimente `socle.conges_planning`. Un congé en attente de livraison ou une occupation non confirmée suspend le rappel du locataire sans annuler le rendez-vous. Le journal privé `socle.traces_rappels` conserve états, horaires et références de reprise, sans adresse ni texte libre. Les trois tables restent sous RLS. Le circuit de test ne programme aucun envoi et n’utilise aucun prestataire.

### Recette isolée de la phase 1 · 21 décembre 2026

Le [parcours de 00](../app/tests/socle/recette-intervention.ts) utilise les services de chaque domaine sur PostgreSQL jetable, avec des comptes et des documents fictifs. L’[essai guidé](RECETTE_PHASE_1.md) dans `/outils/recette-phase-1` est une présentation distincte, sans écriture métier. Il réutilise la préparation de quittance et les composants de choix, de réservation, de facture et de suivi. La page vérifie la cible Vercel dédiée à chaque requête avec le garde de déploiement. Elle ne s’affiche ni en production ni sur le Preview partagé. Aucun changement de proxy ou de droits d’accès.

### Désaccord de planning · 09-06

Une ligne ouverte dans [le registre privé](../app/supabase/migrations/20261222081814_socle_arbitrages_planning.sql) porte l’alerte du dossier. [La décision](../app/src/socle/arbitrages-planning.ts) vérifie la détention du lot, les droits du locataire et la version de l’alerte. Les deux participants restent destinataires des rappels. Seul l’identifiant du créneau confirmé voyage avec celui de la mission. Le [retour à vide](../app/supabase/retours-arriere/20261222081814_socle_arbitrages_planning.retour.sql) refuse d’effacer les décisions.

### Agendas partagés · 09-07

[Le composant serveur](../app/src/socle/agenda-partage.tsx) transmet le rôle et l’organisation de l’espace à [la lecture SQL](../app/supabase/migrations/20261222082942_socle_agendas_interventions.sql). La session authentifiée fournit l’identité. Le lecteur ne reçoit que la référence de mission, les deux bornes et l’état du dernier rendez-vous dont la fin est encore à venir. Les droits de détention, d’occupation ou d’affectation sont relus à chaque chargement. Aucune table du socle n’est ouverte au navigateur. La fonction publique s’exécute sous les droits de l’appelant. Le lecteur est lié à la création dans `agenda_prive`, sans droit d’usage sur ce schéma ni sur `socle`. Le rejeu des événements peut ainsi refermer tous les appels directs de `socle` sans interrompre les agendas. [La sauvegarde](../app/scripts/sauvegarde/base.mjs) inclut `agenda_prive` dès la migration 20261222082942. Elle refuse toute divergence entre sa présence et le registre des migrations.

La réservation, le report et l’annulation de 09 conservent leurs événements. Pour le carnet historique, la fonction de contrôle utilise le même verrou de transaction de l’artisan avant chaque inscription à l’état retenu. Elle refuse le chevauchement sans donner l’origine du conflit. Le carnet reste privé. [Le retour](../app/supabase/retours-arriere/20261222082942_socle_agendas_interventions.retour.sql) retire la lecture et le contrôle après arrêt des écritures et retrait de l’écran partagé. Il conserve toutes les dates.

### Livraison des rappels · 09-08

La [mission de rappel existante](../app/src/lib/missions-planifiees/rappels.ts) consulte [les deux plannings](../app/supabase/migrations/20261223150840_socle_rappels_service.sql) avec son seul compte de service. Les rendez-vous historiques gardent leurs fonctions, placées dans le schéma privé. Pour 09, la référence transmise à cette mission désigne le créneau. Le courriel reprend la référence courte de l’intervention affichée dans les agendas. Le contrôle durable relit la même liste avant l’envoi. Une annulation, un report, un démarrage ou un retrait d’accès invalide la preuve. Un congé sans preuve d’occupation suspend le rappel du locataire. Aucun nouveau destinataire n’est ajouté.

L’interrupteur Q6 reste fermé par défaut. En cas de panne, vérifier le journal des courriels puis relancer la mission dans la journée. Le service retrouve la même clé. Un accusé ne peut être consigné qu’une fois pour le créneau, la personne et l’échéance. Le journal de 09 ne contient ni adresse ni contenu. Les échecs restent dans le suivi durable. Les simulations isolées restent identifiées séparément et un rappel déjà envoyé ne peut plus être simulé.

[Retour arrière](../app/supabase/retours-arriere/20261223150840_socle_rappels_service.retour.sql) après arrêt de la mission. Les fonctions historiques reprennent leur place. Le retour refuse de perdre la trace d’un envoi confirmé. [Les essais](../app/tests/domaines/09-rendez-vous/service-rappels.ts) passent par la sélection et la preuve SQL, puis par le service de courriel durable. Le fournisseur externe et les destinataires sont fictifs.

### R4 dans les espaces habituels · phase 1 bis, 05/20

Le [locataire](../app/src/app/locataire/%5BorgId%5D/demandes/page.tsx) signale et suit sa demande. Le [propriétaire en gestion directe](../app/src/app/agence/%5BorgId%5D/incidents/page.tsx) qualifie, consulte des artisans, confirme son choix, arbitre un désaccord et examine la facture. L’[artisan](../app/src/app/artisan/devis/page.tsx) répond depuis **Demandes de devis**. Les disponibilités sont déposées séparément. La réservation présente le même horaire dans les trois espaces. Le locataire voit l’avancement sans le prix, le PDF ni le motif d’un refus de facture.

Le [point d’entrée serveur](../app/src/socle/interventions/actions.ts) est fermé par défaut. Il vérifie le [banc local](../app/src/socle/interventions/banc.ts) à chaque appel. Les [lectures](../app/src/socle/interventions/lecture.ts) repartent du compte connecté. Les [commandes](../app/src/socle/interventions/commandes.ts) confient le contrôle des droits et les écritures à chaque service. Le [distributeur](../app/src/socle/interventions/distribution.ts) traite ensuite au plus 64 livraisons en attente de cette organisation, dans l’ordre des faits. Les autres abonnements restent intacts. Chaque destinataire écrit sa propre trace. Après correction de la cause d’un échec, 00 reprend uniquement le destinataire en échec avec `socle.reprendre` et un ticket, puis rappelle le distributeur. Cette opération reste hors du navigateur.

Le [coffre](../app/src/socle/interventions/pieces.ts) décode les photos JPEG et PNG et les réencode sans conserver le nom ou les métadonnées. Une photo initiale est liée à son auteur, au bail et au lot. La photo après travaux et le PDF fictif sont liés à la mission. La même clé de dépôt ne permet pas de remplacer le contenu. La [table privée](../app/supabase/migrations/20261222092022_socle_pieces_interventions.sql) garde la RLS sans accès direct. [Retour arrière](../app/supabase/retours-arriere/20261222092022_socle_pieces_interventions.retour.sql) après arrêt du parcours, seulement si le coffre est vide.

Ce raccordement est réservé aux [essais sur base jetable](PREUVES_PHASE_1.md#r4-sur-trois-comptes). La facture produite porte la mention « EXEMPLE FICTIF ». Aucune émission de facture réelle, signature, acceptation tacite des travaux ou autorisation de paiement. L’hébergement du service et du coffre pour des données réelles reste à préparer avant toute ouverture. Aucun accès PostgreSQL ou compte privilégié à configurer dans Vercel.

### Localisation et clôture · 07-04

La pièce et l’élément restent dans la demande privée de 07, sans changer les événements. [Le registre des clôtures](../app/supabase/migrations/20261222122004_socle_clotures_incidents.sql) est réservé à 07 via le socle. RLS sans accès direct. Chaque période numérotée garde le motif, l’auteur et les dates de clôture et de réouverture. [Le service](../app/src/socle/recidives.ts) vérifie les droits à chaque lecture et écriture. Un ancien clic ne peut pas rouvrir ou refermer la période suivante. L’index partiel évite de comparer les signalements sans localisation. [Retour à vide](../app/supabase/retours-arriere/20261222122004_socle_clotures_incidents.retour.sql) sans effacer les demandes.

### Décision sur la prise en charge · 07-05

[Le suivi privé de 07](../app/src/socle/imputations.ts) conserve la décision initiale dans le signalement. [La table de réexamen](../app/supabase/migrations/20261222123146_socle_reexamen_imputation.sql) garde un diagnostic par dossier, lié à la mission acceptée, une décision révisée et une contestation par version et par compte. Elle ne sert ni de journal d’événements ni de source comptable. RLS sans accès direct, vérification du lot et du bail pour chaque lecture et écriture. [Retour à vide](../app/supabase/retours-arriere/20261222123146_socle_reexamen_imputation.retour.sql).

### Réception des devis et des travaux · 00 pour 07 et 08

07 garde dans `socle.receptions_incidents` les références des devis et des comptes rendus reçus. 08 garde dans `socle.validations_missions` le retour de 07 sur son propre envoi. Chaque table est privée sous RLS, sans droit direct, avec clés étrangères par organisation et unicité métier. Le [contrat](EVENEMENTS.md) relie les deux domaines. Aucun droit de consulter le devis ou la photo de l’autre domaine. La [migration des réceptions](../app/supabase/migrations/20261222135428_socle_receptions_travaux.sql) se retire seulement à vide. Le [retour du contrat](../app/supabase/retours-arriere/20261222135405_socle_echanges_travaux.retour.sql) rétablit les vingt faits précédents sans effacer le journal.

### Constat des occupants · 07-07

[Les invitations de 07](../app/supabase/migrations/20261222140933_socle_reponses_travaux.sql) restent privées dans `socle.reponses_travaux` sous RLS. La référence du fait reçu inclut l’organisation. Le rôle et le bail sont revérifiés avant chaque réponse. [Retour à vide](../app/supabase/retours-arriere/20261222140933_socle_reponses_travaux.retour.sql) avant celui des réceptions. Ne jamais journaliser un motif ou un nom.

Le premier accès au banc local démarre [l’horloge d’essai](../app/src/socle/interventions/echeances.ts). Elle s’exécute immédiatement puis chaque minute tant que le serveur tourne. Elle est absente de Vercel. Au redémarrage du banc, elle reprend les échéances et les notifications encore en attente. Sur la base jetable, 00 peut relancer `rattraperEcheances(pool, organisation)` pour une seule organisation. Une erreur de livraison déjà consignée nécessite la [reprise avec ticket](EVENEMENTS.md). Aucun courrier ni opération bancaire. La portée réelle du silence reste en [Q143](../QUESTIONS.md).

### 07-08 · Documents de garantie

[Les repères du bailleur](../app/src/socle/garanties-travaux.ts) sont rattachés au compte rendu reçu par 07 et à son organisation. [La table privée](../app/supabase/migrations/20261222142725_socle_reperes_garanties.sql) sous RLS refuse les accès directs. Le serveur contrôle le rôle sur chaque lecture et enregistrement, sérialise par dossier et ne charge une pièce que sur demande. Une nouvelle tentative identique est sans effet. [Retour sur table vide](../app/supabase/retours-arriere/20261222142725_socle_reperes_garanties.retour.sql) avant celui de `receptions_incidents`.

Les pièces passent par le même contrôle d’image que les photos du banc. Aucun justificatif dans les événements ni dans les journaux. Le rapprochement porte sur le dernier dossier de 07 à la même adresse dans le logement, avec le même bail et clos au moment du nouveau signalement. Les attestations de 08 restent séparées.

### 08-04 · Surveillance des pièces d’entreprise

[Le suivi des attestations](../app/supabase/migrations/20261222144429_socle_alertes_attestations.sql) prolonge la maintenance quotidienne existante à 04 h 30 UTC. La journée retenue est celle de Paris. Une ligne privée de `socle.alertes_attestations` par pièce et par seuil conserve l’heure de détection. La pièce reste dans `public.artisan_pieces`. Comme elle, les alertes sont communes au réseau. Aucune organisation, aucun artisan et aucun client ne peut consulter la table sous RLS. La suppression d’une pièce lors de la purge supprime aussi ses alertes. Le remplacement la retire immédiatement de la file visible.

Seule la console du super administrateur avec second facteur lit la file via `public.alertes_attestations()`. La fonction publique utilise les droits de l’appelant et délègue à un lecteur privé lié à la création. Le registre de support reste fermé. La sauvegarde inclut `reseau_prive` dès cette version et refuse une incohérence avec le registre des migrations. Aucune photo, adresse de stockage, donnée de contact ou information d’agence dans la réponse.

Les arrêts global et « rappels » interrompent le passage. Sur la base jetable, après levée de l’arrêt, la maintenance habituelle reprend au prochain passage. Pour une reprise ciblée, l’opérateur du banc peut exécuter `select socle.signaler_echeances_pieces(public.aujourdhui_paris())` sans lancer l’expiration des devis. [Retour des alertes](../app/supabase/retours-arriere/20261222144429_socle_alertes_attestations.retour.sql) uniquement à vide, après arrêt du traitement et retrait de l’écran.

[Les contrôles communs du profil](../app/supabase/migrations/20261222145115_socle_continuite_missions.sql) s’appliquent aussi après acceptation. 00 ne dispense du contrôle de la décennale que pour la mission effectivement acceptée par cet artisan et le même compte. La recherche, le dépôt et le choix d’un devis gardent tous les contrôles d’affectation. [Retour](../app/supabase/retours-arriere/20261222145115_socle_continuite_missions.retour.sql) après rétablissement du lecteur antérieur.

### 08-05 · Absence et nouvelle consultation

[Le contrôle à l’insertion](../app/supabase/migrations/20261222151631_socle_absence_consultation.sql) sur `socle.devis_artisans` partage le verrou de `declarer_mon_absence`. Il vérifie la date de Paris, indépendamment de la date transmise. Un rejet annule la transaction et laisse le dossier disponible. Une répétition à l’identique retrouve la demande avant l’insertion. Les réponses et le choix d’un devis ne créent aucune demande.

L’espace du bailleur passe par [la recherche contrôlée](../app/src/socle/interventions/acces.ts). Une entreprise qui remplit les conditions mais est temporairement absente est indiquée séparément, sans le début ni le motif d’absence. [Retour](../app/supabase/retours-arriere/20261222151631_socle_absence_consultation.retour.sql) avant la suppression des absences ou de la fonction du jour de Paris, après arrêt des envois. Aucun changement de données ou de droits directs.

### 00 · Registre des brouillons de facture pour 08

Le [registre serveur](../app/src/socle/brouillons-factures.ts) conserve une seule copie par organisation et mission dans [socle.brouillons_factures](../app/supabase/migrations/20261224112534_socle_brouillons_factures.sql). RLS est active et les rôles API n’ont aucun accès direct. La transaction verrouille la mission puis son compte rendu, dans le même ordre que le dépôt externe. Seul l’artisan retenu peut préparer la copie après contrôle de la photo. Une version différente, même au même montant, ne remplace jamais la copie signée. Le registre conserve le montant final à part et impose une justification en cas d’écart.

Le coffre du serveur doit attester le devis signé avec ses lignes et son empreinte, puis relire le mandat actif accepté par ce compte. Les [essais](../app/tests/socle/brouillons-factures.ts) fournissent ces preuves fictives. Aucun fournisseur réel ni formulaire connecté dans ce lot. La confirmation explicite de l’artisan est horodatée. Elle ne vaut ni réception des travaux ni accord du bailleur. Aucun événement au stade du brouillon. Seule la validation d’une facture déposée par le circuit existant peut émettre `facture.validee`. Q14 reste fermé. Le [retour](../app/supabase/retours-arriere/20261224112534_socle_brouillons_factures.retour.sql) refuse de perdre le premier brouillon.

Le retrait ou le remplacement du mandat laisse l’artisan toujours habilité relire sa propre confirmation historique, sans mandat utilisable. Toute nouvelle confirmation est alors refusée.

[Le test du contrat](../app/tests/socle-evenements.test.ts) importe explicitement quatre fonctions de vérification du registre et les exécute sur la base jetable des deux contrôles GitHub. Un test exige quatre fonctions distinctes. La CI refuse les cas ignorés lors du passage SQL. Seul l’essai du retour à vide utilise un schéma temporaire dédié créé et annulé dans la transaction. Les droits, les écritures et le refus du retour après préparation sont vérifiés sur les tables migrées du banc.

### 08-08 · Seuil de délégation en gestion directe

Le [service de 00](../app/src/socle/seuil-delegation.ts) conserve les versions du seuil TTC fixé par le propriétaire dans `socle.seuils_delegation`, par organisation et consultation qualifiée. Le serveur vérifie la détention du lot pour la lecture, le réglage et le choix. RLS active, aucun accès direct depuis les rôles API. Aucun accès aux mandats d’agence de 02. Sans réglage, le bailleur continue de choisir lui-même. Zéro demande un accord supplémentaire pour tout devis positif.

Le [choix d’un artisan](../app/src/socle/choix-artisan.ts) et le réglage prennent le même verrou. Le serveur relit le montant du devis et la dernière version du seuil. Le propriétaire confirme toujours son choix. Si le montant est strictement supérieur, il doit aussi approuver le dépassement sur cette version, en confirmant le seuil lu. La mission conserve la version, l’accord, l’auteur et la date. La décision et l’événement `artisan.choisi` restent dans la même transaction, sans montant dans l’événement. Les deux demandes en cours restent le plafond. Un refus de mission permet de demander un autre devis sans effacer la décision précédente.

Les [scénarios de 00](../app/tests/socle/seuil-delegation.ts) passent par le banc de gestion directe. Le réglage et les deux confirmations côté écran relèvent de la demande distincte de 08. Aucun accès à une agence ni décision automatique.

### 00 · Prix de référence des devis 08-07

Dans [les demandes de l’artisan](../app/src/socle/interventions/acces.ts), le serveur vérifie le compte et l’éligibilité avant chaque lecture. Pour une offre à préparer, le seul poste connu du registre est le forfait TTC de la demande. Les comparables sont les autres devis déposés pour le même métier et la même nature de travaux, dans la même organisation et hors de l’incident courant. Ils doivent avoir un prix accepté par le formulaire. La contrainte unique sur l’organisation et le devis garantit un seul montant par devis, même après un nouvel envoi. Deux devis de même prix comptent séparément.

Sous cinq devis, la réponse ne contient aucun prix proposé. Sinon PostgreSQL renvoie seulement la médiane en centimes. Pour un effectif pair, il prend la moyenne des deux montants centraux et arrondit le demi-centime au centime supérieur. Aucun auteur, identifiant source, échantillon ni effectif ne quitte la base. La lecture n’enregistre rien. Après le dépôt, le prix proposé disparaît. Seul le dépôt explicite émet `devis.envoye`. Les [essais du registre](../app/tests/socle/comparables-devis.ts) vérifient le cloisonnement, les seuils et le rejeu du prix corrigé. Le repère du propriétaire (Q35) reste distinct.

La [page commune des interventions d’essai](../app/src/socle/interventions/devis.tsx) transmet la demande autorisée au [formulaire de 08](../app/src/domaines/08-artisans/devis-modifiable.tsx). Le retour contient la référence de la demande, le montant en centimes et les dates du devis. La commande de dépôt reste celle de 00. Le scénario « devis SQL, la page de l’artisan » vérifie le passage par cette page, la coupure après le dépôt et la relecture du seul prix corrigé par le bailleur. Cette page utilise le banc local. Le guide de prévisualisation reste un parcours fictif distinct.

### 00 · Avis à la clôture pour 08-10

[Le service commun](../app/src/socle/interventions/avis.ts) vérifie la session, l’organisation et les droits sur le dossier. Il contrôle la clôture explicite comme résolu sous le verrou de réouverture et attend la livraison à 08 de `intervention.terminee`. Une facture ou un compte rendu seul ne suffit pas. L’invitation apparaît à la lecture, sans message externe. Une réouverture rend l’ancienne invitation inutilisable. Le bailleur qui a choisi l’artisan et les occupants du dossier ayant validé les travaux, y compris au terme du délai, doivent encore avoir accès au logement. 08 ne lit aucune table de 07.

[La migration](../app/supabase/migrations/20261224212507_socle_avis_missions.sql) rattache chaque ligne de `public.artisan_evaluations` à une seule origine. L’ancienne intervention conserve sa clé étrangère. La mission doit être validée dans la même organisation et attribuée au même artisan. Une seule note par source et intervention, même après retrait. Le calcul historique C-31 compte les deux parcours. Le serveur du banc masque la moyenne sous trois avis non retirés. La supervision examine une contestation par le circuit tracé existant. Le motif d’une note de mission retirée revient uniquement à son auteur.

[Essais du socle](../app/tests/socle/avis-missions.ts) sur données fictives. [Retour](../app/supabase/retours-arriere/20261224212507_socle_avis_missions.retour.sql) avant celui de la validation des missions et uniquement sans avis de mission. La page du banc reste locale. Le formulaire de 08 et son raccordement visuel sont séparés.

### 00 · Exclusions des artisans (08-06)

La nouvelle [commande de supervision](../app/supabase/migrations/20261225101128_socle_exclusions_artisans.sql) reste limitée au banc fictif `gerimmo_ci_socle`. Aucun envoi. Le circuit prévu à [l’article A10](../app/src/app/conditions/artisans/page.tsx#L219) pour l’exclusion doit être traité avant une ouverture réelle ([Q149](../QUESTIONS.md)). La commande vérifie la double authentification du super admin et la dernière décision affichée. Elle verrouille la fiche puis confie la décision à la fonction historique. Le motif reste dans l’historique prévu à cet effet. La trace d’accès ne reprend que la référence de la fiche et le geste. Après perte de la réponse, une répétition identique reste sans double effet. Une autre décision intervenue entre-temps impose de relire la fiche. Une levée laisse en place toute exclusion locale et toute suspension de validation.

Les contrôles historiques sur les interventions sont conservés. Une mission acceptée du nouveau parcours empêche aussi une exclusion tant qu’une facture reste à déposer, à examiner ou à corriger. Une décision locale ne concerne que l’organisation de la mission. L’acceptation reprend le verrou de la fiche et vérifie les deux portées. Aucun domaine ne reçoit l’accès aux dossiers d’une autre organisation.

[Essais du socle](../app/tests/socle/exclusions-artisans.ts) et [retour](../app/supabase/retours-arriere/20261225101128_socle_exclusions_artisans.retour.sql). Le retour technique retire les protections nouvelles après arrêt des commandes et conserve les décisions. L’écran de supervision est traité séparément.

Le raccordement à la [fiche de supervision](../app/src/app/admin/clients/artisans/%5BartisanId%5D/page.tsx) transmet la dernière décision connue au formulaire 08. La fiche et [l’action serveur](../app/src/app/actions/exclusion-artisan.ts) exigent toutes deux le [banc local](../app/src/socle/interventions/banc.ts). Le serveur vérifie la confirmation et les droits de la session puis appelle la commande de la base avec le compte courant. Les [essais de la fiche](../app/tests/supervision-defauts-audit.test.ts) couvrent aussi le refus hors banc. Le [parcours de décision](../app/tests/socle/raccord-exclusion.ts) rejoue un dépôt après perte de réponse et vérifie l’historique sous deux comptes.

### 00 · Préparation des visites de 09 avec 03

09 utilise le [service de réservation](../app/src/socle/visites.ts) de 00. Les [tables privées](../app/supabase/migrations/20261225165721_socle_reservations_visites.sql) `socle.plages_visites` et `socle.demandes_visites` restent isolées par organisation, sans accès direct des rôles de l’application. La référence du lot est contrôlée avec son organisation. Chaque plage proposée par le détenteur du lot porte la référence d’une offre fictive. Deux plages du même bailleur ne se chevauchent pas. Une place ne reçoit qu’une visite active. L’annulation vérifie aussi la visite précise et le compte du bailleur. Un ancien message ne peut donc pas libérer la réservation suivante.

[Contrat des visites](EVENEMENTS.md#visites-de-logement--09-09) et [essais du socle](../app/tests/socle/visites.ts). Les faits circulent uniquement entre 03 et 09. Ni lecture des annonces, ni accès aux dossiers des candidats, ni intervention artisan. Seuls les essais simulent l’émetteur 03 en phase 1 bis. Les écrans, les contrôles d’ouverture de l’annonce, les droits du visiteur et son information restent prévus avec 03 en phase 3.

### Livre fiscal · 05-05 · décision du 28 décembre 2026

Le [raccordement de 00](../app/supabase/migrations/20261228175510_socle_livre_fiscal.sql) conserve les origines de versement et les références dans `socle.sources_livre` et `socle.pieces_livre`. L'API ne dispose d'aucun droit sur ces tables. Les vérifications de 05 portent sur la source figée, même si le versement a été annulé avant la livraison. Aucune mise à jour des écritures existantes. Les faits déjà en file sont repris seulement sur concordance du paiement et des imputations.

Le propriétaire lit les liens dans `fiscal_loyers_rapproches` et le détail dans la vue `fiscal_controles_livre` avec ses droits ordinaires. Le [contrôle](../app/src/socle/controle-livre.ts) exige une lecture complète avant de regrouper les pièces et leurs inverses. Q73 reste fermée. Le contrôle porte uniquement sur les loyers rapprochés. Il ne remplace ni le journal complet ni la déclaration.

[Retour à vide](../app/supabase/retours-arriere/20261228175510_socle_livre_fiscal.retour.sql) après arrêt des traitements. Dès qu'une source ou un lien existe, conserver les données et corriger en avant. Les [essais SQL](../app/tests/socle/livre-fiscal.ts) couvrent notamment ce refus, la reprise après interruption, le double envoi et l'isolation.

### Références SCI · 06-03 · décision du 29 décembre 2026

Le [raccordement de 00](../app/supabase/migrations/20261228235347_socle_livraison_sci.sql) conserve dans `public.sci_references` le fait livré, la référence et le lot dans la même organisation. Seul le propriétaire direct, hors traversée de supervision, peut lire les références d'écritures qu'il voit déjà. Les références de signature restent privées. Aucun rôle applicatif ne peut écrire dans cette table ni exécuter les deux fonctions internes.

Le [serveur de 00](../app/src/socle/controle-sci.ts) relit les références, les mouvements, les détentions et les exercices sous les droits de l'utilisateur. Il refuse une lecture incomplète ou une annulation antérieure au loyer. Une période ambiguë sur l'une des deux lignes écarte la paire du total et laisse une alerte. 06 reçoit uniquement les copies privées prévues par [R1 et R3](domaines/06-sci/SPEC.md).

[Retour à vide](../app/supabase/retours-arriere/20261228235347_socle_livraison_sci.retour.sql) après arrêt des traitements. Dès la première référence, corriger en avant. Les [essais SQL](../app/tests/socle/livraison-sci.ts) vérifient le refus, la reprise, l'isolation et le rattrapage.

### Offres de location · 00 pour 03-14 · 29 décembre 2026

Le [raccordement de 00](../app/supabase/migrations/20261229152136_socle_projection_offres.sql) garde sous RLS dans le schéma privé `socle` les copies versionnées `fiches_location` et la projection `offres_location` de 03. Aucun rôle API ne peut les lire ou écrire. L’organisation, le lot et le fait de vacance doivent concorder. Un seul cycle non clôturé par lot. Les dates, révisions et références des faits restent distinctes. Les anciens écrans ne sont pas basculés.

Le [contrat des événements](EVENEMENTS.md) ajoute une correction sans enrichir les anciens faits. Après arrêt des traitements, [retour à vide](../app/supabase/retours-arriere/20261229152136_socle_projection_offres.retour.sql) uniquement. Le retour conserve le journal et les événements. Dès la première copie ou offre, corriger en avant. Les [essais SQL](../app/tests/socle/projection-offres.ts) couvrent notamment les droits, la reprise et la corrélation.

### 03 et 09 · Réservation de visite · 29 décembre 2026

00 conserve dans [deux tables privées](../app/supabase/migrations/20261229172050_socle_acces_visites.sql) le droit révocable pour un compte et une offre (`socle.acces_visites`) et le lien du fait avec une éventuelle réservation précédente (`socle.intentions_visite`). RLS active et aucun droit direct. Ni adhésion à l’organisation du bailleur ni accès à la candidature. Les [contrôles serveur](../app/src/socle/demande-visite.ts) permettent uniquement les essais fictifs du banc local en attendant Q127.

Le verrou du lot protège la décision du planning. La confirmation et l’annulation de l’ancienne place partagent une transaction. Les messages du fil privé reposent sur les livraisons de 03, sans copie des contacts. [Retour à vide](../app/supabase/retours-arriere/20261229172050_socle_acces_visites.retour.sql) avant les offres et le planning. Corriger en avant dès le premier droit ou la première intention.

### 12 et 03 · Transmission au propriétaire · 29 décembre 2026

Les [révisions de transmission](../app/supabase/migrations/20261229191301_socle_projections_candidatures.sql) de 12 sont isolées dans `socle.projections_candidatures`. 03 suit dans `socle.selections_location` une référence par candidature, avec numéro stable par offre, état et version livrée. Une seule candidature peut être retenue par offre. Les agrégats restent sur la révision, sans recopier les pièces. Aucun compte de l’API ne peut accéder aux deux tables sous RLS. Le [lecteur du socle](../app/src/socle/lecture-candidatures.ts) vérifie la détention du lot, l’offre et la dernière révision. Le partage doit encore être autorisé à la consultation. Les usages réels restent fermés en attente de Q127, sans échéance inventée.

Arrêter les livraisons avant le [retour à vide](../app/supabase/retours-arriere/20261229191301_socle_projections_candidatures.retour.sql). Le jouer avant les accès de visite. Il rétablit le contrat précédent en préservant les faits. Corriger en avant dès la première projection.

### 00 · Fin de la comparaison des candidatures · 30 décembre 2026

La [migration des échéances](../app/supabase/migrations/20261230002608_socle_echeances_candidatures.sql) ajoute deux dates facultatives à chaque projection privée, sans changer l’accès. La projection existe même si la livraison à 03 a échoué. L’échéance de comparaison est distincte de celle d’une éventuelle preuve de sélection. Aucun délai par défaut.

Le [service interne](../app/src/socle/conservation-candidatures.ts) est fermé hors du banc SQL fictif. La source autorisée de 00 doit fournir une date pour l’organisation, l’offre, la candidature et son premier événement. La date s’applique à toutes les révisions et ne peut pas être prolongée par un rejeu. À échéance, la lecture, une nouvelle transmission et une sélection sont refusées, même avant le passage d’effacement.

Sur le banc, relancer `effacerProjectionsEchues` pour l’organisation concernée jusqu’à épuisement des lots de 64 offres. Chaque offre est traitée dans une transaction. Une panne laisse les dates en place pour la reprise. La passe efface ressources, rubriques, mode et référence de partage. Elle conserve les dates, les états, les références techniques de rapprochement et le choix humain. Elle ne modifie ni les pièces sources, ni l’historique des visites. Les durées, finalités et preuves minimales restent à confirmer dans [Q127](../QUESTIONS.md). Aucun traitement réel planifié.

Pour revenir en arrière, arrêter ce service et appliquer le [retour protégé](../app/supabase/retours-arriere/20261230002608_socle_echeances_candidatures.retour.sql) avant celui des projections. Dès qu’une date a été enregistrée, corriger en avant pour conserver la preuve.
