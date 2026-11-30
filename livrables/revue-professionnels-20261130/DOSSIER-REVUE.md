# Gerimmo — aides fiscales : dossier de revue

**Pour un avocat et un expert-comptable.** Établi le 30 novembre 2026 par l'agent qui développe Gerimmo, à la demande du
dirigeant, d'après la lecture du code et des écrans. Ce document décrit ce que le logiciel **fait réellement** ; il ne
contient aucun avis juridique ou comptable.

- **Ce qui est décrit** : la branche principale de Gerimmo au 30/11/2026, plus une évolution du même jour qui n'y est pas
  encore (le décompte des jours du meublé, § 5).
- **État** : rien de ce qui suit n'est ouvert au public. Ces fonctions sont développées, testées, mais **non publiées**.
- **Exemples joints** : établis sur des **données fictives** (dossier `exemples/` et `captures/`).

---

## 1. Ce que nous vous demandons

Gerimmo est un logiciel de gestion locative pour bailleurs. Il propose trois aides à la préparation des déclarations de
revenus locatifs. Nous voulons savoir, **avant de les ouvrir au public**, si elles restent un outil utilisé par le
contribuable pour son propre travail, ou si elles deviennent une prestation réglementée.

**À l'avocat** — Au regard de la loi n° 71-1130 du 31 décembre 1971 (art. 54 et 66-1) : ces fonctions, telles qu'elles
sont décrites ici et montrées dans les exemples, relèvent-elles de l'information documentaire et de l'aide matérielle au
calcul, ou d'une consultation juridique ou fiscale personnalisée ? Que faut-il changer ?

**À l'expert-comptable** — Au regard de l'ordonnance n° 45-2138 du 19 septembre 1945 (art. 2 et 20) : le module « meublé
au réel » et les deux fiches relèvent-ils de travaux réservés ? Les conventions de calcul listées au § 8 sont-elles
correctes ?

Les questions précises sont au § 8. Le § 7 liste **les endroits où le logiciel décide, compare ou oriente** : c'est là que
nous attendons surtout votre regard.

---

## 2. Cadre commun aux trois aides

**Qui s'en sert.** Le bailleur lui-même, dans son espace (« propriétaire direct » : une personne physique, ou sa SCI). Les
fiches PDF et l'export du meublé sont refusés à tout autre rôle, et refusés en session de supervision.

**Ce que disent les conditions générales publiées** (page « Conditions », articles 4.1 et 4.2) :

> « [Le Service] suit les loyers appelés et les dépenses déclarées, produit les quittances et prépare les récapitulatifs
> utiles à la déclaration des revenus fonciers. »
>
> « Le Service n'est pas un logiciel de comptabilité et ne tient pas la comptabilité du Client. […] Il ne remplace ni
> l'expert-comptable ni le conseil juridique ou fiscal du Client. »

**Ce que dit l'écran fiscal**, en tête :

> « Gerimmo vous aide à préparer votre déclaration. Vérifiez chaque montant avec vos pièces. Pour un conseil fiscal,
> adressez-vous à votre comptable ou à l'administration fiscale. »

Et plus bas, sur le même écran : « Gerimmo prépare les informations et les pièces ; il ne télédéclare pas. »

**Rien n'est transmis à l'administration.** Gerimmo ne dépose aucune déclaration et ne télétransmet rien. Dans l'espace du
bailleur, il ne calcule pas l'impôt sur le revenu ; seul l'écran du meublé affiche une estimation des prélèvements sociaux
(§ 5.2). Les PDF sont des aides à recopier ; l'export du meublé est un fichier pour le comptable.

**Tout choix est tracé.** Chaque choix fiscal de l'utilisateur est enregistré avec son auteur, sa date et la justification
qu'il a saisie ; les versions précédentes sont conservées.

**Aide et support.** L'application a un formulaire « Aide et retours » qui transmet une demande à l'éditeur. Nous n'avons
trouvé dans le code **aucune réponse fiscale préenregistrée, ni foire aux questions fiscale, ni assistant** qui répondrait à
une question fiscale. Ce que le support répond à une telle question n'est écrit nulle part aujourd'hui (question A6).

---

## 3. Aide A — Fiche 2044 (location nue au régime réel)

Écran « Préparer ma déclaration » (Finances), puis bouton de téléchargement d'un PDF. Années : revenus 2024 à 2026.

### 3.1 Ce que l'utilisateur choisit lui-même

**a) Sa situation fiscale, par propriétaire et par année.** La rubrique s'intitule « La bonne déclaration pour chaque
propriétaire ». Elle propose des listes, toutes sur « À confirmer » par défaut :

- « Locations nues » : À confirmer · Micro-foncier · Régime réel · Non concerné cette année ;
- « Locations meublées » : À confirmer · Micro-BIC · Régime réel BIC · Non concerné cette année ;
- pour une société, « Imposition de la société » : À confirmer avec le comptable · Impôt sur le revenu (IR) · Impôt sur
  les sociétés (IS).

Viennent ensuite un champ obligatoire « Sur quoi vous appuyez-vous ? » (« Indiquez le document ou le conseil qui confirme
votre choix fiscal »), et une case « Je confirme cette situation pour les revenus [année] ». L'écran précise : « Le choix
fiscal concerne aussi les biens gérés hors Gerimmo. Il ne se choisit pas appartement par appartement. »

**b) Les périodes de chaque logement dans l'année.** Location nue · Meublé : hors 2044 · Hors de mes droits ; ses droits en
pourcentage ; une « Justification du régime et des droits » ; la régularisation de charges à réintégrer (ligne 230) ; une
case « J'ai vérifié ces périodes, quotes-parts et justificatifs pour cet exercice ».

**c) Le traitement de chaque pièce du livre** (« Qualifier les pièces »). Pour chaque recette ou dépense :

- « Traitement fiscal » : À qualifier · Recette imposable (ou Dépense déductible vérifiée) · Non déductible · Hors revenus
  fonciers ;
- « Rubrique » : la ligne de la 2044, sur « Choisir après vérification » par défaut (211, 212, 213, 221, 223, 224, 225, 227,
  229, 250) ;
- « Justification et référence de pièce », obligatoire ;
- la case « J'ai vérifié la pièce, la date effective du paiement et le traitement fiscal choisi. »

**Gerimmo ne range aucune dépense dans une rubrique à la place de l'utilisateur**, sauf le cas du § 3.2, point c.

### 3.2 Ce que le logiciel fait sans le demander

**a) Il indique les formulaires à préparer d'après la situation déclarée** (« À préparer : … ») :

| Situation déclarée par l'utilisateur | Texte affiché |
|---|---|
| Locations nues, micro-foncier | « 2042 — micro-foncier » |
| Locations nues, régime réel | « 2044 puis 2042 — revenus fonciers » |
| Locations meublées, micro-BIC | « 2042-C-PRO — micro-BIC » |
| Locations meublées, régime réel | « 2031 et liasse fiscale, puis 2042-C-PRO » |
| SCI à l'IR | « 2072 », « Quotes-parts des associés à déclarer séparément » |
| Société à l'IS | « 2065 et liasse fiscale » |

Le code le dit ainsi : « Orientation seulement. Ni éligibilité au micro, ni statut LMNP/LMP, ni résultat fiscal n'est déduit
d'un montant. » L'écran ajoute, selon le cas : « L'éligibilité au micro s'apprécie avec l'ensemble des revenus concernés, y
compris ceux gérés hors Gerimmo. »

**b) Il reprend les loyers encaissés**, d'après la répartition entre loyer et charges gardée à l'encaissement, ou d'après
une qualification justifiée par l'utilisateur. L'écran le dit : « Les provisions récupérées restent hors recettes
imposables. » Le dépôt de garantie n'est jamais compté.

**c) Il range d'office en « fonds de travaux ALUR » une dépense dont le libellé le dit**, et l'écrit : « Votre choix de
qualification n'est pas appliqué à cette pièce : le classement automatique en fonds de travaux ALUR, fait d'après le libellé,
l'emporte. »

**d) Il propose le forfait de la ligne 222** : 20 € par logement loué nu dans l'année, avec la mention « corrigez le nombre si
besoin » (dépendance louée avec le logement).

**e) Il arrondit chaque ligne à l'euro le plus proche** (0,50 compté pour 1), refait les totaux à partir des lignes arrondies,
et imprime le montant exact du livre à côté.

**f) Il calcule la ligne 420 et répartit un déficit** selon le tableau de la page 4 du formulaire (lignes 431 à 442), avec la
limite de 10 700 € sur le revenu global, puis indique les cases de la 2042 : 4BA (bénéfice), 4BC et 4BB (déficit). La case 4BD
(déficits antérieurs) est laissée à compléter.

### 3.3 Ce que le logiciel ne fait pas, ou refuse

- **Lignes non suivies**, laissées au déclarant : 214, 224 bis, 226, 228, 262 ; rubriques 100, 110, 200, 400, 410, 450. Les
  limites de 15 300 € (« Cosse ») et de 21 400 € (rénovation énergétique) ne sont pas appliquées, et la fiche le dit.
- **Refus de produire la fiche** : récapitulatif incomplet (pièces à qualifier, ligne 230) ; situation fiscale non
  confirmée ; régime hors 2044 ; logement détenu aussi par un autre propriétaire enregistré (« le même loyer pourrait figurer
  sur deux fiches ») ; droits de la période différents de la détention enregistrée ; dépense d'immeuble rattachée à un
  logement d'un autre immeuble ; avis de taxe foncière non rattaché à un bien ; année non couverte.
- **Indivision** : forfait 222 à compléter, cases 4BA, 4BB et 4BC imprimées « à recalculer ».

### 3.4 Le document produit

PDF de six pages dans l'exemple joint (`exemples/fiche-2044-exemple.pdf`). Sans logo de l'administration ni numéro Cerfa.

- En tête : « **Document non officiel établi par Gerimmo à partir de votre livre. Ne l'envoyez pas à l'administration :**
  recopiez ces montants dans votre déclaration en ligne (ou sur le formulaire n° 2044). Gerimmo ne dépose rien et ne calcule
  pas votre impôt. »
- Puis : « Aide préparatoire : les montants viennent de votre livre et de vos choix ; chaque ligne montre le montant du
  livre et le montant à inscrire. Vérifiez-les, et vérifiez qu'ils correspondent à votre situation, avant de déclarer. »
- Une rubrique « À vérifier avant de recopier ».
- En pied : « Cette fiche est une aide au calcul à partir de vos propres choix de qualification ; elle ne vaut ni
  déclaration, ni conseil fiscal. » Pied de page : « Fiche d'aide 2044 · document non officiel ».

---

## 4. Aide B — Fiche SCI (déclaration n° 2072-S, SCI à l'impôt sur le revenu)

Même écran, pour une SCI seule dont la situation de l'année est confirmée à l'IR. Années : revenus 2025 et 2026.

### 4.1 Ce que l'utilisateur saisit

- La situation de la société (IR ou IS), comme au § 3.1, et la qualification des pièces de la société.
- **Au moment de créer la fiche** : le nom de chaque associé et son nombre de parts, le nombre total de parts de la société,
  et deux cases obligatoires — associés personnes physiques détenant leurs parts en pleine propriété ; aucun mouvement de
  parts dans l'année. **Les associés et leurs parts ne sont pas enregistrés.**

### 4.2 Ce que le logiciel fait sans le demander

- Il reprend les rubriques de la 2044 dans les lignes de l'annexe 1 (une colonne par immeuble) et calcule les cases R1 à R5.
- Il calcule la quote-part de chaque associé au prorata exact de ses parts : A, B et D arrondis à l'euro, **E = A − B − D**.
  Il n'attribue aucun euro d'office pour faire tomber juste la somme, et l'écrit : « Les quotes-parts arrondies des
  associés peuvent différer des totaux de quelques euros. »
- Il indique où chaque associé reporte sa quote-part (rubrique 110 de sa 2044) et, depuis le 30/11, que l'associé qui n'a
  pas d'autres revenus fonciers peut les porter directement case 4BA avec une note annexe (notice 2044, § 110 ; BOFiP,
  BOI-RFPI-DECLA-30, § 70), la case 4BA ne recevant qu'un bénéfice.

### 4.3 Ce que le logiciel refuse

Sans les deux confirmations : « Confirmez les deux conditions : sinon la déclaration relève de la 2072-C ou de
retraitements à faire avec votre comptable. » Refus aussi pour : une SCI à l'IS ; une SCI qui loue en meublé (« faites
vérifier le maintien de la société à l'impôt sur le revenu avant de préparer la déclaration ») ; une société qui ne détient
pas un logement en entier ; des parts qui ne font pas le total de la société ; un récapitulatif incomplet.

### 4.4 Le document produit

PDF de six pages dans l'exemple joint (`exemples/fiche-sci-exemple.pdf`). Mêmes mentions que la fiche 2044, adaptées, et :
« La déclaration n° 2072-S se dépose obligatoirement en ligne […]. Gerimmo ne dépose rien. » Une rubrique « À compléter
dans la déclaration » liste les cadres que Gerimmo ne remplit pas.

---

## 5. Aide C — Meublé au réel (LMNP)

Écran « Meublé au réel (LMNP) » (Finances). Il se présente ainsi :

> « Une aide au calcul pour la location meublée au régime réel : vos biens, meubles et travaux, leur amortissement et le
> résultat estimé de l'année. Gerimmo calcule à partir de vos choix ; il ne remplace ni votre comptable ni votre
> déclaration 2031, que vous déposez vous-même dans votre espace professionnel sur impots.gouv.fr. »

### 5.1 Ce que l'utilisateur saisit ou choisit

**a) Le registre des immobilisations**, élément par élément : logement, nature (Mobilier et équipement · Bâti · Composant ·
Travaux immobilisés · Frais d'acquisition incorporés · Terrain), désignation, prix de revient, date d'acquisition, date de
mise en service, **durée d'amortissement**, date de sortie.

- Sous le champ de durée, un repère tiré de la doctrine fiscale s'affiche (par exemple « Mobilier : taux usuel de 10 % par
  an, soit 10 ans. »), suivi de : « Aucune durée n'est imposée par l'administration : choisissez-la avec votre comptable. »
  **Aucune durée n'est préremplie.**
- Terrain : « Le terrain ne s'amortit pas. Sa part dans le prix d'achat se fixe d'après l'acte ou des ventes de terrains
  proches, sous votre responsabilité. » **Gerimmo ne propose aucun pourcentage.**

**b) Le classement de chaque dépense de travaux ou de mobilier** relevée dans le livre : « Compter en charge », ou
l'inscrire au registre.

**c) Les frais liés à l'activité** (comptabilité, CFE…), saisis à part, année par année.

**d) Les reports d'avant Gerimmo** : amortissements différés et déficits par année d'origine, avec la « Source de ces
montants » obligatoire.

**e) Le décompte des jours du prorata** (évolution du 30/11, non encore sur la branche principale) : année de 360 jours ou
jours exacts. Il est enregistré pour chaque propriétaire, avec l'historique des changements. Tant que rien n'est enregistré,
l'écran calcule sur 360 jours et l'écrit : « appliqué par défaut, pas encore enregistré » ; l'export le dit aussi. En 360
jours, le 31 d'un mois compte comme un 30 ; **la fin de février n'est pas ramenée à 30** (un élément sorti le 28 février
compte 58 jours, un mois de février entier 28).

**f) Le régime** (micro-BIC ou réel) vient de la situation fiscale déclarée au § 3.1 : si elle indique le micro, l'écran dit
que « ce calcul au réel est une simulation ».

### 5.2 Ce que le logiciel fait sans le demander

| Règle appliquée | Source citée dans le logiciel |
|---|---|
| Amortissement linéaire depuis la mise en service, première et dernière année au prorata des jours | BOFiP, BOI-BIC-AMT-20-10 |
| Le terrain inscrit n'est pas amorti | BOFiP, BOI-BIC-AMT-10-20 |
| Loyers retenus : les loyers appelés des mois meublés de l'année (loyers acquis), régularisations de charges comprises | CGI, art. 38, 2 bis |
| Le dépôt de garantie et le trop-perçu rendu ne sont pas des charges | — |
| Amortissement déduit plafonné aux loyers moins les charges du bien, **pour l'ensemble des logements meublés du propriétaire** ; l'excédent est reporté sans limite de durée | CGI, art. 39 C ; BOFiP, BOI-BIC-AMT-20-40-10-20, § 100 |
| Les frais liés à l'activité diminuent le résultat sans réduire ce plafond | même BOFiP, § 70 |
| Déficit imputé sur les seuls revenus de meublé des dix années suivantes, **les plus anciens d'abord** | CGI, art. 156 ; l'ordre est un choix de Gerimmo |
| « Prélèvements sociaux estimés (18,6 %) » sur le bénéfice | Loi de financement de la sécurité sociale pour 2026 |
| **Comparaison avec le micro-BIC** : « Pour comparer : au micro-BIC, la base imposable serait de … (abattement de 50 %, au moins 305 €), si vos recettes ne dépassent pas … » | CGI, art. 50-0 |

L'écran avertit : « Il ne doit retenir que la part des loyers qui correspond aux biens amortissables [BOFiP, § 50] :
Gerimmo compte tous les loyers, sans retirer de part pour le terrain, qui ne s'amortit pas — point à vérifier avec votre
comptable. »

### 5.3 Ce que le logiciel ne fait pas

« Indivision, passage du micro au réel, revente, meublé de tourisme : non calculés ici, à voir avec votre comptable. » Une
société ou une personne à l'IS n'est pas calculée. Gerimmo ne produit ni la déclaration 2031 ni les tableaux 2033 ; il
donne les mouvements de l'année « pour aider à remplir » le tableau des immobilisations, sans numéro de case.

### 5.4 Ce qui est produit

L'écran, et un export CSV « pour mon comptable » aux mêmes chiffres (`exemples/lmnp-2026-exemple.csv`), qui porte le
décompte des jours retenu. Aucun PDF.

---

## 6. En dehors de l'espace du bailleur : le simulateur public

La page publique « Simulateur LMNP » est accessible sans compte ; rien de ce qui y est saisi n'est envoyé au serveur. Le
visiteur saisit ses loyers, ses charges, sa tranche marginale d'imposition, le prix du bien, la part du terrain et des
durées d'amortissement. Le simulateur calcule alors **l'impôt et les prélèvements sociaux dans les deux régimes** et
affiche un verdict :

> « **Réel plus avantageux** » (ou « **Micro-BIC plus avantageux** », ou « Égalité ») — « Économie du régime réel sur
> l'année : 1 155,05 € » dans notre essai (capture `captures/simulateur-public-lmnp.png`).

Il précise : « Hors périmètre également : le statut de loueur professionnel (LMP), la plus-value à la revente, et les autres
revenus du foyer. Le résultat est une estimation, pas un conseil fiscal. » La page des tarifs le présente ainsi : « Le
simulateur LMNP propose une estimation distincte pour le meublé. »

---

## 7. Les endroits où le logiciel décide, compare ou oriente

Nous les listons nous-mêmes, pour que rien ne vous échappe.

| # | Où | Ce que fait le logiciel | Choix de l'utilisateur ? |
|---|---|---|---|
| 1 | Écran fiscal, « La bonne déclaration pour chaque propriétaire » | Affiche les formulaires à préparer d'après la situation déclarée | Oui : il déclare son régime, avec justification. Le logiciel ne choisit pas le régime. |
| 2 | Écran du meublé au réel | Affiche la base imposable qu'il aurait au micro-BIC, « pour comparer » | Non : comparaison affichée d'office. Aucun verdict. |
| 3 | Simulateur public | Affiche « Réel plus avantageux » et l'économie d'impôt | Non : verdict calculé sur ses chiffres. |
| 4 | Écran fiscal, fonds de travaux ALUR | Range la dépense à part d'après son libellé, contre le choix de l'utilisateur | Non, et l'écran le dit. |
| 5 | Fiche 2044, ligne 222 | Propose 20 € par logement loué nu | À corriger par lui. |
| 6 | Fiche 2044, page 4 | Répartit le déficit et indique les cases de la 2042 | Non : application du tableau du formulaire. |
| 7 | Meublé, durée d'amortissement | Affiche un repère de durée tiré de la doctrine | Oui : il saisit la durée. |
| 8 | Meublé, décompte des jours | Retient 360 jours tant que rien n'est enregistré | Oui : il peut l'enregistrer ou le changer. |
| 9 | Meublé, plafond | Ne retire pas la part de loyer du terrain | Non, et l'écran le dit. |
| 10 | Meublé, déficits | Impute les plus anciens d'abord | Non. |

---

## 8. Questions

### À l'avocat

- **A1.** L'affichage des formulaires à préparer d'après la situation que l'utilisateur déclare (point 1 du § 7) est-il une
  information documentaire, ou une consultation ? Le titre « La bonne déclaration pour chaque propriétaire » doit-il être
  changé ?
- **A2.** La comparaison avec le micro-BIC dans l'espace du bailleur (point 2) est-elle acceptable telle quelle ? Avec quelle
  mention ?
- **A3.** Le verdict « Réel plus avantageux » du simulateur public (point 3) est-il acceptable ? Faut-il le remplacer par une
  présentation neutre des deux montants ?
- **A4.** Les mentions des fiches (§ 3.4 et 4.4) suffisent-elles ? Que faut-il y ajouter ou en retirer ?
- **A5.** Les articles 4.1 et 4.2 des conditions générales décrivent-ils correctement ces fonctions ? Faut-il un article
  propre aux aides fiscales ?
- **A6.** Que peut répondre le support à un utilisateur qui demande quel régime choisir, ou si une dépense est déductible ?
  Pouvez-vous nous donner la limite en une phrase ?
- **A7.** Y a-t-il une fonction décrite ici que vous nous déconseillez d'ouvrir au public en l'état ?

### À l'expert-comptable

- **C1.** Le module « meublé au réel », tel que décrit au § 5, est-il un outil que le loueur utilise pour son propre
  compte, ou une tenue de comptabilité pour autrui ?
- **C2.** Plafond de l'article 39 C : comment ventiler la part de loyer du terrain (point 9) ? Faut-il la retirer dans le
  calcul, ou l'avertissement suffit-il ?
- **C3.** Année de 360 jours par défaut, décompte enregistré par propriétaire (point 8) : est-ce la bonne conception ? En
  360 jours, faut-il compter la fin de février comme un 30 (§ 5.1, e) ? L'écart est d'au plus deux jours sur 360.
- **C4.** Classement des charges : CFE parmi les frais de l'activité ; charges de copropriété et taxe d'enlèvement des
  ordures ménagères parmi les charges du bien. D'accord ?
- **C5.** Le registre contient : nature, désignation, prix de revient, dates d'acquisition et de mise en service, durée,
  sortie. Que manque-t-il d'indispensable ?
- **C6.** Fiches 2044 et SCI : arrondi de chaque ligne à l'euro le plus proche, totaux refaits sur les lignes arrondies,
  quotes-parts des associés non ajustées. D'accord ?
- **C7.** L'estimation des prélèvements sociaux (18,6 %) et la comparaison avec le micro-BIC doivent-elles rester à l'écran ?
- **C8.** Y a-t-il un calcul décrit ici que vous jugez faux ou dangereux ?
- **C9.** (ajoutée le 30/11, après un audit interne) Loyer encaissé avant la création de son échéance. Un virement reçu le
  28 pour le loyer du mois suivant est enregistré avant que Gerimmo n'ait créé l'échéance (le 1er). La part de loyer et la
  part de charges sont figées à l'enregistrement : sans échéance, la somme reste « à qualifier » dans le récapitulatif
  fiscal (dans notre essai, 750 € en ligne 211 au lieu de 3 000 € sur quatre mois), et la fiche 2044 est refusée tant que
  chaque paiement n'est pas qualifié à la main. Peut-on répartir ces sommes automatiquement dès que l'échéance existe
  (ici 750 € de loyer et 50 € de charges), ou la qualification doit-elle rester un geste du bailleur ?

---

## 9. Annexes

**Fichiers joints** (données fictives)

| Fichier | Contenu |
|---|---|
| `exemples/fiche-2044-exemple.pdf` | Fiche d'aide 2044, revenus 2025, deux immeubles, cas d'un déficit, six pages |
| `exemples/fiche-sci-exemple.pdf` | Fiche d'aide SCI (2072-S), revenus 2025, deux associés, six pages |
| `exemples/lmnp-2026-exemple.csv` | Export du meublé au réel pour le comptable : un studio, trois éléments au registre |
| `captures/ecran-preparer-ma-declaration.png` | Écran fiscal, situation à confirmer |
| `captures/ecran-meuble-au-reel.png` | Écran du meublé au réel |
| `captures/simulateur-public-lmnp.png` | Simulateur public, avec son verdict |

**Comment ce dossier a été établi.** Par lecture du code de l'application et des textes d'interface le 30/11/2026 ; les
textes entre guillemets sont recopiés du code. Les deux fiches PDF ont été produites par le moteur réel sur les données
fictives des tests, comme l'export ; les captures viennent d'un essai dans un vrai navigateur, sur une base de test locale
(peu de données : l'écran du meublé y montre des loyers à zéro).

**Ce que ce dossier ne couvre pas.** Le reste de l'application (baux, quittances, révision des loyers) ; les écrans sur
téléphone ; le simulateur « Rénovation et aides », qui affiche une limite de déficit foncier relevée jusqu'à 21 400 € pour
des travaux de rénovation énergétique, et qui mériterait la même revue.

**Analyses déjà reçues.** Le dirigeant a reçu le 30/11/2026 deux réponses écrites, non signées, à des questions de droit et
de comptabilité ; elles sont dans le dépôt (`REPONSES-JURISTE-ET-COMPTABLE-2026-11-30.md`). La présente revue ne s'y
substitue pas : elle porte sur le fonctionnement réel.
