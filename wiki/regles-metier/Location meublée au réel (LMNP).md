---
type: business-rule
tags: [fiscalite, lmnp, meuble, bic, amortissement]
status: draft
created: 2026-11-29
updated: 2026-12-03
sources: ["livrables/lmnp-20261129/MEMO-SOURCES.md (textes officiels lus le 29/11/2026 : CGI, BOFiP, impots.gouv.fr)", "[[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]]", "[[Fiscalité]]", "log.md — entrées du 29/11/2026 et du 03/12/2026", "Légifrance, art. 50-0 CGI et LFSS 2026 art. 12, relus le 03/12/2026 ; impots.gouv.fr, pages « Je donne un bien en location… » (17/07/2026) et « Les régimes d'imposition » (08/04/2026), relues le 03/12/2026"]
---

# Location meublée au réel (LMNP)

Règles que Gerimmo applique pour aider un loueur en meublé non professionnel (LMNP) au **régime réel** (BIC) : biens,
meubles et travaux amortis, résultat de l'année, reports. Chantier ouvert le 29/11/2026 à la demande du dirigeant ;
calcul en cours de construction, rien n'est en ligne. Gerimmo **calcule à partir des choix du loueur** et affiche ses
sources ; il ne choisit pas à sa place et ne transmet rien aux impôts ([[Fiscalité]]).

Toutes les références ci-dessous ont été lues le 29/11/2026 ; le détail, avec les citations, est dans
`livrables/lmnp-20261129/MEMO-SOURCES.md`.

## Régimes

- **Micro-BIC**, location meublée de longue durée : seuil de recettes **83 600 € à partir des revenus 2026**
  (77 700 € pour les revenus 2025), abattement de **50 %**, au minimum 305 € (art. 50-0 CGI ; BOFiP, seuils
  2026-2028 du 19/08/2026). Meublés de tourisme non classés : 15 000 € et 30 %.
- **Réel** : sur option, ou obligatoire en indivision. LMP (professionnel) si les recettes dépassent 23 000 € **et**
  les autres revenus d'activité du foyer (art. 155, IV CGI) : hors champ de cette aide.

## Amortissements

- **Linéaire**, à partir de la **mise en service** ; première annuité **au prorata, en jours** (BOI-BIC-AMT-20-10,
  § 120, § 190, § 240). Jours exacts ou année de 360 jours : le texte compte le temps en jours sans fixer le
  dénominateur ; les deux décomptes sont admis et **l'année de 360 jours est le défaut d'un nouveau plan** (réponse de
  l'expert-comptable du 30/11, sans signature ; décision du dirigeant du même jour). Le décompte d'un plan se garde : il
  est **enregistré par détenteur**, plus choisi à l'affichage.
- **Le terrain ne s'amortit pas.** La ventilation terrain / construction est faite par le loueur (BOI-BIC-CHAMP-40-20,
  § 58) : Gerimmo ne propose aucun pourcentage d'office.
- **Composants** séparés en principe (art. 15 bis ann. II CGI ; BOI-BIC-CHG-20-10-10).
- **Pas de barème officiel des durées** : seuls des taux « purement indicatifs » existent (habitation 1 à 2 %,
  mobilier 10 %, agencements 5 à 10 % : BOI-BIC-AMT-10-40-30). Gerimmo les montre comme repères, jamais d'office.
- **Amortissement comptabilisé chaque année**, même s'il n'est pas déductible ; à défaut, la part différée est perdue
  (art. 39 B).
- **Plafond (art. 39 C)** : l'amortissement déductible ne dépasse pas **loyers acquis − charges afférentes au bien**,
  immeuble et meubles ensemble. L'excédent est **reporté sans limite de durée**. Exemple officiel : loyers 10 000 €,
  charges 8 000 €, amortissement 3 000 € → 2 000 € déduits, 1 000 € reportés.
- Les **charges liées à l'activité mais pas au bien** (frais de comptabilité) ne réduisent pas ce plafond : elles peuvent
  créer un déficit, l'amortissement non (BOI-BIC-AMT-20-40-10-20, § 70).
- **Frais d'acquisition** (notaire, agence) : option irrévocable entre charge immédiate et ajout au prix de revient.
- **Petits meubles sous 500 € HT** : la tolérance de passage en charges **ne vaut pas pour l'ameublement initial**
  d'un logement (BOI-BIC-CHG-20-30-10, § 30) : Gerimmo ne les passe pas en charges d'office.
- **Revente** (cessions depuis le 15/02/2025) : les amortissements déduits diminuent le prix d'achat pris pour la
  plus-value (art. 150 VB, III ; loi n° 2025-127, art. 84), sauf résidences étudiants, seniors et certains
  établissements.

## Résultat, déficits, déclaration

- **Loyers acquis = loyers courus** (art. 38, 2 bis CGI), même en comptabilité super-simplifiée en fin d'année.
- **Deux reports distincts** : amortissements différés (sans limite) et **déficits LMNP** (10 ans, sur les seuls
  revenus de location meublée non professionnelle : art. 156, I-1° ter CGI).
- **Déclaration** : 2031-SD et annexes 2033 (A à G), puis 2042-C-PRO (5NA, 5NY, 5GA à 5GJ, à recontrôler sur les
  formulaires 2027). Le loueur peut la **déposer lui-même, gratuitement**, dans son espace professionnel ; Gerimmo ne
  pourrait la transmettre qu'en devenant partenaire EDI.
- **Prélèvements sociaux : 18,6 %** sur les revenus LMNP, dès les revenus 2025 (LFSS 2026, loi n° 2025-1403,
  art. 12) ; la location nue reste à 17,2 %. **CFE** due en meublé.

## Ce que fait Gerimmo (29/11/2026, en local, non publié)

- **Calcul** (`app/src/lib/lmnp/amortissements.ts`, `parametres.ts`) : plan linéaire au prorata (jours exacts ou 360
  jours), cumul exact au centime, sortie au prorata ; plafond de l'art. 39 C et stock reporté ; déficits par année
  d'origine (les plus anciens d'abord, dix ans) ; comparaison avec le micro-BIC.
- **Données de l'année** (`recapitulatif.ts`, `lecture.ts`) : loyers acquis = appels de loyer, pour la part du mois
  couverte par chaque bail meublé, corrigés des régularisations annuelles de charges (année d'émission) ; charges = dépenses
  du livre (vue `journal_par_bien`) sur les périodes meublées confirmées ; dépôt de garantie, trop-perçu rendu et
  encaissements de régularisation jamais comptés en charge ; travaux et mobilier **à classer** par le loueur (charge ou
  registre) ; dépense d'immeuble comptée seulement si l'immeuble n'a qu'un logement ; quote-part ≠ 100 % hors calcul.
- **Années enchaînées** (`calcul.ts`) : départ aux reports saisis par le loueur (au 1er janvier de leur année), sinon
  aux années « au réel » du profil fiscal où Gerimmo a des loyers complets (une reprise de bail en cours d'année
  l'exclut) ; aucun stock différé reconstitué sur des années inconnues.
- **Profil** : société ou IS refusés ; micro = simulation ; indivision : résultat de l'indivision signalé, sans
  estimation de prélèvements.
- **Base** (migration `20261129120000`) : registre, classement des dépenses, reports d'avant Gerimmo, frais liés à
  l'activité ; propriétaire direct seul, écritures par fonction tracées, versions ou retraits, jamais d'effacement.
- **Écran** : Finances → « Pour mon comptable » → « Meublé au réel (LMNP) » ; **export CSV** pour le comptable, mêmes
  chiffres que l'écran.
- **Relectures** : deux relecteurs indépendants ; leurs constats sont corrigés et couverts par des tests (unitaires,
  écran, export, base locale avec toutes les migrations).
- **Navigateur** (29/11, soir) : parcours de saisie complet joué dans un vrai navigateur, au gabarit téléphone (390 px)
  puis ordinateur (1440 px), application construite, base de test locale, données fictives — 20 points sur 20 : saisie
  refusée (prix illisible) avec message et saisie conservée, ajout d'un élément, double appui sans doublon, frais de
  l'activité, rechargement, export CSV, retrait avec confirmation. **Un défaut trouvé et corrigé** : sur téléphone, dès
  qu'une ligne figurait au registre, tout l'écran glissait de côté (le libellé « Actions » réservé aux lecteurs d'écran
  échappait au défilement du tableau). Ajout : une phrase, sur téléphone, dit que le tableau continue vers la droite.
- **Décompte des jours enregistré** (30/11, sur la branche de travail, non publié) : migration `20261130120000`, table
  `lmnp_conventions_jours` — une convention par détenteur, versionnée, écrite par la seule fonction
  `enregistrer_convention_jours_lmnp`, tracée avec la convention d'avant, réservée au propriétaire direct. Sans
  enregistrement, l'écran calcule sur 360 jours et le dit (« proposé par défaut, pas encore enregistré »). L'écran et
  l'export lisent le même décompte ; le paramètre de l'adresse ne décide plus. Lecture impossible : aucun montant, aucun
  export. Le retour arrière ferme l'écriture sans rien effacer. **Vérifié le 30/11** : suite complète aux réglages du
  contrôle automatique (17 182 tests réussis ; les quatre fichiers en échec sont ceux du banc local) ; 21 mutations du
  code et de la migration, toutes détectées après deux tests complétés ; deux enregistrements simultanés sans doublon ni
  erreur ; essai dans un vrai navigateur, téléphone 390 px puis ordinateur 1440 px. **Relecture indépendante**, reprise
  le 30/11 après une interruption : base, droits, migration et retour tenus ; un défaut (la confirmation n'apparaissait
  jamais après un enregistrement réel, le formulaire étant remonté à chaque fois) et treize risques ou détails, tous
  traités — rôles, verrou, supervision et registre du retour désormais couverts par des tests ; textes de l'écran
  rendus exacts ; l'export dit « par défaut, non enregistré » ; plus aucun défaut silencieux dans le calcul ; un message
  général remplace le message brut de la base si le retour est joué avant la remise du code.
- **Pas encore** : indivision calculée par indivisaire, brouillon des tableaux 2033.
- **Simulateur public sur le même référentiel** (03/12/2026, branche de travail, non publié ; audit Codex du 02/12,
  SP-01) : l'outil gratuit `/outils/simulateur-lmnp` fixait 77 700 € et 17,2 % sans année. Il lit désormais les
  paramètres datés de `parametres.ts` (une seule source avec le module privé) pour l'**année de revenus choisie**, la
  plus récente vérifiée par défaut (2026 ; 2025 proposée) : seuil, abattement et 18,6 % de prélèvements sociaux, dits à
  l'écran avec l'année. Exemple de contrôle : 9 600 € de recettes, TMI 30 % → **2 332,80 €** au micro (4 800 × 48,6 %),
  contre 2 265,60 € avant. Meublés de tourisme non classés (15 000 €, 30 %) distingués ; meublés de tourisme classés et
  chambres d'hôtes signalés au même seuil que la longue durée pour 2025 et 2026 ; le tourisme reste hors du simulateur.
- **Relecture du 03/12/2026** (Légifrance, impots.gouv.fr) : art. 50-0 CGI en vigueur depuis le 01/07/2026 (83 600 €,
  15 000 € pour le meublé de tourisme, 50 % et 30 %, minimum 305 €) ; LFSS 2026, art. 12 (CSG à 10,6 % « à compter de
  l'imposition des revenus de l'année 2025 ») ; impots.gouv.fr : 18,6 % en meublé, 17,2 % en location nue (17/07/2026),
  77 700 € pour les revenus 2025 (08/04/2026). Le BOFiP (ACTU-2025-00127, barème du 19/08/2026) a refusé la lecture
  (HTTP 403) ce jour : sa lecture du 29/11 reste la référence pour 2026.

> [!warning] Points à trancher / contradictions
> - **Projet de loi de finances 2027** : la presse rapporte un plafonnement de l'amortissement LMNP et la fin du report.
>   Texte officiel **non lu** (sites du Parlement inaccessibles depuis la session) : rien n'est codé ; à surveiller
>   jusqu'à la promulgation.
> - **Réponse de l'expert-comptable reçue le 30/11** ([[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]], sans signature) :
>   - plafond de l'art. 39 C **global**, classement de la CFE (activité), de la copropriété et de la TEOM (bien), deux
>     stocks de reports distincts : c'est ce que fait Gerimmo ;
>   - déficits « les plus anciens d'abord » : recommandation de gestion, que la réponse dit ne pas avoir trouvée dans un
>     texte ; Gerimmo la suit ;
>   - jours exacts ou 360 jours : les deux sont admis, **360 jours recommandé par défaut** ; décision du dirigeant du
>     30/11 : 360 jours par défaut et décompte enregistré avec le registre — fait sur la branche de travail (voir « Ce que
>     fait Gerimmo ») ;
>   - **part de loyer du terrain** : seule la part des loyers des biens amortissables compte dans le plafond
>     (BOI-BIC-AMT-20-40-10-20, § 50, relu le 30/11 ; le mot « terrain » n'y figure pas) ; Gerimmo ne la retire pas et
>     l'écran le dit depuis le 30/11 ; la retirer dans le calcul reste à décider, faute de méthode de ventilation lue ;
>   - plafond global : § 100 relu le 30/11 (« il n'y a pas lieu d'appliquer cette limite en considérant isolément chacun
>     de ces biens ») ; l'écran le cite ;
>   - registre : référence de la pièce, justification de la ventilation du terrain, motif et prix de sortie, suivi des
>     amortissements écartés par bien — absents aujourd'hui, à faire.
> - **Fin de février en 360 jours** (relecture du 30/11) : le 31 d'un mois vaut un 30, mais le 28 ou le 29 février n'est
>   pas ramené à 30 — un élément sorti le 28/02 compte 58 jours, un mois de février entier 28. Écart d'au plus deux jours
>   sur 360, sur la seule année concernée. Question posée à l'expert-comptable (dossier de revue, C3) ; rien n'est changé.
> - **Une personne qui ne détient aucun logement** peut recevoir un décompte (comme pour les reports) : sans effet à
>   l'écran, qui ne liste que les détenteurs.
> - Restent à faire valider : logement LMNP « immeuble de placement » ou non ; passage du micro au réel.
> - Limites du conseil : expertise comptable et consultation juridique réservées (ordonnance de 1945, art. 2 et 20 ;
>   loi de 1971, art. 54). Le cadrage « calcul à partir des choix de l'utilisateur » est **à faire valider par un avocat**.
>   Réponse du 30/11 (juriste, point 7) : la mention « document non officiel » ne suffit pas ; une revue de trois parcours
>   réels (2044, 2072, meublé) par un avocat et un expert-comptable est recommandée avant l'ouverture au public.
> - Citations Légifrance relevées par extraits : à recontrôler mot à mot avant tout affichage dans l'application.
> - **Simulateur public et sortie du micro** (03/12/2026) : le simulateur compare les recettes de l'année simulée au
>   seuil de cette année et ne calcule plus le micro au-delà. Or le seuil s'apprécie sur les recettes de l'année
>   précédente ou de l'avant-dernière (art. 50-0, 1 ; FAQ DGFiP : le réel n'est obligatoire qu'après deux années
>   consécutives de dépassement). Le message de l'écran ne dit plus que « le régime réel s'impose », mais le simulateur
>   ne modélise pas cette règle : à trancher (afficher l'avertissement, ou demander les recettes N-1 et N-2).
> - **Année par défaut** : le simulateur public part sur l'année la plus récente vérifiée (consigne de correction de
>   l'audit) ; c'est le seul choix coché à l'ouverture, en écart assumé avec la règle « aucun champ prérempli » (Q100,
>   Q123), l'année étant un jeu de paramètres et non une donnée. À confirmer par le dirigeant.
