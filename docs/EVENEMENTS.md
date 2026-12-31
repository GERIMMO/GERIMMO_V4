# Contrat v1

Un fait passé par organisation. Les numéros correspondent à ARCHITECTURE.md. Un destinataire est une cible future, jamais une autorisation de paiement, de choix de personne ou de transmission de données personnelles. Le domaine émetteur valide l’action et l’appartenance des objets avant émission. Les identifiants UUID opaques servent à corréler les projections, sans droit de lecture des tables sources. Ajouter par contrat versionné les valeurs métier nécessaires avant de brancher les domaines.

| Fait | Émetteur | Écouteurs | Données obligatoires (UUID) |
|---|---|---|---|
|bail.signe|01|02,03,04,05,06,11|bail_id,lot_id|
|loyer.recu|01|01,02,05|encaissement_id,bail_id|
|quittance.emise|01|02|quittance_id,bail_id|
|ecriture.creee|05|06|ecriture_id|
|incident.signale|07|08,09|incident_id,lot_id|
|incident.rattache|07|09|incident_id,bail_id|
|incident.qualifie|07|08|incident_id,qualification_id|
|artisan.choisi|08|07,09|incident_id,qualification_id,devis_id,artisan_id,intervention_id|
|intervention.acceptee|08|07,09|incident_id,intervention_id|
|intervention.refusee|08|07,09|incident_id,intervention_id|
|creneau.libere|09|07,08|intervention_id,creneau_id|
|intervention.planifiee|09|07,08|intervention_id,creneau_id|
|intervention.demarree|08|09|intervention_id,creneau_id|
|devis.envoye|08|07|incident_id,qualification_id,devis_id|
|compte_rendu.depose|08|07|intervention_id,creneau_id|
|compte_rendu.a_reexaminer|08|07|intervention_id,creneau_id|
|intervention.terminee|07|08|intervention_id,compte_rendu_id|
|facture.validee|08|01,05,07|facture_id,intervention_id|
|conge.enregistre|01|03,09,11|conge_id,bail_id|
|edl_sortie.signe|01|01,11|edl_id,bail_id|
|depot.restitue|01|02,05|restitution_id,bail_id|
|lot.vacant|01|03,11|lot_id|
|fiche_location.actualisee|01|03|fiche_id,lot_id|
|candidat.inscrit|12|03|candidat_id|
|candidature.actualisee|12|03|projection_id,candidature_id,offre_id|
|candidature.retenue|03|01,04,12|candidature_id,lot_id|
|visite.demandee|03|09|demande_id,offre_id,creneau_id,candidat_id|
|visite.planifiee|09|03|demande_id,visite_id,creneau_id|
|visite.indisponible|09|03|demande_id,creneau_id|
|visite.annulee|09|03|demande_id,visite_id,creneau_id|

## Intervention en gestion directe

Extension du 21 décembre 2026. Les treize faits initiaux restent inchangés. Les six ajouts suivent la version 1. Cette section définit les conditions de publication que chaque tâche métier doit faire respecter. Déclarer un type dans la file ne réalise aucune action utilisateur.

1. **Signalement.** 07 publie `incident.signale` avec pour clé l’incident. Si un bail a été vérifié sur ce lot, 07 publie aussi `incident.rattache` avec la même clé, dans un autre type. Un dossier de lot ambigu reste sans rattachement. 09 doit vérifier le bail, le lot et l’accès actuel du locataire avant de proposer un rendez-vous. Un `conge.enregistre` commande un réexamen des droits.
2. **Qualification.** Après imputation motivée du bailleur, 07 publie `incident.qualifie` avec pour clé la qualification. 08 attend aussi le signalement. Ni l’un ni l’autre ne désigne une personne. La motivation et les photos restent privées.
3. **Choix.** Le bailleur habilité retient explicitement un devis valide, sur la qualification vérifiée. 08 lie en une transaction le devis, l’artisan et une seule intervention à l’incident. La clé de `artisan.choisi` est l’intervention. Seul l’artisan choisi peut répondre. 08 publie exactement une des deux réponses `intervention.acceptee` ou `intervention.refusee` avec la même clé métier. Le refus est définitif pour cette intervention. Un nouveau choix crée une autre intervention.
4. **Rendez-vous.** 09 attend le choix et l’acceptation concordants. Pour le premier rendez-vous, le croisement des disponibilités réserve automatiquement la première plage commune libre. Les disponibilités individuelles ne quittent pas 09. La clé de `intervention.planifiee` est le créneau confirmé. Sa référence est unique et jamais réutilisée. Annuler publie `creneau.libere` pour ce créneau. Déplacer publie dans une seule transaction la libération de l’ancien et la confirmation du nouveau. Une demande de report seule ne change rien. 07 et 08 gardent la trace de chaque libération, qui prime sur toute confirmation tardive du même créneau.
5. **Facture.** Après intervention terminée et vérification humaine de la version déposée, 08 publie `facture.validee` avec pour clé la facture. 07 rattache ce fait à l’intervention choisie. 01 conserve une seule référence de dépense. Aucune écriture de paiement.

Les identifiants sont propres à l’organisation. Un prérequis reçu en retard impose d’attendre ou de reprendre la livraison en échec avec un ticket. L’ordre d’arrivée seul ne suffit pas à autoriser une transition. Les émetteurs vérifient les liens et l’exclusivité des décisions sous verrou. Le contrôle de forme par `socle.emettre` ne vérifie ni les droits de la personne ni l’existence des objets.

### Démarrage de la mission

Le vingtième fait de la version 1, `intervention.demarree`, complète les six ajouts précédents. Seul l’artisan retenu ayant accepté la mission peut la démarrer. L’intervention est la clé, la référence du créneau doit être celle de l’unique confirmation active. 08 et 09 sérialisent le démarrage et le retrait sur le fait de confirmation. Une libération déjà émise vers 08 interdit le démarrage, même avant sa livraison. Un démarrage déjà émis vers 09 interdit le retrait. La lecture de ces messages est limitée au destinataire concerné dans le socle.

Arrêter 08 et 09 avant tout retour. Revenir d’abord sur [le suivi à vide](../app/supabase/retours-arriere/20261221161647_socle_suivi_missions.retour.sql), puis [le démarrage](../app/supabase/retours-arriere/20261221161629_socle_demarrage_intervention.retour.sql) pour retrouver les dix-neuf faits précédents.

Pour revenir aux treize faits, arrêter les traitements de la nouvelle chaîne puis appliquer le [retour](../app/supabase/retours-arriere/20261221150606_socle_contrat_intervention.retour.sql). Les traces restent en place. Réappliquer la migration avant toute reprise de ces traitements.

## Exécution

Dans la transaction du fait, le serveur appelle socle.emettre(organisation, type, cle, donnees). La clé stable représente l’action métier (par exemple l’UUID de l’encaissement), jamais une tentative. L’enveloppe conserve id UUID, organization_id, type, version, emetteur, cle, donnees JSON strictes et cree_le en UTC à la lecture. Une répétition identique rend le même id. Un contenu différent avec la même clé est rejeté. La création réserve automatiquement une livraison et journalise l’attente pour chaque écouteur.

Le serveur appelle traiterUneLivraison(pool, organisation, domaine, type, action) pour les couples branchés. Une transaction prend la plus ancienne livraison disponible, ignore les lignes verrouillées, exécute les écritures SQL de l’action puis enregistre le succès. Utiliser uniquement le client fourni, sans commit interne. Une erreur annule ces écritures et journalise l’échec. Une interruption avant commit libère le travail. Pas de garantie d’ordre global. Pour un effet externe, enregistrer une intention transactionnelle avec clé id + domaine et exiger la déduplication du fournisseur.

### Encaissement en gestion directe sur banc isolé

Le service serveur `app/src/socle/encaissements.ts` reçoit le pool SQL de confiance de 00 et une commande de paiement constaté. Le compte vient de la session Supabase vérifiée. Le serveur contrôle et verrouille l’adhésion, l’organisation, le bail et la détention du lot liée à la personne du compte. Il écrit le paiement sous le rôle authentifié avec RLS. Seul le serveur accède ensuite à la file privée dans la même transaction.

La clé UUID de la commande est à la fois `encaissements.cle_envoi` et la clé de `loyer.recu` dans l’organisation. Le montant entier en centimes, le bail, la date civile et le mode doivent être identiques au rejeu. Le serveur rend les deux identifiants déjà enregistrés. En cas de conflit, de saisie historique sans fait correspondant ou d’échec avant validation de la transaction, il ne conserve aucune nouvelle écriture. Réutiliser la clé initiale après une réponse perdue.

Le contrat v1 transporte uniquement les deux références prévues. Le formulaire historique reste inchangé. La désignation d’un appel reste à raccorder avant la recette du parcours.

### Livraison de `loyer.recu` à 01

Sur le banc, le service de 00 lit la couverture réelle de chaque appel avant et après le versement, dans la transaction du producteur. Il réutilise le calcul historique qui tient compte des aides et des congés. Dans `socle.imputations_loyer`, chaque ligne fige la part reçue sur un appel et son solde après ce versement. Un excédent devient une seule ligne de crédit sans appel. Une répétition de la commande ne recalcule aucune ligne.

Le serveur de 00 appelle `livrerLoyer(pool, organisationId)` sur le banc. La livraison verrouillée par `traiterUneLivraison` vérifie les références de l’organisation, la clé, la date et la somme des parts. Si le contrôle échoue, aucune pièce du versement n’est préparée. Après correction, utiliser le ticket de reprise décrit ci-dessous. Le journal garde la trace pour 01, les files des autres destinataires restent intactes.

Le solde figé détermine la nature de la pièce à préparer. Un versement de 300 € suivi de 600 € sur 900 € laisse un reçu de 300 € et une ligne de solde de 600 € qui donne droit à la quittance du **terme entier de 900 €**. Le montant de cette dernière ligne seul ne doit jamais servir de total de quittance. Une seule ligne par appel peut préparer la quittance.

### Émission et remise de la quittance sur le banc de 00

1. Après la livraison à 01, appeler `archiverPiece` avec l’organisation et l’identifiant de la répartition. Si les informations de la pièce manquent, corriger la fiche puis rappeler avec les mêmes références. Une pièce déjà archivée garde son contenu initial.
2. Seule la pièce finale déclenche `quittance.emise` dans la transaction d’archivage. La clé métier est l’identifiant de la quittance existante de 01. Les seules données transmises sont `quittance_id` et `bail_id`. La remise est suivie séparément. Préparer le papier sans accord numérique daté ou si l’accord est retiré avant la réservation de l’envoi.
3. Pour une remise numérique, `remettrePiece` réserve la pièce et appelle le fournisseur fictif avec l’identifiant stable du document. Si la remise échoue ou reste en cours plus de 15 minutes, un opérateur de 00 contrôle le journal, appelle `reprendreRemise` avec l’organisation, le même document et un ticket technique, puis relance `remettrePiece`. Le fournisseur doit reconnaître la clé même après une perte de réponse. Une ancienne tentative ne peut plus clôturer la nouvelle.

Suspendre l’archivage et les remises avant le [retour de la migration des archives](../app/supabase/retours-arriere/20261220184030_socle_archives_loyer.retour.sql). Le retour exige deux tables vides. Si des pièces existent, conserver les tables et revenir au code antérieur, puis rapprocher les remises du journal avant toute reprise.

### Recette R1 à R4 de 01

Sur la copie jetable, après l’enregistrement d’un paiement, le serveur de 00 appelle `traiterLoyers`. Une passe traite une livraison `loyer.recu` de 01 et retrouve les pièces non finalisées ou en attente pour la même organisation. Une nouvelle passe reprend le travail interrompu entre deux étapes. La reprise d’une remise en échec nécessite toujours un ticket. Une tentative déjà réussie ne repart jamais.

Le [parcours navigateur et SQL](../app/tests/domaines/01-location/recette-paiement.test.ts) reproduit le double envoi, la perte de réponse, les livraisons inversées et le retrait d’un accès après affichage. Il vérifie le journal des deux paiements et de la remise, le contenu téléchargé et le refus de lecture et d’insertion sous le rôle SQL `authenticated`. La CI exige que ce test soit effectivement exécuté sur `gerimmo_ci_socle`. Seules les sessions, l’accord du scénario et le prestataire sont fournis par le banc. Aucun abonnement périodique ni route publique ne démarre avec ce test.

La migration `20261220170247_socle_imputations_loyer.sql` est rejouable. Suspendre producteur et consommateur avant tout retour. Le [retour SQL](../app/supabase/retours-arriere/20261220170247_socle_imputations_loyer.retour.sql) exige une table vide et refuse toute perte de données. Si des lignes existent, conserver la table et revenir au code antérieur en gardant ce circuit suspendu jusqu’à réconciliation. Aucun rattrapage automatique des paiements antérieurs.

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

## Devis et fin de travaux · extension du 22 décembre 2026

Chaque envoi fait partie de la transaction de son émetteur. Les quatre lignes du contrat v1 ci-dessus ont des champs UUID obligatoires et exclusifs. Seuls les comptes habilités voient les documents dans leur espace. Aucune photo, identité, justification, description ni somme dans ces messages ou dans le journal.

1. Lors du dépôt du devis par l’artisan sollicité, 08 émet `devis.envoye` une fois par devis. 07 rapproche le dossier et sa qualification. L’offre ne devient pas visible du locataire. Sa réception ne choisit personne.
2. Après démarrage, 08 contrôle la photo après travaux et le compte rendu. Il produit **une seule** des deux variantes de dépôt, avec l’intervention comme clé. `compte_rendu.depose` indique une cause inchangée. `compte_rendu.a_reexaminer` signale un changement de cause au bailleur. Un second dépôt différent est refusé. Le type permet de déclencher le réexamen sans transmettre le diagnostic privé.
3. 07 vérifie le choix, l’acceptation et l’unique créneau confirmé encore actif. Il conserve l’identifiant du fait de dépôt et l’heure de sa première réception. Un compte rendu arrivé trop tôt reste en échec. Distribuer les préalables manquants puis reprendre avec un ticket. Un doublon ne change ni l’heure ni le diagnostic.
4. Après validation des travaux dans 07, `intervention.terminee` renvoie à 08 la référence de l’intervention (clé) et celle du message de dépôt accepté (`compte_rendu_id`). 08 vérifie son propre envoi, le créneau et la fin effective. Il conserve un seul retour. Le contrat seul ne déclenche pas la validation. Le service de réponse du locataire relève de 11/20.
5. Le signal de fin, la clôture du dossier, le contrôle d’une facture et le paiement sont distincts. Aucune autorisation financière ne découle de cet échange. Les échanges antérieurs sans compte rendu conservent leur suivi de facture.

### Décision d’essai de 07 · 11/20

Sur le banc local uniquement, la transaction du dernier accord des occupants ou du traitement des silences échus émet `intervention.terminee`. La réponse reste enregistrée dans 07. 08 ne reçoit ni les noms, ni les motifs, ni la liste des occupants, ni leur mode de réponse. Les réserves et les changements du groupe suspendent l’émission. Voir [07-07](domaines/07-incidents/SPEC.md) et [Q143](../QUESTIONS.md).

## Visites de logement · 09-09

La réservation d’une visite ne choisit pas le futur locataire. Les créneaux de visite sont distincts des interventions d’artisans. Aucune adresse, coordonnée, pièce ou information financière dans les faits.

1. Après contrôle de l’offre ouverte et du candidat, 03 émet `visite.demandee`. Sa clé est `demande_id`. Le serveur déduit la référence opaque du candidat de sa session et de l’accès accordé pour cette seule annonce. Aucun droit sur le dossier. Pour déplacer une visite, 00 lie la demande à la visite antérieure de cette personne dans la même transaction, sans ajouter de champ au fait.
2. À réception, 09 vérifie l’organisation, la plage, l’offre et le droit de visite toujours actif, puis fait contrôler les droits actuels du bailleur sur le lot par 00. Une référence incohérente donne un échec traçable et reprenable. Une place déjà prise ou passée donne une réponse métier `visite.indisponible` à 03. Pour une place libre, 09 réserve et envoie `visite.planifiee` à 03. Les deux réponses possibles utilisent la clé de la demande. La décision et son émission sont enregistrées ensemble.
3. Le déplacement exige la même visite encore active et la nouvelle place libre. Il libère et réserve ensemble. Une réponse négative conserve la première réservation. Une panne annule les deux opérations.
4. Le bailleur habilité ou le visiteur concerné peut annuler une visite future. 09 libère la place et émet `visite.annulee` vers 03 avec `visite_id` pour clé. Le rejeu d’une ancienne demande ne réserve jamais de nouveau. Une nouvelle tentative nécessite une autre clé. Aucun message d’intervention n’est produit.

Le [service de 00](../app/src/socle/visites.ts) traite jusqu’à 64 demandes puis 64 réponses par passe. La livraison réussie à 03 vaut avis dans le fil privé du candidat. Une annulation reste prioritaire sur une confirmation tardive. Après correction de la cause, appeler `socle.reprendre` avec le ticket, la référence du fait, son organisation et le domaine en échec, puis `traiterVisites`. Q127 reste ouverte. Banc SQL isolé uniquement, aucun envoi réel.

### Livre du propriétaire · 05-05 · 28 décembre 2026

Les quatre messages v1 de 05 gardent leurs champs et leurs destinataires. Le [serveur de livraison](../app/src/socle/livraison-livre.ts) contrôle l'organisation et les preuves déjà enregistrées par 00. Il rattache `bail.signe` au lot, `facture.validee` à l'intervention et `depot.restitue` au bail. Ces trois références ne déclenchent aucune écriture de paiement.

Sur un versement identifié du propriétaire direct, le déclencheur fige la source au moment de `loyer.recu`. Le formulaire historique a déjà produit ses pièces en base. Il rapproche la recette dans la transaction du versement. Pour la commande avec imputations, le serveur livre séparément après validation. Les deux chemins retrouvent la ligne d'origine sans la recréer. Le lien et `ecriture.creee` sont enregistrés ensemble. La clé de sortie est la référence de cette ligne. Seule `ecriture_id` part vers 06.

Un échec de rapprochement annule le lien et l'émission. La trace d'échec ne contient pas le message d'erreur. Après correction, l'opérateur utilise `socle.reprendre` pour 05 avec le ticket, puis la passe privée `traiterLivre` reprend les livraisons en attente de l'organisation, au plus 64 à la fois. Une réussite ne repart pas. Une ancienne saisie sans événement reste dans le journal historique.

### SCI · 06-03

00 livre à 06 les deux événements v1 sans changer leur contenu. Pour `bail.signe`, l'archive du bail signé doit confirmer le fait, le bail et son lot dans la même organisation. Aucun montant ne provient de la signature. Pour `ecriture.creee`, la clé est celle de la recette. Le lien du livre et la source du versement doivent confirmer la ligne. Un ancien bail sans signature enregistrée peut donc être pris en compte.

La migration traite aussi les livraisons de ce circuit encore en attente. En cas de panne, le paiement ou le bail reste enregistré et la livraison échouée est tracée sans message brut. Après correction, l'opérateur appelle `socle.reprendre` avec l'organisation, le fait, la cible `06` et le ticket. La trace de reprise déclenche immédiatement une nouvelle tentative sous verrou. Une référence déjà livrée n'est jamais ajoutée deux fois.

### Mise en location · 03-14 · Contrat de projection du 29 décembre 2026

Les deux faits `lot.vacant` et `bail.signe` restent inchangés. Le premier désigne le cycle d’occupation par sa clé. Pour le second, 00 vérifie le bail suivant de ce cycle et l’exemplaire signé du même bail sur le même lot. Sans ce lien, une signature reste en attente. L’arrivée du lien relance les livraisons. Une référence contradictoire provoque un échec reprenable.

01 transmet par 00 `fiche_location.actualisee` en version 1, une fois par vacance et révision source. Sa clé est `fiche_id`. La [copie privée v1](../app/src/socle/fiche-location.ts) porte la référence de vacance, la révision, la date de la fiche, le logement sans adresse précise, les références de médias autorisés, la date cible du bail, le diagnostic, les contrôles de loyer et les mentions applicables. Une source qualifiée relue sous verrou fournit ces données. Seuls les deux UUID circulent dans le fait.

À réception, 03 reprend les contrôles à la date du traitement. Une correction plus ancienne ne modifie rien. Deux contenus distincts de même révision sont refusés à la source. Une correction invalide retire l’aperçu publiable et suspend une annonce ouverte. Ni ouverture automatique d’un brouillon ni réouverture d’une offre retenue ou clôturée. Les contrôles sont aussi rejoués avant une sortie par 03. Les échéances et corrections de la source doivent être transmises sous une nouvelle révision.

La [livraison](../app/src/socle/livraison-offres.ts) traite jusqu’à 64 faits par passe, chacun dans sa transaction. Après un échec, corriger la cause, appeler `socle.reprendre` avec l’organisation, l’événement, le domaine `03` et un ticket, puis `traiterOffres`. Aucune notification, diffusion ni ouverture des candidatures en attente de Q127.

## Dossiers de location · 29 décembre 2026

`candidat.inscrit` de 12 reçu par 03 reste un accusé de réception. Il ne crée ni dossier ni droit de lecture. `candidature.actualisee` en version 1 relie une candidature à son offre et à une révision privée. Clé `projection_id`. Aucun lien de consultation, document, montant ou nom dans le message.

- La [source de 12 simulée par 00](../app/src/socle/transmission-candidatures.ts) confirme la visite effectuée, la portée et l’accord de partage. La visite doit aussi être réservée par ce compte, terminée et non annulée dans le planning. La première transmission est active et porte la révision 1. Les corrections portent une révision strictement supérieure. Même révision et même contenu redonnent le même fait.
- Une révocation coupe la consultation. La ligne reste à compléter, sans rejet. Le retrait empêche une nouvelle sélection. Une mise à jour en attente rend immédiatement l’ancienne copie inaccessible. Une révision dépassée ne peut ni rétablir un partage ni remplacer un choix humain. La livraison n’émet jamais `candidature.retenue`.
- Chaque livraison à 03 est isolée. Après correction de la cause, demander la reprise avec `socle.reprendre` en précisant l’organisation, le fait, le domaine 03 et le ticket, puis [relivrer ce seul fait](../app/src/socle/livraison-candidatures.ts). Q127 reste ouverte. Essais fictifs locaux uniquement.

## Confirmation du bailleur · 29 décembre 2026

Sur le banc fictif uniquement, [la confirmation du propriétaire](../app/src/socle/selection-location.ts) vérifie ses droits sous verrou et relit le cycle de vacance, la version de l’annonce et celle du dossier. Une correction en attente bloque le choix périmé. Le classement ne déclenche rien. Q127 reste fermée hors essais.

Le choix, son auteur, l’heure, le passage de l’offre à l’état retenu et `candidature.retenue` sont enregistrés ensemble. Le fait v1 prend pour clé l’UUID de la sélection, avec les deux seules références de la candidature et du lot. Les trois livraisons à 01, 04 et 12 commencent en attente. Après une panne avant validation, le propriétaire peut confirmer de nouveau. Si seule la réponse a été perdue, la même confirmation par le même auteur habilité retrouve le fait sans rouvrir le dossier, sans nouvel envoi et sans remplacement de la personne choisie.

## Diffusion sur partenaires fictifs · 29 décembre 2026

Le [service d’essai](../app/src/socle/diffusion-location.ts) est fermé hors du banc local. Il réserve les opérations dans le suivi privé de l’offre. La publication porte la référence du fait de fiche et la clé de 03 par destination, opération et version. L’annonce et les accords sont relus avant l’essai. Un export seul ne justifie aucun retrait.

La même transaction enregistre le choix humain, [réserve les retraits](../app/src/socle/fermeture-location.ts) et annule les seules visites futures encore réservées. Les retraits prennent la référence de `candidature.retenue` et la clé de 03 par sélection, destination, opération et version. Même une publication sans réponse peut avoir été acceptée. Chaque visite annulée produit son propre `visite.annulee` selon le contrat existant.

Après validation, les avis vont dans le fil privé et le simulateur traite les retraits. Le suivi de chaque action conserve les heures, états, une référence opaque ou un motif neutre. Pour reprendre, rappeler `diffuserSurBanc` sur la version encore ouverte ou `reprendreRetraits` après choix. Le simulateur doit reconnaître la même clé. Les confirmations acquises ne sont pas rejouées. Aucun nouvel événement de choix, aucun envoi réel. Les avis en échec se reprennent selon la procédure des visites.
