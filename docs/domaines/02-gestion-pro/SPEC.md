# 02 · Gestion professionnelle sous mandat

Proposition du 19 décembre 2026 pour la phase 4. La documentation porte le nom `02-gestion-pro` de la fiche. Le code et ses tests gardent le dossier `02-agences` attribué par [l’architecture](../../ARCHITECTURE.md). Référence de travail sur `socle` au commit `0fe1de2`.

L’agence doit pouvoir expliquer au mandant, lot par lot, ce qu’elle a reçu, retenu et reversé. On conserve les écrans et documents existants quand ils conviennent. Deux repères fonctionnels guident le périmètre, la [gestion en agence](https://www.qalimo.fr/logiciel-agence-immobiliere/) et la [reprise de données](https://www.ublo.immo/blog/changer-logiciel-gestion-locative). Aucun portail supplémentaire, aucun ordre bancaire.

## Parcours et commandes

### Administrateur d’agence

1. Dans **Administration → Équipe**, ouvrir l’organisation active et utiliser **Attribuer un rôle** via le service existant de 00. Dans **Portefeuille**, filtrer les mandats sans titulaire et utiliser **Confier à un agent**. Seuls les agents actifs de cette agence sont proposés. Sans titulaire, seul l’administrateur suit le dossier.
2. Dans **Mandats → Nouveau mandat**, rechercher une personne existante. **Ajouter un lot** autant de fois que nécessaire, même dans plusieurs biens. Saisir dates, taux par ligne, assiette contractuelle, jour du rapport et référence du registre. **Joindre le mandat signé** puis **Enregistrer**. Sans pièce ou donnée obligatoire, conserver un brouillon et afficher les champs manquants. L’état actif découle des pièces et des dates.
3. Pour un portefeuille existant, **Reprise → Télécharger le modèle**, **Charger le CSV**, puis lire les totaux et les erreurs par ligne. **Importer** applique les données valides ensemble si le fichier entier concorde. Un échec conserve les données initiales. Corriger le fichier puis le redéposer.
4. Dans **Identité de l’agence**, **Choisir un logo**, régler deux couleurs et **Prévisualiser** le courriel et son PDF. **Enregistrer** ou **Rétablir les couleurs par défaut**. Réutiliser les contrôles du socle sur les images et le contraste. Conserver les mentions Gerimmo et l’identité légale. Seules les nouvelles éditions changent.
5. Dans **Fonds mandants**, sélectionner compte, période, mandant et lot. **Voir le détail** remonte à la pièce et à la ventilation. **Comparer au relevé** affiche l’écart. Pour reverser, consulter le disponible et le bénéficiaire, décider du paiement hors application, puis **Enregistrer le versement** avec date, montant et référence bancaire. Lire le solde restant. L’administrateur peut aussi suivre le parcours agent.

### Agent

1. Ouvrir **Mes mandats** et rechercher un mandat confié ou délégué dans la période autorisée par 00. **Voir les lots** montre les dates, le taux applicable et le dernier fait locatif connu. **Joindre un avenant signé** enregistre les nouvelles conditions à leur date d’effet.
2. Dans **Fonds du mandat**, **Déplier la ventilation** explique les montants projetés. **Signaler une correction** rattache le motif et la pièce au mouvement concerné. Une erreur de source reste en attente du fait correctif de 01. L’agent ne modifie ni le journal ni le compte bancaire.
3. Dans **Rapports → Mois**, ouvrir **Voir le brouillon**, lire le net consolidé, les pages par bien et le détail des lots. **Ajouter un commentaire**, **Prévisualiser le PDF**, contrôler le destinataire puis **Envoyer au mandant**. En cas d’échec certain, **Réessayer** reprend le même envoi. En cas de correction, **Préparer un rectificatif** exige le motif et renvoie au même parcours d’envoi.
4. Dans **Rapports → Année**, **Consulter le récapitulatif**, **Télécharger** ou **Joindre au rapport**. Le document couvre uniquement les périodes gérées. Une pièce manquante ou une rubrique non suivie est signalée.

### Propriétaire mandant sans compte

1. Recevoir un courriel de l’agence identifiant le mois, le mandat et, le cas échéant, la version rectificative.
2. **Ouvrir le rapport** dans la pièce jointe, lire le total puis retrouver chaque lot et les versements antérieurs. Ouvrir le récapitulatif annuel quand il est joint.
3. **Répondre à l’agence** pour demander une explication. Aucune invitation, adhésion, connexion ou validation en ligne.

## Deux décisions humaines

| Décision | Personne habilitée | Effet |
|---|---|---|
|Envoyer le rapport, y compris rectificatif et annexe|Agent habilité sur ce mandat ou administrateur|Autorise cette version précise pour ce destinataire.|
|Verser au mandant|Administrateur d’agence, conformément au périmètre actuel des fonds|Décide du virement externe. Sa saisie ultérieure constate l’opération.|

Les affectations, pièces signées et paramètres sont des données de gestion. Aucun visa supplémentaire pour les calculs, la préparation, le rapprochement ou les relances internes. Chaque automatisme laisse une trace et peut être repris sans doubler son effet.

## Cadre français

Pour une agence agissant pour un propriétaire tiers dans le cadre d’un mandat ordinaire de gestion immobilière.

- La [loi n° 70-9 du 2 janvier 1970, art. 3, 5, 6 et 7](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000512228/) encadre carte professionnelle, garantie financière, maniement des fonds et convention écrite limitée dans le temps. Conserver les conditions de réception des fonds, de reddition et de rémunération ainsi que la partie qui la supporte. Le logiciel ne certifie pas les habilitations de l’agence.
- Le [décret n° 72-678, art. 64 à 66](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000855024/) impose dans ce cas des pouvoirs écrits, une autorisation expresse de recevoir des fonds et une inscription chronologique au registre dont le numéro figure sur l’exemplaire du mandant. Référencer le registre tenu par l’agence. Sans pouvoir d’encaisser, aucune prise en charge de fonds. Limiter les honoraires à la convention.
- Le [Code civil, art. 1993](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006445286) oblige le mandataire à rendre compte de sa gestion et de ses recettes. L’[article 66 du décret](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000006920520) prévoit une reddition au moins annuelle suivant le mandat. Le rythme mensuel, le gel après envoi et le rappel à quinze jours sont des choix produit.
- Les [articles 5, 25 et 32 du RGPD](https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=fr) fondent la limitation des données et la protection des accès. Vérifier l’adresse liée au mandant avant envoi. Exclure les coordonnées des locataires et les pièces de tiers du PDF, les adresses et montants des journaux techniques.
- La [déclaration 2044 et sa notice](https://www.impots.gouv.fr/formulaire/2044/declaration-des-revenus-fonciers) servent de repère pour les revenus fonciers au réel. Produire une aide documentaire, sans qualifier automatiquement une dépense de déductible, calculer l’impôt ou transmettre une déclaration. Pour un autre régime, présenter uniquement les flux documentés.

## Règles vérifiables

**R1 · Périmètre.** Contrôle serveur à chaque liste, ouverture, export et commande, y compris avec un identifiant fourni directement. Vérifier organisation, adhésion active, rôle et portée sur le mandat. L’administrateur voit son agence. L’agent voit ses affectations et délégations valides uniquement. Un refus ne révèle ni nom ni total. Garder la RLS existante. Toute insuffisance de couverture relève de 00 avant branchement.

**R2 · Couverture.** Un mandat par mandant peut couvrir des lots de plusieurs biens. Vérifier le lien propriétaire–lot dans la projection autorisée. Un seul mandat effectif par lot et par jour de Paris, y compris en concurrence. Bornes incluses. Un avenant ferme la ligne précédente la veille, sans réécrire le passé. Bloquer le retrait isolé d’un lot avec bail actif. À l’échéance, préparer les derniers états et arrêter l’alimentation pour les faits postérieurs sans modifier le bail. Un fait tardif est rattaché à sa date métier.

**R3 · Reprise.** Une ligne CSV par référence de mandat, lot et titulaire de fonds, avec identifiants externes stables, références locales vérifiées, dates, taux, pièce, compte, jour de bascule et solde signé en centimes. Répéter à l’identique les champs communs. Refuser les contradictions, doublons internes, références inconnues et écarts au solde du relevé par compte. Reprendre le solde à la veille de la bascule avec le type `solde_ouverture`. Les événements à compter de la bascule alimentent les flux. Une ouverture ne produit ni recette fiscale ni honoraires. Même clé et mêmes données au réimport donnent le résultat initial. Un contenu différent sous la même clé est rejeté.

**R4 · Honoraires.** Première assiette prise en charge lorsque prévue au contrat, le loyer effectivement encaissé hors charges et dépôt. Utiliser le taux TTC de la ligne à la date d’encaissement, en points de base. Par encaissement et par lot, arrondir au centime le plus proche, demi-centime vers le haut. Jamais de taux implicite. Une base, une ventilation de TVA ou une clause non représentable bloque le calcul concerné avec le motif. Une contre-écriture renverse les montants initiaux exacts.

**R5 · Fonds.** Chaque ligne du journal indique compte, mandat, lot, titulaire économique identifié, sens, montant positif, date, pièce et origine. Additionner les crédits et retrancher les débits par titulaire. Pour affecter des honoraires, débiter le propriétaire du TTC et créditer l’agence du HT et l’État de la TVA documentée, dans la même transaction. Le champ TVA est informatif et ne se rajoute pas au TTC. Isoler les dépôts attribués aux locataires. La somme des soldes doit égaler le relevé à la même date. Aucune compensation entre mandants. Corriger par écriture inverse liée, une seule fois, puis remplacement justifié.

Le disponible est le solde du propriétaire diminué des réserves encore bloquées, sans déduire deux fois les dépenses. Un montant négatif est affiché comme besoin de fonds. Bloquer la proposition de versement en cas d’écart, de solde insuffisant ou de bénéficiaire incomplet. Sérialiser les débits concurrents. Un versement partiel constaté diminue le solde et laisse le reliquat visible. Un écart bancaire constaté reste signalé à rapprocher. À J+15 après envoi, rappeler en interne tout reste dû positif.

**Exemple de contrôle.** Deux lots encaissent 1 000 € à 7 % et 500 € à 5 %. Les honoraires totalisent 95 €. Avec une ventilation fictive de 80 € pour l’agence et 15 € pour l’État et un dépôt distinct de 300 €, le compte porte 1 800 € dont 1 405 € disponibles pour ce mandant. Après un versement de 1 000 €, il reste 405 € à reverser et 800 € sur le compte.

**R6 · Rapport.** Le jour configuré, préparer le mois civil précédent, même vide. Exiger une période clôturée et des sources rapprochées pour rendre le brouillon envoyable. Par bien puis par lot, afficher solde initial, encaissements, dépenses par famille, honoraires, versements, réserves et solde final. Consolider au mandat et annexer les mouvements. Les impayés connus sont informatifs. Distinguer une information indisponible d’un zéro. Toute modification du contenu ou du destinataire après aperçu impose de revoir l’aperçu.

**R7 · Preuve.** Sur clic autorisé, réserver atomiquement la version, son PDF, ses annexes, le destinataire et une intention unique. Un fournisseur dédupliquant accepte le message. Enregistrer alors la preuve, l’horodatage, le statut envoyé et le fait dans une même transaction. Une acceptation ne prouve pas la lecture. Si le résultat est inconnu, consulter la preuve avec la même clé avant toute reprise. Interdire toute nouvelle tentative vers une adresse modifiée sans nouvel envoi humain. Conserver les octets et les chiffres envoyés même après changement de charte, de taux ou versement. Un rectificatif daté référence la version précédente et son motif. Aucune réouverture de l’original.

**R8 · Année.** Agréger par date de pièce, année civile, mandat, bien et lot, y compris contre-écritures. Séparer loyers, charges récupérées, honoraires, assurances, réparations, copropriété et taxe foncière quand documentés. Distinguer les fonds travaux et signaler les intérêts à compléter. Exclure ouvertures, transferts internes, dépôts et reversements. Indiquer les périodes non couvertes et la date d’arrêté. Préparer aussi un état partiel en fin de mandat.

## Données et responsabilités

Colonnes utiles existantes, en complément de `id` et `organization_id` sur les cinq tables de 02.

| Table | Colonnes réutilisées |
|---|---|
|mandats|person_id, agent_account_id, etat, date_debut, date_fin, duree_mois, preavis_mois, date_rapport, seuil_delegation, created_by|
|mandat_lignes|mandat_id, lot_id, taux_honoraires, date_debut, date_fin|
|comptes_fonds_mandants|libelle, debut_suivi, cree_par, cree_le|
|mouvements_mandants|compte_fonds_id, mandat_id, mandant_person_id, type, sens, montant, tva, appartient_a, piece, date_mouvement, annule_mouvement, saisi_par, cree_le|
|rapports_gestion|mandat_id, mois, statut, net, commentaire, envoye_le, versement_montant, versement_date|

Conserver la ligne unique par mandat et mois. Les deux champs historiques de versement ne suffisent pas aux paiements partiels. Utiliser le journal comme source du rapprochement. Calculer en centimes entiers et convertir explicitement à la frontière des colonnes décimales en euros. Aucune lecture de la table liée à `ecriture_id`.

Via 00 uniquement, réutiliser `organizations(id, name, type, logo_url, couleur_primaire, couleur_secondaire)`, `memberships(organization_id, account_id, role)` avec les rôles existants `admin_agence` et `agent`, les services accounts et persons pour identité, activité et adresse, documents et document_liens pour les pièces, audit_log pour auteur, action, cible et heure. Aucune adhésion du mandant.

### Compléments à demander à 00 avant intégration

Modèle proposé, sans création SQL par 02. Chaque ajout dépend d’une attribution par 00, de références de même organisation, de la RLS existante et d’un contrôle des anciens chemins d’écriture.

- Mandats et lignes, ajouter si nécessaire `numero_registre, document_signe_id, autorise_fonds, reference_import, date_bascule` sur le mandat et `assiette, document_avenant_id` sur la ligne. Garantir l’absence de chevauchement effectif.
- Projection locale `faits_gestion_pro(organization_id, evenement_id, type, lot_id, bien_id, bail_id, objet_id, date_effet, donnees_metier, etat_traitement)`, unique par organisation et événement. Recevoir aussi de 00 les références initiales autorisées de propriété, de portefeuille et de clôture. Aucun accès à lots, biens, baux ou écritures.
- Compléter les mouvements avec `lot_id, titulaire_id, cle_operation, poste, rapport_id, date_piece, famille, motif`. Unicité par organisation, clé d’opération et poste. Une même référence bancaire sur un compte identifie un seul versement. Pour les réserves, fournir le montant bloqué par mandat à la date d’arrêté.
- Versions documentaires `versions_gestion(id, organization_id, mandat_id, rapport_id, nature, debut, fin, numero, precedente_id, motif, document_id, annexe_id, destinataire_ref, empreinte, etat, auteur_id, preuve_id, envoye_le)`. Numéro unique par mandat, nature et période. Stockage privé immuable et intention d’envoi dédupliquée via 00. Les références de destinataire sont versionnées.
- 00 garde les routes, les contrôles d’adhésion et de délégation, les migrations, le branchement des événements, les tâches planifiées et les adaptateurs historiques. Signaler les demandes dans `docs/DEMANDES_SOCLE.md` séparément de cette revue à deux fichiers. Toute incertitude juridique passe par 00 vers `QUESTIONS.md`.

## Événements

[Contrat v1](../../EVENEMENTS.md). Les quatre premières lignes ciblent déjà 02 sur le papier. Les trois dernières nécessitent un ajout de destinataire par 00. Aucun abonnement actif dans cette proposition.

| Fait de 01 | UUID v1 obligatoires | Suite pour un lot couvert à la date du fait |
|---|---|---|
|bail.signe|bail_id, lot_id|Associer bail et lot dans la projection et reprendre les faits en attente.|
|loyer.recu|encaissement_id, bail_id|Rattacher au lot, ventiler l’encaissement et calculer une seule fois les honoraires.|
|quittance.emise|quittance_id, bail_id|Référencer le justificatif sans créer une recette.|
|depot.restitue|restitution_id, bail_id|Réduire le dépôt du titulaire concerné sans réduire le loyer.|
|conge.enregistre|conge_id, bail_id|Afficher le départ annoncé sans clore le mandat.|
|edl_sortie.signe|edl_id, bail_id|Marquer la sortie documentée sans déduire une restitution.|
|lot.vacant|lot_id|Marquer la vacance sans résilier le mandat.|

Un bail inconnu attend sa correspondance. Un lot prouvé hors périmètre ne produit aucune écriture ni information visible. Ni l’ordre d’arrivée ni `cree_le` ne déterminent le mois métier. Demander à 00 une version fournissant date d’effet, ventilation monétaire en centimes, titulaire opaque, références de pièces et corrections selon le fait, ainsi que l’état initial des baux. Ne jamais enrichir librement la charge v1 ou déduire un montant d’un UUID.

| Fait proposé de 02, absent de v1 | Clé stable | Données UUID proposées | Transaction |
|---|---|---|---|
|rapport.envoye|UUID de version|rapport_id, version_id, mandat_id|Enregistrement de l’acceptation du courriel et gel de la version.|
|versement.enregistre|UUID du mouvement de versement|mouvement_id, mandat_id|Inscription du débit justifié après paiement externe.|

Aucun destinataire inventé. Attendre la publication du contrat par 00. Appeler côté serveur `socle.emettre(organisation, type, cle, donnees)` dans la transaction du fait. Enveloppe `id, organization_id, type, version, emetteur, cle, donnees, cree_le` en UTC. Une répétition identique rend le même identifiant, une divergence est refusée.

Consommer via `traiterUneLivraison(pool, organisation, domaine, type, action)` avec le seul client fourni, sans commit interne. Une panne annule l’action. Journal et reprise nominative par 00 avec ticket via `socle.reprendre`. Pour un effet externe dérivé d’une livraison, intention transactionnelle unique par id et domaine. Pour le clic d’envoi, clé de version avant émission du fait passé. Aucun double journal historique.

## Critères de recette

| Test | Quand | Alors |
|---|---|---|
|C01|Un agent change d’agence ou sa délégation expire|Liste, URL directe, PDF et envoi refusent le dossier hors portée, même avec un UUID valide.|
|C02|Deux biens du même mandant sont ajoutés puis un lot tiers ou déjà couvert est présenté|Les deux premières lignes restent distinctes, la dernière est refusée même en concurrence.|
|C03|Un avenant prend effet le 1er puis un ancien encaissement arrive|Le taux antérieur s’applique au mois précédent. Un fait postérieur à la fin reste sans effet.|
|C04|Le fichier contient un écart de 1 centime, puis est corrigé et rejoué|Zéro écriture au premier essai, une seule ouverture par clé ensuite.|
|C05|Le loyer arrive avant le bail, puis le bail et la quittance sont rejoués|Une seule recette et une seule ventilation. Sans montant, aucun crédit fictif.|
|C06|Les montants de R5 sont traités puis le dépôt est restitué|1 405 € restent dus avant versement. Le dépôt seul baisse de 300 €.|
|C07|Un mois clos est vide ou un mois reste ouvert|Le premier donne un brouillon à zéro, le second bloque l’envoi. Aucun envoi spontané.|
|C08|Double clic puis panne après acceptation|Une pièce envoyée au seul mandant, une preuve récupérable et un seul rapport.envoye.|
|C09|La charte et le taux changent puis une erreur est corrigée|Le PDF initial reste identique octet par octet. La nouvelle version motivée attend un clic distinct.|
|C10|Un versement de 1 000 € de R5 est rejoué puis une demande de 406 € arrive|Un débit, un versement.enregistre, reste de 405 €, dépassement refusé et rappel à J+15 si impayé.|
|C11|La reprise intervient en juillet et un encaissement de décembre est imputé en janvier|L’état annuel suit la date de pièce, signale la période partielle et exclut le solde initial.|
|C12|Congé, sortie puis vacance arrivent en désordre|Le lot reste vacant, le mandat persiste et aucun dépôt n’est restitué automatiquement.|
|C13|Un échec survient entre débit et crédit puis 00 reprend la livraison|Aucun demi-mouvement visible, puis une ventilation équilibrée et un historique d’échec et de reprise.|
