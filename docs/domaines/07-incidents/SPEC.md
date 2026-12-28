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

## 07-03 · Assistant photo intégré

Dans le parcours 07 en gestion directe, « Signaler un problème » et « Mes demandes » ouvrent le même bot. Il demande une photo JPEG ou PNG, puis propose de préciser le problème et l’urgence. Une photo seule suffit conformément à I1. Le locataire peut changer la photo ou la retrouver dans ces deux écrans après une interruption. Seule la photo est conservée avant confirmation. Rien n’est transmis au bailleur à ce stade.

- Revoir le même brouillon exige le même compte, la même organisation, le même lot et le même bail encore accessible. Seule la dernière photo est proposée. Une nouvelle photo remplace la précédente dans le dialogue.
- La confirmation vérifie ces conditions sur le serveur et déclenche I1. Deux envois identiques, y compris après perte de la réponse, produisent un seul dossier et un seul `incident.signale`. Un dépôt terminé ne réapparaît jamais à la reprise.
- La [fiche](FICHE.md) autorise le bot de l’application. Aucun service de messagerie externe n’est nécessaire. La description obligatoire de C-25 reste une référence historique. Le bot suit la décision plus récente de I1. Les deux entrées de **gestion** confirmées par [Q26](../../../QUESTIONS.md) conservent leurs usages distincts, Incidents et fiche du bien avec parties communes. Elles ne constituent pas une deuxième voie de dépôt par le locataire.
- Le [banc isolé](../../PREUVES_PHASE_1.md#r4-sur-trois-comptes) active ce parcours. L’ancienne action locataire refuse alors un dépôt même depuis un ancien onglet. Hors de ce banc, les parcours historiques restent inchangés.

## 07-04 · Retrouver la panne au même endroit

Dans le bot, préciser **pièce et élément ensemble** ou ne saisir ni l’un ni l’autre. La photo seule reste acceptée. Le serveur fixe le lot et le bail. Les espaces multiples et les majuscules ne changent pas le rapprochement. Utiliser un libellé précis lorsque la pièce contient deux équipements semblables, par exemple « robinet gauche ». Une désignation différente ne produit pas de correspondance automatique.

Le fil relie le dernier signalement au même endroit si l’organisation, le lot et le bail concordent. Le statut du dossier précédent au moment du nouveau dépôt distingue une récidive possible après clôture d’un dossier encore ouvert. Aucune fusion automatique. Sans localisation complète, aucun rapprochement. Un double envoi avec la même clé reste un seul signalement.

Dans le parcours d’essai, le bailleur peut classer sans suite avant la qualification, puis rouvrir le dossier. Pour les travaux, il peut clore comme résolu lorsqu’une fin est établie dans le suivi de 07. Le compte rendu reçu de 08 permet de constater la fin avant facturation. Une facture validée reste recevable comme preuve pour les anciens dossiers. Aucun des deux ne clôture le dossier automatiquement. La [procédure historique](../../../wiki/processus/Cycle%20de%20vie%20d'un%20incident.md) reste indépendante du paiement.

## 07-05 · Décision et contestation

Le conseil est une aide à la lecture des [réparations locatives](https://www.service-public.gouv.fr/particuliers/vosdroits/F31697?lang=fr) et des [travaux à la charge du bailleur](https://www.service-public.gouv.fr/particuliers/vosdroits/F31699). Pas de présélection ni de diagnostic à partir d’une photo. Le bailleur justifie sa décision. L’occupant en prend connaissance dans son espace et peut en contester chaque version avec un motif. Le bailleur retrouve cette contestation dans son dossier. Les travaux continuent.

Pour l’essai de C-24, une cause différente signalée sur la mission acceptée permet au bailleur un seul réexamen motivé avant la validation de facture, dossier ouvert. La première décision et sa justification restent lisibles. Un colocataire voit ses propres contestations. L’artisan n’en voit aucune. Les messages sont persistants dans les deux espaces au rechargement. Aucun courriel ni paiement. Le signal `compte_rendu.a_reexaminer` ouvre le réexamen sans changer la décision initiale. 07 reçoit aussi `devis.envoye` et `compte_rendu.depose`. Il réserve `intervention.terminee` à la validation de 11/20. [Q141](../../../QUESTIONS.md) réserve les effets juridiques et financiers à une décision ultérieure.

## 07-06 · Parcours à la charge du locataire

La [fiche](FICHE.md) demande que le locataire puisse choisir son artisan, fixer le rendez-vous, joindre une preuve et clore seul. Le même texte réserve le contrat au propriétaire et à l’artisan. La question [Q142](../../../QUESTIONS.md) laisse ce parcours ouvert. L’activation dépend de la réponse sur le donneur d’ordre et les droits sur la preuve. Ne pas cocher 09/20.

Un changement de prise en charge ne transfère aucun devis du bailleur. Même si la nouvelle décision vise le locataire, celui-ci ne peut ni ouvrir les offres du bailleur, ni connaître leurs montants, ni choisir à sa place. L’essai [Q29](../../../app/tests/domaines/07-incidents/suivi.test.ts) vérifie ce point avec deux devis et une mission acceptée. À la reprise, prévoir une commande distincte si elle est autorisée, la preuve privée du travail effectué, la reprise après interruption, les deux sens de changement d’imputation et les refus entre baux.

## 07-07 · Constat des occupants sur le banc isolé

La [fiche](FICHE.md) fixe sept jours. Cette simulation réserve les conditions d’usage réel à [Q143](../../../QUESTIONS.md). Elle ne constitue ni une réception juridique ni une autorisation de payer. Aucun effet sur les garanties.

- À la première réception valide du fait de dépôt dans 07, rendre l’invitation disponible dans chaque espace du bail, sans partager les documents. Le serveur fixe une échéance commune à 168 heures de cet instant. Ni le rechargement, ni la connexion, ni un rejeu du fait ne repoussent le délai.
- Seul un occupant invité encore habilité peut répondre. Chaque accord vaut pour son auteur. Le dernier accord déclenche une seule notification de fin vers 08. Aucun bouton du bailleur ou de l’artisan ne donne cet accord. Les décisions de facture et de clôture restent indépendantes.
- Une réserve motivée suspend le traitement pour tous. Seuls son auteur et le bailleur lisent le motif. Après changement du groupe d’occupants, suspendre toute nouvelle réponse et la validation tacite. Une liste d’occupants incomplète à la livraison ne déclenche aucun délai.
- À l’échéance incluse, si le groupe reste identique et qu’aucune réserve n’existe, les réponses manquantes passent à « tacite ». Un double traitement ou une reprise après interruption transmet une seule validation. L’essai affiche le résultat à l’actualisation. Pour la levée de réserves et les cas litigieux, attendre la réponse à Q143.

## 07-08 · Repères des garanties sur le banc d’essai

- Après réception du compte rendu par 07, le bailleur peut laisser le dossier à examiner, indiquer qu’il n’a retenu aucune garantie ou renseigner chaque famille séparément. Il saisit la date de réception des travaux attestée par ses pièces. La réponse de l’occupant, la clôture du dossier, la facture et l’assurance de l’artisan ne renseignent pas cette date.
- L’essai propose des dates modifiables avant enregistrement pour le [parfait achèvement](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006443552) à un an, le [bon fonctionnement](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006443534) à deux ans minimum pour les éléments visés et la [décennale](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000019017055) à dix ans. Pour chaque famille, joindre une image privée. Vérifier la saisie avant confirmation, le banc refuse tout remplacement.
- Lors d’une récidive sur le même lot, bail, pièce et élément après clôture, comparer la date du nouveau signalement à chaque repère du dossier précédent. Indiquer aussi le jour même ou une date antérieure à la réception. Le locataire et l’artisan ne voient ni ces repères ni les pièces.
- [Q144](../../../QUESTIONS.md) réserve la qualification des travaux et les effets des dates à un examen juridique avant toute utilisation réelle. Le banc n’ouvre aucun recours et n’en déclare aucun expiré.
