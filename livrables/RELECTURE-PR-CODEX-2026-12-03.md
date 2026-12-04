# Relecture des PR de Codex (missions M1 à M13) — 3 décembre 2026

Relecture indépendante par Claude : cinq relecteurs, chacun sur les têtes exactes ci-dessous (base `main` `f64fdf70`).
À cela s'ajoutent la relecture des trois migrations et un essai de fusion de toutes les branches. Rien n'a été poussé
sur les branches de Codex et rien n'a été fait en production.

**Pour Codex.** Applique chaque correction dans la PR concernée. Pour chaque défaut, écris d'abord un test qui échoue,
puis corrige. Mets chaque PR à jour sur `main` avant de la passer « prête ». Les règles de la mission du 03/12 restent
valables : pas de production, pas de fusion, sources datées. Chaque constat donne le fichier et la ligne de la tête
relue.

## Deuxième relecture — têtes finales (03/12 au soir)

Cinq relecteurs ont relu les têtes annoncées par Codex, sur `main` `533a954f`. **Tous les défauts bloquants et
importants de la première relecture sont corrigés.** Il reste une correction mineure dans cinq PR. Rien n'a été poussé
sur les branches de Codex et rien n'a été fait en production.

| PR | Mission | Tête relue | Verdict |
|---|---|---|---|
| #400 | M12 pagination restante | `1973a43e` | Fusionnable |
| #397 | M2 documents d'un agent | `77b2a680` | Fusionnable |
| #398 | M3 libellé du décompte | `7a4f32b3` | Fusionnable |
| #406 | M5 reste dû du mois | `bc766817` | Fusionnable après une correction mineure, **à rebaser après la #398** |
| #409 | M10 révision du forfait | `4f73b397` | Fusionnable après une correction mineure |
| #403 | M8 sortie du micro-BIC | `d2f01557` | Fusionnable |
| #404 | M9 Visale après 30 ans | `55292993` | Fusionnable après une correction mineure |
| #402 | M4 envoi groupé des quittances | `5eb6be34` | Fusionnable |
| #401 | M11 premier bail, suite | `9d0bf1fb` | Fusionnable |
| #408 | M7 lisibilité des seniors | `8c66daf5` | Fusionnable après une correction mineure (maquette de la vitrine à valider) |
| #405 | M6 impayé d'un bail clôturé | `449889b6` | Fusionnable |
| #399 | M1 tests datés | `e9e3a67b` | Fusionnable après une correction mineure |

Vérifié en base en rejouant les scénarios de la première relecture :
- **#409** : le terme de décembre reste à 752,33 € et celui de janvier passe à 767,38 €. Avec un avenant et une
  révision à la même date, le terme rattrapé de janvier vaut 870 €, comme annoncé par Codex. Le départage est
  maintenant posé sur les charges.
- **#397** : un agent rattache la notice, les factures, les avis de taxe foncière et le compte rendu mensuel. Les cas
  hors portefeuille, d'une autre agence ou d'un collègue sont refusés.

### Corrections mineures demandées

- **#409.** Le forfait à venir n'est annoncé ni dans l'attestation PDF, ni dans le dossier CAF, ni dans « Mon logement »
  (`catalogue-bail.ts:166-173`, `locataire/[orgId]/logement/page.tsx:286-289`).
  - Exemple : après la révision du 03/12/2025, l'attestation dit « 700,00 € jusqu'au terme de décembre 2025, 714,00 € à
    compter du terme de janvier 2026 ; charges mensuelles : 52,33 € (forfait) ». Elle ne mentionne jamais 53,38 €.
    L'attestation web, elle, annonce bien 767,38 €.
  - Correction : ajouter « puis 53,38 € à compter du terme de janvier 2026 » quand `nouveau_forfait` est en attente,
    avec un test.
  - Unifie aussi la date des liens Légifrance de l'article 8-1 : 25/10/2026 dans la migration, 07/09/2026 dans la
    description de la PR.
- **#406.**
  - La pastille « Repris au décompte de départ » s'affiche deux fois. `ActionsLigne` (`quittancement-mois.tsx:107-109`)
    la répète alors que `VentilationTerme` montre déjà la reprise : masque-la dans ce cas.
  - `resumerLoyersParcMois` et `resteReprisAuDecompte` ne servent plus qu'aux tests : retire-les ou rebranche-les.
  - Après la fusion de la #398 : `git rebase --onto origin/main 7a4f32b3`. Essayé : le rebase est propre.
- **#404.** `gli-visale.ts:72` : « Bail mobilité signé avec ce locataire » donne « Visale possible ». Or service-public
  F33453 indique que « la demande doit être faite avant la signature du bail ». Ce libellé venait de **notre** première
  relecture, et c'était une erreur. Écris « Bail mobilité prévu avec ce locataire ».
- **#408.**
  - `vitrine.css:138` : les boutons `.offres-choix button` restent à 14 px, et leurs mots se coupent à 195 px (zoom à
    200 %). Correctif proposé :
    ```css
    .texte-lisible .offres-choix button{font-size:1rem}
    @media (max-width:240px){.texte-lisible .offres-choix{width:100%;display:grid;grid-template-columns:minmax(0,1fr)}}
    ```
  - `carte-taches-proprietaire.module.css` : des textes restent à 12–14 px.
  - Le test e2e mesure `.dossier-chiffres`, une classe qu'aucun écran n'utilise plus. Mesure les éléments réels, y
    compris les deux ci-dessus.
- **#399.** `scripts/tests/verifier-horizon.mjs:24` supprime les variables de base pour tourner « hors base ». Mais
  175 fichiers de test rechargent `.env.local` avec dotenv, qui remplit les clés absentes.
  - Conséquence : sur un poste dont le `.env.local` contient `SUPABASE_DB_URL`, la vérification « hors base » écrit dans
    cette base, avec une horloge avancée de 60 jours. La CI n'est pas touchée : elle n'a pas de `.env.local`.
  - Correction : mettre ces variables à `""` au lieu de les supprimer, ou refuser de lancer le script si `.env.local`
    en définit une.
  - Peuvent suivre :
    - le chemin de `NODE_OPTIONS` sous Windows (`C:Users…`) ;
    - cinq fichiers jamais lancés à horloge avancée : `lot2-auth-reel`, `auto-relation-documents-postgrest`,
      `recuperation-auth-reelle`, `zoho-sign-retour-integration`, `premier-mot-de-passe-session-banc` ;
    - le mode `--avec-base` sans test ;
    - la description de la PR, qui doit donner le nombre d'échecs attendus et de tests ignorés.
  - Après la fusion, lancer une fois `tests-calendaires.yml` à la main : une tâche planifiée ne tourne que sur `main`.

### Points mineurs à suivre, sans bloquer la fusion

- **#398** : un agent au droit restreint ne voit pas le lien. Côté locataire, « Voir le décompte » est répété
  (`locataire/[orgId]/loyers/page.tsx:391`, `fenetre-lot.tsx:1656`).
- **#405** : « À traiter par le bailleur » s'affiche au propriétaire lui-même. Le bandeau « La liste peut être
  incomplète » reste affiché en permanence (`accueil-proprietaire.tsx:164`).
- **#402** :
  - le message « service momentanément indisponible » est trompeur quand l'accord a été retiré ;
  - une quittance sans document bloque tout le lot ;
  - la durée n'est pas mesurée sur 100 documents ou plus.
- **#401** : `bouton-generer-document.tsx:106` mène au profil (par `ou-renseigner.ts:161`) sans retour au bail.
- **#400** : deux lectures restent plafonnées à 1 000 lignes, à traiter dans une mission séparée :
  - `lib/portefeuille.ts:31` (risque modéré, pour un agent qui gère plus de 1 000 lots) ;
  - `incidents/page.tsx:142` (risque faible).
- **#409** : quand l'avenant est signé **avant** la révision, la lettre annonce 714 € + 53,38 € pour janvier, alors
  que janvier est appelé 870 €, car l'avenant prévaut. Le défaut existait déjà pour le loyer.

### Essai d'ensemble de la deuxième relecture

Les 12 têtes réunies sur `main` `533a954f`, avec les registres des migrations résolus (132000, 124000, 123000, 110000)
et la #406 rebasée après la #398 :
- `tsc` et `eslint` passent ;
- base neuve PostgreSQL 16 : 593 migrations appliquées ;
- retours de 132000, 124000 et 123000, puis migrations rejouées, deux fois : les fonctions et leurs droits reviennent
  à l'identique de l'état migré ;
- avec base, les 51 fichiers de tests modifiés par les PR passent (1 023 tests, 22 ignorés : ceux qui exigent PostgREST,
  joués par la CI).
- suite complète hors base : 13 041 tests réussis. Les 20 fichiers en échec, dont un seul test, sont **exactement les
  mêmes que sur `main` `533a954f`** (12 968 réussis), lancée dans les mêmes conditions. Ce sont des tests qui exigent une
  base ou un navigateur absents du poste d'essai.

### Méthode de fusion

Fusionnées une à une, les PR se gênent : après chaque fusion, trois PR sont à remettre à jour sur `main` (registres des
migrations), la #406 est à rebaser, et chaque passage de CI dure 45 minutes. Il est plus sûr de réunir les 12 têtes et
les corrections mineures dans **une seule PR**, puis de fermer les 12 PR de Codex comme incluses. Fusion et
publication des trois migrations restent soumises à la décision du dirigeant.

**Décision du 03/12 au soir** (« Ouvre une pr, fusionne et publie tout ce que t'as à publier ») : Claude réunit les 12
têtes dans sa branche et y fait lui-même les cinq corrections mineures ci-dessus, chacune avec un test qui échouait
avant. Pour la #399, il refuse de lancer la vérification si `.env.local` définit une base ou un service. Pour la #406,
`resumerLoyersParcMois` et `resteReprisAuDecompte` restent en place : elles ne servent qu'aux tests, sans risque. Les
12 PR de Codex sont fermées comme incluses. **Codex n'a plus rien à faire sur ces PR.**

## Verdicts de la première relecture

| PR | Mission | Tête relue | Verdict |
|---|---|---|---|
| #407 | M13 (rapport) | `6081f844` | **Fermée le 03/12 sans fusion** (rapport rangé hors du dépôt) |
| #400 | M12 pagination restante | `3e53efd4` | Fusionnable après une correction mineure |
| #397 | M2 documents d'un agent | `2a889da0` | Fusionnable après corrections |
| #398 | M3 libellé du décompte | `9b495203` | Fusionnable après corrections |
| #406 | M5 reste dû du mois | `fc307d87` | Fusionnable après corrections, **après la #398** |
| #409 | M10 révision du forfait | `972b8e9e` | Fusionnable après corrections (un défaut bloquant) |
| #403 | M8 sortie du micro-BIC | `ff66b8b8` | Fusionnable après corrections |
| #404 | M9 Visale après 30 ans | `edf5464a` | Fusionnable après corrections |
| #402 | M4 envoi groupé des quittances | `2751f1bf` | Fusionnable après corrections |
| #401 | M11 premier bail, suite | `710bcee6` | Fusionnable après corrections |
| #408 | M7 lisibilité des seniors | `29a1a8d9`, puis `0cb64fa2` | Fusionnable après corrections (un défaut bloquant) |
| #405 | M6 impayé d'un bail clôturé | `a6fc334a` | **À reprendre** |
| #399 | M1 tests datés | `5ec50ab7`, puis `19ea24a8` | **À reprendre** |
| #386, #388 | M14 rapports d'audit | `c5765b78`, `38b326d7` | **Fermées le 03/12 sans fusion** (rapports rangés hors du dépôt) |

## Ordre de fusion et conflits entre PR

- **Ordre conseillé** : #400, #397, #398, #406, #409, puis #403, #404, #402, #401, #408, et enfin #405 et #399
  une fois reprises.
- **Registres des migrations.** #397 (123000), #398 (124000) et #409 (132000) se heurtent sur
  `e2e/local/ordre-migrations.txt`, `supabase/retours-arriere/LISEZ-MOI.md` et `tests/relais-migrations-manifeste.test.ts`.
  À chaque mise à jour sur `main`, garde les deux côtés. Dans « Ordre complet » du LISEZ-MOI, garde l'ordre
  **décroissant** : 132000, puis 124000, puis 123000, puis 110000.
- **#398 × #406.** Les deux réécrivent l'affichage « repris au décompte » de `components/page-finances.tsx` et du test
  `tests/quittancement-mois-baux-termines-ecrans.test.ts`. Git les réunit sans signaler de conflit dans le code source,
  mais le résultat ne fonctionne pas : les imports `marquerDecomptesDepart` et `LienDecompteDepart` disparaissent alors
  que leurs usages restent, d'où une `ReferenceError`. Rebase #406 sur `main` + #398 avec la résolution suivante :
  - garder les imports de #398, la boucle sur `lignesDocumentees` et le lien « Voir le décompte » ;
  - garder `ventilerLoyersMensuels` et `MontantsDuLoyer hrefDecompte` de #406 ;
  - supprimer le `<p>{LIBELLE_REPRIS_AU_DECOMPTE}</p>` de #398, qui fait doublon ;
  - dans le test, prendre l'attendu de M5 (« À encaisser 0,00 € … Repris au décompte de départ 640,00 € »).
  - **Un seul lien par ligne** : vers le PDF quand `decompte_document_id` existe, sinon vers le bail `#restitution`.
    Pour les totaux (accueil, Finances, tuile de l'agence), garder le lien de M5 vers le détail.
- **#406 × #408.** Conflit simple sur la ligne `<main className=…>` de `page-finances.tsx` : garder les deux
  (`texte-lisible` en plus).

## #397 — M2, documents d'un agent

La cause est confirmée : une cible `ON CONFLICT (cols)` applique les politiques SELECT à la ligne insérée. La fonction
`rattacher_liens_ged` (SECURITY INVOKER) ne donne aucun droit de plus qu'une insertion directe : le contrôle d'insertion
et les déclencheurs de portefeuille et d'agence restent actifs.

1. **Important.** Quatre appels gardent le même `upsert(…, { onConflict, ignoreDuplicates })` sur `document_liens` et
   restent bloqués pour un agent. Fais-les passer par `rattacher_liens_ged` :
   - `src/app/actions/annexe-bail.ts:62` (`deposerNoticeBail`) : la notice ne se rattache jamais au bail, et la signature
     électronique reste bloquée sans elle ;
   - `src/app/actions/consommations.ts:124` et `:160` : facture de fourniture et avis de taxe foncière rattachés aux lots ;
   - `src/lib/rapports-mensuels.ts:89` : le compte rendu mensuel d'un agent est figé, l'e-mail ne part jamais et chaque
     nouvel essai échoue.
   - Pour `src/app/actions/signature-bail.ts:158` (propriétaire direct seulement), utilise aussi la fonction, par
     uniformité.
2. **Tests.**
   - Ajoute le cas de la notice au test PostgREST.
   - Ajoute des cas de **refus** par la fonction : bail hors portefeuille, `p_org` d'une autre agence, pièce d'un collègue
     hors portefeuille.
   - Ajoute un test statique qui interdit `.upsert(` sur `document_liens`.

## #400 — M12, pagination restante

1. **Mineur (test affaibli).** `e2e/artisan-fin-mission.spec.ts:221` : remets `capturer()`. Ses contrôles « pas de
   débordement horizontal » et « plus de chargement en cours » aux trois largeurs ont disparu.
2. **Mineur.** Ajoute un test d'échec pour chacune des deux lectures (réponse en erreur ou compte incohérent) : on doit
   voir « blocages non lus » et le bandeau d'échec.
3. **Hors mission, à signaler dans le compte rendu.** Deux lectures restent plafonnées à 1 000 lignes :
   `incidents/page.tsx:142` (`incident_devis`) et `lib/portefeuille.ts:31` (`lots_de_mon_portefeuille`).

## #398 — M3, libellé unique du décompte

Les droits sont bons : RLS pour l'agence et le propriétaire, et pour le locataire une RPC qui exige `partage_le` et un
lien vers son bail.

1. **Important.** Le lien peut ouvrir un **projet** de décompte. `lib/decomptes-depart.ts:26` et la migration
   (ligne 19) retiennent le dernier PDF titré « Décompte de restitution — … ». Or le catalogue produit aussi un
   « Projet » sous ce même titre (`decompte-restitution.ts:127-163`).
   - Scénario : un projet est généré, puis la restitution est finalisée sans régénérer le PDF. « Voir le décompte »
     ouvre alors le projet.
   - Correction : ne retenir qu'un PDF émis après la finalisation, ou rattaché à la restitution elle-même, plutôt que
     de reconnaître le document par son titre.
2. **Mineur.** « Voir le décompte » est répété sur chaque terme repris de la fiche du bail : un seul lien par bloc.
3. **Mineur.** Le même document s'appelle encore « décompte de sortie » (`lib/baux.ts:206-249`) et « décompte de
   restitution » (`formulaire-depot.tsx:141`). Propose un terme unique dans le compte rendu, sans changer le titre des
   PDF déjà émis.

## #406 — M5, reste dû du mois

Vérifié : à encaisser + repris = ancien reste dû. Le CSV et le PDF reprennent les colonnes de l'écran, et aucune
écriture n'est modifiée.

1. **Important.** Toutes les vues ne sont pas alignées :
   - `quittancement-mois.tsx:380`, affiché dans la même page Finances, et `formulaire-loyers.tsx:612`, sur la fiche du
     bail, disent encore « Écart avant décompte 640 € » ;
   - `parc/vue-parc-proprietaire.tsx:53` et le tableau de bord de l'agence (`page.tsx:468`) gardent « encaissé sur
     attendu ».
2. **Mineur.** Le CSV doit garder les **mêmes colonnes tous les mois**. Aujourd'hui, « Repris au décompte de départ »
   n'apparaît que certains mois.
3. **Mineur.** La tuile « Couvert » de l'agence ajoute `montant_compense`, qu'aucune lecture SQL ne renvoie : vérifie ou
   retire.
4. Rebase après #398, comme décrit plus haut.

## #409 — M10, révision du forfait de charges

Le droit est vérifié sur Légifrance le 03/12 (art. 25-10 et 8-1 V) : même rapport d'indices, même arrondi, même premier
terme. La révision est réservée aux baux `meuble` et `colocation`, et le forfait reste « inchangé » si la case n'est pas
cochée.

1. **Bloquant.** Le forfait révisé s'affiche **avant** son premier terme.
   - La migration modifie `baux.charges` dès l'enregistrement, mais l'affichage du terme en cours ne suit que le loyer
     (`loyerDuTermeEnCours`, `revisions_de_mon_loyer_locataire`).
   - Écrans touchés : `attestation-loyer/[orgId]/page.tsx:107-108`, `locataire/[orgId]/logement/page.tsx:281` et
     `catalogue-bail.ts:172` (dossier CAF).
   - Scénario : bail meublé à 700 € avec un forfait de 52,33 €, révision le 03/12, premier terme en janvier. En
     décembre, l'attestation dit 753,38 € alors que le terme appelé est de 752,33 €.
   - Correction : rendre `ancien_forfait` et `nouveau_forfait` dans `revisions_de_mon_loyer_locataire` (migration), et
     calculer les charges du terme en cours comme le loyer. Test avec ce scénario.
2. **Important.** Les remplacements 2 et 3 de la migration (lignes 72-73 et 78) **ne font rien**.
   - Leur texte cible (`order by a.effet desc, a.rang desc, a.ordre desc limit 1),` et
     `order by p.effet, p.rang, p.ordre limit 1)) end`) existe déjà une fois, dans la partie loyer. Le test `= 1` saute
     donc le remplacement, et le départage n'est jamais posé sur les charges. Vérifié aussi par Claude dans
     `20261124150000`.
   - Correction : allonger les motifs pour qu'ils ne visent que la partie des charges (par exemple en les préfixant
     par `where a.nouvelles_charges is not null`), aligner le retour en conséquence (sinon son 3ᵉ changement lèvera
     « Définition inattendue »).
   - Test en base : un avenant et une révision du forfait à la même date d'effet, puis un terme généré en retard.
3. **Mineur.**
   - Appelle `fermer_fonctions_a_anon()`.
   - Cite la version **en vigueur** de l'article 8-1 sur Légifrance. Le lien actuel pointe la version du 16/12/2021.

## #403 — M8, sortie du micro-BIC

La règle est vérifiée sur le BOFiP (BOI-BIC-DECLA-10-10-10, § 1 et § 30 ; ACTU-2025-00127) : sortie seulement après
deux dépassements consécutifs, en N-2 et N-1. La logique est partagée par le simulateur et le module privé.

1. **Important.** Les champs N-1 et N-2 démarrent vides : le simulateur affiche alors « Micro-BIC à vérifier » et ne
   calcule plus le micro (`lmnp.ts:104`). Le cas le plus fréquent, un futur investisseur sans activité, n'a aucune
   consigne. Ajoute « 0 € si vous n'aviez pas d'activité » ou une case « activité nouvelle », et calcule le micro dans
   ce cas.
2. **Mineur.**
   - « lu le 3 décembre 2026 » est écrit en dur à deux endroits : utilise `SOURCE_REGLE_MICRO_BIC.lu`.
   - Le module privé n'utilise pas les recettes N-1 et N-2 que Gerimmo connaît déjà, et ne signale pas un profil
     « micro » contredit par deux dépassements.
   - Le seuil de 15 000 € (meublés de tourisme non classés) n'y est pas rappelé.

## #404 — M9, Visale après 30 ans

Conformes à service-public F33453 : 1 710 € nets, embauche ou mutation de moins de 6 mois, plafonds de loyer.

1. **Important.** `gli-visale.ts:111` : pour « Autre situation », le statut « à vérifier » est renvoyé **avant** le
   contrôle du plafond de loyer. Exemple : plus de 30 ans, « autre », loyer de 2 500 € hors Île-de-France donne « À
   vérifier » au lieu de « exclue », alors que la PR annonce que le plafond reste contrôlé. Contrôle le plafond d'abord,
   et ajoute le test.
2. **Important (textes).**
   - Ligne 70, « Éligible à un bail mobilité » : la source (service-public A17759) dit « locataire dans le cadre d'un
     bail mobilité ». Écris « Bail mobilité signé avec ce locataire ».
   - Ligne 71, intermédiation locative « agréée pour Visale » : ce cas ne figure ni dans F33453 ni dans A17759. Laisse-le
     « à vérifier » tant qu'aucune source officielle lisible ne le confirme.
3. **Mineur.** Rappelle « loyer ≤ 50 % des ressources » (F33453) dans le verdict « possible ». Étudie la voie
   « cohabitation intergénérationnelle » (A17759).

## #402 — M4, envoi groupé des quittances

Vérifié :
- l'empreinte SHA-256 est recalculée côté serveur, et le serveur refuse si la liste a changé ;
- un refus du prestataire n'arrête pas les autres envois ;
- deux confirmations simultanées ne produisent pas de double envoi ;
- aucun envoi réel n'a lieu.

1. **Important.** Un refus au dernier contrôle **bloque la quittance pour toujours**.
   - Chaîne : en mode groupé, `avantEnvoi` lève `RefusContexteCourriel(MESSAGE_QUITTANCE_MODIFIEE)` sans le drapeau
     récupérable (`src/app/actions/loyers.ts:85` et `:90`). `email.ts:174` rend alors `recuperable:false`,
     `courriels-durables.ts:20` passe la ligne en `echec`, et `prendre_courriel` ne rend plus jamais `pris` pour cette
     clé.
   - Conséquence : chaque nouvel essai, groupé ou depuis le bail, répond « Message déjà en traitement ou en attente de
     reprise ». Avant la PR, la ligne restait `en_attente`, donc récupérable.
   - Pourquoi le test actuel ne le voit pas : il change l'adresse e-mail, donc la clé change aussi.
   - Correction : contrôler l'empreinte **avant** `envoyerEmail`, sans consommer la réservation. À défaut, rendre le
     refus récupérable avec `repriseAutonome:false`, pour que rien ne reparte sans nouvelle confirmation.
   - Test sur le vrai `envoyerEmail`, avec de faux `prendre_courriel` et `finir_courriel`, et **la même clé**.
2. **Mineur.**
   - `loyers.ts:62` et `:67` : une session expirée ou une lecture passagère en échec s'affiche « La liste a changé
     pendant l'envoi ». Il faut un message distinct.
   - Le bilan doit dire « N non envoyés » : les documents exclus, sans accord ou sans e-mail.
   - `quittancement.ts:152` affiche « 0 documents envoyés » au lieu de « 0 document envoyé ».
3. **Risque à mesurer.** Chaque document est préparé quatre fois, soit environ 25 allers-retours séquentiels. Sur un
   grand portefeuille, l'action serveur risque de dépasser sa durée maximale. Mesure-le et réduis-le.

## #401 — M11, premier bail (suite)

La sécurité est bonne : `retourBail` est un UUID, `retourEtape` vient d'une liste fermée, le bail est relu dans
l'espace, et il n'y a pas de redirection ouverte.

1. **Important.** D'autres liens vers le profil, dans le même parcours, perdent encore le retour au bail. Ils passent
   par `cibleChampBail` (`lib/documents/champs-bail-parcours.ts:48`) ou `profilHref` :
   - `annonce-dossier-bail.tsx:20`, « Votre profil · N informations à compléter » ;
   - `finaliser-parcours-bail.tsx:45` ;
   - `bouton-generer-document.tsx:113` ;
   - `signature-electronique-bail.tsx:102`.
   Applique `joindreRetourBail` avec l'étape d'origine.
2. **Important.** L'ordre du guide : `parcours_demarrage` renvoie **déjà** « locataire » avant « bail », donc le tri
   ajouté ne change rien sur une vraie base. Le symptôme vient sans doute :
   - de la grille à deux colonnes (`parcours-demarrage.module.css:18`), lue colonne par colonne ;
   - ou de la phrase « Créez son bail… » sous « Préparation du logement ».
   Trouve la vraie cause, corrige-la et joins une capture avant/après à 390 et 1440 px.
3. **Mineur.**
   - Teste la condition « société qui détient le lot ».
   - L'e2e doit **cliquer** le lien depuis le bail.
   - N'écris pas trois captures à chaque passage de la CI.

## #408 — M7, lisibilité des seniors

La page d'accueil publique n'a pas été modifiée : c'est conforme.

1. **Bloquant.** `components/coquille-auth.tsx:49` : `lg:grid-cols-[1.05fr_1fr]${…}` est collé à l'interpolation, et
   Tailwind ne génère plus la classe.
   - Conséquence : sur ordinateur, les sept écrans d'authentification perdent leurs deux colonnes. C'est mesuré à
     1440 px (`1440px` au lieu de `737px 702px`), y compris sur `/mot-de-passe-oublie`, et visible sur la capture
     `connexion-direct-1440.jpg`.
   - Correction : une espace avant `${…}`, ou `cn()`. Ajoute un test à 1440 px : deux colonnes, et bouton visible sans
     défiler.
2. **Important.** `globals.css:3629` : `min-inline-size:44px` écrase le `min-width:min-content` des onglets
   (`onglets-dossier.module.css:5`, protection du lot 60). Les mots se coupent : « Document/s » à 390 et 360 px. Exclus
   `[role=tab]`, ou écris `min-width:max(44px, min-content)`.
3. **Important.** `globals.css:3616` : `overflow-wrap:anywhere` casse les montants dans les rangées flex : « 1 234,56 € »
   tient sur 3 lignes à 390 px. Utilise `break-word`.
4. **Important (mission incomplète).** Les tailles explicites n'ont pas été traitées :
   - `.dossier-chiffres span/small` à 12 px (`globals.css:3504-3506`) ;
   - `.ligne-info small` à 11,5 px ;
   - les boutons `size="sm"` à 12,8 px (Copier l'IBAN, dépôt de pièce, incidents) ;
   - les onglets à 13–14 px ;
   - sur les tarifs : `.btn-or` et `.btn-secondaire` à 13 px, Mensuel/Annuel à 14 px, accroches d'outils à 12,5 px.
5. **Important.** Le zoom à 200 % sur les tarifs : à 195 px, la page défile en largeur (264 px), à cause de l'en-tête
   public. Le défaut est antérieur, mais il fait partie de la mission. Corrige et teste à 195 px.
6. **Important.** `baux/[bailId]/page.tsx:1257` pose la classe sans condition `estProprietaire` : la fiche bail de la
   console agence est touchée aussi. Conditionne-la.
7. **Important (test).** `e2e/lisibilite-espaces-prioritaires.spec.ts:18-23` ne mesure que la taille du conteneur,
   fixée par la règle elle-même. Mesure le texte réel, les cibles tactiles et le débordement, et couvre la fiche du
   bail.
8. **Mineur.**
   - Le gabarit de chargement de la connexion réserve 440 px, alors que la carte en mesure 448 à 471 : la page se
     décale de nouveau au chargement (PRF-01).
   - `NOTE.md` cite des captures non commitées : « avant », accueil propriétaire, tarifs.
   - L'« avant » de la vitrine ne montre que le premier écran : joins la page entière et les deux hauteurs comparées.

## #405 — M6, impayé d'un bail clôturé (à reprendre)

Vérifié :
- le montant suit la règle des baux en cours (imputation aux plus anciens termes, sans le dépôt) ;
- aucune tâche n'apparaît si le décompte est finalisé ou si un plan d'apurement est en cours ;
- le portefeuille est respecté.

1. **Bloquant (reproduit par un test).** Une vieille échéance **masque tous les impayés**.
   - Cause : `actions-attendues.ts:137` lit tous les baux `termine` de tous les temps.
   - Scénario : une seule échéance ancienne illisible (montant `600.005`) sur un bail clos en 2019, même avec un décompte
     finalisé, passe `erreurs.appels` à vrai. Le « Loyer impayé » d'un bail **en cours** disparaît alors. Le test passe
     sur `main` et échoue sur la PR.
   - Correction : exclure, avant la lecture, les baux clos dont la restitution est finalisée, et isoler les erreurs bail
     par bail. Cela règle aussi le coût : tout l'historique est relu à chaque accueil.
2. **Important (lecture du code, non exécuté).** Le même solde apparaît **deux fois** : `alertes/page.tsx:241` affiche
   `<RappelsLoyers>` sans `rappelsLus`, et la SQL `rappels_loyers_proprietaire` inclut les baux `termine` sans décompte
   finalisé. On voit donc un rappel « à confirmer » et une tâche « Impayé d'un bail clôturé » pour la même somme.
3. **Important.**
   - Le « responsable » reste « le gestionnaire du bail », ce qui ne nomme personne pour un administrateur d'agence :
     donne le nom de l'agent du mandat, ou « vous ».
   - Sur la fiche du bail elle-même, ne pas écrire « À traiter par le gestionnaire du bail ».

## #399 — M1, tests datés (à reprendre)

Les corrections faites sont réelles : sur `main`, les deux fichiers de notice cassent à J+180. Avec la PR, la suite hors
base passe à J+60, J+90 et J+365 (essai du relecteur).

1. **Bloquant.** Le garde-fou (`scripts/tests/verifier-horizon.mjs:9-17`) ne contrôle qu'une liste de 7 fichiers écrite
   à la main, dont 4 figent déjà l'horloge. Un test daté ajouté ailleurs ne serait pas détecté.
   - Remplace-le par la suite Vitest hors base entière, horloge avancée de 60 jours (environ 4 min).
   - Ajoute la suite avec base chaque nuit, avec un PostgreSQL à horloge avancée (`aujourdhui_paris()`).
2. **Important.** `--require=./tests/fixtures/horloge-avancee.cjs` (`verifier-horizon.mjs:4`) est un chemin relatif :
   `migrations-garde-sauvegarde.test.ts` échoue avec « Cannot find module ». Utilise `path.resolve`.
3. **Important.** Livre l'**inventaire** des tests datés, et traite l'e2e.
   - À J+365, ton propre essai donne 69 échecs, dont 47 dépassements de délai et 1 inexpliqué.
   - Dates en dur à examiner, par exemple : `brouillon-bail-saisie.spec.ts:117`, `dossier-proprietaire.spec.ts:137`,
     `bail-epoux-pacses.spec.ts:96`.
4. **Mineur.** Le commentaire ajouté dans `.env.example` est mal placé.

## M13 et M14 — rapports #407, #386 et #388

Livrée après la première relecture. Les deux PR ne touchent que `livrables/` : 287 fichiers et 17,9 Mo pour la #386,
718 fichiers et 39,2 Mo pour la #388. Chacune des 951 captures est citée dans un rapport, et l'archive de 94 Mo est
retirée.

**Fermées sans fusion le 03/12.** Le dépôt est **public** (décision du 29/11, « On reste public ») : un rapport
fusionné, et même une PR ouverte, peut être lu par n'importe qui, concurrents compris. Décision du dirigeant du 03/12
(« Oui, d'accord avec les quatre points ») : les rapports des #407, #386 et #388 sont rangés dans un espace privé, et les
trois PR sont fermées. **Ne commite plus aucun rapport d'audit, de concurrence ou d'analyse juridique dans ce dépôt** ;
remets-les au dirigeant hors de GitHub.

## Mise à jour du 03/12 au soir (après le compte rendu de Codex)

- **#408**, nouvelle tête `0cb64fa2` (zoom, fiche du bail, captures) : les constats 1, 2 et 3 sont **toujours
  présents**. Il s'agit de `coquille-auth.tsx:49`, de `min-inline-size: 44px` sur `[role="tab"]` (`globals.css:3627-3630`)
  et de `overflow-wrap: anywhere` (`globals.css:3616`). Le reste de la liste est à revoir sur cette tête.
- **#399**, nouvelle tête `19ea24a8` (date des courriers de recette figée) : le constat bloquant reste entier.
- Les autres PR n'ont pas changé depuis la relecture : les constats s'appliquent tels quels.

## Essai d'ensemble (Claude, 03/12)

Les 12 branches de code ont été réunies sur `main` `f64fdf70`, **sans la #406** (qui ne se réunit pas avec la #398,
voir plus haut) et avec les registres des migrations résolus.

- **Types et style** : `tsc` et `eslint` passent.
- **Tests hors base** : 13 104 tests réussis.
  - Un seul échec de test, plus des fichiers qui exigent une base ; ce sont les mêmes que sur `main`.
  - Un seul fichier nouveau en échec : `lecteur-document-navigateur` (lecteur de PDF). En cause, l'environnement : le
    fichier `public/pdfjs/…/pdf.worker.min.mjs` n'est pas copié dans la copie de travail. Ce n'est pas une PR.
- **Base neuve PostgreSQL 16** (593 migrations) : les 32 fichiers de tests touchés par les PR, plus les contrôles de
  schéma, passent (566 tests).
- **Migrations** : retours de 132000, 124000 et 123000 joués puis migrations rejouées deux fois, sans erreur.
  Cet essai ne couvre pas le défaut du départage des charges de la #409 : la migration se rejoue sans erreur, mais
  elle ne pose pas ce départage.
