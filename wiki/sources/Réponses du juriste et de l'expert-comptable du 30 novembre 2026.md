---
type: source
tags: [juriste, expert-comptable, decence, gel-des-loyers, colocation, solidarite, caf, lmnp, fiches-fiscales, sci]
status: stable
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
| 1 a | Décence énergétique, bail antérieur à l'échéance | Le nouveau seuil de classe s'applique au **prochain renouvellement ou à la prochaine reconduction tacite**, pas au 1er janvier en cours de bail. Les autres critères de décence restent dus (dont le seuil de 450 kWh d'énergie finale par m² et par an). | [[Rénovation énergétique et aides]] : la carte donne la date de la reconduction et renvoie vers un professionnel du droit pour l'effet « d'ici là ». | **Confirmé** dans son principe par la notice du bail, relue le 30/11. Aucun texte lu ne le dit en toutes lettres pour un bail en cours : le renvoi « à vérifier avec un professionnel du droit » reste affiché (voir « Textes relus »). |
| 1 b | Reconduction tacite | Elle suffit, sans nouvelle signature. Le bail **reste valable** (art. 20-1) : le locataire peut demander la mise en conformité ; le juge peut imposer des travaux, réduire ou suspendre le loyer. Le logiciel ne doit ni supprimer les loyers, ni clore le bail, ni dire au locataire de cesser de payer. | Aucun blocage ni clôture : la décision 2B du 22/11 (« action à mener, sans blocage ») s'applique. | **Confirmé.** |
| 1 c | Phrase affichée | « D'après sa durée légale, ce bail a été reconduit » est **trop affirmatif** quand Gerimmo ne connaît qu'une date et applique une durée par défaut. Distinguer date calculée, date confirmée, informations insuffisantes. Ne pas confondre la date anniversaire d'une révision avec une reconduction. | La carte disait « il a été reconduit le … (sauf congé ou durée différente prévue au contrat) ». | **Corrigé** : « d'après sa date de début et la durée légale de ce type de bail, il **aurait été reconduit** le … Cette date est une **estimation, à confirmer** au regard du contrat, de ses avenants et d'un éventuel congé. Si elle est confirmée, ce logement est concerné par cette règle depuis cette date. » La notion de « date confirmée » n'existe pas dans Gerimmo : **à décider** (case « reconduction confirmée » sur le bail). |
| 2 | Outre-mer | Retenir la loi et le décret : classes A à F en 2028, A à E en 2031 ; **pas** d'exclusion de la classe E en 2034. La fiche F2042 est incohérente sur ce point. | `ECHEANCES_DECENCE.outre_mer` : G au 01/01/2028, F au 01/01/2031, rien pour E. | **Confirmé.** |
| 3 | Gel du loyer des logements F et G | Le gel vise les baux conclus, renouvelés ou reconduits depuis le 24/08/2022 (01/07/2024 outre-mer). Un blocage sans distinction **peut empêcher une révision encore permise** (exemple : bail de six ans de juillet 2022, reconduit en juillet 2028). Trois cas : bail dans le champ → bloquer avec le fondement ; bail ancien confirmé → conditions ordinaires de la révision ; historique incomplet → suspendre le calcul et demander les éléments. Gerimmo peut ne pas traiter les baux anciens, **mais doit le dire comme une limite du service**, jamais comme une interdiction de la loi. | La base refuse la révision et la hausse pour tout logement F ou G (écart connu, [[Bail]], « Points à trancher », R01-A1 et R23-A1). L'outil public « Calcul IRL » affirmait « depuis le 24 août 2022, le loyer des logements F et G ne peut plus être révisé ». | **Corrigé** (textes) : la carte « Rénovation et aides », l'outil public « Calcul IRL », le formulaire de révision du bail et les refus de la révision annuelle et de la hausse par avenant donnent la condition de date (métropole et outre-mer) et disent que, pour un bail jamais renouvelé ni reconduit depuis, le refus vient de Gerimmo, pas du gel prévu par la loi, les autres conditions restant à vérifier. **À décider** : ouvrir la révision aux baux anciens (voir « Décisions à prendre »). |
| 4 | Colocataire parti (art. 8-1, VI) | Solidarité : fin à l'arrivée d'un remplaçant, sinon **au plus tard six mois après la date d'effet du congé**. Cette fin n'éteint pas les dettes antérieures (prescription de trois ans). Dette personnelle : **prorata** du dernier mois quand le préavis finit en cours de mois. Loyer à cheval sur la fin de la solidarité : **aucune décision de principe trouvée** ; signaler ces périodes pour vérification plutôt que décider d'après la seule date d'échéance. Sans clause de solidarité : l'obligation cesse à la date d'effet du congé. Dire si le champ « fin de solidarité » est le dernier jour couvert ou le premier jour non couvert. | PR #378 de Codex (suites locataire, non fusionnée) : borne du calcul des loyers historiques. | **À faire par Codex** : voir `livrables/CORRECTIONS-CODEX-2026-11-28.md`, « Note du 30/11 ». |
| 5 | Époux et partenaires de PACS | Le seul départ ne met pas fin à la solidarité (code civil, art. 220, 1751, 515-4) : le comportement de Gerimmo est juste. Mais la solidarité **n'est pas perpétuelle** : divorce opposable (mention à l'état civil), attribution du bail, dissolution du PACS opposable aux tiers (art. 515-7), violences (art. 8-2). Le délai de six mois de la colocation ne s'applique pas automatiquement à ces couples. Remplacer « aucune fin » par un état « **fin d'engagement à déterminer sur justificatifs** ». | [[Bail]], « Solidarité et case mariés ou pacsés » : au départ de l'un, aucune fin de solidarité n'est enregistrée, et rien ne permet d'en enregistrer une plus tard. | **Confirmé** pour le départ ; **à faire** : pouvoir enregistrer l'événement qui met fin à l'engagement (chantier à décider), et ne jamais afficher une date inconnue comme une obligation permanente (à vérifier dans la PR #378). |
| 6 | Aide au logement versée au bailleur | Formule de quittance acceptable ; la compléter (loyer et charges distingués, part versée par la CAF « pour le compte du locataire », phrase « intégralement acquittée » seulement si la période est soldée). Une aide annoncée n'est pas un encaissement ; paiement partiel → reçu, pas quittance. Impayé : en 2026, dette d'au moins deux mensualités nettes ; **à partir du 01/01/2027**, dette supérieure à 450 € ou défaut persistant trois mois (décret n° 2026-84 du 12/02/2026) ; signalement dans les deux mois ; pas de remise à zéro des dossiers au 1er janvier. | PR #367 de Codex (CAF, non fusionnée). | **À faire par Codex** ; décret relu le 30/11 (voir « Textes relus ») : voir la « Note du 30/11 ». |
| 7 | Aides fiscales et activités réservées | La mention « document non officiel » **ne suffit pas** : ce qui compte est ce que fait réellement le service. Un outil de calcul n'est pas une activité réservée par nature. Recommandations : montrer les données sources, les catégories choisies et le détail des totaux ; scénarios à hypothèses explicites plutôt que recommandation personnalisée ; distinguer aide technique et arbitrage fiscal. **Faire revoir trois parcours réels** (2044, 2072, meublé) par un avocat et un expert-comptable. | Fiches 2044 et SCI : montant du livre imprimé à côté de chaque montant arrondi, choix faits par l'utilisateur, « À vérifier avant de recopier ». | **Corrigé** : les deux fiches portent en tête « Aide préparatoire : les montants viennent de votre livre et de vos choix ; chaque ligne montre le montant du livre et le montant à inscrire. Vérifiez-les, et vérifiez qu'ils correspondent à votre situation, avant de déclarer. » **À décider** : la revue des trois parcours par des professionnels. |

## Expert-comptable

| # | Sujet | Ce que dit la réponse | Gerimmo au 30/11 | Suite |
|---|---|---|---|---|
| 1 | Arrondis des fiches 2044 et 2072-S | Additionner les opérations **avec leurs centimes** dans chaque case, arrondir la case à l'euro le plus proche, puis calculer les totaux par les formules du formulaire ; garder la valeur exacte et la valeur déclarée. Quotes-parts des associés : garder la précision des droits, montrer l'écart, **ne pas attribuer d'office un euro** à un associé ; cohérence E = A − B − D par associé. | C'est la chaîne appliquée ([[Fiches d'aide 2044 et 2072]]) : chaque ligne arrondie une fois, totaux refaits sur les lignes arrondies, montant exact du livre imprimé à côté ; parts entières des associés, E = A − B − D, écart annoncé. | **Confirmé.** La réponse cite l'article 1649 undecies du CGI ; le code cite l'article 1657 (lu le 29/11) : à rapprocher. |
| 2 a | LMNP, prorata de la première année | Les deux conventions sont admises ; **30/360 recommandé par défaut** pour un nouveau plan. Ne pas mêler jours réels et dénominateur 360. **Garder la convention d'un plan** au lieu de recalculer en silence. Séparer date d'achat et date de mise en service. | [[Location meublée au réel (LMNP)]] : les deux conventions existent, « jours exacts » par défaut ; en 360, les jours sont conventionnels ; achat et mise en service sont deux dates. **La convention n'est pas enregistrée** : c'est un choix d'affichage. | **Décidé le 30/11** (« fais ce que tu me conseils ») et fait sur la branche de travail : 360 jours par défaut, décompte enregistré par détenteur (migration `20261130120000`). |
| 2 b | Plafond de l'article 39 C | **Global** pour les biens d'une même entreprise, pas bien par bien (BOI-BIC-AMT-20-40-10-20, § 100). Loyers acquis, pas encaissés. Quand la location porte aussi sur un élément non amortissable (terrain), seule la part de loyer des éléments amortissables compte (§ 50). | Plafond calculé sur l'ensemble des logements meublés du détenteur, à partir des loyers appelés. **La part de loyer du terrain n'est pas retirée.** | **Confirmé** pour le plafond global (§ 100 relu). **Corrigé** : l'écran cite le § 100 et dit que Gerimmo ne retire pas la part de loyer du terrain (§ 50 relu), point à vérifier avec le comptable. Retirer cette part dans le calcul : **à décider** (aucun texte lu ne donne la méthode de ventilation). |
| 2 c | CFE, copropriété, TEOM | CFE : charge de l'**activité** (déduction du critère, la CFE n'est pas nommée au § 70). Charges courantes de copropriété et TEOM : charges du **bien**, selon leur nature (un appel de fonds peut être une avance ou des travaux à immobiliser). | CFE saisie parmi les frais d'activité ; copropriété et TEOM lues au livre comme charges du bien ; travaux et mobilier à classer un à un. | **Confirmé.** |
| 2 d | Déficits reportables | Dix ans, sur les seuls bénéfices LMNP. « Les plus anciens d'abord » : **recommandation de gestion**, pas trouvée dans un texte. Deux stocks distincts : déficits (dix ans) et amortissements écartés par l'article 39 C (sans ce délai). | Les deux stocks sont séparés ; déficits imputés du plus ancien au plus récent ; plus de dix ans : écartés. | **Confirmé.** |
| 2 e | Registre des immobilisations | Pas de liste officielle de colonnes. Contenu proposé : identification et référence de la pièce, dates (achat, entrée, mise en service), valeur d'entrée et sa justification (frais, TVA, ventilation du terrain), base amortissable, plan (méthode, durée, départ, convention), suivi annuel, sortie (date, motif, prix de cession). Plus un état de suivi des amortissements écartés, par bien (modèle BOI-FORM-000038). | Registre : nature, libellé, valeur, achat, mise en service, durée, sortie. **Manquent** : référence de la pièce, justification de la ventilation du terrain, motif et prix de sortie, convention enregistrée ; le stock d'amortissements écartés est global, pas par bien. | **À faire** (chantier à décider). |
| 3 | Déficit foncier relevé à 21 400 € | Retenir le **31/12/2027** pour les dépenses payées en 2026 et 2027 (loi de finances pour 2026, art. 47 ; décret n° 2026-1062 du 17/11/2026). **Deux périodes** dans le moteur : 2023-2025 (dispositif initial) et 2026-2027 (DPE initial E, F ou G valide entre le 01/01/2026 et la veille des travaux). 224 bis n'est pas repris en 224 ; 9 bis de la 2072 est un « dont » de la ligne 9. | Simulateur : limite relevée des dépenses éligibles, sans dépasser 21 400 €, fenêtre jusqu'au 31/12/2027. Les fiches **ne suivent pas** les lignes 224 bis et 9 bis (dit sur la fiche). | **Confirmé** pour la date (loi et décret relus). Le simulateur ne vérifie pas la condition du DPE initial (valide entre le 01/01/2026 et la veille des travaux) : **à faire**. |
| 4 | Associé qui n'a que des parts de SCI | Reporter directement sur la 2042 est une **faculté** (BOI-RFPI-DECLA-30, § 70), avec une note annexe. 4BA reçoit un **bénéfice**, jamais un montant négatif ; déficit : 4BB et 4BC selon sa composition (intérêts) ; déficits antérieurs : 4BD. Pas de micro-foncier pour des seules parts de SCI. | La fiche SCI renvoie chaque associé vers la rubrique 110 de sa 2044. | **Corrigé** (§ 70 relu) : la fiche SCI dit la dispense de 2044 et le report direct en 4BA avec une note annexe ; elle dit que 4BA ne reçoit qu'un bénéfice et qu'un déficit se répartit entre 4BB et 4BC par le calcul de la 2044. |

## Textes relus

Le 30/11, les textes cités par les deux réponses ont été rouverts sur les sites officiels lisibles depuis la session.
BOFiP et service-public : pages téléchargées, citations exactes. Légifrance : lu par l'outil de lecture web, par
fragments ; le fond est sûr, la ponctuation ne l'est pas au caractère près. **Aucun texte cité n'est introuvable.**

| Point | Texte relu | Résultat |
|---|---|---|
| Colocation (juriste 4) | Loi du 6 juillet 1989, art. 8-1, I et VI (page « en vigueur au 29 novembre 2026 ») | **Confirmé** : fin de la solidarité « à la date d'effet du congé régulièrement délivré et lorsqu'un nouveau colocataire figure au bail », sinon « au plus tard à l'expiration d'un délai de six mois après la date d'effet du congé » ; la colocation exclut la location « consentie exclusivement à des époux ou à des partenaires liés par un pacte civil de solidarité au moment de la conclusion initiale du contrat ». |
| Violences (juriste 5) | Même loi, art. 8-2 | **Confirmé** : fin de la solidarité « le lendemain du jour de la première présentation du courrier […] pour les dettes nées à compter de cette date ». La réponse omet la pièce à joindre : ordonnance de protection, ou condamnation pénale de moins de six mois. |
| Époux et PACS (juriste 5) | Code civil, art. 220, 1751, 515-4, 515-7 | **Confirmé.** Art. 515-7 : la dissolution « est opposable aux tiers à partir du jour où les formalités de publicité ont été accomplies ». Art. 1751 : pour des partenaires de PACS, la cotitularité suppose une demande conjointe. |
| Impayé et aide au logement, 2026 (juriste 6) | Code de la construction et de l'habitation, art. R. 824-1 et R. 824-4 (en vigueur au 30/11/2026) | **Confirmé** : impayé constitué quand la dette atteint « deux fois le montant mensuel net du loyer et des charges » (aide versée au bailleur) ; signalement « dans un délai de deux mois ». La fiche service-public F31272 écrit « hors charges » : elle s'écarte du texte. |
| Impayé et aide au logement, 2027 (juriste 6) | Décret n° 2026-84 du 12 février 2026 (JO du 13 février 2026) | **Confirmé**, avec des précisions : entrée en vigueur le 1er janvier 2027 ; l'impayé est constitué « trois mois après un premier défaut de paiement constaté par le bailleur, quel que soit son montant », ou « lorsque le montant de l'impayé dépasse 450 euros » ; signalement dans les deux mois. Les articles sont **renumérotés** (définition : R. 824-2 ; signalement : R. 824-3) et le texte ne distingue plus selon qui reçoit l'aide. Article 5 : applicable aux impayés signalés à compter du 1er janvier 2027, avec des règles pour les aides déjà suspendues. |
| Déficit foncier (comptable 3) | Loi de finances pour 2026 (n° 2026-103 du 19 février 2026), art. 47 ; décret n° 2026-1062 du 17 novembre 2026 ; CGI, annexe III, art. 41 DO | **Confirmé** : dépenses « payées entre le 1er janvier 2026 et le 31 décembre 2027 » ; DPE initial E, F ou G « en cours de validité à une date comprise entre le 1er janvier 2026 et la veille de la réalisation des travaux » ; DPE final A à D, travaux « réalisés au plus tard le 31 décembre 2027 ». |
| Associé de SCI (comptable 4) | BOFiP, BOI-RFPI-DECLA-30, § 70 (version du 09/04/2026) | **Confirmé** : l'associé qui n'a pas d'autres revenus fonciers « est dispensé de déposer une déclaration de revenus fonciers et peut porter directement les revenus de ses parts immobilières sur sa déclaration de revenus n° 2042 », avec une note annexe. Exclut les parts de SCPI ouvrant droit à la déduction de l'article 31 bis. |
| Plafond de l'article 39 C (comptable 2 b et 2 c) | BOFiP, BOI-BIC-AMT-20-40-10-20 (version du 01/03/2017), § 50, § 60, § 70, § 100 | **Confirmé** pour le plafond global (§ 100 : « il n'y a pas lieu d'appliquer cette limite en considérant isolément chacun de ces biens ») et pour les loyers (§ 50 : « ne retenir que la part des loyers correspondant aux seuls biens amortissables »). **Nuances** : le mot « terrain » n'y figure pas ; la taxe foncière est citée au § 60, pas au § 70 ; la CFE n'est nommée nulle part (la réponse le disait). |
| Décence et bail en cours (juriste 1 a) | Notice d'information annexée aux baux (arrêté du 29 mai 2015, version du 18/10/2026) ; fiches F2042 et F16096 ; loi de 1989, art. 6 ; décret n° 2002-120, art. 3 bis | **Partiellement** : la notice dit les critères « applicables aux échéances successives […] à tous les nouveaux contrats de location conclus, renouvelés ou tacitement reconduits à compter de chacune de ces dates ». **Aucune source lue ne dit en toutes lettres** qu'un bail en cours n'est concerné qu'à compter de sa reconduction : la loi et le décret ne donnent que des dates. Gerimmo garde donc le renvoi vers un professionnel du droit. |
| Seuil de 450 kWh (juriste 1 a) | Décret n° 2021-19 du 11 janvier 2021, art. 1er et 2 | **Contradiction entre sources officielles** : le décret ne vise que les « nouveaux contrats de location conclus à compter » du 1er janvier 2023 ; la notice et la fiche F2042 y ajoutent les baux renouvelés ou reconduits. Ce seuil ne figure plus à l'article 3 bis depuis le 1er janvier 2025 (classe F). Gerimmo n'affiche pas ce seuil. |

Non relus : l'article 1649 undecies du CGI (arrondi), la jurisprudence citée (Cour de cassation, cour d'appel de Pau), la
page du ministère sur les passoires thermiques (site inaccessible depuis la session), l'état du projet de loi au Sénat.

## Relecture indépendante des corrections (30/11)

Un relecteur indépendant a relu les corrections du 30/11. Onze constats, dont un défaut et cinq risques, tous traités :

- la date d'outre-mer (1er juillet 2024) manquait à quatre endroits où seule la métropole était citée ;
- « bail plus ancien » seul pouvait tromper : un bail de trois ans signé avant 2022 a normalement été reconduit depuis ;
  le texte dit désormais « ni renouvelé ni reconduit tacitement depuis » ;
- « non une interdiction de la loi » pouvait se lire « la loi l'autorise » : remplacé par « ce refus vient de Gerimmo,
  pas du gel des loyers prévu par la loi ; les autres conditions de la révision restent à vérifier » ;
- la hausse par avenant gardait un autre discours (« exception ») : même texte que la révision ;
- trois parties du changement n'étaient gardées par aucun test : tests ajoutés, dont un qui parcourt toutes les
  migrations et échoue si le message de refus de la base change ;
- mention des fiches : « calculs détaillés » promettait plus que le PDF ne montre ; phrase refaite.

Non traité : le nom interne `revisionInterditeDpe` (sans effet à l'écran).

## Décisions prises le 30/11

Le dirigeant a répondu « Concernant les décisions, fais ce que tu me conseils » : le refus est gardé pour la révision d'un
logement F ou G à bail ancien ; 360 jours par défaut en meublé, décompte enregistré ; fin d'engagement d'un époux ou
partenaire à prévoir sans urgence ; revue de trois parcours par des professionnels à faire avant l'ouverture au public
(dossier préparé par l'agent) ; pas de vérification automatique des DPE pour l'instant. Détail :
`DECISIONS-2026-11-24.md`.

## Décisions soumises au dirigeant (liste d'origine)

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
> - **Seuil de 450 kWh** : le décret de 2021 ne vise que les nouveaux contrats ; la notice et la fiche F2042 y ajoutent
>   les baux renouvelés ou reconduits. Contradiction entre sources officielles, non tranchée.
> - **Impayé et aide au logement** : la fiche F31272 dit « hors charges », le code dit « du loyer et des charges ». Le
>   texte l'emporte.
> - **Part de loyer du terrain** dans le plafond de l'article 39 C : le § 50 parle de biens « non amortissables » sans
>   nommer le terrain, et aucun texte lu ne donne la méthode de ventilation.
