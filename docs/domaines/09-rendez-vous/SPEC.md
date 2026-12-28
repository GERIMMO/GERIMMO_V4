# 09 · Rendez-vous en phase 1

L’artisan et le locataire déposent séparément leurs disponibilités. Le premier créneau commun libre est réservé automatiquement. Chacun retrouve le même rendez-vous après une interruption ou un report.

## Parcours en gestion directe

- **R1** Décision du 28/08. Après acceptation de la mission, le locataire habilité et l’artisan retenu saisissent chacun une ou plusieurs plages futures en heure de Paris, dans n’importe quel ordre. Chacun ne voit que l’état de son dépôt et le résultat commun. Une plage suffit. Le serveur réserve la première intersection libre sans confirmation supplémentaire après contrôle des droits, des horaires, des absences et des conflits, y compris entre organisations. Un double envoi ne crée qu’une réservation et un fait. Une ancienne réponse ne remplace jamais la plus récente. En l’absence d’intersection, aucun créneau n’est forcé. Dès que deux réponses valides ne permettent aucune réservation, le propriétaire reçoit une seule alerte dans son dossier. Une nouvelle réponse actualise cette alerte. Si le propriétaire confirme l’accord obtenu des deux personnes, la date convenue est contrôlée et la décision tracée. Une réservation automatique ou arbitrée ferme l’alerte.
- **R2** Le locataire peut demander un report motivé au moins 24 h à l’avance, avec trois disponibilités et au plus deux demandes par mission. L’ancien rendez-vous tient jusqu’à l’accord de l’artisan. Retrait, refus, expiration après 48 h ou conflit laissent l’heure initiale intacte. Une acceptation remplace la réservation en une opération. Une annulation motivée libère immédiatement le créneau. Si elle est tardive, la tracer sans sanction. Un ancien message ne réactive rien.
- **R3** Relier au service d’envoi les rappels à J−7 si la réservation est assez ancienne, puis la veille, en jours de Paris. Vérifier au dernier instant le destinataire, les autorisations, les réglages et la réservation courante. Q6 conserve l’interrupteur de la console, fermé par défaut. Aucun envoi réel pendant les essais, aucune promesse quand le service est fermé. Un seul rappel par échéance, destinataire et réservation, même après panne.
- **R4** Sur mobile, enchaîner un signalement, un choix humain, une acceptation, un créneau confirmé et une facture validée. Simuler une panne de livraison, reprendre avec un ticket et vérifier une seule trace métier chez 07 et une seule référence chez 01. Refuser les actions et lectures d’une seconde organisation.

## Limites et échanges

09 reçoit `incident.signale` et s’abonne à `conge.enregistre` pour réexaminer les droits, sans annulation implicite. Il publie `intervention.planifiee` pour chaque nouvelle réservation confirmée. 09 reçoit `incident.rattache`, `artisan.choisi`, `intervention.acceptee` et `intervention.refusee`. Il publie `creneau.libere` quand un rendez-vous confirmé est déplacé ou annulé. La réservation de visites de 03 attend la phase 3. 09 reçoit `intervention.demarree` et refuse alors tout report ou retrait de ce créneau.

Référence métier dans [Planification d’intervention](../../../wiki/processus/Planification%20d'intervention.md).

## Périmètre et preuves

Code dans `app/src/domaines/09-rendez-vous`. Tables de référence selon [l’architecture](../../ARCHITECTURE.md) — intervention_creneaux, intervention_demandes_rdv, intervention_rappels, artisan_rendez_vous, artisan_absences, artisan_semaine_type. Accès interdits aux tables voisines (devis et interventions notamment). Seuls les faits du [contrat](../../EVENEMENTS.md) traversent les domaines. Aucune identité ni pièce dans le journal.

Les scénarios de ce document sont des critères de recette sur données fictives. Vérifier les droits côté serveur à chaque action, l’isolation RLS entre deux organisations, la répétition et la reprise avec ticket. Tester les écrans en français au téléphone et sur ordinateur. Préserver les parcours historiques. Voir [l’ordre de réalisation](BACKLOG.md).

## Agendas partagés · 09-07

Dans **Mes demandes** du locataire et dans les deux agendas du bailleur et de l’artisan, chaque rechargement montre le même horaire à venir en heure de Paris. Une demande de report en attente laisse le créneau initial en place. L’accord le remplace par la date retenue. L’annulation la barre et libère immédiatement la place. Seuls les comptes qui ont encore accès au dossier peuvent le consulter.

Les chantiers privés restent dans le carnet de l’artisan. Un chevauchement est refusé dans les deux sens, y compris si les deux demandes arrivent simultanément. Deux créneaux contigus sont permis. Les autres personnes n’apprennent ni le nom ni l’adresse du client privé.
