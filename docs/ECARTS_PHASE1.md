# Phase 1 · Écarts avant publication

- Sur 33 points vérifiés, 11 fonctionnent dans le périmètre testé, 10 restent à raccorder ou à adapter et 12 manquent.
- Le locataire peut envoyer une photo. Il manque le bot, la détection des récidives et le parcours qu’il pilote seul.
- Le délai de sept jours pour valider les travaux et le suivi des garanties de 1, 2 et 10 ans manquent.
- Gerimmo vérifie l’inscription des artisans et publie la note dès trois avis. Il reste à relier les alertes et à corriger les prix suggérés.
- Le premier rendez-vous exige encore trois propositions de l’artisan. La priorité est de croiser les disponibilités comme décidé le 28/08.

## Ce que le bilan vérifie

État de [socle au 22 décembre 2026](https://github.com/GERIMMO/GERIMMO_V4/tree/b5e60ec52337fd243a8c5a9d0b77659772ec9649). Les fiches sont les originaux retransmis par le propriétaire. Les numéros I, A et R désignent les scénarios des SPEC. Les numéros de tâches renvoient aux BACKLOG. Les neuf tâches cochées couvrent dix scénarios d’essai. Une ligne cochée vaut pour son scénario précis.

| Domaine | Documents comparés | Point de départ dans [l’inventaire](INVENTAIRE.md#L15-L17) |
| --- | --- | --- |
| 07 | [Fiche](domaines/07-incidents/FICHE.md) · [SPEC](domaines/07-incidents/SPEC.md) · [BACKLOG](domaines/07-incidents/BACKLOG.md) | Signalement locataire, incidents du gestionnaire, qualification et réouverture. 07-01 couvre I1 et I2, 07-02 couvre I3. |
| 08 | [Fiche](domaines/08-artisans/FICHE.md) · [SPEC](domaines/08-artisans/SPEC.md) · [BACKLOG](domaines/08-artisans/BACKLOG.md) | Portail artisan, devis, missions, comptes rendus et factures. 08-01 à 03 couvrent A1 à A3. |
| 09 | [Fiche](domaines/09-rendez-vous/FICHE.md) · [SPEC](domaines/09-rendez-vous/SPEC.md) · [BACKLOG](domaines/09-rendez-vous/BACKLOG.md) | Agendas, créneaux, choix et annulation. 09-01 à 04 couvrent R1 à R4. |

L’inventaire précède les [décisions du 21/12](DECISIONS.md#L22-L24). Depuis, les [tests de phase 1](PREUVES_PHASE_1.md#L74) et le [parcours sur base jetable](../app/tests/socle/recette-intervention.ts) vérifient le passage du signalement à la réservation puis à la facture, avec reprise après panne. [L’essai sur téléphone](RECETTE_PHASE_1.md) utilise des exemples qui disparaissent au rechargement. Il ne prouve ni le raccordement des écrans ordinaires ni l’envoi de messages.

**Lecture des états.** « existe et fonctionne » désigne un comportement vérifiable dans le périmètre indiqué, Gerimmo ou essai isolé de phase 1. « existe mais pas raccordé » indique qu’une partie du parcours manque ou applique une autre règle. « manque » indique que la fonction demandée est absente, même si une fonction voisine existe. Aucun constat sur la production.

Les références R et C renvoient aux [règles de Gerimmo](../wiki/syntheses/Référentiel%20du%20palier%201.md#L110) et à ses [contradictions recensées](../wiki/syntheses/Référentiel%20du%20palier%201.md#L627-L648). Les références Q renvoient à [QUESTIONS.md](../QUESTIONS.md#L18). Q2 donne priorité à la décision la plus récente. La consigne actuelle du propriétaire confirme le choix du 28/08 pour le premier rendez-vous. Les autres divergences sont signalées sans changer les règles en vigueur.

## 07 · Incidents

| Attente | État | Constat et conséquence |
| --- | --- | --- |
| Photo privée et suivi du dossier | existe et fonctionne | I1 à I3 en essai isolé. [Un double envoi ne crée qu’un dossier](../app/tests/domaines/07-incidents/signalement.test.ts). Le [fil privé](../app/tests/domaines/07-incidents/suivi.test.ts) conserve le refus, le nouveau choix et la facture. I1 accepte une photo seule, alors que C-25 exigeait une description. |
| Signalement uniquement par bot avec photos | manque | Les [formulaires](../app/src/domaines/07-incidents/formulaires.tsx) incluent une entrée bailleur par titre. Q26 maintient deux entrées de gestion. C-38 prévoyait un lancement sans WhatsApp. Aucun bot de l’application ou WhatsApp ne prend ce dossier en charge. |
| Localisation lot → pièce → élément et récidive | manque | Gerimmo renseigne la pièce et [signale un doublon encore ouvert](../app/supabase/migrations/20260911122000_incident_declaration_photo.sql#L82) par lot et catégorie. [I1](../app/src/domaines/07-incidents/signalement.ts) ne relie pas un nouvel incident au même élément après clôture. |
| Conseil sur la personne qui paie | manque | R-INC-08 écarte la suggestion automatique. I2 demande au bailleur une imputation motivée, sans créer de dette. Le conseil de la fiche demanderait de réviser ce choix. |
| Requalification après diagnostic | existe mais pas raccordé | C-24 oppose deux moments possibles. L’ancien parcours sait réviser et [enregistrer une contestation](../app/src/app/actions/incidents.ts#L344). En A2, le [rapport](../app/src/socle/rapport-mission.ts#L46) alerte le bailleur. I3 ne prévoit pas la nouvelle décision motivée. |
| Deux devis maximum | existe et fonctionne | A1 et [son test](../app/tests/domaines/08-artisans/choix.test.ts#L45) limitent à deux demandes **en parallèle**. Le [contrôle](../app/src/socle/consultations-artisans.ts#L80-L84) libère une place après refus ou expiration. Un plafond de deux sur toute la vie du dossier n’est pas appliqué. |
| Locataire seul si les travaux sont à sa charge | manque | R-LOC-21 envisage son propre artisan avec justificatif. C-30 écarte la dette automatique. Q29 protège les devis du bailleur. I2 et A1 laissent la décision au bailleur, même quand le locataire paie. Aucun parcours autonome de bout en bout. |
| Acceptation au-dessus du seuil du propriétaire | existe mais pas raccordé | Gerimmo enregistre un [seuil de mandat](../app/src/app/actions/mandats.ts#L31). [A1](../app/src/domaines/08-artisans/choix.ts) impose la confirmation du bailleur à tout montant. Le choix de la personne reste humain selon la [vision](VISION.md). |
| Intermédiaire technique et contrat direct | existe et fonctionne | [Article A7 affiché par Gerimmo](../app/src/app/conditions/artisans/page.tsx#L153-L163) pour le propriétaire et l’artisan. A3 n’encaisse rien. Le cas du locataire autonome reste à préciser séparément. |
| Validation des travaux par le locataire sous 7 jours, tacite à défaut | manque | L’[ancienne clôture](../wiki/processus/Intervention%20et%20clôture.md#L59) relève du gestionnaire. A2 consigne la fin des travaux et A3 contrôle la facture. Aucun délai de réponse du locataire, aucune validation au silence. |
| Garanties de parfait achèvement (1 an), biennale (2 ans) et décennale (10 ans) | manque | R-ART-14 et Q29 couvrent une [mention libre au devis](../app/tests/devis-garantie-annoncee.test.ts). Ni cette mention ni l’assurance de l’artisan ne suivent les trois échéances par intervention. |

## 08 · Artisans

| Attente | État | Constat et conséquence |
| --- | --- | --- |
| Inscription validée par le super admin | existe et fonctionne | C-26, C-27 et Q25. Dans Gerimmo, [l’artisan s’inscrit](../app/src/app/actions/artisan.ts#L214) et le [super admin décide](../app/src/app/actions/supervision-artisans.ts#L27-L52) après vérification. [Tests des droits et des pièces](../app/tests/supervision-artisans-atomique.test.ts). A1 réutilise le contrôle d’éligibilité. |
| Dépôt des attestations et décennale selon les travaux | existe et fonctionne | Gerimmo distingue décennale et responsabilité civile professionnelle à l’inscription, puis exigence de décennale selon la nature du chantier. Voir [dépôt](../app/src/app/artisan/attestations/page.tsx), [tests historiques](../app/tests/sprint7-artisans.test.ts) et [appel de ce contrôle par A1](../app/src/socle/consultations-artisans.ts#L57). |
| Alertes d’expiration | existe mais pas raccordé | Les [indicateurs de l’artisan](../app/src/app/artisan/libelles.ts#L285-L306) et les dates côté supervision existent. R-ART-08 attend une alerte au super admin à J−60, J−30, J−7 et le jour même. Aucun envoi planifié à ces quatre échéances identifié dans A1 à A3 ou Gerimmo. |
| Tous publics, blocages limités à la liste noire, l’expiration et la mise à pied | manque | R-ART-05 à 09 et C-28 prévoient le [profil privé par défaut](../app/supabase/migrations/20260911180000_module8_artisans_socle.sql#L172), la publication volontaire et les invitations privées. A1 contrôle aussi métier et zone. Q30 bloque une nouvelle demande pendant une absence dans [l’ancien circuit](../app/supabase/migrations/20261122235500_artisan_absences_semaine_type.sql#L137), contrôle à vérifier dès la sollicitation dans A1. |
| Liste noire locale et suspension | existe et fonctionne | Dans Gerimmo, [exclusion locale motivée et levée](../app/src/app/agence/%5BorgId%5D/artisans/actions.ts#L156) par organisation. La supervision peut suspendre une validation. Les [tests de portée](../app/tests/sprint7-artisans.test.ts) distinguent local et global et protègent la mission en cours. |
| Liste noire globale décidée par le super admin | existe mais pas raccordé | L’exclusion globale est contrôlée en base. C-29 et [l’écran de couverture](../app/src/app/admin/couverture/page.tsx#L19-L24) distinguent une suspension de la décision globale, sans commande dédiée pour prononcer et lever cette exclusion. |
| Devis prérempli depuis la demande, prix médian modifiable dès 5 devis comparables | existe mais pas raccordé | Le [brouillon modifiable](../app/src/app/artisan/devis/%5BsollicitationId%5D/formulaire-devis.tsx#L146) existe. Le [calcul](../app/src/lib/references-prix-travaux.ts#L35-L44) utilise la moyenne dès 10 interventions et 3 artisans, sinon le milieu d’une fourchette de marché. La médiane et l’absence de prix sous 5 manquent. Q35 concerne un autre repère, côté propriétaire. A1 compare des montants déjà saisis. |
| Devis signé transformé en facture | existe mais pas raccordé | L’[archive signée](../app/tests/signature-devis-base.test.ts) et le [montant prérempli au dépôt](../app/src/app/artisan/missions/%5BinterventionId%5D/facture/formulaire-facture.tsx#L24) existent séparément. A3 attend un fichier. Q14 conditionne la fabrication de la facture à un mandat, à la validation de l’artisan et à l’accord d’un expert-comptable avant activation. |
| Photo du travail obligatoire | existe et fonctionne | A2 refuse la fin de mission sans photo privée et compte rendu. [Test sans photo](../app/tests/domaines/08-artisans/mission.test.ts#L17) et [contrôle de la facture](../app/tests/domaines/08-artisans/facture.test.ts) en essai isolé. |
| Note publiée dès 3 avis | existe et fonctionne | C-31. Gerimmo [compte les avis non retirés](../app/supabase/migrations/20260911180000_module8_artisans_socle.sql#L746-L768) et [affiche le seuil](../app/src/app/artisan/note/page.tsx#L20-L31). Q32 sépare les absences de la note. A1 à A3 ne prévoient pas de solliciter un avis à la clôture du nouveau parcours. |

## 09 · Rendez-vous

| Attente | État | Constat et conséquence |
| --- | --- | --- |
| Dépôt en parallèle et choix automatique du créneau commun | manque | La fiche et la décision du 28/08 rappelée par le propriétaire priment pour le premier rendez-vous. La [planification Gerimmo](../wiki/processus/Planification%20d'intervention.md#L36-L42), R-ART-15, C-34 et R1 font encore proposer au moins trois dates par l’artisan puis choisir par le locataire. Le [texte libre du locataire](../app/supabase/migrations/20261122233000_disponibilites_locataire_incident.sql) et le [contrôle de disponibilité de l’artisan](../app/src/socle/reservations.ts#L17-L33) ne calculent pas leur intersection. Le [minimum de trois](../app/src/domaines/09-rendez-vous/reservation.ts) empêche même de proposer une seule plage commune. |
| Alerte au propriétaire en l’absence d’accord | existe mais pas raccordé | [Gerimmo prévoit un arbitrage](../app/tests/sprint7-artisans.test.ts) après six créneaux refusés. Aucun scénario R1 à R4 n’alerte le propriétaire lorsque deux calendriers ne se recoupent pas. |
| Report et annulation | existe et fonctionne | [R2 en essai isolé](../app/tests/domaines/09-rendez-vous/report.test.ts) reprend C-33. Le locataire propose trois dates au moins 24 h avant, deux demandes au plus, réponse de l’artisan sous 48 h. Le créneau initial tient sans accord. Cette règle de report est distincte du premier rendez-vous. |
| Rappels une semaine avant et la veille | existe mais pas raccordé | R3 [calcule et simule les deux échéances](../app/tests/domaines/09-rendez-vous/rappels.test.ts) en heure de Paris si la réservation est assez ancienne. [Gerimmo a son propre circuit](../app/supabase/migrations/20260918060000_rappel_rendez_vous.sql). Q6 encadre les envois. Q37 traite une relance différente pour un report. Aucune livraison réelle prouvée pour R3. |
| Agenda partagé | existe mais pas raccordé | C-45 et Q34 décrivent l’agenda propriétaire. L’[agenda artisan](../app/src/app/artisan/agenda/page.tsx) existe aussi. R1 à R4 partagent une confirmation avec le [suivi de 07](../app/src/socle/suivi-incidents.ts), sans démontrer la mise à jour des agendas ordinaires des trois parties. |
| Clients hors Tira dans l’agenda de l’artisan | existe mais pas raccordé | Le [carnet privé](../app/src/app/artisan/clients/page.tsx) sous option et les [chantiers externes dans l’agenda](../app/src/app/artisan/agenda/chantiers-externes.ts) existent dans Gerimmo. R-ART-25 conditionne l’ouverture. R1 vérifie l’occupation. Il reste à démontrer la coexistence dans les deux sens sans divulguer l’identité du client externe. |
| Visites avec le propriétaire | manque | La [SPEC de 03](domaines/03-mise-en-location/SPEC.md#L15) les décrit. La SPEC 09 et les [demandes au socle](DEMANDES_SOCLE.md#L41) reportent ce raccordement à la phase 3, conformément à la [feuille de route](ROADMAP.md). |

## Échanges entre les trois domaines

Le [contrat actuel](EVENEMENTS.md#L11-L20) et le [parcours en gestion directe](EVENEMENTS.md#L28-L36) permettent de distinguer les messages présents de ceux que la fiche attend encore.

| Attente des fiches | État | Échange constaté |
| --- | --- | --- |
| `incident.signale`, `intervention.planifiee` et `facture.validee` | existe et fonctionne | En essai isolé, 07 signale à 08 et 09, 09 confirme à 07 et 08, 08 transmet la validation à 07 et 01. Le traitement fiscal de 05 attend la phase 2. |
| Devis accepté reçu par 09 | existe et fonctionne | Pour R1, [09 attend](../app/src/socle/planning-missions.ts) les deux faits concordants `artisan.choisi` avec la référence du devis et `intervention.acceptee`. Une signature seule ne réserve rien. |
| `devis.envoye` de 08 | manque | A1 conserve le devis. Le contrat n’annonce pas son envoi. |
| `intervention.terminee` de 07 vers 08 | manque | Le contrat couvre `intervention.demarree`. A2 consigne la fin côté 08. Il faut distinguer le compte rendu de l’artisan et la validation par le locataire côté 07. |
| Demande de visite de 03 et `visite.planifiee` de 09 | manque | Aucun des deux échanges dans le contrat. À reprendre ensemble en phase 3. |

## Tâches proposées pour les BACKLOG

Les numéros suivants sont proposés. Les listes existantes restent intactes. Chaque tâche garde les contrôles d’accès par organisation, la reprise sans double effet et un cas de refus. Toute modification du contrat, des écrans historiques ou de la base passe par 00, sans accès direct entre domaines.

**D’abord, corriger la promesse de rendez-vous et vérifier le parcours réel.**

| Tâche | Résultat et test attendu |
| --- | --- |
| 09-05 · Remplacer R1 | Recueillir les disponibilités séparément, dans les deux ordres. Réserver automatiquement un créneau commun, même unique. Vérifier deux réservations concurrentes, une absence et l’absence de double confirmation. Préserver R2. |
| 09-06 · Désaccord | Deux calendriers renseignés sans intersection déclenchent une seule alerte au propriétaire. Aucune alerte tant qu’une réponse manque. Tracer son arbitrage, puis fermer l’alerte. |
| 09-07 · Agendas | Répercuter confirmation, report et annulation dans les trois espaces autorisés. Faire obstacle au chevauchement avec un chantier externe dans les deux sens. Aucun nom de client privé visible ailleurs. |
| 09-08 · Rappels | Relier R3 au service d’envoi sous interrupteur. Sur destinataires fictifs, prouver J−7 et veille, aucun rappel après annulation, aucun doublon après report ou panne. |
| 00 · Parcours dans les espaces habituels | Relier les écrans aux traitements éprouvés. Refaire R4 depuis des comptes de test distincts, recharger chaque écran, refuser une autre organisation et retrouver la même réservation et la même facture. |

**Ensuite, compléter les incidents et les artisans.**

| Tâche | Résultat et test attendu |
| --- | --- |
| 07-03 · Bot photo | Prévoir le bot intégré permis par la fiche, sans dépendance à WhatsApp. Fixer la place des deux entrées Q26 et de la description C-25. Tester photo seule, accès refusé, interruption et reprise du même dossier. |
| 07-04 · Localisation | Conserver lot, pièce et élément. Rapprocher deux pannes du même équipement après clôture, écarter un autre équipement identique dans une autre pièce et distinguer un double envoi. |
| 07-05 · Imputation | Distinguer conseil, décision motivée, contestation et requalification après diagnostic. Conserver les deux motifs et prévenir les parties, sans dette automatique. Arbitrer R-INC-08 et C-24 avant activation. |
| 07-06 · Locataire autonome | Après clarification du donneur d’ordre et des droits Q29, permettre au locataire de piloter le travail à sa charge et de joindre la preuve de son propre artisan. Tester l’inversion d’imputation et la confidentialité des devis du bailleur. |
| 00 · Contrat de fin de travaux et de devis | Spécifier l’envoi du devis et le passage du compte rendu de 08 à 07, puis le retour de la validation de 07 à 08. Tester les arrivées inversées et rejouées, sans photo ni donnée personnelle dans le journal. |
| 07-07 · Réponse du locataire | Définir le départ des sept jours. Tester accord, réserves, silence avant et à l’échéance et reprise après panne. Une réserve empêche la validation tacite. Aucun effet sur l’autorisation de payer. |
| 07-08 · Garanties | Après validation des règles applicables, suivre séparément les trois échéances et leurs justificatifs. Tester une récidive avant et après chaque échéance, et des travaux sans garantie applicable. |
| 08-04 · Attestations | Alerter la supervision une fois par seuil, annuler les rappels après renouvellement, vérifier la nature des travaux et préserver les missions en cours. |
| 08-05 · Réseau | Résoudre la divergence sur la publication des profils. Distinguer visibilité et aptitude à intervenir. Tester profil invité, métier, zone et absence Q30 dès la nouvelle demande. |
| 08-06 · Liste noire globale | Donner au seul super admin la décision motivée, la levée et leur historique. Vérifier deux organisations, la portée locale et la différence avec une suspension. |
| 08-07 · Devis modifiable | Préremplir les postes depuis la demande. Définir les comparables, ne proposer aucun prix à quatre, calculer la médiane à cinq avec une valeur extrême et à six avec deux valeurs centrales. Préserver le prix corrigé par l’artisan. |
| 08-08 · Délégation | Tester juste en dessous, au seuil et juste au-dessus. Exiger l’accord du propriétaire au-dessus, garder le choix humain de l’artisan et préciser le plafond en testant une troisième demande après refus. |
| 08-09 · Devis signé et facture | Reprendre les lignes et la version signée dans un brouillon unique. Justifier un écart, contrôler le mandat et les validations de l’artisan puis du bailleur. Maintenir le verrou Q14 et le dépôt externe. |
| 08-10 · Avis | Relier la clôture à la demande d’avis. Vérifier le masquage à deux avis, la publication au troisième et le retrait qui ramène à deux. Respecter Q20 sur la confidentialité du motif. |
| 09-09 · Visites, phase 3 | Avec 00 et 03, distinguer visite et intervention. Tester deux candidats pour la même place et la libération après annulation. |

**Avant d’activer les nouvelles règles.** Les sept jours et les durées de garantie sont des demandes du kit. Le bilan ne conclut pas à leur portée juridique. Faire préciser via 00 dans [QUESTIONS.md](../QUESTIONS.md) le point de départ, les exceptions et les effets du silence, ainsi que l’identité du client qui engage les travaux lorsque le locataire agit seul. Conserver les validations humaines et les restrictions de Q14 dans l’intervalle.

**Vérifications du bilan.** Lecture du code et des tests à la révision indiquée, [suite complète GitHub réussie sur la base `b5e60ec`](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/50886680852). Sélection locale de 19 fichiers de tests existants sur les trois domaines et Gerimmo, 210 contrôles réussis, 62 ignorés localement en l’absence de base de test configurée. Aucun envoi réel, aucune modification du code, des SPEC ni des BACKLOG.
