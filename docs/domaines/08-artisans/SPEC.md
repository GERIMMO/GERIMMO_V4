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
