---
type: business-rule
tags: [fiscalite, revenus-fonciers, 2044, 2072, sci, declaration, pdf]
status: draft
created: 2026-11-29
updated: 2026-11-30
sources: ["livrables/fiches-20261129/MEMO-2044-2072.md (formulaires, notices, BOFiP et CGI lus le 29/11/2026)", "[[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]]", "[[Fiscalité]]", "log.md — entrées du 29/11/2026"]
---

# Fiches d'aide 2044 et 2072

Deux PDF préremplis à partir du livre de Gerimmo, demandés par le dirigeant le 29/11/2026 (« ajoute la possibilité de
production des fiches de déclaration 2044 et pour les SCI, préremplie et en PDF ») :

- la **fiche 2044**, pour le propriétaire en nom propre qui loue nu au **régime réel** ;
- la **fiche SCI**, pour une SCI à l'**impôt sur le revenu**, déclaration **2072-S**.

Ce sont des **aides à recopier**, jamais des déclarations : Gerimmo ne dépose rien et ne calcule pas l'impôt
([[Fiscalité]]). Les règles ci-dessous ont été lues le 29/11/2026 ; citations et adresses dans
`livrables/fiches-20261129/MEMO-2044-2072.md`.

## Ce que disent les formulaires

- **2044, millésime 2026 (revenus 2025)** : dernier publié au 29/11/2026, aucun millésime 2027. Numéros de lignes
  identiques au millésime 2025 ; seul le numéro imprimé change. Un logiciel identifie donc le formulaire par « 2044 +
  millésime ».
- **Une colonne par immeuble** (ou groupe de locaux d'un même immeuble), 8 colonnes. Les totaux vont dans les cases
  E (215), K (224bis), F (240), G (250), H (262) et I (263) ; ligne 420 = D + I.
- **Page 4** : bénéfice → case **4BA** de la 2042. Déficit : lignes 431 à 442. Limite de **10 700 €** sur le revenu
  global (CGI, art. 156) → **4BC**, le reste → **4BB**. 15 300 € avec le dispositif « Cosse » ; jusqu'à 21 400 € pour
  la rénovation énergétique sur option (224bis), jusqu'au 31/12/2027. Déficits antérieurs : **4BD**.
- **Une seule 2044 par foyer fiscal.** 222 = **20 € par local**, une dépendance louée au même locataire comptant avec le
  logement. 224 et 250 imposent les rubriques 400 (travaux) et 410 (emprunts).
- **« N'inscrivez pas les centimes »** : aucune règle d'arrondi n'est écrite. Gerimmo arrondit chaque ligne à l'euro le
  plus proche, 0,50 compté pour 1, comme le CGI le fait pour les bases d'imposition (art. 1657) ; **à vérifier**.
- **2072-S** : formulaire, annexe A1 (une colonne par immeuble, lignes 1 à 23), annexe A2 (associés, quotes-parts A à
  E). **Télédéclaration obligatoire** (CGI, art. 1649 quater B quater) avant le 2e jour ouvré suivant le 1er mai, plus
  15 jours en ligne. En ligne, R1 à R5 et les quotes-parts sont calculés automatiquement.
- **2072-S ou 2072-C** : la 2072-S suppose des associés personnes physiques (ou assimilés), aucun immeuble en
  nue-propriété, aucune option pour l'amortissement. Sinon, 2072-C.
- **Chez l'associé** : A → ligne 111, B → 112, C → 112 bis, D → 113, E → 114 de sa 2044 (rubrique 110). Il ajoute en
  113 les intérêts de ses propres emprunts pour acheter ses parts, détaillés en 410.
- **Reproduire un formulaire** : contenu réutilisable sans altération, source et date citées (CRPA, L. 322-1).
  L'identité visuelle de la DGFiP ne se reproduit pas, et un document ressemblant au point de créer une méprise est
  puni (code pénal, art. 433-13). D'où le bandeau « document non officiel », sans logo ni numéro Cerfa.

## Ce que fait Gerimmo (29/11/2026, en local, non publié)

- **Mêmes chiffres que l'écran** « Préparer ma déclaration » : lecture et assemblage partagés
  (`app/src/lib/fiscal-2044/donnees.ts`), calcul refait bien par bien. Une garde refuse le PDF si les colonnes ne
  redonnent pas le récapitulatif.
- **Fiche 2044** (`…/comptabilite/fiscal/fiche-2044`) :
  - lignes 211 à 263 par immeuble, avec le montant exact du livre et le montant à inscrire ;
  - totaux E, F, G et I, ligne 420, répartition du déficit, cases 4BA, 4BB et 4BC ;
  - pour un seul propriétaire, sur tous ses biens.
- **Fiche SCI** (`…/comptabilite/fiscal/fiche-sci`, formulaire POST) :
  - annexe A1 par immeuble et cases R1 à R5 ;
  - quote-part de chaque associé selon les parts **saisies au moment de créer la fiche**, jamais enregistrées ;
  - deux confirmations obligatoires : associés personnes physiques en pleine propriété, et aucun mouvement de parts
    dans l'année.
- **Lignes non suivies**, laissées au propriétaire : 214, 224bis, 226, 228, 262 ; A1 lignes 4, 9 bis, 11, 15, 19, 20
  et 22 ; rubriques 100, 110, 200 (date d'acquisition, locataire), 400, 410, 450 ; cadres II, III, V, VI et VIII de la
  2072.
- **Forfait 222 (ligne 7 de la 2072)** : proposé à 20 € × nombre de logements loués nus dans l'année, à corriger pour
  une dépendance louée avec un logement. En indivision, il reste à compléter.
- **Ligne 250 sans intérêt dans le livre** : comptée 0 et signalée.
- **Années** : 2044 pour les revenus 2024 à 2026, SCI pour 2025 et 2026. Revenus 2026 = provisoire (formulaires 2027
  non publiés).
- **Refus** : récapitulatif incomplet, supervision, bien isolé, SCI à l'IS, SCI qui loue en meublé ou dont le profil
  déclare du meublé, SCI qui ne détient pas un logement en entier.
- **Propriétaires vérifiés** (relecture du 29/11) : la période fiscale d'un logement porte des droits sans dire à qui
  ils sont. Avant toute fiche, chaque logement loué nu ne doit avoir que des détenteurs du propriétaire (ou du foyer)
  choisi, et les droits de la période doivent être égaux à leurs détentions. Sinon refus : le même loyer pourrait
  figurer sur deux fiches.
- **Fiche du foyer** : plusieurs propriétaires d'un même espace peuvent confirmer qu'ils forment un seul foyer fiscal
  (couple marié ou pacsé) ; une seule fiche, donc une seule limite de 10 700 €.
- **Indivision** : forfait 222 à compléter ; les cases 4BA, 4BB et 4BC s'impriment alors « à recalculer ».
- **Dépense d'immeuble** rattachée à un logement d'un autre immeuble : refus, à corriger dans « Qualifier les pièces ».
- **SCI** : le total des parts saisies doit être égal au nombre de parts de la société ; la fiche ne s'ouvre que
  depuis l'écran affichant les seuls biens de la société.
- **Essai dans un vrai navigateur** (29/11, gabarit téléphone, application construite, base de test locale avec les
  règles d'accès réelles, données fictives) : bouton et PDF de la fiche 2044, parcours complet de la fiche SCI (lien
  vers la société, associés, téléchargement), refus attendus ; aucune erreur relevée.
- **Écran ouvert aux SCI à l'IR** : une SCI seule, confirmée à l'impôt sur le revenu, garde l'écran pour qualifier ses
  pièces, avec un bandeau « déclaration 2072 » et l'export des montants (décision du dirigeant du 29/11 : « Oui aux
  trois, propose les exports 2044 »). La fiche 2044 PDF reste réservée aux personnes physiques.

> [!warning] Points à trancher / contradictions
> - **Arrondi** : aucune règle écrite pour les lignes de la 2044 ou de la 2072. Le choix de Gerimmo (euro le plus
>   proche, 0,50 → 1) a été soumis à l'expert-comptable. Réponse du 30/11 ([[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]],
>   sans signature) : la chaîne de Gerimmo est la bonne convention — opérations additionnées avec leurs centimes dans
>   chaque case, case arrondie une fois, totaux refaits par les formules du formulaire, montant exact gardé à côté ;
>   quotes-parts des associés à leur précision exacte, écart montré, aucun euro attribué d'office. La réponse cite
>   l'article 1649 undecies du CGI, le code de Gerimmo l'article 1657 : à rapprocher.
> - **Mention des fiches** (30/11) : « document non officiel » ne suffit pas à cadrer le service (juriste, point 7). Les
>   deux fiches portent désormais en tête : « Aide préparatoire établie à partir des données et des choix que vous avez
>   enregistrés ; les montants du livre et les calculs sont détaillés dans ce document. Vérifiez leur exactitude et leur
>   adéquation à votre situation avant toute déclaration. »
> - **Fenêtre des travaux de rénovation énergétique** : la notice 2044 2026 dit « payées … jusqu'au 31 décembre 2027 ».
>   La notice 2072-S et le BOFiP disent 2025. Le CGI en vigueur dit 2027. Relus le 30/11 : loi de finances pour 2026,
>   art. 47, et décret n° 2026-1062 du 17/11/2026 — la prolongation vaut pour les dépenses payées en 2026 et 2027,
>   société civile comprise selon la réponse de l'expert-comptable ; deux périodes à distinguer (2023-2025, 2026-2027).
> - **Plus de 8 immeubles** sur une 2044 : la notice ne dit rien.
> - **Associé qui n'a que des parts** : « peut » ou « doit » reporter directement en 4BA selon le BOFiP ; cas d'une
>   quote-part déficitaire non traité par les sources lues le 29/11. Réponse du 30/11 : c'est une **faculté**
>   (BOI-RFPI-DECLA-30, § 70), avec une note annexe ; 4BA ne reçoit qu'un bénéfice, un déficit se répartit entre 4BB et
>   4BC selon les intérêts, les déficits antérieurs vont en 4BD ; pas de micro-foncier pour de seules parts de SCI. La
>   fiche SCI renvoyait chaque associé vers sa 2044. § 70 relu le 30/11 (version du 09/04/2026) : la fiche dit désormais
>   la dispense, le report direct en 4BA avec une note annexe, et que 4BA ne reçoit qu'un bénéfice.
> - **Démembrement de parts**, entrées et sorties d'associés en cours d'année : retraitements non codés, la fiche les
>   refuse.
> - **Qualification d'une dépense d'immeuble** : la fonction `qualifier_ecriture_fiscale` accepte un logement d'un autre
>   immeuble (migration `20261012224100`). La fiche le refuse ; la fonction reste à corriger par une migration.
> - **Exercice de la SCI** : la fiche suppose une clôture au 31 décembre ; rien ne le vérifie.
> - **Formulaires 2027** (revenus 2026) : à intégrer dès leur parution, au printemps 2027.
