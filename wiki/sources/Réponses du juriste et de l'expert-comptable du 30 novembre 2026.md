---
type: source
tags: [juriste, expert-comptable, decence, gel-des-loyers, colocation, solidarite, caf, lmnp, fiches-fiscales, sci]
status: in-progress
created: 2026-11-30
updated: 2026-11-30
sources: []
source-file: "REPONSES-JURISTE-ET-COMPTABLE-2026-11-30.md (texte collé par le dirigeant dans la session du 30/11/2026 ; pas de document dans raw/)"
source-type: réponses à des questions de l'agent, sans nom ni signature
source-date: 2026-11-30
---

# Réponses du juriste et de l'expert-comptable du 30 novembre 2026

**Fichier :** `REPONSES-JURISTE-ET-COMPTABLE-2026-11-30.md` (questions envoyées et réponses reçues, mot pour mot).

Le 30/11/2026, le dirigeant a envoyé onze questions rédigées par l'agent (sept au juriste, quatre à l'expert-comptable),
puis a collé les deux réponses dans la session. Elles ne portent **ni nom ni signature** : ce n'est pas une consultation
signée. La règle du 24/11 s'applique (`JURISTE.md`, `REPONSES-JURISTE.md`) : **aucune réponse ne vaut « conforme » sans
le texte officiel relu ; si le texte lu contredit une réponse, le texte l'emporte.**

Cette page rapproche chaque réponse de ce que fait Gerimmo. Trois niveaux :

- **Confirmé** : la réponse dit ce que Gerimmo fait déjà.
- **Corrigé** : une formulation ou un calcul a été ajusté le 30/11, sur la branche de travail (non publié).
- **À décider** ou **à faire** : ce qui demande un choix du dirigeant, un chantier, ou concerne une PR de Codex.

## Juriste

| # | Sujet | Ce que dit la réponse | Gerimmo au 30/11 | Suite |
|---|---|---|---|---|
| 1 a | Décence énergétique, bail antérieur à l'échéance | Le nouveau seuil de classe s'applique au **prochain renouvellement ou à la prochaine reconduction tacite**, pas au 1er janvier en cours de bail. Les autres critères de décence restent dus (dont le seuil de 450 kWh d'énergie finale par m² et par an). | [[Rénovation énergétique et aides]] : la carte donne la date de la reconduction et renvoie vers un professionnel du droit pour l'effet « d'ici là ». | **Confirmé** dans son principe. Le renvoi « à vérifier avec un professionnel du droit » reste affiché tant que la source officielle citée (ministère, notice du bail) n'est pas relue : voir « Textes relus ». |
| 1 b | Reconduction tacite | Elle suffit, sans nouvelle signature. Le bail **reste valable** (art. 20-1) : le locataire peut demander la mise en conformité ; le juge peut imposer des travaux, réduire ou suspendre le loyer. Le logiciel ne doit ni supprimer les loyers, ni clore le bail, ni dire au locataire de cesser de payer. | Aucun blocage ni clôture : la décision 2B du 22/11 (« action à mener, sans blocage ») s'applique. | **Confirmé.** |
| 1 c | Phrase affichée | « D'après sa durée légale, ce bail a été reconduit » est **trop affirmatif** quand Gerimmo ne connaît qu'une date et applique une durée par défaut. Distinguer date calculée, date confirmée, informations insuffisantes. Ne pas confondre la date anniversaire d'une révision avec une reconduction. | La carte disait « il a été reconduit le … (sauf congé ou durée différente prévue au contrat) ». | **Corrigé** : « sa première reconduction à compter du … est **estimée** au … Cette date est **à confirmer** au regard du contrat, de ses avenants et d'un éventuel congé. Si elle est confirmée, ce logement est concerné par cette règle depuis cette date. » La notion de « date confirmée » n'existe pas dans Gerimmo : **à décider** (case « reconduction confirmée » sur le bail). |
| 2 | Outre-mer | Retenir la loi et le décret : classes A à F en 2028, A à E en 2031 ; **pas** d'exclusion de la classe E en 2034. La fiche F2042 est incohérente sur ce point. | `ECHEANCES_DECENCE.outre_mer` : G au 01/01/2028, F au 01/01/2031, rien pour E. | **Confirmé.** |
| 3 | Gel du loyer des logements F et G | Le gel vise les baux conclus, renouvelés ou reconduits depuis le 24/08/2022 (01/07/2024 outre-mer). Un blocage sans distinction **peut empêcher une révision encore permise** (exemple : bail de six ans de juillet 2022, reconduit en juillet 2028). Trois cas : bail dans le champ → bloquer avec le fondement ; bail ancien confirmé → conditions ordinaires de la révision ; historique incomplet → suspendre le calcul et demander les éléments. Gerimmo peut ne pas traiter les baux anciens, **mais doit le dire comme une limite du service**, jamais comme une interdiction de la loi. | La base refuse la révision et la hausse pour tout logement F ou G (écart connu, [[Bail]], « Points à trancher », R01-A1 et R23-A1). L'outil public « Calcul IRL » affirmait « depuis le 24 août 2022, le loyer des logements F et G ne peut plus être révisé ». | **Corrigé** (textes) : l'outil public et la carte « Rénovation et aides » donnent la condition de date et disent que, pour un bail plus ancien, le refus est une limite de l'outil. **À décider** : ouvrir la révision aux baux anciens (voir « Décisions à prendre »). |
| 4 | Colocataire parti (art. 8-1, VI) | Solidarité : fin à l'arrivée d'un remplaçant, sinon **au plus tard six mois après la date d'effet du congé**. Cette fin n'éteint pas les dettes antérieures (prescription de trois ans). Dette personnelle : **prorata** du dernier mois quand le préavis finit en cours de mois. Loyer à cheval sur la fin de la solidarité : **aucune décision de principe trouvée** ; signaler ces périodes pour vérification plutôt que décider d'après la seule date d'échéance. Sans clause de solidarité : l'obligation cesse à la date d'effet du congé. Dire si le champ « fin de solidarité » est le dernier jour couvert ou le premier jour non couvert. | PR #378 de Codex (suites locataire, non fusionnée) : borne du calcul des loyers historiques. | **À faire par Codex** : voir `livrables/CORRECTIONS-CODEX-2026-11-28.md`, « Note du 30/11 ». |
| 5 | Époux et partenaires de PACS | Le seul départ ne met pas fin à la solidarité (code civil, art. 220, 1751, 515-4) : le comportement de Gerimmo est juste. Mais la solidarité **n'est pas perpétuelle** : divorce opposable (mention à l'état civil), attribution du bail, dissolution du PACS opposable aux tiers (art. 515-7), violences (art. 8-2). Le délai de six mois de la colocation ne s'applique pas automatiquement à ces couples. Remplacer « aucune fin » par un état « **fin d'engagement à déterminer sur justificatifs** ». | [[Bail]], « Solidarité et case mariés ou pacsés » : au départ de l'un, aucune fin de solidarité n'est enregistrée, et rien ne permet d'en enregistrer une plus tard. | **Confirmé** pour le départ ; **à faire** : pouvoir enregistrer l'événement qui met fin à l'engagement (chantier à décider), et ne jamais afficher une date inconnue comme une obligation permanente (à vérifier dans la PR #378). |
| 6 | Aide au logement versée au bailleur | Formule de quittance acceptable ; la compléter (loyer et charges distingués, part versée par la CAF « pour le compte du locataire », phrase « intégralement acquittée » seulement si la période est soldée). Une aide annoncée n'est pas un encaissement ; paiement partiel → reçu, pas quittance. Impayé : en 2026, dette d'au moins deux mensualités nettes ; **à partir du 01/01/2027**, dette supérieure à 450 € ou défaut persistant trois mois (décret n° 2026-84 du 12/02/2026) ; signalement dans les deux mois ; pas de remise à zéro des dossiers au 1er janvier. | PR #367 de Codex (CAF, non fusionnée). | **À faire par Codex**, après relecture du décret : voir la « Note du 30/11 ». |
| 7 | Aides fiscales et activités réservées | La mention « document non officiel » **ne suffit pas** : ce qui compte est ce que fait réellement le service. Un outil de calcul n'est pas une activité réservée par nature. Recommandations : montrer les données sources, les catégories choisies et le détail des totaux ; scénarios à hypothèses explicites plutôt que recommandation personnalisée ; distinguer aide technique et arbitrage fiscal. **Faire revoir trois parcours réels** (2044, 2072, meublé) par un avocat et un expert-comptable. | Fiches 2044 et SCI : montant du livre imprimé à côté de chaque montant arrondi, choix faits par l'utilisateur, « À vérifier avant de recopier ». | **Corrigé** : les deux fiches portent en tête « Aide préparatoire établie à partir des données et des choix que vous avez enregistrés… Vérifiez leur exactitude et leur adéquation à votre situation avant toute déclaration. » **À décider** : la revue des trois parcours par des professionnels. |

## Expert-comptable

| # | Sujet | Ce que dit la réponse | Gerimmo au 30/11 | Suite |
|---|---|---|---|---|
| 1 | Arrondis des fiches 2044 et 2072-S | Additionner les opérations **avec leurs centimes** dans chaque case, arrondir la case à l'euro le plus proche, puis calculer les totaux par les formules du formulaire ; garder la valeur exacte et la valeur déclarée. Quotes-parts des associés : garder la précision des droits, montrer l'écart, **ne pas attribuer d'office un euro** à un associé ; cohérence E = A − B − D par associé. | C'est la chaîne appliquée ([[Fiches d'aide 2044 et 2072]]) : chaque ligne arrondie une fois, totaux refaits sur les lignes arrondies, montant exact du livre imprimé à côté ; parts entières des associés, E = A − B − D, écart annoncé. | **Confirmé.** La réponse cite l'article 1649 undecies du CGI ; le code cite l'article 1657 (lu le 29/11) : à rapprocher. |
| 2 a | LMNP, prorata de la première année | Les deux conventions sont admises ; **30/360 recommandé par défaut** pour un nouveau plan. Ne pas mêler jours réels et dénominateur 360. **Garder la convention d'un plan** au lieu de recalculer en silence. Séparer date d'achat et date de mise en service. | [[Location meublée au réel (LMNP)]] : les deux conventions existent, « jours exacts » par défaut ; en 360, les jours sont conventionnels ; achat et mise en service sont deux dates. **La convention n'est pas enregistrée** : c'est un choix d'affichage. | **À décider** : défaut à 360 jours, et convention enregistrée avec le registre (migration). |
| 2 b | Plafond de l'article 39 C | **Global** pour les biens d'une même entreprise, pas bien par bien (BOI-BIC-AMT-20-40-10-20, § 100). Loyers acquis, pas encaissés. Quand la location porte aussi sur un élément non amortissable (terrain), seule la part de loyer des éléments amortissables compte (§ 50). | Plafond calculé sur l'ensemble des logements meublés du détenteur, à partir des loyers appelés. **La part de loyer du terrain n'est pas retirée.** | **Confirmé** pour le plafond global. Part du terrain : **à faire** après relecture du § 50 (voir « Textes relus »). |
| 2 c | CFE, copropriété, TEOM | CFE : charge de l'**activité** (déduction du critère, la CFE n'est pas nommée au § 70). Charges courantes de copropriété et TEOM : charges du **bien**, selon leur nature (un appel de fonds peut être une avance ou des travaux à immobiliser). | CFE saisie parmi les frais d'activité ; copropriété et TEOM lues au livre comme charges du bien ; travaux et mobilier à classer un à un. | **Confirmé.** |
| 2 d | Déficits reportables | Dix ans, sur les seuls bénéfices LMNP. « Les plus anciens d'abord » : **recommandation de gestion**, pas trouvée dans un texte. Deux stocks distincts : déficits (dix ans) et amortissements écartés par l'article 39 C (sans ce délai). | Les deux stocks sont séparés ; déficits imputés du plus ancien au plus récent ; plus de dix ans : écartés. | **Confirmé.** |
| 2 e | Registre des immobilisations | Pas de liste officielle de colonnes. Contenu proposé : identification et référence de la pièce, dates (achat, entrée, mise en service), valeur d'entrée et sa justification (frais, TVA, ventilation du terrain), base amortissable, plan (méthode, durée, départ, convention), suivi annuel, sortie (date, motif, prix de cession). Plus un état de suivi des amortissements écartés, par bien (modèle BOI-FORM-000038). | Registre : nature, libellé, valeur, achat, mise en service, durée, sortie. **Manquent** : référence de la pièce, justification de la ventilation du terrain, motif et prix de sortie, convention enregistrée ; le stock d'amortissements écartés est global, pas par bien. | **À faire** (chantier à décider). |
| 3 | Déficit foncier relevé à 21 400 € | Retenir le **31/12/2027** pour les dépenses payées en 2026 et 2027 (loi de finances pour 2026, art. 47 ; décret n° 2026-1062 du 17/11/2026). **Deux périodes** dans le moteur : 2023-2025 (dispositif initial) et 2026-2027 (DPE initial E, F ou G valide entre le 01/01/2026 et la veille des travaux). 224 bis n'est pas repris en 224 ; 9 bis de la 2072 est un « dont » de la ligne 9. | Simulateur : limite relevée des dépenses éligibles, sans dépasser 21 400 €, fenêtre jusqu'au 31/12/2027. Les fiches **ne suivent pas** les lignes 224 bis et 9 bis (dit sur la fiche). | **Confirmé** pour la date. Condition du DPE initial des dépenses de 2026 et 2027 : **à faire** après relecture du décret. |
| 4 | Associé qui n'a que des parts de SCI | Reporter directement sur la 2042 est une **faculté** (BOI-RFPI-DECLA-30, § 70), avec une note annexe. 4BA reçoit un **bénéfice**, jamais un montant négatif ; déficit : 4BB et 4BC selon sa composition (intérêts) ; déficits antérieurs : 4BD. Pas de micro-foncier pour des seules parts de SCI. | La fiche SCI renvoie chaque associé vers la rubrique 110 de sa 2044. | **À faire** après relecture du § 70 : dire la faculté et les cases 4BA, 4BB, 4BC, 4BD (voir « Textes relus »). |

## Textes relus

Vérification en cours le 30/11 : les textes cités par les deux réponses sont rouverts sur les sites officiels lisibles
depuis la session. Résultat ajouté ci-dessous dès qu'il est connu.

## Décisions à prendre par le dirigeant

1. **Révision du loyer d'un logement F ou G dont le bail est ancien** : garder le refus (dit désormais comme une limite
   de Gerimmo), ou ouvrir la révision quand le bail n'a été ni renouvelé ni reconduit depuis le 24/08/2022. En
   métropole, cela ne concerne plus que des baux de six ans (bailleur personne morale) conclus avant cette date.
2. **Meublé au réel** : passer la convention par défaut à 360 jours et l'enregistrer avec le registre.
3. **Fin d'engagement d'un époux ou d'un partenaire de PACS** : ajouter la saisie de l'événement (divorce opposable,
   dissolution du PACS, attribution du bail, violences).
4. **Revue de trois parcours réels** (2044, 2072, meublé) par un avocat et un expert-comptable, avant d'ouvrir ces
   fonctions au public.

> [!warning] Points à trancher / contradictions
> - **Nature des réponses** : ni nom ni signature. Si elles viennent de professionnels qui les signent, le dire
>   changera leur poids ; d'ici là, la règle du 24/11 s'applique.
> - **Loyer à cheval sur la fin de la solidarité** d'un colocataire : la réponse dit n'avoir trouvé aucune décision de
>   principe. Gerimmo ne doit pas trancher seul.
> - **Fondement de l'arrondi** : article 1649 undecies du CGI selon la réponse, article 1657 selon le code de Gerimmo.
> - **Textes postérieurs à juillet 2026** cités par les réponses (arrêté du 09/10/2026, décret n° 2026-84, décret
>   n° 2026-1062, vote du 24/11/2026) : à relire avant de s'en servir.
