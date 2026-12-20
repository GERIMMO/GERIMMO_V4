# Contrat v1

Un fait passé par organisation. Les numéros correspondent à ARCHITECTURE.md. Un destinataire est une cible future, jamais une autorisation de paiement, de choix de personne ou de transmission de données personnelles. Le domaine émetteur valide l’action et l’appartenance des objets avant émission. Les identifiants UUID opaques servent à corréler les projections, sans droit de lecture des tables sources. Ajouter par contrat versionné les valeurs métier nécessaires avant de brancher les domaines.

| Fait | Émetteur | Écouteurs | Données obligatoires (UUID) |
|---|---|---|---|
|bail.signe|01|02,03,04,05,06,11|bail_id,lot_id|
|loyer.recu|01|01,02,05|encaissement_id,bail_id|
|quittance.emise|01|02|quittance_id,bail_id|
|ecriture.creee|05|06|ecriture_id|
|incident.signale|07|08,09|incident_id,lot_id|
|intervention.planifiee|09|07,08|intervention_id,creneau_id|
|facture.validee|08|01,05,07|facture_id,intervention_id|
|conge.enregistre|01|03,09,11|conge_id,bail_id|
|edl_sortie.signe|01|01,11|edl_id,bail_id|
|depot.restitue|01|02,05|restitution_id,bail_id|
|lot.vacant|01|03,11|lot_id|
|candidat.inscrit|12|03|candidat_id|
|candidature.retenue|03|01,04,12|candidature_id,lot_id|

## Exécution

Dans la transaction du fait, le serveur appelle socle.emettre(organisation, type, cle, donnees). La clé stable représente l’action métier (par exemple l’UUID de l’encaissement), jamais une tentative. L’enveloppe conserve id UUID, organization_id, type, version, emetteur, cle, donnees JSON strictes et cree_le en UTC à la lecture. Une répétition identique rend le même id. Un contenu différent avec la même clé est rejeté. La création réserve automatiquement une livraison et journalise l’attente pour chaque écouteur.

Le serveur appelle traiterUneLivraison(pool, organisation, domaine, type, action) pour les couples branchés. Une transaction prend la plus ancienne livraison disponible, ignore les lignes verrouillées, exécute les écritures SQL de l’action puis enregistre le succès. Utiliser uniquement le client fourni, sans commit interne. Une erreur annule ces écritures et journalise l’échec. Une interruption avant commit libère le travail. Pas de garantie d’ordre global. Pour un effet externe, enregistrer une intention transactionnelle avec clé id + domaine et exiger la déduplication du fournisseur.

### Encaissement en gestion directe sur banc isolé

Le service serveur `app/src/socle/encaissements.ts` reçoit le pool SQL de confiance de 00 et une commande de paiement constaté. Le compte vient de la session Supabase vérifiée. Le serveur contrôle et verrouille l’adhésion, l’organisation, le bail et la détention du lot liée à la personne du compte. Il écrit le paiement sous le rôle authentifié avec RLS. Seul le serveur accède ensuite à la file privée dans la même transaction.

La clé UUID de la commande est à la fois `encaissements.cle_envoi` et la clé de `loyer.recu` dans l’organisation. Le montant entier en centimes, le bail, la date civile et le mode doivent être identiques au rejeu. Le serveur rend les deux identifiants déjà enregistrés. En cas de conflit, de saisie historique sans fait correspondant ou d’échec avant validation de la transaction, il ne conserve aucune nouvelle écriture. Réutiliser la clé initiale après une réponse perdue.

Le contrat v1 transporte uniquement les deux références prévues. Aucun branchement au formulaire historique à cette étape. Les reçus courants du banc proviennent du mécanisme historique. La conservation des pièces par versement, la désignation d’un appel et le traitement des livraisons restent à raccorder avant la recette du parcours.

## Reprise par 00 sur banc isolé

Accès serveur SQL de confiance seulement. Aucune API publique. Consulter socle.journal par organization_id, evenement_id et domaine, trié par numero. Corriger la cause et appeler dans une session d’exploitation nominative

    select socle.reprendre(:organisation, :evenement, :domaine, :reference_ticket);

Seul un échec peut revenir en attente. L’opérateur SQL et le ticket restent au journal, sans contenu métier. Relancer le même consommateur et vérifier le succès et le compteur. Une erreur d’infrastructure qui annule la transaction entière laisse la livraison en attente. Aucun abonnement métier actif ni tâche périodique avant la discussion de raccordement 00. Les files ne doivent pas être purgées sans conserver les clés.

## Vérification préalable des états du journal

Avant le premier passage ou le rejeu de la migration `20261219232435_socle_etats_journal.sql`, vérifier les lignes historiques sur le banc isolé, après suspension des traitements.

    select count(*) as etats_inconnus from socle.journal
    where etat not in ('attente', 'succes', 'echec', 'reprise');

Le résultat doit être zéro. Sinon, suspendre la migration et faire examiner l’origine des écarts par 00, sans effacer ni réécrire le journal. La contrainte contrôle aussi les lignes existantes lors de son ajout.

## Retour arrière sans perte

1. Arrêter les producteurs, puis les consommateurs après la fin des transactions en cours. Avant le premier raccordement, aucun de ces services n’est actif.
2. Revenir à la version applicative précédente. Garder le schéma privé, ses droits, les faits, les clés de déduplication et le journal de la migration 20261218220000. Ne pas supprimer ni rejouer les événements.
3. Si la contrainte sur les états est en cause, retirer uniquement cette contrainte avec [le retour dédié](../app/supabase/retours-arriere/20261219232435_socle_etats_journal.retour.sql). Vérifier que les états existants sont connus avant de [réappliquer le contrôle](../app/supabase/migrations/20261219232435_socle_etats_journal.sql).
4. Avant de redémarrer, comparer les identifiants, les états et les compteurs d’essais à ceux relevés à l’arrêt. Reprendre les consommateurs, puis les producteurs. Une livraison réussie reste acquise. Une livraison en attente reste disponible. Un échec exige une reprise nominative.

Le test PostgreSQL de `app/tests/socle-evenements.test.ts` vérifie le retour et le rejeu de la contrainte sur le banc jetable, la conservation de la trace et le refus d’un deuxième traitement réussi.
