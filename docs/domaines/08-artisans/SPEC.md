# 08 · Artisans en phase 1

Le bailleur compare les devis et choisit la personne. L’artisan décide de prendre la mission. La facture n’est validée qu’après intervention et contrôle du bailleur.

## Parcours en gestion directe

- **A1** Un signalement ouvre un seul dossier de consultation. Attendre la qualification et l’imputation motivée avant de solliciter au maximum deux artisans en parallèle. Vérifier à nouveau au choix le métier, la couverture géographique, le profil autorisé, les exclusions et les justificatifs déjà vérifiés pour ces travaux. Un devis est daté, valide, chiffré en centimes et rattaché à l’artisan sollicité. Un seul devis peut être retenu à la fois, uniquement par le bailleur habilité, même avec deux requêtes simultanées. Aucun classement ne choisit une personne.
- **A2** Seul l’artisan choisi accepte ou refuse. Un refus libère le dossier pour un nouveau choix explicite. Une acceptation ouvre la planification. Une intervention ne démarre qu’avec une réservation encore valable. L’artisan dépose ensuite son compte rendu avec le montant final et une photo privée après travaux. Si la cause change, signaler au bailleur l’imputation à revoir.
- **A3** Le même artisan dépose la facture sur sa mission terminée. Le bailleur peut la refuser avec un motif et examiner une nouvelle version. Une approbation explicite porte sur la bonne version et sur le montant contrôlé. Un rejeu ne crée ni seconde facture validée ni second suivi. Aucun règlement, ordre bancaire ou débit du locataire.

## Limites et échanges

08 reçoit `incident.signale` et `intervention.planifiee`. Il émet `facture.validee` avec le lien contrôlé à l’intervention. 08 reçoit `incident.qualifie` et `creneau.libere`. Il publie `artisan.choisi`, puis `intervention.acceptee` ou `intervention.refusee` sur la mission concernée. Le contrôle final inclut le suivi de 07 et la référence unique de dépense de 01. Le traitement fiscal de 05 attend la phase 2. 08 publie `devis.envoye` au dépôt de chaque offre et `intervention.demarree` au début effectif sur le créneau encore confirmé. Après contrôle de la photo, il notifie 07 par `compte_rendu.depose` ou `compte_rendu.a_reexaminer` si la cause change. Il reçoit `intervention.terminee` pour son compte rendu une fois la validation effective dans 07. Cet accusé reste distinct de la facture.

Références métier dans [Sélection de devis](../../../wiki/processus/Demande%20et%20s%C3%A9lection%20de%20devis.md) et [Intervention et clôture](../../../wiki/processus/Intervention%20et%20cl%C3%B4ture.md).

## Périmètre et preuves

Code dans `app/src/domaines/08-artisans`. Tables de référence selon [l’architecture](../../ARCHITECTURE.md) — artisans, artisan_clients, artisan_chantiers, incident_devis, incident_interventions, intervention_factures, intervention_facture_reglements. Accès interdits aux tables voisines (créneaux et incidents notamment). Seuls les faits du [contrat](../../EVENEMENTS.md) traversent les domaines. Aucune identité ni pièce dans le journal.

Les scénarios de ce document sont des critères de recette sur données fictives. Vérifier les droits côté serveur à chaque action, l’isolation RLS entre deux organisations, la répétition et la reprise avec ticket. Tester les écrans en français au téléphone et sur ordinateur. Préserver les parcours historiques. Voir [l’ordre de réalisation](BACKLOG.md).

## 08-04 · Pièces et alertes de la supervision

- Appliquer les [décisions du 04/09 et du 27/09](../../../wiki/personas/Artisan.md) et [R-ART-08](../../../wiki/syntheses/Référentiel%20du%20palier%201.md). Le super administrateur relit les pièces puis décide de l’inscription. L’assurance décennale et la responsabilité civile professionnelle doivent toutes deux être en cours. Leur dernier jour à Paris est inclus.
- Pour toute pièce datée encore en place, signaler au super administrateur les seuils de 60, 30, 7 et 0 jours. Dans la console du réseau, montrer uniquement le dernier seuil atteint, la date et le lien vers la fiche de l’artisan. Un renouvellement retire immédiatement l’ancienne ligne. Un retard du traitement provoque une alerte au seuil utile, sans rafale des seuils dépassés. Une certification sans date ne déclenche aucun rappel.
- Vérifier la décennale avant une nouvelle demande et au choix du devis pour le remplacement d’équipement, le clos et couvert, les réseaux encastrés et le gros œuvre. L’entretien courant en est dispensé dans cette règle de sélection interne. Une mission acceptée se poursuit même si la pièce expire. Identité, habilitation, exclusions, métier et zone restent contrôlés.
- Les rappels passent par la console de supervision, sans envoi externe. Ils n’apprécient ni l’étendue d’une couverture d’assurance ni les garanties du bailleur dans 07.

### Portée de la continuité d’une mission acceptée

Le maintien après expiration porte sur le contrat accepté par l’artisan. Un créneau libéré ne permet aucun démarrage. Après la fin des travaux, le même compte conserve la lecture et peut déposer ou rectifier la facture selon les règles de 08. Répéter à l’identique le démarrage, le dépôt de la photo déjà retenue ou la fin renvoie le résultat initial. Aucun nouveau démarrage, aucune autre photo ni modification du compte rendu. Les réponses et réserves recueillies par 07 n’accordent aucun droit supplémentaire à 08. Une mission refusée ne bénéficie pas du maintien.

## 08-05 · Publication du profil et nouvelle demande

- [La fiche 08](FICHE.md) vise un réseau public. [Q145](../../../QUESTIONS.md) réserve la publication automatique et la reprise des anciens profils. Tant que ce point est ouvert, conserver le choix de l’artisan selon R-ART-05 et R-ART-09. Si seule la visibilité manque à un profil validé, ouvrir directement « Zone et métiers » depuis le rappel d’« Aujourd’hui ». L’artisan voit ce que la publication rend visible avant d’agir, puis peut revenir sur son choix.
- Une invitation en attente ne donne aucun accès. L’acceptation autorise le propriétaire qui a invité l’artisan à le consulter, sous les mêmes contrôles de validation, de zone, de métier et d’habilitation. Les autres propriétaires ne voient pas ce profil privé. La recherche d’essai de devis ne donne aucune coordonnée.
- Selon [Q30](../../../QUESTIONS.md), afficher seulement la fin de l’absence en cours à Paris. Les deux jours limites sont inclus. Ne proposer aucun bouton de demande pour une entreprise absente. La base vérifie de nouveau au moment de la demande, même après affichage de la liste.
- Une demande réussie avant le départ garde sa référence en cas de nouvel envoi. L’artisan peut y répondre et le propriétaire peut choisir l’offre pendant l’absence. Le chantier continue.
