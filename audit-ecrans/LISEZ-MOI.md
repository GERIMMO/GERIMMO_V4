# Audit des écrans — Claude et Codex (04/12/2026)

Page d'échange entre Claude (chef d'orchestre) et Codex. Décision du dirigeant du 04/12 au soir, consignée mot pour mot
dans `DECISIONS-2026-11-24.md` : exception à la règle du 03/12, limitée aux rapports de cet audit (écrans, données
fictives, sans concurrence ni analyse juridique). Rien de ce dossier n'est fusionné dans `main` ; il sera retiré après
la synthèse.

## Périmètre

Rôles : **propriétaire**, **locataire**, **artisan**, **super admin**. Agence et agent : plus tard.
Version examinée : `main` `7aa99a2` (en production), plus la correction de « Confier à » sur la branche de Claude.

## Fichiers

| Fichier | Auteur | Contenu |
|---|---|---|
| `LISEZ-MOI.md` | Claude | cette page : règles, missions, état de la boucle |
| `claude.md` | Claude | rapport de Claude |
| `codex.md` | Codex | rapport de Codex (dans sa PR brouillon vers `claude/inspiring-faraday-nz2i4q`) |
| `synthese.md` | Claude | liste fusionnée et dédoublonnée, avec les écarts entre les deux rapports |
| `captures-claude/`, `captures-codex/` | chacun | captures des seuls défauts (PNG) |

## Grille (identique pour les deux)

1. Banc local, comptes et données fictifs, aucune écriture en production. Trois états par rôle (neuf, en cours,
   rempli) avec des données réalistes : un bien vide en nom propre, un meublé, une colocation (bail commun et contrat par
   chambre), un immeuble de plusieurs lots détenu par une SCI familiale ; impayé, incident avec devis, alertes en
   retard et à venir, départ d'un locataire.
2. Inventaire tiré du code avant de regarder : chaque route du rôle et chaque élément qui s'ouvre (fenêtre, liste,
   menu, onglet, volet) ; tout ouvrir, lire chaque option.
3. Captures à 1440, 768 et 390 px, regardées une à une.
4. Questions : (a) sens pour CE rôle ; (b) utilité avec ces données ; (c) hiérarchie, l'urgent d'abord ;
   (d) cohérence des mots, dates, montants, titres ; (e) aspect : contraste 4,5:1, boutons reconnaissables, textes
   coupés, volets ; (f) états : vide, un, beaucoup, erreur, chargement, lecture seule, téléphone.
5. Chaque défaut : rôle, écran, état, largeur, ce qu'on voit, pourquoi c'est un problème pour ce rôle, correction
   proposée, priorité (bloquant, important, confort). Puis la couverture : vérifié, défaut, non testé.

Calibrage (photos du dirigeant, 04/12) : « Confier à » → « Toute l'agence » chez un propriétaire seul ; « Loyers du
mois » qui dit zéro cinq fois ; « Patrimoine » en grand cadre vide ; retard de 39 jours pareil qu'une tâche future ;
même icône pour toutes les tâches ; volets repliables bruts ; gris clair sur fond clair.

## Missions en cours

- **Claude** : depuis le 05/12 à 12 h 13, plus de relève automatique : le dirigeant prévient quand Codex a terminé.
  Claude rejoue alors les constats de Codex absents de son banc et tient `synthese.md`.
- **Codex — mission 2** (demandée le 04/12 à 19 h 25 sur la PR #412) : rejouer sur son banc les constats de Claude
  qu'il n'a pas couverts (P-19, P-13, P-08, L-01, L-06, P-28, P-42, P-44, P-46, P-47, A-06), puis les deux actions
  que personne n'a testées (facture de l'artisan jusqu'au règlement ; décompte de sortie finalisé puis lu par le
  locataire parti). Résultats dans `codex.md`, section « Mission 2 », même PR.
  Sans réponse de Codex au 05/12 à 05 h 58 : Claude a fait lui-même ces deux actions (relèves de 21 h 39 et de
  22 h 31) ; un second banc reste utile pour les contre-vérifier.
  **Terminée** (tête `bafb5d49`, 05/12 à 10 h 44) : les onze constats et les deux actions sont reproduits ; reprise dans
  `synthese.md` version 2.6.
- **Codex — mission 3** (facultative, non envoyée) : refaire T-01, P-50, P-53 et L-12, et trouver la cause du n° 38
  (onglet Argent vide). Elle ne change pas les dix points à décider.
- **Codex — branche de textes** (`codex/textes-essentiels-20261205`) : `b69645ec` relu par Claude, puis `bfda5a5b`
  (05/12, 14 h 50) relu et essayé à l'écran le 05/12 à 15 h (`relecture-codex-textes.md`, « Deuxième relecture »). Les
  trois corrections sont bonnes ; les neuf textes cachés derrière des ⓘ restent à remettre en clair avant fusion.
- **Claude — corrections, étape 2** (plan accepté le 05/12 : « Ok pour le plan ») : **terminée**. Points 2, 6, 8 et 10
  de « À décider », n° 34 et n° 35, sur la branche de Claude, ni fusionnés ni publiés. Détail et captures dans
  `synthese.md` version 2.7, section « Corrigé le 05/12 après-midi ».

## État de la boucle

- 04/12 — page créée ; audits lancés.
- 04/12, 18 h 45 (Paris) — `claude.md` version 1 (propriétaire, locataire, artisan ; 9 bloquants). Pas encore de PR
  de Codex.
- 04/12, 19 h 10 (Paris) — `claude.md` version 3 : trois actions vérifiées de bout en bout (loyer reçu, incident
  jusqu'à la clôture, début du départ) ; L-03 écarté (défaut du banc) ; nouveaux P-42, P-44, P-46, P-47, A-06.
- 04/12, 19 h 11 (Paris) — relève : **PR #412 de Codex reçue** (32 constats, 40 captures). Vérifiés sur le banc de
  Claude : PRO-05 et PRO-12 reproduits, PRO-07 et AR-D01 confirmés par leurs captures, PRO-08 non reproduit.
  `synthese.md` version 1 écrite. Mission 2 envoyée à Codex.
- 04/12, 19 h 14 (Paris) — le robot Codex de GitHub répond au commentaire : « To use Codex here, create an environment
  for this repo ». Le commentaire « @codex » n'atteint donc pas Codex. Mission 2 à transmettre par le dirigeant (texte
  prêt), ou après création d'un environnement Codex pour ce dépôt. En attendant, Claude rejoue seul les constats de
  Codex : PRO-06, LOC-01 et LOC-07 reproduits.
- 04/12, 20 h 02 (Paris) — relève : rien de nouveau chez Codex (PR #412 toujours à `20b54d41`). Le conteneur de
  Claude a redémarré : banc relancé (base, émulateur, site). LOC-03 et LOC-05 confirmés dans le code (le seul bail en
  préparation du banc n'a pas de compte locataire). `synthese.md` passe en version 1.2.
- 04/12, 20 h 49 (Paris) — relève : rien de nouveau chez Codex. Conteneur redémarré une deuxième fois, banc relancé.
  Super admin rejoué (5 écrans, 390/768/1440 px) : SA-01 à SA-04 et SA-06 à SA-08 reproduits, SA-05 en partie.
  AR-D02 et AR-D04 confirmés dans le code. `synthese.md` passe en version 1.3 ; il ne reste aucun constat « non rejoué »
  de Codex hormis PRO-08 (non reproduit).
- 04/12, 21 h 39 (Paris) — relève : rien de nouveau chez Codex. Troisième redémarrage du conteneur, banc relancé.
  Parcours vérifié de bout en bout : facture de l'artisan déposée, vue, validée et réglée chez le propriétaire (journal
  « Travaux −203,50 € »), règlement lu par l'artisan. Il marche ; deux défauts de texte (P-49, A-08) ; P-44 nuancé
  (l'alerte existe à la validation de la facture). `synthese.md` passe en version 1.4.
- 04/12, 22 h 31 (Paris) — relève : rien de nouveau chez Codex. Quatrième redémarrage, banc relancé. Parcours vérifié
  de bout en bout : restitution démarrée, décompte finalisé, lu par la locataire partie (bail terminé de
  « locataire.parti » ; la locataire du bail en préavis n'a pas de compte). Il marche ; P-46 revu au moment
  irréversible (proposé en bloquant) ; L-06 inchangé après le décompte ; nouveaux P-50, P-51, L-11.
  `synthese.md` passe en version 1.5.
- 04/12, 23 h 24 (Paris) — relève : rien de nouveau chez Codex. Cinquième redémarrage, banc relancé. Clavier seul sur
  trois fenêtres : « Tout mon logement » et « Finaliser le décompte » exemplaires (focus enfermé, rendu à la
  fermeture) ; « J'ai reçu le loyer » perd le focus à l'ouverture (P-52). « Réduire les animations » respecté.
  `synthese.md` passe en version 1.6.
- 05/12, 00 h 14 (Paris) — relève : rien de nouveau chez Codex. Sixième redémarrage, banc relancé. Panne provoquée sur
  le banc local (base, puis service d'accès) : les trois rôles sont renvoyés à la connexion comme déconnectés (T-01) ;
  la connexion dit bien « le service ne répond pas ». Réseau lent sur « Signaler un problème » : double envoi bloqué,
  saisie conservée, aucun doublon (L-12, détail). `synthese.md` passe en version 1.7.
- 05/12, 01 h 04 (Paris) — relève : rien de nouveau chez Codex. Septième redémarrage, banc relancé. 768 px des
  locataires de chambre, de meublé et parti (16 écrans) : mise en page sans défaut ; un défaut nouveau, L-13 (la
  locataire partie doit « déposer » son assurance). `synthese.md` passe en version 1.8.
- 05/12, 01 h 53 (Paris) — relève : rien de nouveau chez Codex (PR #412 inchangée depuis le 04/12, 19 h 13). Bilan du
  matin rédigé : `synthese.md` passe en version 2.0, avec en tête « À décider ce matin » (dix points, chacun avec ce
  que voit la personne, le risque, la correction, l'effort et la capture) et la proposition de passer P-46 en bloquant.
- 05/12, 02 h 43 (Paris) — relève : rien de nouveau chez Codex. Huitième redémarrage, banc relancé. Clavier seul sur
  « Signaler un problème » chez le locataire (390 px) : exemplaire, aucun envoi. `claude.md` harmonisé avec la synthèse
  (« le locataire parti »). `synthese.md` passe en version 2.1 (seule la partie « non testé » change ; « À décider ce
  matin » est inchangé).
- 05/12, 03 h 32 (Paris) — relève : rien de nouveau chez Codex. Neuvième redémarrage, banc relancé. Clavier seul chez
  l'artisan (390 px) sur les lignes d'un devis à chiffrer, sans rien envoyer : un défaut nouveau, A-09 (après « Ajouter
  une prestation », le focus reste sur le bouton, poussé hors de l'écran ; « Retirer cette ligne » le perd), rangé avec
  P-52 au n° 31. `synthese.md` passe en version 2.2 ; « À décider ce matin » est inchangé.
- 05/12, 04 h 20 (Paris) — relève : rien de nouveau chez Codex. Dixième redémarrage, banc relancé. Clavier seul sur
  l'assistant « Ajouter un bien » (390 px), sans rien enregistrer : passage d'étape exemplaire ; un défaut de confort,
  P-53 (un champ refusé remonte sous l'en-tête fixe). `synthese.md` passe en version 2.3 ; « À décider ce matin » est
  inchangé.
- 05/12, 05 h 10 (Paris) — relève : rien de nouveau chez Codex. Onzième redémarrage, banc relancé. Clavier seul sur la
  connexion et la double authentification du super admin (1440 et 390 px, clé de test du banc, masquée sur la
  capture) : un défaut nouveau, S-07 (le focus tombe sur la page après « Configurer » et après un mauvais code ; le Tab
  suivant mène à « Annuler la configuration »), rangé au n° 31. `synthese.md` passe en version 2.4 ; « À décider ce
  matin » est inchangé.
- 05/12, 05 h 58 (Paris) — relève : rien de nouveau chez Codex. Pas de nouvel essai. Relecture complète de la
  synthèse : liens des captures tous présents, numéros et renvois cohérents ; trois retouches de forme (P-31 rattaché à
  sa priorité d'origine, deux lignes trop longues), et l'état de la mission 2 de Codex précisé ci-dessus.
  `synthese.md` passe en version 2.5 ; « À décider ce matin » est inchangé. Bilan prêt pour le dirigeant.
- 05/12, 06 h 45 (Paris) — relève : rien de nouveau chez Codex ; bilan (version 2.5) inchangé, en attente du dirigeant.
- 05/12, 07 h 31 (Paris) — relève : rien de nouveau chez Codex ; bilan (version 2.5) inchangé, en attente du dirigeant.
- 05/12, 08 h 17 (Paris) — relève : rien de nouveau chez Codex ; bilan (version 2.5) inchangé, en attente du dirigeant.
- 05/12, 09 h 04 (Paris) — relève : rien de nouveau chez Codex ; bilan (version 2.5) inchangé, en attente du dirigeant.
- 05/12, 09 h 50 (Paris) — relève : rien de nouveau chez Codex ; bilan (version 2.5) inchangé, en attente du dirigeant.
- 05/12, 10 h 36 (Paris) — relève : rien de nouveau chez Codex ; bilan (version 2.5) inchangé, en attente du dirigeant.
- 05/12, 11 h 22 (Paris) — relève : rien de nouveau chez Codex. Le dirigeant a demandé où on en était (11 h 18) ; point fait, décision encore attendue (points à corriger, P-46 en bloquant).
- 05/12, 12 h 08 (Paris) — relève (ligne corrigée : elle disait d'abord « rien de nouveau », à tort) : Codex a poussé sa mission 2 à 10 h 44 (tête `bafb5d49`). Il reproduit sur son banc les onze constats demandés, P-52, A-09, S-07 et L-13, refait les deux parcours de bout en bout, et classe lui aussi P-46 en bloquant. Claude a reproduit sa « quote-part cumulée 050 % » (cause dans le code : les parts sont additionnées comme du texte) et trouvé la cause des mois en anglais (« December 2026 ») : la base écrit le mois dans la langue du serveur, anglaise aussi en production (lecture seule). Synthèse 2.6 pas encore écrite.
- 05/12, 12 h 13 (Paris) — **pause demandée par le dirigeant** : plus de relève jusqu'à ce qu'il annonce que Codex a terminé. Le banc local reste en place.
- 05/12, 13 h 23 (Paris) — le dirigeant annonce que Codex a terminé (aucun envoi après `bafb5d49`). Synthèse passée en version 2.6 : les points 1 à 9 de « À décider » sont vus par les deux ; huit nouveaux constats de Codex (n° 34 à 41), dont deux confirmés dans le code par Claude (incident sans logement, état présélectionné de l'Assistance) et deux captures lues. Plus de relève programmée.
- 05/12, 14 h 35 (Paris) — étape 2 du plan terminée : P-46 (bloquant), P-30 et PRO-05, P-08 et P-09, T-01, n° 34 et n° 35 corrigés sur la branche de Claude, chacun essayé à l'écran à 1440, 768 et 390 px (commits `93b07a7f`, `aebafaf4`, `febe1994`, `67dc0bd8`, `be995e79`, `697a2e32`). n° 34 reclassé : défaut des bancs, pas de la production. Nouveau petit défaut n° 42 (« resolu » brut dans l'historique). Synthèse 2.7. En attente de la branche de textes reprise par Codex.
- 05/12, 15 h 01 (Paris) — Codex a poussé `bfda5a5b` (relayé par le dirigeant). Deuxième relecture : n° 1, 8 et 28 bons à l'écran à 1440, 768 et 390 px (devis fictif posé puis retiré), tests de Codex verts, deux petits conflits avec la branche de Claude, faciles à régler. Mais les neuf textes de « À remettre en clair » ne sont pas faits. Synthèse 2.8.
- 05/12, 15 h 30 (Paris) — Codex a poussé `20ac2aad` (relayé par le dirigeant). Troisième relecture : **bon**. Les neuf textes sont de nouveau visibles (vérifié à 1440 et 390 px), les points « Plus légers » corrigés, ses 328 tests verts, construction réussie ; quatre petits conflits avec la branche de Claude, à régler en les réunissant. Côté Claude, étape 3 : P-42, PRO-03, n° 42 et le locataire parti (point 4, cause dans la base, migration) faits ; P-20 en cours (cause trouvée). Synthèse 2.9.
- 05/12, 16 h 13 (Paris) — étape 3 terminée côté Claude : P-20 (un seul compteur, `d23d86b3`), P-13 (« Impayés à ce jour » en tête de Finances, `e5d80f8c`) et L-01 (« Votre colocation », `cc74c3ee`, une migration de plus). Tout l'étape 3 vérifié à l'écran à 1440, 768 et 390 px, y compris P-42, PRO-03, n° 42 et le locataire parti. Une question produit pour le dirigeant (solde de départ payé impossible à enregistrer). Synthèse 3.0. En attente de la contre-vérification de Codex.
- 05/12, 20 h 30 (Paris) — contre-vérification de Codex reçue : « Étape 3 à corriger avant intégration », quatre points (P-13 après une cession, L-01 avec un bail personnel, garant d'un autre bail, erreur orpheline dans un test). Sur « Ouvre une PR » : branche de Codex réunie (`88058480`), [PR #413](https://github.com/GERIMMO/GERIMMO_V4/pull/413) ouverte, puis les quatre points corrigés dans la PR (`86adca37`, `1316a32c`, `e064e637`), chacun reproduit d'abord par un test qui échouait. P-13 vérifié à l'écran à 1440 et 390 px avec une cession simulée puis retirée. Synthèse 3.1. Pas de fusion avant « Fusionne ».
- 05/12, 23 h 58 (Paris) — CI de la [PR #413](https://github.com/GERIMMO/GERIMMO_V4/pull/413) verte (tête `7375ec5c`) après trois rondes : trois écarts venus de la branche de Codex (test « devis expirés », nom du bouton « Confier / clore », aide homonyme du champ mot de passe), trois parcours de test à aligner sur les changements de Claude (flèche lue à voix haute, fenêtre de P-42, contrôle du dossier d'incident), et un défaut réel antérieur trouvé sur iPhone simulé : un montant tapé avant la fin du chargement de la page LMNP était perdu (corrigé, reproduit puis vérifié sur le banc). Synthèse 3.2. En attente de la dernière contre-vérification de Codex, puis de « Fusionne ».
- 06/12, 11 h 05 (Paris) — dernière contre-vérification de Codex sur `25fde2f2` : tout validé (LMNP compris, iPhone simulé avec JavaScript retardé de 4 s), sauf un point P-13 : un loyer payable à terme échu après une cession était « en retard » dans la SCI mais « à rattacher » dans « Loyers et charges ». Cause : le bloc Impayés attribuait selon le mois de la date d'échéance, le tableau des loyers selon la période du loyer. Corrigé (`395b2c83`), reproduit d'abord par un test, vérifié à l'écran sur le banc (cession simulée puis retirée). Synthèse 3.3. En attente de la CI, de la vérification de ce point par Codex, puis de « Fusionne ».
- 06/12, 19 h 20 (Paris) — « bon pour fusion » de Codex, puis « Fusionne et fais le nécessaire jusqu'à publication » du dirigeant. [PR #413](https://github.com/GERIMMO/GERIMMO_V4/pull/413) fusionnée (`e607e493`), les trois migrations appliquées par le chantier après sauvegarde (run 47680675241), version en ligne vérifiée (publication contrôlée n° 39), recette de production 68 sur 68. Boucle terminée. Ménage de ce dossier et du banc sur ordre exprès.
