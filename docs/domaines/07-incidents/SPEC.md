# 07 · Incidents en phase 1

Le locataire signale un problème une seule fois depuis son téléphone. Le bailleur peut aussi ouvrir un dossier sur son lot, qualifier la demande et suivre l’intervention au même endroit.

## Parcours en gestion directe

- **I1** Le titulaire ou un colocataire d’un bail actif ou en préavis dépose une photo privée. La description est facultative. Le serveur rattache le bon bail et le lot, vérifie le déposant et refuse toute pièce étrangère. Un double appui ou une réponse perdue restitue le même dossier. Un changement de contenu sous la même clé est refusé. L’urgence prépare une alerte simulée.
- **I2** Le bailleur du lot peut déclarer avec un titre et qualifier avec une imputation motivée. Sans bail désigné de façon certaine, le dossier reste privé du bailleur. Un signalement seul ne vaut jamais autorisation d’attribuer des travaux. L’imputation ne crée aucune dette.
- **I3** Le fil distingue l’artisan choisi, son acceptation ou son refus, la confirmation, le report, l’annulation et la facture validée. Un refus rend possible un nouveau choix. Une ancienne confirmation ne rétablit pas un rendez-vous annulé. Une livraison rejouée ou reçue en avance ne double aucune étape. Le locataire ne reçoit ni les pièces comptables ni le dossier d’un autre bail.

## Limites et échanges

07 publie `incident.signale` une fois par dossier. Il reçoit `intervention.planifiee` et `facture.validee`. 07 publie aussi `incident.rattache` et `incident.qualifie` après vérification. Il reçoit `artisan.choisi`, `intervention.acceptee`, `intervention.refusee` et `creneau.libere`. Un lien manquant suspend le traitement pour reprise. Le dossier suit les références du devis et de l’intervention, sans commander ni payer.

Références métier dans [Incident](../../../wiki/concepts/Incident.md) et [Cycle de vie](../../../wiki/processus/Cycle%20de%20vie%20d'un%20incident.md).

## Périmètre et preuves

Code dans `app/src/domaines/07-incidents`. Tables de référence selon [l’architecture](../../ARCHITECTURE.md) — incidents, incident_evenements, incident_consultations, incident_sollicitations, depots_photos_incident. Accès interdits aux tables voisines (agenda et factures notamment). Seuls les faits du [contrat](../../EVENEMENTS.md) traversent les domaines. Aucune identité ni pièce dans le journal.

Les scénarios de ce document sont des critères de recette sur données fictives. Vérifier les droits côté serveur à chaque action, l’isolation RLS entre deux organisations, la répétition et la reprise avec ticket. Tester les écrans en français au téléphone et sur ordinateur. Préserver les parcours historiques. Voir [l’ordre de réalisation](BACKLOG.md).
