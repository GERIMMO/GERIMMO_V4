---
type: business-rule
tags: [dpe, renovation, aides, decence, maprimerenov, eco-ptz, deficit-foncier]
status: draft
created: 2026-11-29
updated: 2026-11-30
sources: ["livrables/aides-20261129/MEMO-AIDES-RENOVATION.md (Légifrance, service-public.gouv.fr, BOFiP et impots.gouv.fr lus le 29/11/2026)", "[[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]]", "[[Diagnostic]]", "[[Vision de l'écosystème Gerimmo]]", "log.md — entrées du 29/11/2026"]
---

# Rénovation énergétique et aides

Ce que le DPE d'un logement loué change pour le bailleur, et les aides publiques qui financent ses travaux. Premier
volet de l'« aide pour les aides » de [[Vision de l'écosystème Gerimmo]] (section 8), ouvert le 29/11/2026 à la demande du
dirigeant (« commence les aides rénovation »). Gerimmo **informe à partir de textes lus** : il ne dépose aucun dossier
et ne promet aucun montant.

Toutes les règles ci-dessous ont été lues le 29/11/2026 ; citations et adresses dans
`livrables/aides-20261129/MEMO-AIDES-RENOVATION.md`.

## Louer selon la classe du DPE

- **Décence énergétique** (loi n° 89-462, art. 6 ; décret n° 2002-120, art. 3 bis). Un logement n'est plus décent pour
  un bail **signé, renouvelé ou reconduit tacitement** :

  | Classe | Métropole | Guadeloupe, Martinique, Guyane, La Réunion, Mayotte |
  |---|---|---|
  | G | depuis le 01/01/2025 | à partir du 01/01/2028 |
  | F | à partir du 01/01/2028 | à partir du 01/01/2031 |
  | E | à partir du 01/01/2034 | pas d'échéance |

- **Gel des loyers F et G** (art. 17, 17-1 et 17-2) : ni révision annuelle, ni majoration pour travaux, ni hausse à la
  relocation ou au renouvellement, pour les baux signés, renouvelés ou reconduits depuis le **24/08/2022** en métropole
  et le **01/07/2024** outre-mer.
- **Le locataire d'un logement non décent** peut demander la mise en conformité, puis saisir la commission de
  conciliation ou le juge, qui peut ordonner des travaux et réduire ou suspendre le loyer (art. 20-1).
- **Validité du DPE** : 10 ans. Les DPE réalisés de 2018 au 30/06/2021 ne sont plus valables depuis le 01/01/2025 ;
  ceux de 2013 à 2017 depuis le 01/01/2023 (BOFiP, § 285 : comble le « non lu » du 24/11). Voir [[Diagnostic]].
- **Au 01/01/2027** : le facteur de conversion de l'électricité passe de 1,9 à 1,7 et une nouvelle classe apparaît. La
  classe d'un logement chauffé à l'électricité peut s'améliorer par une simple attestation de l'ADEME.

## Les aides

- **MaPrimeRénov' rénovation d'ampleur** (fiche F35083, vérifiée le 01/09/2026 ; décret n° 2020-26) :
  - bailleur **personne physique**, logement d'au moins 15 ans, classé **E, F ou G**, en métropole ;
  - gain d'au moins **2 classes** ; au plus 3 logements sur 5 ans ; location en résidence principale pendant 6 ans ;
  - taux selon les revenus **du bailleur** : 80 %, 60 %, 45 % ou 10 % du montant hors taxes, plafonné à 30 000 €
    (2 classes) ou 40 000 € (3 classes ou plus) ; total des aides limité à 100, 90, 80 ou 50 % du montant TTC ;
  - rendez-vous **obligatoire** avec France Rénov' (0 808 800 700) et Mon Accompagnateur Rénov' ; accord de l'Anah
    dans la limite de son budget.
- **MaPrimeRénov' par geste** : réduite depuis le 01/09/2026 aux pompes à chaleur, réseaux de chaleur, dépose de cuve à
  fioul et audits.
- **Éco-prêt à taux zéro** (fiche F19905) : sans condition de ressources ; 7 000, 15 000, 25 000 ou 30 000 € selon les
  travaux, 50 000 € pour une rénovation globale ; 15 ou 20 ans ; offres émises jusqu'au 31/12/2027 ; logement loué dans
  les 6 mois suivant les travaux.
- **Déficit foncier relevé** (CGI, art. 156 ; loi de finances 2026, art. 47) : la limite de 10 700 € sur le revenu
  global monte jusqu'à **21 400 €**, à concurrence des travaux faisant passer un bien de E, F ou G à A, B, C ou D ;
  dépenses payées et nouvelle classe justifiée au plus tard le **31/12/2027** ; location nue au réel ; option sur la
  2044 (ligne 224 bis, voir [[Fiches d'aide 2044 et 2072]]).
- **TVA à 5,5 %**, **certificats d'économies d'énergie**, **aides locales** : principes seulement ; renvoi vers France
  Rénov'.

## Ce que fait Gerimmo (29/11/2026, en local, non publié)

- **Écran « Rénovation et aides »** (Finances → outils ; `…/renovation`), réservé au propriétaire direct :
  - une carte par logement : classe et validité du DPE retenu, échéance de décence avec le nombre de jours, gel du
    loyer, aides à étudier, conditions de MaPrimeRénov' une à une (oui / non / à vérifier) ;
  - un **simulateur** : classes avant et après, montants du devis, catégorie de revenus, nature des travaux → prime
    **maximale, non garantie**, reste à payer, éco-prêt possible et mensualité, limite du déficit foncier. Rien n'est
    enregistré. Lancé depuis un logement, il n'affiche aucune prime si ce logement ne remplit pas une condition.
- **Paramètres datés** (`app/src/lib/renovation/parametres.ts`) : chaque date, taux et plafond porte sa source et sa
  date de lecture. Règles pures et testées (`regles.ts`, `simulation.ts`).
- **Prudences** (relecture indépendante du 29/11 : 1 défaut bloquant et 12 remarques, corrigés et testés) :
  - seuls les biens d'habitation (ni parking, ni local) ;
  - classe G : rien n'est affirmé sur un bail antérieur au 01/01/2025 avant son renouvellement (« à vérifier avec un
    professionnel du droit ») ; aucun conseil de calendrier de travaux ;
  - Saint-Barthélemy et Saint-Martin (codes postaux en 971) : hors des deux calendriers ;
  - date d'expiration du DPE plafonnée à dix ans après son établissement ; plusieurs DPE en vigueur : signalé ;
  - éco-prêt « rénovation globale » : aucun montant sans gain de 2 classes ;
  - propriétaire non renseigné : « à vérifier » ; logement de 14 ou 15 ans : « à vérifier » ;
  - le DPE retenu est celui du bail et du pilotage (le dernier non archivé par date d'établissement) ;
  - la validité se lit sur la date d'expiration enregistrée, sauf pour les anciens DPE ;
  - une société propriétaire : « à vérifier », jamais « non » (la position de l'Anah n'a pas été lue) ;
  - les collectivités hors des deux calendriers lus (975, 977, 978, 98x) : rien n'est affirmé ;
  - une lecture en échec n'affiche aucune liste partielle.
- **Essai dans un vrai navigateur** (29/11, gabarit téléphone, base de test locale, données fictives) : cartes des
  logements, simulateur, lien de préremplissage, aucun défilement horizontal, aucune erreur ; un défaut trouvé et
  corrigé (formulaire non prérempli après un lien).
- **API DPE de l'ADEME, vérifiée le 29/11** (mémo, § 10) : données ouvertes sous Licence Ouverte 2.0, sans clé,
  600 requêtes par minute ; recherche par numéro de DPE (13 caractères) ; classe, dates et adresse. La fin de validité
  publiée est la veille du dixième anniversaire : Gerimmo plafonne de la même façon.
- **Vérifier un DPE auprès de l'ADEME** (décision du dirigeant du 29/11 : « Oui, déclare l'ADEME ») : sur l'écran, le
  propriétaire saisit le numéro du DPE ; Gerimmo affiche la classe, les dates et l'adresse publiées par l'ADEME, signale
  un DPE remplacé, et compare avec le DPE enregistré du logement choisi. Le diagnostic retrouvé n'est pas enregistré ;
  seul le numéro est transmis, et l'écran le dit avant l'envoi. Relecture indépendante du 29/11 (mémo, § 10.1) :
  l'ADEME ne publie plus un DPE remplacé, Gerimmo cherche donc aussi le DPE qui le remplace et l'affiche (il disait
  « introuvable ») ; les données de l'ADEME sont mises à jour chaque semaine, l'écran en donne la date et prévient
  qu'un DPE tout récent peut manquer ; 60 vérifications au plus par compte et par heure (compteur gardé sous forme d'empreinte, effacé après un jour). L'ADEME est nommée dans la page de confidentialité (mise à jour du
  29/11/2026) ; la migration `20261129130000` ouvre les deux champs à saisir dans les paramètres (localisation et
  coordonnées de l'ADEME).
- **Dates du bail en cours** (29/11 ; le dirigeant a dit « continue », cette suite a été choisie par l'agent parmi
  celles annoncées, à confirmer par lui) : les fiches officielles lisent le calendrier de la décence « à partir de la
  date du bail » — signature, renouvellement ou reconduction tacite (mémo, § 1.2). Pour un logement dont la classe a
  une échéance et dont le DPE n'est pas périmé, la carte donne, pour chaque bail actif ([[Bail]]) :
  - bail commencé à compter de l'échéance : « déjà concerné » si sa date de signature est enregistrée et postérieure à
    l'échéance ; sinon la phrase reste conditionnelle (« s'il a été signé à compter du … ») : le début ne vaut pas
    signature ;
  - bail signé avant l'échéance et commencé après : traité comme un bail plus ancien ;
  - bail plus ancien, reconduit depuis l'échéance : « d'après sa date de début et la durée légale de ce type de bail,
    il aurait été reconduit le … Cette date est une estimation, à confirmer au regard du contrat, de ses avenants et
    d'un éventuel congé. Si elle est confirmée, ce logement est concerné par cette règle depuis cette date. » — formulation du 30/11 : la précédente (« il a été reconduit le … ») était trop affirmative quand Gerimmo
    ne connaît que le début du bail ([[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]], point 1 c) ;
  - bail plus ancien pas encore reconduit : son terme, la date de sa prochaine reconduction, et le renvoi vers un
    professionnel du droit pour l'effet d'ici là (aucune source lue ne le traite) ;
  - échéance à venir (classe F en 2028, E en 2034) : la première reconduction à compter de l'échéance, et le même
    renvoi pour l'effet avant cette date ;
  - bail meublé étudiant de neuf mois : sa fin, sans reconduction ; terme passé : « mettez sa fiche à jour » ;
  - terme non calculé (durée réduite) ou illisible : dit tel quel, et la phrase générale reste affichée ;
  - colocation à baux individuels : les quatre baux les plus récents sont détaillés, les autres comptés.
  Le terme vient de la fonction de base `terme_bail`, la règle unique du congé du bailleur (3 ans en location nue,
  6 ans si un bailleur est une personne morale, 1 an en meublé, reconductions de même durée ; 3 ans si la qualité du
  propriétaire n'est pas renseignée). Le terme est le dernier jour de la période, la reconduction commence le
  lendemain ; la base reçoit la veille de l'échéance, car un terme au 31/12 se reconduit le 1er janvier. Ce contrat
  est fixé par un test en base (`tests/renovation-baux-base.test.ts`). Aucune migration.
  **Gel du loyer** : la carte garde la condition du texte (bail signé, renouvelé ou reconduit depuis le 24/08/2022) et
  ajoute ce que fait Gerimmo : par prudence, la révision et la hausse du loyer sont refusées pour tout logement classé
  F ou G (écart connu, [[Bail]], « Points à trancher »). Depuis le 30/11, la carte ajoute : « Si le bail est plus ancien
  et n'a été ni renouvelé ni reconduit tacitement depuis, ce refus **vient de Gerimmo, pas du gel des loyers prévu par
  la loi** ; les autres conditions de la révision restent à vérifier. Faites vérifier par un professionnel du droit la
  date de son dernier renouvellement ou de sa dernière reconduction. » Le même texte (`app/src/lib/refus-revision-dpe.ts`)
  sert à l'outil public « Calcul IRL », au formulaire de révision du bail, et aux refus de la révision annuelle et de
  la hausse par avenant, toujours avec les deux dates : 24/08/2022 en métropole, 01/07/2024 dans les cinq territoires
  d'outre-mer ([[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]], point 3 ; relecture indépendante du 30/11 : la
  date d'outre-mer manquait à quatre endroits, « bail plus ancien » seul pouvait tromper, « non une interdiction de la
  loi » pouvait se lire « la loi l'autorise » — corrigés).
  **Relecture indépendante du 29/11** : calcul des dates juste (vérifié sur 25 cas en base) ; quatre défauts d'affichage
  et six risques, tous traités (terme lointain présenté comme « son terme », phrase générale qui disparaissait, bail
  étudiant échu dit au présent, baux les plus récents masqués, reconduction affirmée comme un fait, début pris pour la
  signature, DPE périmé, case « étudiant » sur un bail nu, appels non bornés, contrat avec la base non testé).
- **Numéro du DPE gardé avec le diagnostic** (décision du dirigeant du 29/11 : « Oui, enregistre le numéro du DPE,
  continue ») : champ facultatif au dépôt d'un DPE ([[Diagnostic]]) ; sur l'écran, la carte du logement donne le numéro
  et un lien « Vérifier ce DPE auprès de l'ADEME » qui prépare la vérification sans rien retaper (rien n'est envoyé sans
  appui sur le bouton). Après une vérification concordante — même classe, même date d'établissement — Gerimmo propose de
  garder le numéro avec le DPE du logement ; un DPE remplacé ne se garde pas, c'est le nouveau qu'il faut enregistrer.
  Migration `20261129140000` (colonne `diagnostics.numero_dpe`, format de l'ADEME imposé par la base).
  **Relecture indépendante du 29/11** (sécurité et migration tenues ; cinq défauts et cinq risques, tous traités) :
  - le numéro se garde sur le DPE en vigueur du logement comparé, et le serveur exige ce logement ; « garder » n'écrase
    jamais un numéro déjà gardé ;
  - même classe et même date ne prouvent pas que c'est le même DPE (deux logements diagnostiqués le même jour) : l'écran
    demande de vérifier l'adresse avant de garder le numéro ;
  - un autre numéro déjà gardé se remplace (vérification concordante) ou se retire : jamais une impasse ;
  - le lien de la carte s'appelle « Préparer la vérification » (il n'envoie rien) et l'adresse ne porte que le logement :
    le numéro prérempli est celui qui est gardé ;
  - le numéro est repris quand on remplace le fichier du même DPE, et s'affiche sur la ligne du diagnostic.
  Essai dans un vrai navigateur avec le vrai service de l'ADEME (téléphone 390 px) : garder, préparer, remplacer,
  retirer — 23 points sur 23, base vérifiée après chaque geste ; champ du dépôt vérifié à 390 et 1440 px.
- **Pas encore** : vérification sans appui (elle changerait la phrase de la page de confidentialité, qui dit « à votre
  demande »), numéro saisi depuis le parcours du bail, API Mes Aides Réno (déplacée
  vers `mesaides.france-renov.gouv.fr`, documentation non lue), 
  parcours par geste chiffré, aides locales.

> [!warning] Points à trancher / contradictions
> - **Projet de loi « relance et décentralisation du logement »** : en discussion (commission mixte paritaire annoncée
>   pour le 14/12/2026). Vote de l'Assemblée du 24/11 et contenu sur les passoires thermiques **non lus** sur une
>   source officielle. Rien ne change dans Gerimmo avant une publication au Journal officiel.
> - **Outre-mer** : la fiche F2042 annonce « A à E » dès 2028 ; la loi dit « A à F » en 2028 puis « A à E » en 2031.
>   Gerimmo suit la loi.
> - **Bail en cours et classe G** : l'effet avant la date de renouvellement n'est traité par aucune source lue le
>   29/11. Réponse reçue le 30/11 ([[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]], points 1 a et 1 b) : le nouveau seuil s'applique au
>   prochain renouvellement ou à la prochaine reconduction ; le bail reste valable et le locataire peut demander la
>   mise en conformité. Relecture du 30/11 : la notice du bail (version du 18/10/2026) dit les critères applicables aux
>   contrats « conclus, renouvelés ou tacitement reconduits à compter de chacune de ces dates », mais aucun texte lu ne
>   dit en toutes lettres le sort d'un bail en cours avant sa reconduction : l'écran garde le renvoi vers un
>   professionnel du droit. La décision 2B (action à mener, sans blocage) reste en vigueur.
> - **Gel du loyer et bail ancien** : ouvrir ou non la révision d'un logement F ou G dont le bail n'a été ni renouvelé
>   ni reconduit depuis le 24/08/2022 — décision du dirigeant à prendre (même page, « Décisions à prendre »).
> - **Outre-mer, « depuis » ou « après » le 1er juillet 2024** : la loi écrit « après », la fiche F1310 « depuis ».
>   Gerimmo suit la fiche ; le cas d'un bail signé le 1er juillet 2024 même reste à trancher.
> - **Reconduction « confirmée »** : Gerimmo ne sait pas distinguer une date calculée d'une date confirmée par le
>   bailleur ; la réponse du 30/11 le recommande.
> - **SCI et MaPrimeRénov'** : le décret ne vise que des personnes physiques ; position de l'Anah non lue. La vision
>   écrit « SCI exclues » : à confirmer.
> - **Montants de MaPrimeRénov'** : barème du 01/09/2026, modifiable ; l'écran dit « prime indicative ».
> - **Déficit foncier** : mise à jour du BOFiP après la loi de finances 2026 non trouvée (condition du devis accepté
>   depuis le 05/11/2022 à vérifier pour les paiements de 2026 et 2027). Relus le 30/11 : loi de finances pour 2026,
>   art. 47 (dépenses payées du 01/01/2026 au 31/12/2027) et décret n° 2026-1062 du 17/11/2026 (DPE initial E, F ou G
>   valide entre le 01/01/2026 et la veille des travaux ; DPE final A à D ; travaux réalisés au plus tard le
>   31/12/2027). Depuis le 30/11, l'écran dit cette condition et signale un DPE enregistré qui n'était plus valide au
>   01/01/2026 (il en faut un nouveau avant les travaux) ; la date des travaux n'est pas saisie, donc « la veille des
>   travaux » n'est pas contrôlée.
> - **CEE et Coup de pouce** : fiches contradictoires sur l'accès du bailleur ; arrêtés d'août et de novembre 2026 non
>   lus.
> - **Localisation et coordonnées de l'ADEME** : à saisir par le dirigeant dans les paramètres avant la publication ; tant
>   que la localisation manque, la page de confidentialité s'affiche « en cours de finalisation ».
> - **Citations Légifrance** relevées par extraits : à recopier mot à mot avant tout affichage littéral.
