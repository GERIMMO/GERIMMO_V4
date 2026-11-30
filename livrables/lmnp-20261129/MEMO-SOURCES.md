# Mémo sourcé — LMNP au régime réel (BIC) : règles pour l'implémentation (revenus 2026, déclarés en 2027)

- **Rédigé le** : 29/11/2026 — toutes les sources ci-dessous ont été lues le 29/11/2026.
- **Public** : développeurs Gerimmo (module fiscal V2 « meublé »). Ce mémo n'est **pas** un conseil fiscal.
- **Règle d'écriture** : chaque règle = « Règle — source (URL) — lu le 29/11/2026 — citation courte ». Une règle sans source officielle lue est marquée **À VÉRIFIER — non lu**.

## 0. Méthode et limites d'accès (à lire avant d'utiliser le mémo)

- **BOFiP** (bofip.impots.gouv.fr) : texte intégral téléchargé et lu ; les citations BOFiP sont **mot pour mot**. Les numéros « § » sont ceux du BOFiP.
- **Légifrance** : le site bloque le téléchargement direct (protection Cloudflare) ; les articles ont été lus via l'outil de lecture web, qui ne restitue que des **extraits de 125 caractères au plus**. Ces citations sont marquées « (extrait Légifrance) » : elles sont fiables pour le sens et l'en-tête de version, mais doivent être **recontrôlées mot à mot** par un humain avant d'être affichées dans l'application.
- **impots.gouv.fr** : pages et PDF téléchargés et lus (date de mise à jour de chaque page indiquée).
- **Inaccessibles depuis l'environnement** : assemblee-nationale.fr et senat.fr (nom de domaine non résolu : hors liste réseau autorisée), economie.gouv.fr (HTTP 403). Conséquence : le **projet de loi de finances pour 2027** n'a pas pu être lu (voir § 6.6).
- **Sources secondaires** (presse, blogs) : utilisées seulement pour repérer des références (PLF 2027) ; elles ne fondent aucune règle.

---

## 1. Régimes : micro-BIC, option pour le réel, LMNP / LMP

### 1.1 Micro-BIC — location meublée de longue durée (revenus 2026)

- **Seuil 83 600 € et abattement 50 % pour les revenus perçus à partir de 2026** (toutes les locations meublées sauf les meublés de tourisme non classés) — BOFiP ACTU-2025-00127 du 19/08/2026, § 2 (https://bofip.impots.gouv.fr/bofip/14765-PGP.html/ACTU-2025-00127) — lu le 29/11/2026 — « Pour les revenus perçus à compter de l'année 2026, l'ensemble des activités de location en meublé relève du seuil de chiffre d'affaires de 83 600 € et d'un abattement de 50 %, à l'exception des activités de location de meublés touristiques non classés qui bénéficient d'un seuil de 15 000 € de chiffre d'affaires et d'un abattement de 30 %. »
- **Barème officiel 2026-2028, catégorie « autres entreprises » (qui inclut la location de meublés d'habitation)** : micro-BIC si recettes N-1 ou N-2 ≤ 83 600 € ; réel simplifié au-delà et jusqu'à 286 000 € ; réel normal au-delà — BOI-BAREME-000044 du 19/08/2026, § 20 (https://bofip.impots.gouv.fr/bofip/14069-PGP.html/identifiant=BOI-BAREME-000044-20260819) — lu le 29/11/2026 — « Inférieur ou égal à 83 600 € […] Micro-BIC » ; « Par autres entreprises, il faut entendre notamment les entreprises : […] de location de meublés d'habitation ».
- **Rappel revenus 2025 (déclarés en 2026)** : 77 700 € et 50 % — même barème, § 20 — « Seuils applicables pour l'année 2025 […] Inférieur ou égal à 77 700 € ». Confirmé par impots.gouv.fr, « Les régimes d'imposition » (modifiée le 08/04/2026) (https://www.impots.gouv.fr/particulier/les-regimes-dimposition) — « 77 700 € pour les locations de chambres d'hôte et de meublés de tourisme classés ainsi que les autres activités de location meublée (location meublée de longue durée) ».
- **Attention aux pages grand public** : les pages impots.gouv.fr lues (« Les régimes d'imposition », 08/04/2026 ; « Location meublée », 23/04/2026) et la FAQ DGFiP de mars 2026 donnent encore les valeurs des revenus 2025 (77 700 €). Pour les revenus 2026, la référence est le BOFiP du 19/08/2026 ci-dessus.
- **Texte légal en vigueur** : art. 50-0 CGI, version en vigueur depuis le 01/07/2026 (modifiée par le décret n° 2026-562 du 29/06/2026, art. 2) (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000042159220/) — lu le 29/11/2026 — (extrait Légifrance) « 83 600 € s'il s'agit d'autres entreprises » ; « un abattement de 50 % pour le chiffre d'affaires provenant d'activités de la catégorie mentionnée au 2° » ; « Ces abattements ne peuvent être inférieurs à 305 €. »
- **Abattement minimal 305 €** et base HT — BOI-BIC-DECLA-20 du 19/08/2026, § 10 (https://bofip.impots.gouv.fr/bofip/1884-PGP.html/identifiant=BOI-BIC-DECLA-20-20260819) — lu le 29/11/2026 — « égal au montant du chiffre d'affaires hors taxes diminué d'un abattement forfaitaire » ; « Chacun de ces abattements ne peut être inférieur à 305 €. »
- **Meublés de tourisme non classés** : 15 000 € / 30 % (2025 et 2026-2028) — BOI-BAREME-000044, § 10 — « Inférieur ou égal à 15 000 € […] Micro-BIC ».
- **Loi n° 2024-1039 du 19/11/2024 (« loi Le Meur »), art. 7** : c'est elle qui a modifié l'art. 50-0 pour le meublé, à partir des revenus 2025 ; les revenus 2024 restent sous l'ancienne rédaction — BOI-BIC-CHAMP-40-20 du 19/08/2026, § 55 (https://bofip.impots.gouv.fr/bofip/3610-PGP.html/identifiant=BOI-BIC-CHAMP-40-20-20260819) — lu le 29/11/2026 — « Conformément au II de cet article, ces dispositions s'appliquent aux revenus perçus à compter du 1er janvier 2025. » La location meublée de longue durée n'a pas changé entre 2024 et 2025 (FAQ DGFiP ci-dessous : « Le régime des locaux meublés d'habitation n'est pas modifié »). Pour 2026, le passage de 77 700 € à 83 600 € vient de la **révision triennale des seuils** (ACTU-2025-00127, § 1 : « La révision triennale des seuils […] est intervenue au 1er janvier 2026 »).
- **Lois de finances 2025 et 2026** : aucune modification des seuils ou abattements micro du meublé longue durée trouvée dans les textes lus. La loi de finances pour 2026 (loi n° 2026-103 du 19/02/2026) touche le meublé sur deux points : le critère LMP des non-résidents (art. 53, § 1.3) et l'art. 150 VB (art. 47, § 2.9).
- **Sortie du micro seulement après deux années de dépassement** — art. 50-0, 1 (extrait Légifrance) « n'excède pas, l'année civile précédente ou la pénultième année » ; FAQ DGFiP « Régime des locations meublées » (03/2026) (https://www.impots.gouv.fr/sites/default/files/media/1_metier/5_international/actualite/faq-lmnp-03_2026.pdf) — lu le 29/11/2026 — « Le passage au régime « Réel » ne devient obligatoire que si vous dépassez les seuils pendant deux années consécutives. »
- **Recettes globalisées** pour le seuil, toutes les locations meublées confondues — même FAQ — « vous devez globaliser l'ensemble des recettes réalisées par toutes vos locations meublées. » Seuil apprécié sur le CA « ajusté s'il y a lieu au prorata du temps d'exploitation » (BOI-BIC-CHAMP-40-20, § 55). Chaque membre du foyer peut relever du micro pour son activité (BOI-BIC-CHAMP-40-10, § 50, cité en 1.3).
- **Indivision : pas de micro-BIC** — impots.gouv.fr « Les régimes d'imposition » (08/04/2026) — « si vous détenez un logement ou un local en indivision, vous ne pouvez pas bénéficier du régime micro. Vous devez déclarer votre revenu en régime réel. » (La FAQ DGFiP ajoute « sauf cas particuliers ».)

### 1.2 Option pour le réel

- **Durée et reconduction** : option valable un an, reconduite tacitement — art. 50-0, 4 (Légifrance, version 01/07/2026) — lu le 29/11/2026 — (extrait Légifrance) « L'option pour un régime réel d'imposition est valable un an et reconduite tacitement chaque année civile pour un an. »
- **Délai d'option** : en cours d'activité, jusqu'à la date limite de dépôt de la déclaration 2042 de l'année précédant celle d'application ; en création, jusqu'à la date limite de la 2042 de la première année, ou par le dépôt de la 2031 dans les délais ; renonciation jusqu'à la date limite de la 2031 de l'année précédente — impots.gouv.fr « Les régimes d'imposition » (08/04/2026) — lu le 29/11/2026 — « en exerçant votre option par courrier auprès de votre service des impôts des entreprises (SIE) jusqu'à la date limite de dépôt de la déclaration d'ensemble des revenus (déclaration n° 2042) souscrite au titre de l'année précédant celle au titre de laquelle cette option s'applique. » ; « Votre option est valable un an et se renouvelle automatiquement. »
- **Passage micro → réel à signaler au SIE** — FAQ DGFiP (03/2026) — « vous devez en informer votre service des impôts des entreprises (SIE), via votre messagerie sécurisée ».

### 1.3 LMNP ou LMP (art. 155, IV CGI)

- **Deux conditions cumulatives pour être LMP** (la condition d'inscription au RCS est abrogée) — art. 155 CGI, version en vigueur depuis le 21/02/2026 (modifiée par la loi n° 2026-103 du 19/02/2026, art. 53) (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000041468265) — lu le 29/11/2026 — (extrait Légifrance) « 1° (Abrogé) » ; « 2° Les recettes annuelles retirées de cette activité par l'ensemble des membres du foyer fiscal excèdent 23 000 € ; » ; « 3° Ces recettes excèdent les revenus du foyer fiscal soumis à l'impôt sur le revenu dans les catégories des traitements […] ».
- **Recettes TTC, loyers acquis, charges comprises** ; indemnités d'assurance loyers incluses ; produits financiers et subventions exclus — BOI-BIC-CHAMP-40-10 du 15/04/2026, § 110 (https://bofip.impots.gouv.fr/bofip/3615-PGP.html/identifiant=BOI-BIC-CHAMP-40-10-20260415) — lu le 29/11/2026 — « Les recettes sont prises en considération toutes taxes comprises et s'entendent du total des loyers acquis, le cas échéant charges comprises, au sens du 2 bis de l'article 38 du CGI. »
- **Appréciation au niveau du foyer fiscal, par année civile, pour toutes les locations** — même BOI, § 50 et § 120 — « Le caractère professionnel ou non professionnel de la location meublée s'apprécie au niveau du foyer fiscal et doit s'appliquer à l'ensemble des locations meublées du foyer fiscal. »
- **Autres revenus comparés = revenus nets** de l'année (salaires y compris pensions, autres BIC, BA, BNC, art. 62), sans les déficits antérieurs — même BOI, § 150 et § 160 — « Il convient de retenir le revenu net de chacune de ces catégories d'imposition, c'est-à-dire après déduction des charges ou abattements. »
- **Prorata en cas de début ou de fin d'activité**, recettes ramenées à 12 mois **sur 365 jours** ; location réputée commencer à l'acquisition (ou à l'achèvement en VEFA) — même BOI, § 170 — « L'ajustement prorata temporis est effectué en fonction du nombre de jours de location par rapport à 365 jours. »
- **Non-résidents (nouveau, impôt sur le revenu 2026 et suivants)** : comparaison avec les revenus d'activité imposés dans l'État de résidence — même BOI, § 165 — « Ces dispositions s'appliquent à l'impôt sur le revenu dû au titre de l'année 2026 et des années suivantes. » (source légale : loi n° 2026-103, art. 53).
- **Le droit social a ses propres critères** (art. L. 611-1 CSS, seuil de 23 000 € seul pour le meublé de tourisme de courte durée) — même BOI, § 40, remarque — « Les critères retenus par le droit fiscal pour caractériser l'exercice à titre professionnel d'une activité de location en meublé peuvent différer de ceux retenus par le droit social. »

---

## 2. Amortissement au réel (LMNP)

### 2.1 Base légale et obligation de comptabiliser

- **Amortissements déductibles = ceux réellement comptabilisés, dans la limite des usages** — art. 39, 1-2° CGI, version en vigueur depuis le 21/02/2026 (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000046872552) — lu le 29/11/2026 — (extrait Légifrance) « les amortissements réellement effectués par l'entreprise, dans la limite de ceux qui sont généralement admis » ; et impots.gouv.fr « Les régimes d'imposition » (08/04/2026) — « seuls les amortissements constatés en comptabilité sont déductibles fiscalement ».
- **Amortissement minimal obligatoire (art. 39 B)**, même en exercice déficitaire ; à défaut, la fraction différée est **définitivement perdue** — BOI-BIC-AMT-10-50-30 du 02/08/2017, § 10, § 20, § 140 (https://bofip.impots.gouv.fr/bofip/4711-PGP.html/identifiant=BOI-BIC-AMT-10-50-30-20170802) — lu le 29/11/2026 — « la somme des amortissements effectivement pratiqués depuis l'acquisition ou la création d'un élément donné ne peut être inférieure au montant cumulé des amortissements calculés suivant le système linéaire » ; « s'applique indistinctement que l'exercice soit bénéficiaire ou déficitaire » ; « l'entreprise perd définitivement le droit de déduire la fraction des amortissements qui a été ainsi différée ».
- **Le plafond de l'art. 39 C s'applique après la règle de l'art. 39 B**, c'est-à-dire sur les amortissements **comptabilisés** — BOI-BIC-AMT-20-40-10-20 du 01/03/2017, § 20 (https://bofip.impots.gouv.fr/bofip/4527-PGP.html/identifiant=BOI-BIC-AMT-20-40-10-20-20170301) — lu le 29/11/2026 — « les dispositions du II de l'article 39 C du CGI s'appliquent aux amortissements comptabilisés […]. En d'autres termes, ces dispositions s'appliquent après celles prévues à l'article 39 B du CGI. »

### 2.2 Plafond de l'art. 39 C : l'amortissement ne crée pas de déficit

- **Texte légal** — art. 39 C, II-2 CGI, version en vigueur depuis le 01/01/2015 (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000029355753) — lu le 29/11/2026 — (extrait Légifrance) « consentie directement ou indirectement par une personne physique » ; « dans la limite du montant du loyer acquis ».
- **Formule** : amortissement déductible = différence positive entre loyers acquis et charges **afférentes au bien** autres que l'amortissement — BOI-BIC-AMT-20-40-10-20, § 40 — « l'amortissement déductible correspond à la différence positive entre le montant des loyers acquis et le montant des charges, autres que l'amortissement, afférentes à ce bien ou ces parts de copropriété. »
- **Loyers acquis = loyers courus**, majorés des dépenses du propriétaire mises à la charge du locataire ; on ne garde que la part des loyers des biens amortissables — même BOI, § 50 — « les loyers acquis, c'est-à-dire courus, quelle que soit leur date de perception ».
- **Charges à retrancher** (exemples officiels pour un immeuble) — même BOI, § 60 — « des dépenses de gestion […], d'entretien, de réparation et d'assurance […] ; des charges afférentes aux emprunts contractés pour l'acquisition, la construction, la réparation ou l'amélioration des immeubles ; des frais de gérance et de rémunération des gardes ou concierges ; des taxes foncières et des taxes annexes à ces impôts etc. »
- **Les charges propres à l'activité mais pas au bien ne sont PAS retranchées** (exemple : frais de comptabilité) — même BOI, § 70 — « les charges liées purement à l'activité de location mais non au bien donné en location ne viennent pas en minoration du loyer acquis […]. A titre d'exemple, il s'agit notamment des frais de comptabilité ». Conséquence pour le calcul : ces charges peuvent faire apparaître un déficit (voir 3.4), l'amortissement non.
- **L'immeuble et ses meubles sont plafonnés ensemble** — BOI-BIC-CHAMP-40-20 du 19/08/2026, § 57 — « le montant de l'amortissement de l'ensemble des biens (immeuble et meubles le garnissant) est admis en déduction du résultat imposable, au titre d'un même exercice, dans la limite du montant du loyer acquis, diminué du montant des autres charges afférentes à ces biens. »
- **Formulation grand public de la DGFiP** — impots.gouv.fr « Les régimes d'imposition » (08/04/2026) — « Cela signifie que les amortissements ne peuvent pas générer de déficit. » (Exemple officiel : loyers 10 000 €, charges 8 000 €, amortissement 3 000 € → 2 000 € déductibles, 1 000 € reportés.)

### 2.3 Report de l'excédent (sans limite de durée)

- **Report sur les exercices suivants, en plus de l'annuité normale, toujours dans la limite loyers − charges** — BOI-BIC-AMT-20-40-10-30 du 12/09/2012, § 10 (https://bofip.impots.gouv.fr/bofip/4555-PGP.html/identifiant=BOI-BIC-AMT-20-40-10-30-20120912) — lu le 29/11/2026 — « La fraction de l'amortissement régulièrement comptabilisée au titre d'un exercice, dont la déduction en franchise d'impôt a été écartée […], peut être déduite du résultat des exercices suivants, en sus de l'annuité normale ou, à défaut, après l'expiration de la durée normale d'utilisation du bien ».
- **Aucune limite de durée** — impots.gouv.fr « Les régimes d'imposition » (08/04/2026) — « les amortissements non déduits sont reportables sur les années suivantes sans limitation dans le temps. Néanmoins, le report des amortissements cesse en cas de vente du logement loué meublé ou en cas d'arrêt de la mise en location si vous n'avez pas d'autre activité imposable dans la catégorie des bénéfices industriels et commerciaux non professionnels. »
- **Fin de la location** : le stock se déduit du bénéfice de l'exercice, l'excédent est reporté — BOI-BIC-AMT-20-40-10-30, § 130 — « l'amortissement non admis en déduction […] et non encore imputé sur le résultat des exercices ultérieurs peut être déduit du bénéfice de cet exercice. Si ce bénéfice n'est pas suffisant, l'excédent d'amortissement est reporté ».
- **Cession** : le stock majore la valeur nette comptable (plus-value professionnelle) — même BOI, § 160 — « majore la valeur nette comptable prise en compte pour le calcul de la plus-value ou de la moins-value de cession. » Attention : pour un LMNP, la plus-value de l'immeuble suit le régime des particuliers (2.9), où la VNC ne sert pas ; d'où la phrase d'impots.gouv.fr ci-dessus (le report « cesse » à la vente).
- **Tableau de suivi à joindre à la déclaration** (modèle BOI-FORM-000038) — BOI-BIC-AMT-20-40-10-40 du 26/08/2013, § 1 (https://bofip.impots.gouv.fr/bofip/4545-PGP.html/identifiant=BOI-BIC-AMT-20-40-10-40-20130826) — lu le 29/11/2026 — « ces amortissements doivent faire l'objet d'un suivi au niveau de la personne physique […]. A cet effet, ces entreprises pourront utiliser un tableau conforme au modèle figurant au BOI-FORM-000038 et qui sera joint à la déclaration de résultat. »

### 2.4 Terrain non amortissable

- **Le terrain ne s'amortit pas ; la ventilation terrain / construction est faite par le loueur, sous sa responsabilité** — BOI-BIC-CHAMP-40-20, § 58 — « les immobilisations qui ne se déprécient pas de manière irréversible, tels les terrains, ne donnent pas lieu à un amortissement […]. Il appartient donc au loueur, sous sa propre responsabilité, de ventiler à l'actif de son bilan la valeur de l'immeuble amortissable de celle du terrain d'assiette. »
- **Méthodes reconnues** (aucun pourcentage forfaitaire officiel) : ventilation dans l'acte notarié en principe ; sinon comparaison avec des ventes de terrains nus proches ; à défaut coût de reconstruction moins vétusté (CE, 15/02/2016, n° 367467) — même BOI, § 58 — « En priorité, il convient de se fonder sur des comparaisons reposant sur des transactions réalisées à des dates proches ».
- **Constructions : prix de revient sans le sol** — BOI-BIC-AMT-10-20 du 05/08/2026, § 10 (https://bofip.impots.gouv.fr/bofip/4590-PGP.html/identifiant=BOI-BIC-AMT-10-20-20260805) — lu le 29/11/2026 — « seul le prix de revient de la construction, à l'exclusion de celui du sol, est susceptible d'être amorti. »

### 2.5 Décomposition par composants

- **Obligation de principe (art. 15 bis ann. II CGI, lu via le BOFiP)** : chaque composant identifié est inscrit à part et a son propre plan d'amortissement ; pour un immeuble, la structure est le gros œuvre — BOI-BIC-CHG-20-10-10 du 13/10/2014, § 80 et § 150 (https://bofip.impots.gouv.fr/bofip/1841-PGP.html/identifiant=BOI-BIC-CHG-20-10-10-20141013) — lu le 29/11/2026 — « les éléments d'une immobilisation répondant à la définition donnée ci-dessus doivent être comptabilisés à l'actif du bilan, distinctement de la structure. Ces éléments font l'objet d'un plan d'amortissement propre » ; « pour les immeubles, le gros-œuvre ».
- **Aucune dispense propre aux LMNP n'a été trouvée.** La simplification comptable PME (avis CNC 2005-D) ne vise que les immobilisations **non décomposables** et reste sans effet fiscal — BOI-BIC-AMT-10-40-10 du 16/12/2013, § 60 (https://bofip.impots.gouv.fr/bofip/2060-PGP.html/identifiant=BOI-BIC-AMT-10-40-10-20131216) — lu le 29/11/2026 — « l'impact de cette mesure demeure strictement cantonné au domaine comptable ».
- **Seuils de tolérance fiscale** (composants qu'on peut ne pas isoler) : valeur unitaire < 500 € HT ; < 1 % du prix de revient pour un immeuble (15 % pour un meuble) ; durée ≥ 80 % de celle de l'ensemble ; durée < 12 mois — BOI-BIC-CHG-20-10-10, § 90 et § 120 — « les éléments, dont la valeur est inférieure à 15 % du prix de revient de l'immobilisation dans son ensemble pour des biens meubles et 1 % pour les immeubles, ne soient pas considérés comme des éléments principaux » ; « dont la durée d'utilisation est égale à 80 % ou plus de la durée réelle d'utilisation de l'immobilisation prise dans son ensemble ne soient pas identifiés en tant que tels ».
- **Composants types cités par le BOFiP pour les immeubles** (étude du logement social, à « relativiser ») : menuiseries extérieures, chauffage, étanchéité, ravalement avec amélioration ; éventuellement électricité, plomberie / sanitaire, ascenseur — même BOI, § 160 — « Il ressort de cette étude une décomposition minimale en quatre composants ». La décomposition comptable n'est pas remise en cause « sous réserve qu'elle ne résulte pas d'erreurs manifestes ».

### 2.6 Durées d'amortissement : pas de barème officiel

- **L'administration ne fixe pas de durées uniformes** : la durée fiscale est la durée d'usage de la profession — BOI-BIC-AMT-10-40-10, § 230 et § 310 — « Il n'est donc pas possible de fixer d'une manière uniforme les taux d'amortissement linéaires pouvant être réputés normaux. »
- **Seuls repères officiels : des taux « usuels » donnés « à titre purement indicatif »** — BOI-BIC-AMT-10-40-30 du 23/09/2013, § 1 à 7 (https://bofip.impots.gouv.fr/bofip/4520-PGP.html/identifiant=BOI-BIC-AMT-10-40-30-20130923) — lu le 29/11/2026 — « La liste des taux les plus couramment appliqués dans la pratique figure ci-dessous : elle est donnée à titre purement indicatif. » : maisons d'habitation ordinaires **1 à 2 %** ; bâtiments commerciaux 2 à 5 % ; **mobilier 10 %** ; **agencements, installation 5 à 10 %** ; matériel 10 à 15 % ; matériel de bureau 10 à 20 %.
- **Composants sans usage connu : durée de vie réelle** de l'élément (en pratique jusqu'au remplacement) ; installations et agencements : 10 à 20 ans « généralement admise » — BOI-BIC-AMT-10-40-10, § 80 — « en l'absence d'usage, la durée normale d'utilisation pour les composants correspond à la durée de vie de l'élément » ; « une durée d'amortissement entre 10 ans à 20 ans est généralement admise ».
- **Structure (gros œuvre)** : durée de vie de la structure, ou par tolérance la durée d'usage de l'immeuble entier — tolérance **exclue pour les « immeubles de placement »** — même BOI, § 130 — « il sera admis […] qu'elles puissent être amorties sur la durée d'usage fiscale applicable à l'immobilisation corporelle prise dans son ensemble. Par ailleurs, cette dérogation relative aux structures d'immobilisations décomposées ne s'appliquera pas aux immeubles de placement. » (Qualification d'un logement LMNP à faire valider, voir § 7.)
- **Écart toléré de 20 % sous les usages** si des circonstances particulières sont justifiées — même BOI, § 240 — « lorsqu'elles ne s'écarteront pas plus de 20 % des usages professionnels ».
- **Pour les biens loués, c'est l'usage du secteur de l'utilisateur qui compte**, quelle que soit la durée du bail — BOI-BIC-AMT-20-40-10-10 du 12/09/2012, § 10 (https://bofip.impots.gouv.fr/bofip/4540-PGP.html/identifiant=BOI-BIC-AMT-20-40-10-10-20120912) — lu le 29/11/2026 — « l'amortissement doit être calculé en fonction de la durée normale d'utilisation, même si le bien en cause est donné en location pour une période plus courte. »
- **Travaux** : à immobiliser s'ils prolongent notablement la durée d'utilisation ou augmentent les avantages économiques et la valeur ; sinon charge déductible — BOI-BIC-CHG-20-20-20 du 12/09/2012, § 1 et § 10 (https://bofip.impots.gouv.fr/bofip/1831-PGP.html/identifiant=BOI-BIC-CHG-20-20-20-20120912) — lu le 29/11/2026 — « les dépenses qui ont pour effet de prolonger notablement la durée probable d'utilisation d'un élément d'actif ne peuvent être comptabilisées en charges ». Le remplacement d'un composant est inscrit à l'actif (BOI-BIC-CHG-20-10-10, § 150).

### 2.7 Mode linéaire et prorata temporis

- **Immeubles d'habitation et mobilier : amortissement linéaire** (le dégressif ne leur est pas ouvert), biens d'occasion aussi — BOI-BIC-AMT-20-10 du 12/09/2012, § 50 et § 60 (https://bofip.impots.gouv.fr/bofip/4543-PGP.html/identifiant=BOI-BIC-AMT-20-10-20120912) — lu le 29/11/2026 — « les immeubles d'habitation, les chantiers […], les locaux servant à l'exercice de la profession doivent, normalement, faire l'objet d'un amortissement linéaire. Il en est de même des brevets d'invention, du mobilier ».
- **Annuité = prix de revient / nombre d'années** ; cumul plafonné au prix de revient — même BOI, § 190 et § 210 — « calculée en divisant le prix de revient de cet élément par le nombre d'années de la période normale d'amortissement ».
- **Point de départ : mise en service effective** (en pratique : bien en état d'être utilisé) — même BOI, § 120 — « le point de départ de l'amortissement linéaire est calculé à compter du jour de la mise en service effective de chaque élément amortissable. »
- **Première annuité au prorata, décompte en jours** — même BOI, § 240 — « la première annuité d'amortissement doit, pour l'assiette de l'impôt être réduite au prorata temporis […], étant précisé que, pour le décompte de cette période, le temps couru s'apprécie en nombre de jours. »
- **Année de 360 jours ?** Le paragraphe général (§ 240) ne le dit pas. Le BOFiP admet 360 jours dans deux contextes voisins seulement : la période de 36 mois de l'art. 39 C pour les sociétés (BOI-BIC-AMT-20-40-10-20, § 250 : « Il sera admis pour ce décompte qu'une période de douze mois corresponde à 360 jours. ») et les frais d'acquisition de titres (BOI-BIC-AMT-10-20, § 460 : « par mesure de simplification, il est considéré qu'un exercice de douze mois compte 360 jours »). Pour le linéaire d'un LMNP, la convention 360 / 365 est **à faire trancher** (§ 7).
- **Cession en cours d'exercice** : annuité de la période d'utilisation, dont on peut se dispenser (sauf biens du 4 de l'art. 39) — même BOI, § 250.

### 2.8 Coût d'entrée, frais d'acquisition, petits équipements

- **Coût d'acquisition** = prix d'achat net de remises + coûts directement attribuables ; taxe non récupérable incluse (cas du LMNP non assujetti à la TVA) — BOI-BIC-CHG-20-20-10 du 09/01/2019, § 1 et § 30 (https://bofip.impots.gouv.fr/bofip/1846-PGP.html/identifiant=BOI-BIC-CHG-20-20-10-20190109) — lu le 29/11/2026 — « lorsque l'acquisition est grevée d'une taxe non récupérable par l'entreprise, cette taxe est incluse dans le coût d'acquisition de l'immobilisation ».
- **Frais d'acquisition (droits de mutation, notaire, commissions d'agence) : option entre incorporation au coût et charge immédiate**, irrévocable, identique en comptabilité et en fiscalité, valable pour toutes les immobilisations — même BOI, § 140, § 150, § 160, § 170 — « les droits de mutation, honoraires ou commissions et frais d'acte liés à l'acquisition peuvent soit être portés à l'actif du bilan en majoration du coût d'acquisition de l'immobilisation à laquelle ils se rapportent, soit être déduits immédiatement en charges. L'option retenue est irrévocable et s'applique à toutes les immobilisations corporelles et incorporelles acquises. » ; option « exercée par la simple comptabilisation » et « formalisée sur papier libre, joint à la déclaration des résultats du premier exercice ». Le § 170 admet une révision quand un changement comptable est autorisé.
- **Tolérance « 500 € HT » : conditions strictes, application au mobilier d'un meublé douteuse** — BOI-BIC-CHG-20-30-10 du 01/03/2017, § 1, § 20, § 30 (https://bofip.impots.gouv.fr/bofip/2109-PGP.html/identifiant=BOI-BIC-CHG-20-30-10-20170301) — lu le 29/11/2026 :
  - condition générale (§ 1) : « certains biens de faible valeur peuvent être admis en charges au titre de l'exercice d'acquisition dès lors que leur utilisation ne constitue pas pour l'entreprise l'objet même de son activité » ;
  - matériels et outillages (§ 20) : « d'une valeur unitaire hors taxes n'excédant pas 500 € » ;
  - mobilier (§ 30) : la tolérance vise le mobilier de bureau et de magasins ; elle couvre le « renouvellement courant » et « n'est notamment pas applicable à l'équipement initial en mobilier d'un immeuble de bureaux, d'un restaurant ou d'un magasin commercial, ni au renouvellement complet de ce mobilier, même si la valeur unitaire de chaque meuble est inférieure à 500 € hors taxes. »
  - **Conséquence logicielle** : ne pas passer automatiquement en charges l'ameublement initial d'un logement meublé, même si chaque article coûte moins de 500 € HT. Signaler le cas et le faire trancher (§ 7).

### 2.9 Revente : réintégration des amortissements (art. 150 VB, III)

- **Le LMNP relève des plus-values des particuliers** pour le logement ; les autres éléments d'actif suivent les plus-values professionnelles sans l'exonération de l'art. 151 septies — BOI-BIC-CHAMP-40-20, § 270 et § 280 — « sont soumises aux règles prévues à l'article 150 U du CGI et à l'article 150 VH du CGI pour les plus-values privées » ; « les plus-values afférentes aux autres éléments de l'actif immobilisé sont soumises aux règles prévues à l'article 39 duodecies et suivants du CGI ».
- **Règle (loi de finances 2025, art. 84)** : le prix d'acquisition est minoré des amortissements **admis en déduction** au titre de l'art. 39 C — art. 150 VB CGI, version en vigueur depuis le 21/02/2026 (modifiée par la loi n° 2026-103, art. 47 (V)) (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053544785) — lu le 29/11/2026 — (extrait Légifrance) « Le prix d'acquisition est minoré du montant des amortissements admis en déduction » ; selon l'outil de lecture, la version 2026 vise aussi les amortissements des i et j du 1° du I de l'art. 31 (dispositif location nue créé par la LF 2026) et exclut ceux déjà pris en compte au 4° du II (travaux).
- **Entrée en vigueur** : cessions à partir du lendemain de la promulgation de la LF 2025 (loi n° 2025-127 du 14/02/2025), soit à partir du **15/02/2025** — loi n° 2025-127, art. 84, II (https://www.legifrance.gouv.fr/jorf/article_jo/JORFARTI000051168884) — lu le 29/11/2026 — (extrait Légifrance) « Le I s'applique aux cessions réalisées à compter du lendemain de la promulgation de la présente loi. » ; FAQ DGFiP (03/2026) — « Pour les ventes réalisées à partir du 15 février 2025, si vous étiez au régime réel, les amortissements déduits pendant la location sont retirés du prix d'achat initial. »
- **Exceptions** : biens situés dans 1° une résidence pour étudiants, jeunes de moins de 30 ans en formation ou en stage, ou personnes âgées / handicapées (art. L. 631-12 ou L. 631-13 CCH) ; 2° certains établissements sociaux et médico-sociaux (CASF, L. 312-1, I-6° et 7°), résidences services agréées, accueil familial salarié géré par un groupement ; 3° établissements de soins de longue durée avec hébergement — art. 150 VB, III et loi n° 2025-127, art. 84 — (extrait Légifrance) « Le premier alinéa du présent III n'est pas applicable aux biens ou aux droits relatifs à ces biens situés dans : » ; « destinée à l'accueil exclusif des étudiants, des personnes de moins de trente ans en formation ou en stage ».
- **Doctrine BOFiP non mise à jour** : le commentaire du prix d'acquisition (BOI-RFPI-PVI-20-10-20-10) est toujours dans sa version du 12/09/2012 (https://bofip.impots.gouv.fr/bofip/309-PGP.html/identifiant=BOI-RFPI-PVI-20-10-20-10-20120912) — lu le 29/11/2026. Aucun commentaire officiel du III n'a donc été lu : **À VÉRIFIER — non lu** pour les modalités fines (amortissements du mobilier, frais d'acquisition passés en charges, cumul avec la majoration forfaitaire de 15 % pour travaux).

### 2.10 Autres points d'amortissement

- **Usage privé du bien** : la valeur locative des périodes d'usage privé est un produit — BOI-BIC-CHAMP-40-20, § 59 — « il doit alors inclure dans les produits […] une somme représentant la valeur locative réelle des locaux réservés à cet usage ».
- **Censi-Bouvard** : si la réduction d'impôt a été obtenue, l'amortissement n'est déductible que sur la part du prix de revient au-delà de la base de la réduction, et la perte est définitive (art. 39 G) — BOI-BIC-CHAMP-40-20, III-C, § 310 et § 320 — « cette limitation de la déductibilité des amortissements est définitive ».
- **Passage du micro au réel** : le BOFiP rappelle que l'abattement micro « est réputé tenir compte des amortissements pratiqués selon le mode linéaire » (BOI-BIC-CHAMP-40-20, remarque sous le § 435, à propos de la plus-value du LMP). La conséquence pour la valeur d'entrée et le plan d'amortissement d'un LMNP qui passe du micro au réel n'a pas été trouvée dans un texte lu : **À VÉRIFIER — non lu** (§ 7).

---

## 3. Résultat BIC : rattachement, comptabilité simplifiée, charges, déficits

### 3.1 Créances acquises, dépenses engagées

- **Résultat réel de droit commun : comptabilité, compte de résultat et bilan où figurent les biens loués** — BOI-BIC-CHAMP-40-20, § 56 — « le régime réel d'imposition, normal ou simplifié, requiert des obligations fiscales et comptables plus étendues, notamment celles de tenir une comptabilité, un compte de résultat et un bilan à l'actif duquel sont inscrits les biens loués ».
- **Les loyers sont des prestations continues : ils se rattachent au fur et à mesure de l'exécution (loyers courus)** — art. 38, 2 bis CGI, version en vigueur depuis le 16/02/2025 (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051203585) — lu le 29/11/2026 — (extrait Légifrance) « Pour les prestations continues rémunérées notamment par des intérêts ou des loyers » ; « au fur et à mesure de l'exécution ». Le 2 bis porte sur les produits ; le rattachement des charges à l'exercice d'engagement est rappelé par la DGFiP (3.3).

### 3.2 Comptabilité super-simplifiée : trésorerie en cours d'année, mais créances et dettes à la clôture

- **Ouverte aux exploitants individuels au réel simplifié, sur option annuelle** (case en tête de la 2031) — BOI-BIC-DECLA-30-20-20 du 06/10/2014, § 50 et § 60 (https://bofip.impots.gouv.fr/bofip/3418-PGP.html/identifiant=BOI-BIC-DECLA-30-20-20-20141006) — lu le 29/11/2026 — « s'adresse aux exploitants individuels […] soumis au RSI de plein droit ou sur option » ; « Cette option s'effectue, au titre de chaque exercice, en cochant la case prévue à cet effet sur l'imprimé de déclaration des résultats n° 2031 ».
- **Ce qu'elle permet** : enregistrer au jour le jour les encaissements et paiements, les créances et dettes n'étant constatées qu'en fin d'année ; les frais généraux payés à échéance régulière (périodicité ≤ 1 an) peuvent être pris au paiement — même BOI, § 70 et § 430 — « la comptabilité n'enregistre journellement que le détail des encaissements et des paiements, les créances et les dettes n'étant constatées qu'en fin d'année. »
- **Ce qu'elle ne permet pas : un résultat de pure trésorerie** — même BOI, § 420 — « En aucun cas donc, l'exploitant ne peut se limiter à tenir une comptabilité de trésorerie en faisant abstraction des créances et des dettes existant à la clôture de l'exercice. » Même règle pour les dispensés de bilan (BOI-BIC-DECLA-30-20-10, § 160).
- **Registre des immobilisations tenu même en super-simplifiée** — même BOI, § 150 — « indépendamment de ses modalités de règlement, l'acquisition ou la cession d'une immobilisation est transcrite sur le registre des immobilisations. »

### 3.3 Charges déductibles

- **Pas de liste légale : conditions générales des BIC** (intérêt de l'exploitation, charge effective et justifiée, exercice d'engagement) — impots.gouv.fr « Les régimes d'imposition » (08/04/2026) — « Contrairement aux règles applicables aux revenus fonciers, les charges déductibles ne font l'objet d'aucune liste indicative mais doivent répondre aux conditions générales de déduction des charges en BIC. » ; « être comprises dans les charges de l'exercice au cours duquel elles ont été engagées. »
- **Exemples officiels de charges liées au bien loué** : gestion, entretien, réparation, assurance, intérêts d'emprunt (acquisition, construction, réparation, amélioration), frais de gérance, taxes foncières — BOI-BIC-AMT-20-40-10-20, § 60 (citation en 2.2). La FAQ DGFiP (03/2026) cite « travaux, intérêts d'emprunt, assurances, frais de gestion ».
- **Impôts (taxe foncière, CFE) : déductibles l'année de leur mise en recouvrement** — art. 39, 1-4° CGI (Légifrance, version 21/02/2026) — lu le 29/11/2026 — (extrait Légifrance) « les impôts à la charge de l'entreprise, mis en recouvrement au cours de l'exercice ».
- **Charges de copropriété, TEOM, charges récupérées sur le locataire** : traitement en BIC non trouvé dans un texte lu → **À VÉRIFIER — non lu**. Seul repère : pour le plafond de l'art. 39 C, les dépenses du propriétaire mises par contrat à la charge du locataire s'ajoutent aux loyers acquis (BOI-BIC-AMT-20-40-10-20, § 50), et les seuils micro / LMP se calculent charges comprises (BOI-BIC-CHAMP-40-10, § 110 ; impots.gouv.fr : « charges locatives comprises »).

### 3.4 Déficits du LMNP (art. 156, I-1° ter)

- **Pas d'imputation sur le revenu global ; imputation sur les seuls revenus de location meublée non professionnelle des 10 années suivantes** — art. 156 CGI, version en vigueur depuis le 01/07/2026 (section Légifrance https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006069577/LEGISCTA000006179574/) — lu le 29/11/2026 — (extrait Légifrance) « Ces déficits s'imputent exclusivement sur les revenus provenant d'une telle activité » ; BOI-BIC-CHAMP-40-20, § 240 et § 250 — « Ces déficits non professionnels s'imputent exclusivement sur les revenus provenant d'une telle activité au cours de celles des dix années suivantes pendant lesquelles l'activité n'est pas exercée à titre professionnel. »
- **Devenu LMP, le contribuable ne peut pas imputer ses anciens déficits LMNP** ; redevenu LMNP, il retrouve ceux de moins de 10 ans — même BOI, § 250.
- **Exception** : statut LMP dès le début de la location → déficits de pré-location imputables par tiers sur 3 ans (§ 260) — cas hors LMNP pur.
- **Rappel pour le modèle de données** : deux reports distincts — (a) amortissements différés de l'art. 39 C : **sans limite de durée** (2.3) ; (b) déficits de l'art. 156 : **10 ans**, sur bénéfices LMNP seulement.
- impots.gouv.fr « Location meublée » (modifiée le 23/04/2026) (https://www.impots.gouv.fr/particulier/location-meublee) — lu le 29/11/2026 — « Ces déficits ne s'imputent ni sur le revenu global, ni sur les revenus d'autres activités commerciales exercées à titre non professionnel ni sur les bénéfices générés par l'activité de location meublée exercée à titre professionnel. »

---

## 4. Déclaration : formulaires, délai, transmission

- **Liasse du réel simplifié (impôt sur le revenu)** : 2031-SD + 2031 bis-SD ; tableaux 2033-A (bilan, sauf dispense), 2033-B (compte de résultat), 2033-C (immobilisations, amortissements, plus-values), 2033-D (provisions, amortissements dérogatoires, déficits), 2033-E, 2033-F, 2033-G — BOI-BIC-DECLA-30-20-10 du 19/08/2026, § 30, § 70, § 90, § 140 (https://bofip.impots.gouv.fr/bofip/2833-PGP.html/identifiant=BOI-BIC-DECLA-30-20-10-20260819) — lu le 29/11/2026 — « déclaration de résultats « bénéfices industriels et commerciaux » n° 2031-SD (CERFA n° 11085) et son annexe n° 2031 bis-SD » ; annexe 2031 bis : « un cadre I relatif aux BIC non professionnels ».
- **Formulaire 2031-SD, millésime 2026** (pour les revenus 2025), cadre I « BIC non professionnels », ligne « Autres locations meublées non professionnelles » (https://www.impots.gouv.fr/sites/default/files/formulaires/2031-sd/2026/2031-sd_5396.pdf) — lu le 29/11/2026. Le millésime 2027 (revenus 2026) n'était pas encore lisible.
- **Report sur la 2042-C-PRO**, cadre « Revenus des locations meublées non professionnelles » : bénéfice en 5NA / 5OA / 5PA, déficit de l'année en 5NY à 5PY, déficits antérieurs non imputés en 5GA à 5GJ ; liasse 2031 déposée au SIE du lieu du meublé (ou, avec plusieurs biens, de la résidence principale ou du meublé le plus important) — impots.gouv.fr « Location meublée » (modifiée le 23/04/2026) (https://www.impots.gouv.fr/particulier/location-meublee) — lu le 29/11/2026 — « le montant de votre bénéfice calculé sur votre déclaration n°2031 aux cases 5NA, 5OA ou 5PA » ; « le montant des déficits de l'année aux cases 5NY à 5PY et aux cases 5GA à 5GJ le montant non encore imputé des déficits de locations meublées non professionnelles des années antérieures. » Codes valables pour la campagne 2026 : à recontrôler sur la 2042-C-PRO 2027 à sa parution.
- **Télédéclarer la 2031 avant la déclaration de revenus** pour le report automatique — notice 2031-SD 2026 : « il convient de télédéclarer la déclaration de résultats n° 2031-SD avant la déclaration d'impôt sur le revenu. »
- **Dispense de bilan (2033-A) pour un LMNP au réel simplifié dont les recettes de l'année précédente n'excèdent pas 66 000 €** (seuil « autres entreprises » 2026-2028 ; le seuil de 189 000 € exclut expressément les locations meublées) — BOI-BAREME-000044, § 60 — « Dispense de bilan pour les activités de vente […] ou de fournir le logement (à l'exception des locations meublées) » ; seuil des autres entreprises : 66 000 € (2023-2025 : 61 000 €). ⚠ Le tableau BOFiP porte « Supérieur à 66 000 € » ; vu l'art. 302 septies A bis, VI cité au BOI-BIC-DECLA-30-20-10, § 100 (« n'excède pas »), il s'agit très probablement d'une coquille à faire confirmer. Les immobilisations inscrites sur le 2033-C forment alors l'actif (BOI-BIC-DECLA-30-20-10, § 170).
- **Télétransmission obligatoire ; date limite : 2e jour ouvré suivant le 1er mai, + 15 jours calendaires pour les téléprocédures** — BOI-BIC-DECLA-30-20-10, § 50 et § 230 — « souscrire leur déclaration de résultats obligatoirement par voie électronique et au plus tard le deuxième jour ouvré suivant le 1er mai » ; « Ce délai est fixé à 15 jours calendaires au-delà de la date limite de dépôt des déclarations. Il s'applique à toute entreprise réalisant une télétransmission de sa déclaration de résultats en ligne (via la procédure EFI-RP […]) ou par transmission de fichiers (EDI-TDFC […]) ».
  - Calcul de l'agent pour les revenus 2026 : 1er mai 2027 = samedi → 2e jour ouvré = mardi 04/05/2027 ; + 15 jours = **19/05/2027**. Le calendrier fiscal 2027 n'a pas été lu : **À VÉRIFIER — non lu**.
- **L'EDI n'est PAS obligatoire : un LMNP peut déposer lui-même sa 2031 et ses annexes, gratuitement, dans son espace professionnel (EFI)** :
  - impots.gouv.fr, « Je suis non-professionnel, suis-je dans l'obligation de créer un espace professionnel ? » (modifiée le 15/10/2026) (https://www.impots.gouv.fr/professionnel/questions/je-suis-non-professionnel-suis-je-dans-lobligation-de-creer-un-espace) — lu le 29/11/2026 — « vous devez souscrire dans votre espace professionnel une déclaration de résultats n° 2031 accompagnée de ses annexes » ; « Cet espace vous permet de disposer de toutes les fonctionnalités nécessaires, sans obligatoirement passer par un comptable ou un prestataire informatique. »
  - FAQ DGFiP (03/2026) — « si vous êtes au régime réel, que vous soyez résident ou non résident, vous devez créer un espace professionnel sur impots.gouv.fr pour télédéclarer vos résultats (formulaire 2031 et annexes). »
  - BOI-BIC-DECLA-30-60-20 du 05/06/2019, § 10 (https://bofip.impots.gouv.fr/bofip/7690-PGP.html/identifiant=BOI-BIC-DECLA-30-60-20-20190605) — lu le 29/11/2026 — « Les services proposés en ligne sont entièrement gratuits » (dont « résultat (bénéfices industriels et commerciaux / régime simplifié d'imposition [BIC/RSI] »).
- **Pour que Gerimmo transmette à la place de l'utilisateur, il faudrait devenir partenaire EDI** (convention avec la DGFiP, logiciel avec attestation de conformité, mandat du déclarant) — BOI-BIC-DECLA-30-60-30-20 du 05/06/2019, § 1, § 20 et § 50 (https://bofip.impots.gouv.fr/bofip/3458-PGP.html/identifiant=BOI-BIC-DECLA-30-60-30-20-20190605) — lu le 29/11/2026 — « Seule une personne ayant la qualité de partenaire d'échange de données informatisé (EDI) peut transmettre directement à la direction générale des Finances publiques (DGFiP) des fichiers contenant les données fiscales véhiculées par les filières EDI. »
- **Joindre le tableau de suivi des amortissements différés** (BOI-FORM-000038) — voir 2.3.
- **Formalités préalables** : immatriculation (SIRET) au guichet unique de l'INPI dans les 15 jours du début de la location — FAQ DGFiP (03/2026) — « Vous devez vous enregistrer sur le guichet unique de l'INPI dans les 15 jours suivant le début de la location pour obtenir un numéro SIRET. »

---

## 5. Prélèvements sociaux et CFE

### 5.1 Prélèvements sociaux : 18,6 % sur les revenus LMNP (revenus 2025 et 2026)

- **Taux global 18,6 % en meublé (CSG 10,6 % + CRDS 0,5 % + prélèvement de solidarité 7,5 %) ; la location nue reste à 17,2 %** — impots.gouv.fr, « Je donne un bien en location. Dois-je payer des prélèvements sociaux ? » (modifiée le 17/07/2026) (https://www.impots.gouv.fr/particulier/questions/je-donne-un-bien-en-location-dois-je-payer-des-prelevements-sociaux) — lu le 29/11/2026 — « En location meublé : 18,6 % » ; « En location nue (vide) : 17,2 % ». Repris sur « Les régimes d'imposition » (08/04/2026) : « vos revenus seront soumis aux prélèvements sociaux au taux global de 18,6 % ».
- **Fondement légal** : le bénéfice LMNP relève du f du I de l'art. L. 136-6 CSS (BIC non soumis aux contributions sur les revenus d'activité) — art. L. 136-6 CSS, version en vigueur depuis le 16/02/2025 (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051218166) — (extrait Légifrance) « De tous revenus qui entrent dans la catégorie des bénéfices industriels et commerciaux, » ; CSG à 10,6 % sauf revenus fonciers (a du I) à 9,2 % — art. L. 136-8 CSS, version en vigueur depuis le 27/06/2026 (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053278668) — lu le 29/11/2026 — (extrait Légifrance) « A 10,6 % pour les contributions sociales mentionnées aux articles L. 136-6 et L. 136-7 » ; « IV.-Par dérogation au I, sont assujettis à la contribution sociale au taux de 9,2 % : » ; « 1° Les revenus mentionnés au a du I de l'article L. 136-6 ; ».
- **Origine : loi de financement de la sécurité sociale pour 2026 (loi n° 2025-1403 du 30/12/2025), art. 12, applicable dès les revenus 2025** — (https://www.legifrance.gouv.fr/jorf/article_jo/JORFARTI000053226452) — lu le 29/11/2026 — (extrait Légifrance) « Au 2° du I, le taux : « 9,2 % » est remplacé par le taux : « 10,6 % » ; » ; « A compter de l'imposition des revenus de l'année 2025 ». **Correction pour le wiki** : la hausse vient de la **LFSS 2026**, pas de la loi de finances 2026, et elle s'applique dès les revenus 2025 (la version du 27/06/2026 de l'art. L. 136-8, issue de la loi n° 2026-534 « fraudes », concerne un autre point).
- **Exception** : revenus déjà soumis aux cotisations et contributions sociales par les organismes sociaux (par exemple meublé de tourisme de courte durée au-delà de 23 000 €) — BOI-BIC-CHAMP-40-10, § 40, remarque — « sont assujettis aux prélèvements sociaux au titre des revenus du patrimoine seulement s'ils ne sont pas déjà soumis aux prélèvements sociaux au titre des revenus d'activité et de remplacement ».
- **Calcul automatique par l'administration** — impots.gouv.fr « Location meublée » (modifiée le 23/04/2026) — lu le 29/11/2026 — « Les revenus des locations meublées non professionnelles, déclarés selon le régime micro ou selon le régime réel, seront automatiquement soumis aux prélèvements sociaux, dans le cas où ils n'ont pas déjà été soumis aux contributions sociales par les organismes sociaux ». Les bénéfices déjà soumis aux contributions sociales se déclarent en 5NM à 5PM (même page).
- Non vérifiés : part de CSG déductible, taux applicable à la plus-value immobilière du LMNP → **À VÉRIFIER — non lu**.

### 5.2 CFE : due par le LMNP

- **La location meublée est passible de la CFE, professionnelle ou non** (présomption légale de l'art. 1447, I, 2e alinéa) — BOI-IF-CFE-10-20-20-30 du 08/11/2023, § 20 et § 22 (https://bofip.impots.gouv.fr/bofip/269-PGP.html/identifiant=BOI-IF-CFE-10-20-20-30-20231108) — lu le 29/11/2026 — « La circonstance que la location meublée soit qualifiée de professionnelle ou de non-professionnelle n'a aucune incidence au regard des règles d'imposition à la CFE, cette distinction n'ayant de conséquence qu'en matière d'impôt sur le revenu. »
- **Exonérations de plein droit (art. 1459, 1° et 2°)** : location accidentelle d'une partie de l'habitation personnelle ; location d'une ou plusieurs pièces de l'habitation principale qui sont la résidence principale du locataire, à prix raisonnable — BOI-IF-CFE-10-30-10-50 du 08/11/2023, § 1, § 10, § 50, § 60 (https://bofip.impots.gouv.fr/bofip/1540-PGP.html/identifiant=BOI-IF-CFE-10-30-10-50-20231108) — lu le 29/11/2026 — « les 1° et 2° de l'article 1459 du CGI prévoient, pour les locations meublées, deux exonérations de plein droit permanentes de CFE ». Exonération facultative du 3° (délibération communale) : BOI-IF-CFE-10-30-30-50 **non lu**.
- **Pas de cotisation minimum si CA ou recettes ≤ 5 000 €** — art. 1647 D CGI, version en vigueur depuis le 01/07/2026 (https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038686433) — lu le 29/11/2026 — (extrait Légifrance) « les redevables réalisant un montant de chiffre d'affaires ou de recettes inférieur ou égal à 5 000 € » ; « sont exonérés de la cotisation minimum. » (sous réserve du règlement de minimis UE 2023/2831).
- **Avis de CFE dans l'espace professionnel uniquement** — impots.gouv.fr (page espace professionnel, 15/10/2026) — « consulter vos avis de CFE (ils ne sont plus envoyés par courrier postal depuis 2016) ».
- **La CFE est une charge déductible l'année de sa mise en recouvrement** (art. 39, 1-4°, voir 3.3).

### 5.3 TVA (pour mémoire)

- **Location meublée d'habitation exonérée de TVA, sauf parahôtellerie** (au moins 3 des 4 services : petit-déjeuner, nettoyage régulier, linge, réception) — FAQ DGFiP (03/2026) — « La location meublée est exonérée de TVA, sans possibilité d'option. » ; BOI-BIC-CHAMP-40-10, § 20.

---

## 6. Autres points qu'un logiciel ne doit pas rater

### 6.1 Limites du « conseil » (à faire valider par un juriste)

- **Tenue de comptabilité pour autrui = monopole de l'expert-comptable** : est en exercice illégal celui qui, sans être inscrit à l'Ordre, exécute habituellement les travaux de l'art. 2 ou intervient directement dans la tenue ou le redressement des comptes — ordonnance n° 45-2138 du 19/09/1945, art. 20, version en vigueur depuis le 16/02/2022 (https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000045178543) — lu le 29/11/2026 — (extrait Légifrance) « exécute habituellement des travaux prévus par les deux premiers alinéas de l'article 2 » ; « en intervenant directement dans la tenue, la vérification, l'appréciation ou le redressement des comptes » ; art. 2 (https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000698851/) — (extrait Légifrance) « tenir, centraliser, ouvrir, arrêter, surveiller, redresser et consolider les comptabilités ».
- **Consultation juridique (y compris fiscale) pour autrui, habituelle et rémunérée : réservée** — loi n° 71-1130 du 31/12/1971, art. 54, version en vigueur depuis le 01/01/2020 (https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000039280601) — lu le 29/11/2026 — (extrait Légifrance) « Nul ne peut, directement ou par personne interposée, à titre habituel et rémunéré, donner des consultations juridiques ».
- **Conséquence produit (proposition de l'agent, pas une règle fiscale)** : l'outil fournit des calculs à partir des choix saisis par l'utilisateur (durées, ventilation terrain, options), affiche les sources, ne choisit pas à sa place les options irrévocables et ne présente pas un résultat comme une consultation. Ce cadrage doit être validé par un avocat : **À VÉRIFIER**.

### 6.2 Registre des immobilisations

- **Obligation : toute acquisition ou cession d'immobilisation y est transcrite** (3.2, BOI-BIC-DECLA-30-20-20, § 150), et un relevé normalisé des amortissements est joint à la déclaration (2033-C, cadres I et II, pour le réel simplifié) — BOI-BIC-AMT-10-50-20 du 03/12/2012, § 1 et § 30 (https://bofip.impots.gouv.fr/bofip/4736-PGP.html/identifiant=BOI-BIC-AMT-10-50-20-20121203) — lu le 29/11/2026 — « les entreprises soumises au régime simplifié d'imposition doivent servir au lieu et place de l'imprimé n° 2055 […], l'annexe n° 2033 C ». Défaut de relevé : amende (art. 1729 B), sans perte de la déduction (§ 120 à 140).
- **Contenu légal exact du registre en BIC : non trouvé** dans les textes lus → **À VÉRIFIER — non lu** (pistes : code de commerce, PCG, notice 2033-NOT-SD). Contenu minimal recommandé par l'agent (déduit du 2033-C, de l'art. 39 C et de l'art. 150 VB, non imposé par un texte lu) : désignation, catégorie (terrain / structure / composant / mobilier / travaux), bien et lot de rattachement, date d'acquisition, date de mise en service, prix de revient et sa composition (prix, frais incorporés ou non selon l'option), mode, durée et taux, dotation de chaque exercice, cumul, part déduite et part différée (art. 39 C), date et prix de cession ou de mise au rebut, VNC.

### 6.3 Paramètres datés (ne rien écrire en dur)

- Seuils et abattements micro (2025 ≠ 2026), seuils RSI, dispense de bilan, seuil LMP, taux des prélèvements sociaux : à ranger dans la table de paramètres fiscaux par année déjà décidée au wiki, avec source et date de vérification. Les seuils BIC sont révisés tous les trois ans (période 2026-2028 en cours, ACTU-2025-00127, § 1).

### 6.4 Pièges de calcul

- Seuils micro en **HT** (art. 50-0) ; seuil LMP en **TTC, charges comprises** (BOI-BIC-CHAMP-40-10, § 110).
- Statut LMP apprécié **chaque année, au niveau du foyer**, avec prorata sur **365 jours** l'année de début ou de fin (BOI-BIC-CHAMP-40-10, § 50, § 120, § 170).
- **Amortissement comptabilisé chaque année, même s'il n'est pas déductible** (39 B) ; le plafond 39 C s'applique ensuite (2.1).
- **Deux compteurs séparés** : amortissements différés (sans limite) et déficits (10 ans, LMNP seulement) (2.3, 3.4).
- **Charges non liées au bien** (comptabilité, par exemple) hors calcul du plafond 39 C (2.2, § 70).
- **Usage privé** du logement : produit à constater (2.10).
- Location meublée par une **SCI** : impôt sur les sociétés en principe (BOI-BIC-CHAMP-40-20, § 40) — hors LMNP.
- **Indivision** : réel obligatoire (1.1).

### 6.5 Doctrine ancienne ou non mise à jour

- Plusieurs BOFiP utilisés datent de 2012 à 2017 (art. 39 C, linéaire, taux usuels 2013). Ils restent en vigueur, mais leurs exemples sont anciens. Le commentaire BOFiP de l'art. 150 VB, III n'existe pas encore (2.9).

### 6.6 Projet de loi de finances pour 2027 — **À VÉRIFIER — non lu**

- Des sources secondaires (presse spécialisée, novembre 2026) indiquent qu'un **article 7 du PLF 2027** plafonnerait l'amortissement déductible des LMNP (2,5 % et 7 000 € par an et par foyer ; 1,5 % et 5 000 € pour le meublé de tourisme), supprimerait le report des amortissements non déduits, et aurait été supprimé par l'Assemblée puis adopté par le Sénat le 24/11/2026 avec des exclusions.
- **Essayé** : assemblee-nationale.fr et senat.fr (nom de domaine non résolu : à autoriser dans les réglages réseau de la session), economie.gouv.fr (HTTP 403), recherche d'un dossier législatif PLF 2027 sur Légifrance (non trouvé). **Aucun texte officiel lu** : rien de ce point ne doit être codé. À surveiller jusqu'à la promulgation de la LF 2027 (date d'effet, sort du stock d'amortissements différés, éventuel effet sur les revenus 2026).

---

## 7. Points à faire valider par un expert-comptable

1. **Ventilation terrain / construction** : méthode par défaut proposée à l'utilisateur, faute de pourcentage officiel (2.4).
2. **Grille de composants et durées** proposées par défaut pour un appartement meublé (structure, toiture, façade, menuiseries, chauffage, électricité, plomberie, agencements, mobilier), en partant des taux usuels « indicatifs » (1-2 % habitation, 10 % mobilier, 5-10 % agencements) et de la règle « durée de vie réelle » des composants (2.5, 2.6).
3. **Un logement LMNP est-il un « immeuble de placement »** (perte de la tolérance « structure sur la durée d'usage de l'ensemble ») ? (2.6, BOI-BIC-AMT-10-40-10, § 130-140).
4. **Prorata de la première annuité** : jours / 365 ou convention 360 jours (2.7).
5. **Mobilier < 500 € HT** : charge immédiate permise pour le petit renouvellement ; à exclure pour l'ameublement initial et le renouvellement complet ? (2.8).
6. **Plafond 39 C bien par bien ou global** pour un LMNP qui a plusieurs logements ; liste exacte des charges « afférentes au bien » contre charges « liées à l'activité » (2.2).
7. **Option frais d'acquisition** (charges ou immobilisation) : conséquences (déficit à 10 ans contre amortissement reportable sans limite ; effet à la revente via l'art. 150 VB) ; texte d'aide à afficher (2.8, 2.9).
8. **Plus-value de revente (art. 150 VB, III)** : quels amortissements retrancher (immeuble seul, ou aussi composants et travaux), sort des amortissements différés non déduits, frais d'acquisition passés en charges, majoration de 15 % pour travaux, plus-value professionnelle sur le mobilier (2.9).
9. **Passage micro → réel** : valeur d'entrée et amortissements « réputés pratiqués » pendant les années micro (2.10).
10. **Rattachement** : loyers impayés, dépôts de garantie, charges récupérables et régularisations, charges de copropriété, TEOM (3.1, 3.3).
11. **Dispense de bilan à 66 000 €** et coquille « Supérieur à » du BOI-BAREME-000044 (4).
12. **Contenu du registre des immobilisations** et du tableau de suivi BOI-FORM-000038 (6.2).
13. **Mapping vers la liasse** : lignes 2033-B / C / D et cadre I de la 2031 bis ; cases 2042-C-PRO (5NA, 5NY, 5GA à 5GJ…) à recontrôler sur les formulaires 2027 (4).
14. **PLF 2027** : impact une fois la loi promulguée (6.6).

---

## 8. Ce qu'un logiciel peut calculer sans risque / ce qu'il doit laisser à vérifier

### Calculable sans risque (règle mécanique, source lue), si les paramètres sont datés

- Test **micro / réel** sur les recettes HT N-1 et N-2 contre le seuil de l'année (83 600 € en 2026 pour le meublé longue durée), abattement 50 % (minimum 305 €) pour une simulation micro.
- Indicateur **LMNP / LMP** (recettes TTC du foyer > 23 000 € **et** > autres revenus d'activité nets ; prorata 365 jours), présenté comme indication, avec saisie des autres revenus par l'utilisateur.
- **Plan d'amortissement linéaire** à partir des données saisies (valeur, date de mise en service, durée par composant) : annuité, prorata en jours, cumul plafonné au prix de revient, VNC.
- **Plafond de l'art. 39 C** : loyers acquis − charges afférentes au bien saisies ; part déduite, part différée, **stock d'amortissements différés** reporté sans limite de durée.
- **Compteur de déficits LMNP** par année d'origine, avec expiration à 10 ans.
- **Alertes** : amortissement non comptabilisé (39 B), achat de mobilier < 500 € HT (à qualifier par l'utilisateur), dates limites de dépôt, rappel CFE.
- **Estimation des prélèvements sociaux** à 18,6 % sur le bénéfice LMNP (hors revenus soumis aux cotisations URSSAF).
- **Brouillon de récapitulatif** au format de la liasse (2033-B, 2033-C, tableau de suivi 39 C), à recopier par l'utilisateur dans son espace professionnel (EFI).

### À laisser à l'utilisateur et à son expert-comptable (choix, qualification ou texte non lu)

- Ventilation terrain / construction ; choix des composants et des durées ; qualification « travaux immobilisables » ou « charges ».
- Options irrévocables ou annuelles : réel, frais d'acquisition, comptabilité super-simplifiée.
- Plus-value de revente (art. 150 VB, III), passage micro → réel, cas Censi-Bouvard, non-résidents, indivision, parahôtellerie et TVA.
- Traitement des impayés, charges récupérables, copropriété, TEOM.
- Télétransmission : faite par l'utilisateur (EFI, gratuit) ou par un partenaire EDI habilité ; Gerimmo ne transmet pas sans habilitation EDI.
- Toute règle issue du PLF 2027 tant que la loi n'est pas promulguée et lue.

---

## 9. Écarts relevés avec la page wiki `wiki/concepts/Fiscalité.md` (à reprendre lors de l'ingestion)

- **Plafond micro-BIC 77 700 €** : exact pour les revenus 2025 seulement ; **83 600 €** pour les revenus 2026 à 2028 (révision triennale ; BOI-BAREME-000044, § 20 ; ACTU-2025-00127, § 2).
- **Prélèvements sociaux « 17,2 % → 18,6 % (LF 2026) »** : le taux de 18,6 % est confirmé, mais sa source est la **LFSS 2026** (loi n° 2025-1403, art. 12), applicable **dès les revenus 2025** ; la location nue reste à 17,2 %.
- **Critères LMP** : exacts ; à compléter par « recettes TTC, charges comprises », « foyer fiscal », « prorata 365 jours » et la règle des non-résidents (revenus 2026).
- La page wiki s'appuyait sur des sources commerciales ; ce mémo donne les références officielles correspondantes.

---

## 10. Récapitulatif des points « À VÉRIFIER — non lu »

| Point | Ce qui a été essayé |
|---|---|
| PLF 2027, article 7 (plafonnement de l'amortissement LMNP, fin du report) | assemblee-nationale.fr et senat.fr non résolus (hors liste réseau) ; economie.gouv.fr en 403 ; pas de dossier législatif PLF 2027 trouvé sur Légifrance. Seules des sources secondaires en parlent. |
| Commentaire BOFiP de l'art. 150 VB, III (réintégration des amortissements) | BOI-RFPI-PVI-20-10-20-10 lu : version du 12/09/2012, pas encore mis à jour. Aucune actualité BOFiP trouvée. |
| Texte des art. 15 bis ann. II et 38 sexies ann. III CGI | Lus seulement à travers le BOFiP (BOI-BIC-CHG-20-10-10, BOI-BIC-CHAMP-40-20, BOI-BIC-AMT-10-10). |
| Contenu obligatoire du registre des immobilisations en BIC | Recherche BOFiP : seule l'obligation de transcription a été trouvée (BOI-BIC-DECLA-30-20-20, § 150). Code de commerce, PCG et notice 2033 non lus. |
| Date limite exacte de la 2031 en 2027 | Règle lue (2e jour ouvré après le 1er mai + 15 jours) ; calendrier fiscal 2027 non lu. |
| Formulaires millésime 2027 (2031, 2033, 2042-C-PRO) | Non publiés ou non trouvés ; millésime 2026 lu. |
| Valeur d'entrée et amortissements lors d'un passage micro → réel | Non trouvé dans les BOFiP lus. |
| Charges de copropriété, TEOM, charges récupérables, impayés en BIC | Non trouvé dans les textes lus. |
| Part de CSG déductible ; prélèvements sociaux sur la plus-value immobilière du LMNP | Non lus. |
| Exonération facultative de CFE (art. 1459, 3°, BOI-IF-CFE-10-30-30-50) | Document repéré, non lu. |
| Interaction frais d'acquisition passés en charges / prix d'acquisition de l'art. 150 VB | Non trouvé. |
| Cadre juridique d'un logiciel au regard des monopoles (expertise comptable, consultation juridique) | Textes lus (ord. 45-2138, art. 2 et 20 ; loi 71-1130, art. 54) ; leur application à Gerimmo demande l'avis d'un avocat. |
| Citations Légifrance mot à mot | Légifrance bloque le téléchargement direct ; extraits obtenus par l'outil de lecture (≤ 125 caractères). À recontrôler avant affichage. |
