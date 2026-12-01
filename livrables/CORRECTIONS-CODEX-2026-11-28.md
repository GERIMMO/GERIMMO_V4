# Corrections pour Codex — relecture des PR #365 à #375 (28/11/2026)

Relectures faites par Claude le 28/11/2026 : une relecture pour l'affichage, deux pour l'argent, le juridique et la
sécurité (un relecteur indépendant, puis Claude sur les points d'argent et de droits). Chaque message se colle dans la
**conversation Codex qui a fait la PR**. En les envoyant, le dirigeant valide les réponses de Claude aux questions de
Codex.

Ordre de fusion prévu : #365 (fusionnée le 28/11, `74019c97`) ; #369 avant #372 (même manifeste de migrations) ; #366 seulement pendant la séance
de bascule des secrets avec le dirigeant ; #375 en dernier.

## PR 365 | Mission 8 — Guide de décembre (fusionnée) | pret

```
La PR #365 est fusionnée dans main (74019c97). Merci.

Décision du dirigeant sur ta question : pour les trois rappels (rendez-vous d'intervention, invitation de locataire, demande de report), l'action de départ suffit, sans accord distinct de l'espace. On les ouvre un par un, dans l'ordre du tableau, comme les deux premiers.

Ouvre une nouvelle petite PR, partie de main à jour, qui met livrables/DECEMBRE-PAS-A-PAS.md à jour en ce sens : retire la consigne « Laissez les lignes 3 à 5 fermées tant que… » et garde le contrôle après chaque ouverture. Document seul. CI verte sans relance, puis donne-moi le numéro de PR.
```

## PR 366 | Mission 7 — Secrets et restauration | corriger

```
Relecture de la PR #366 par Claude (double relecture sécurité). Rien de bloquant, six corrections avant fusion.

Rappel : le dépôt est public. La garde doit tenir face à une modification future d'un workflow.

1. secrets-donnees.test.mjs : les workflows autorisés ne peuvent avoir que les déclencheurs `schedule` et `workflow_dispatch`. Refuse `pull_request_target` et `workflow_run` dans tous les workflows. Test qui échoue avant : ajouter `pull_request_target:` à recette-production-autonome.yml passe aujourd'hui la garde.
2. Refuse un secret protégé placé dans le `env:` d'un job, ou passé dans `with:` à une action non épinglée sur un commit.
3. Guide §1.4 et §3 : supprime « rotation avant la fusion ». Suis cette séquence :
   (1) créer gerimmo-donnees (branche main seulement) et y mettre SUPABASE_SERVICE_ROLE_KEY ;
   (2) fusionner, puis lancer « Sauvegarde quotidienne » à la main ;
   (3) nouveau mot de passe de la base dans Supabase, aussitôt ajouté dans gerimmo-donnees et gerimmo-production ;
   (4) supprimer du dépôt SUPABASE_DB_PASSWORD, SUPABASE_SERVICE_ROLE_KEY et GERIMMO_BACKUP_SERVICE_KEY ;
   (5) relancer la sauvegarde à la main et attendre le succès ;
   (6) lancer la vérification de restauration.
4. §3.5 : lancer « Sauvegarde quotidienne » à la main tout de suite après la suppression des secrets du dépôt, sans attendre le créneau planifié.
5. §1.1 : si gerimmo-donnees existe déjà (créé automatiquement par une fusion), l'ouvrir et poser la règle main.
6. Ajoute js-yaml aux devDependencies.

Ajoute aussi au guide, comme décisions à prendre par le dirigeant (sans les faire) : protection de main (PR et CI obligatoires, sans contournement) ; déplacer GERIMMO_BACKUP_KEY et les clés SCW_* dans gerimmo-donnees ; rotation de la clé service_role ; revue des droits de GERIMMO_CODE_WRITER_TOKEN. Libellés GitHub exacts : « Add environment secret », icône corbeille pour supprimer.

Réponse à ta question : la date de bascule sera fixée par le dirigeant, qui la fera avec Claude. N'en mets pas dans la PR.

Puis CI verte sans relance sur la nouvelle tête. Laisse la PR en brouillon : elle sera fusionnée pendant la séance de bascule.
```

## PR 367 | Mission 2 — CAF et APL | corriger

```
Relecture de la PR #367 par Claude (double relecture argent et juridique). Deux erreurs importantes, confirmées dans le code.

Décisions du dirigeant :
- chaque versement CAF est rattaché au mois qu'il couvre (migration autorisée) ;
- la relecture par le juriste se fera après la fusion ; les points incertains restent affichés « à vérifier ».

1. Formulation (quittance.ts ligne 198, locataire/[orgId]/loyers/page.tsx, catalogue-bail.ts) : « Versé par le locataire : … / Dont aide au logement… » fait lire l'aide comme une partie du paiement du locataire. Écris : « Total reçu : X — part versée par le locataire : Y — aide au logement versée par la CAF (tiers payant) : Z ». Si Y = 0, écris « aucun versement du locataire ». Mets les tests à jour.
2. Imputation : versementsDuTerme répartit tous les versements par date de paiement. Cas réel : terme d'octobre 600 €, locataire 390 € le 01/10 puis 390 € le 01/11, CAF 210 € pour octobre le 05/11. Aujourd'hui octobre affiche « reçu du locataire : 600 € », l'erreur AUD-007. Ajoute à la saisie « Payé par : CAF / APL » un champ obligatoire « mois concerné » (migration avec retour arrière et ligne au manifeste, après 20261128053102). La part CAF d'un terme = les versements CAF rattachés à ce mois. Pour les anciens versements CAF sans mois, garde l'imputation actuelle et écris sur le document « répartition selon l'ordre d'enregistrement — à vérifier ». Test du cas ci-dessus.
3. signalement-aide-logement.tsx : montre la note « à vérifier » dès que la règle 2026 donne une date limite au 01/01/2027 ou après. Avec la règle 2027, si l'impayé s'est constitué avant le 01/01/2027, n'écris pas « Ce délai est dépassé » : écris « à vérifier auprès de la caisse ». Un test pour chaque cas.
4. N'affiche l'encadré de signalement que si un versement CAF est enregistré sur le bail (ou corrige la description). Dis dans la PR si les agences le voient.
5. « Encaisser le reste » enregistre toujours « virement » : propose « CAF / APL », ou écris la limite à l'écran.
6. Préremplis l'historique de dette de l'encadré depuis les versements enregistrés du bail, en le laissant modifiable.

Puis CI verte sans relance sur la nouvelle tête. Si #369 et #372 ont été fusionnées entre-temps, rebase sur main avant de rendre la PR.
```

## PR 368 | Mission 4 — Incidents et factures d'artisan | corriger

```
Relecture de la PR #368 par Claude (double relecture argent et droits). Aucune fuite de données, mais quatre erreurs importantes.

Décisions du dirigeant : les factures à des clients extérieurs comptent dans ce que l'artisan doit recevoir ; le bandeau « prochaine action » pour les agences viendra plus tard.

1. vue-factures.tsx : « À recevoir » ne compte que les factures dont le client est « validee » ou « partiellement_reglee ». Une facture impayée de 300 € à un client extérieur n'y apparaît plus (elle y était sur main). Compte les factures à des clients extérieurs avec un solde impayé.
2. Facture déclarée réglée par le client, non confirmée par l'artisan : ajoute un troisième total « Annoncé réglé par vos clients, à vérifier : X € », séparé de « À recevoir » et de « En attente de validation ». La déclaration du client n'annule jamais le solde de l'artisan. Rétablis l'attente du test ux-facturation-artisan ligne 34 sous cette forme : elle a été inversée (6000 → 0), ce qui affaiblit la règle que le test porte dans son titre.
3. Rétablis le contre-exemple de facture-artisan-refus-registre.test.ts ligne 63 avec client("refusee","validee") → [2, 220000, 0].
4. Préremplissage et écart : partir de plafond_intervention, donc des lignes de l'avenant accepté s'il existe. Cas : devis 100 €, avenant accepté à 150 €. Aujourd'hui le formulaire propose 100 € et le serveur le refuse. Affiche l'écart avec son signe.
5. Une seule prochaine action côté propriétaire : retire ou fusionne l'ancienne logique de pane-incident.tsx (« Ce qu'il vous reste à faire »). Donne à prochaineActionIncident l'état des devis demandés et reçus (incident_sollicitations), pour que le propriétaire ne lise pas « Organiser la résolution » pendant que l'artisan prépare son devis. Teste chaque état d'incident avec chaque statut de mission.
6. Bandeau de l'artisan : « Déposer ma facture » ou « Déposer une facture corrigée », responsable « Artisan », tant que la facture manque ou a été refusée.
7. e2e : assertion exacte /Écart avec le devis retenu : 0,00/ (l'actuelle accepte « 10,00 »).
8. Libellé : « Réglée selon votre client — vérifiez la réception », avec le lien « Déclarer un règlement reçu ».

Puis CI verte sans relance sur la nouvelle tête, et sors la PR du brouillon.
```

## PR 369 | Mission 3 — Inscription et abonnement | corriger

```
Relecture de la PR #369 par Claude (double relecture argent et sécurité). La migration tient (droits, une seule fois, concurrence, rejeu, retour arrière). Corrections avant fusion :

Décision du dirigeant sur ta question : oui, le jour de la réouverture compte comme le jour 1 des 7, à l'heure de Paris.

1. /tarifs : « Les souscriptions sont ouvertes » seulement si une souscription est réellement possible, avec la même garde que le paiement : mode commercial, interrupteur d'urgence GERIMMO_PAIEMENTS_DESACTIVES, limite pilote, décision d'identité et vente sans médiateur. Sinon, le texte neutre. Test avec l'interrupteur d'urgence activé.
2. Bouton de réouverture : affiche la date de fin (« jusqu'au … inclus ») et dis que l'espace repasse en lecture seule sans abonnement.
3. Après l'unique réouverture, un propriétaire toujours sans bien ne doit pas rester bloqué sans message : affiche un lien vers la page de contact existante.
4. Ajoute un test en base : migration, retour arrière, puis migration à nouveau (ou inclus-la dans la chaîne RET-01).
5. Ajoute la ligne de ce retour arrière dans le tableau de retours-arriere/LISEZ-MOI.md.
6. Test combiné : vérifie subscription_data.trial_end de la session Stripe, pas seulement premier_prelevement_differe.
7. Simulateur : le champ et le prix restent toujours synchronisés (0, -3, 2,5 : état invalide affiché ou valeur bornée).
8. Calcule la date de l'exemple depuis la règle d'essai au lieu de "2027-01-27" écrit en dur.

Cette PR sera fusionnée avant #372 : garde l'ordre 20261127210000 puis 20261128053102 dans le manifeste.
Puis CI verte sans relance sur la nouvelle tête, et sors la PR du brouillon.
```

## PR 370 | Mission 6 — Démonstration pour un prospect | corriger

```
Relecture de la PR #370 par Claude. Sécurité bonne (aucun code produit, banc isolé). Les captures ne sont pas présentables à un prospect.

Décision du dirigeant : oui pour la ligne 224 dans la démonstration, avec les deux précisions ci-dessous.

1. Refais captures et vidéo sur une base neuve, un passage par format : on voit aujourd'hui 9 incidents « Fuite / robinetterie » identiques et des alertes ERP en double. Écris dans le guide de ne pas réutiliser une base déjà jouée.
2. Lance Chromium en français (par exemple --lang=fr-FR) : les dates doivent s'afficher 30/11/2026, pas 11/30/2026.
3. Dans la base de démonstration, nomme l'artisan sans le préfixe « E2E ».
4. Guide, étape 0:40–1:30 : le propriétaire prend la réparation en charge parce que le joint est usé (vétusté) ; sinon un joint est normalement à la charge du locataire.
5. Guide, étape 4:10–5:00 : la ligne 224 ne vaut qu'en location nue au régime réel ; un cas réel est à vérifier.
6. Corrige « l'application locale et l'émulateur Supabase » et indique que la partie « Rejouer » s'adresse à l'équipe technique.
7. Facultatif : captures en JPEG, une légende par écran dans la vidéo.

Hors PR, à signaler seulement : mes_incidents_locataire compte le devis comme une photo (le locataire voit « 2 photos » pour une).
Puis CI verte sans relance sur la nouvelle tête, et sors la PR du brouillon.
```

## PR 371 | Mission 10 — Fiscalité et baux | corriger

```
Relecture de la PR #371 par Claude (double relecture argent et juridique). Calculs justes, baux signés inchangés, annexes relues sur Légifrance. Corrections mineures avant fusion :

1. recapitulatif-fiscal.tsx : sépare erreur de lecture et troncature des justificatifs. Pour une troncature, réutilise messageEcranLectureTronquee / phraseLimiteAtteinte au lieu de « Rechargez la page ».
2. Si la lecture des justificatifs a échoué, écris « Justificatifs non lus » sur chaque ligne, pas « Aucun justificatif consultable pour ce calcul. ».
3. Affiche le montant de la quote-part de chaque opération à côté de « × q % ».
4. Ajoute un test d'écran pour un associé de SCI ou un indivisaire à moins de 100 % : détail « × q % », sous-total arrondi et liens.
5. COMPARAISON.md : cite le libellé exact « adresse électronique (facultatif) » pour le bailleur et le locataire, et vérifie si « devient facultative » est juste par rapport à la version de 2015.

Réponse à ta question : oui, plus tard, dans une PR dédiée (référence facultative, contrôlée côté serveur, même organisation et même bien, jamais obligatoire pour les totaux).
Puis CI verte sans relance sur la nouvelle tête, et sors la PR du brouillon.
```

## PR 372 | Mission 9 — Locataire : invitation, attente, départ | corriger

```
Relecture de la PR #372 par Claude (double relecture droits). La migration est saine. Corrections avant fusion :

Décisions du dirigeant : oui, l'ancien locataire garde le PDF signé de son état des lieux ; un colocataire parti voit aussi l'état des lieux de sortie signé plus tard (à vérifier) ; le constat de commissaire de justice et le bail signé après départ viendront plus tard.

1. Un colocataire dont la date de départ est passée doit voir la vue « historique » (accueil et logement), pas « Votre bail n'est pas encore actif ». Test.
2. Refuse à un colocataire parti les actions d'occupant : mon_conge_locataire, deposer_ma_piece, deposer_mon_attestation, envoyer_message_locataire. Test serveur.
3. Vue historique : affiche le loyer restant dû et un lien vers « Mes paiements ».
4. « En attente de … depuis le » : date de création de l'invitation (cree_le), ou écris « dernier envoi le … ».
5. Texte d'attente quand un bail brouillon existe : corrige-le, ou supprime cette branche qui ne peut jamais s'afficher.
6. Écris « Écrire à votre bailleur (SCI …) » au lieu de « Écrire à SCI … ».
7. Dans « Mes états des lieux », relie chaque état des lieux signé à son PDF.
8. Quand le dirigeant te dira que #369 est fusionnée : rebase sur main, ordre 20261127210000 puis 20261128053102 dans le manifeste, et réconcilie les 4 tests de manifeste.

Puis CI verte sans relance sur la nouvelle tête, et sors la PR du brouillon.
```

## PR 373 | Mission 12 — Import, export, couverture | corriger

```
Relecture de la PR #373 par Claude. Isolation des données bonne. Deux erreurs importantes sur l'export complet et une sur l'import :

Réponses du dirigeant : (a) oui, signale dans l'aperçu « bien/lot existant » à titre d'information ; le choix manuel des cas ambigus viendra plus tard. (b) Le « tiers délégué » de la recette est un membre « agent » à portefeuille limité (mandats.agent_account_id et mandat_lignes ouvertes). L'import reste partiel ligne par ligne. Les pièces personnelles du locataire ne vont pas dans les dossiers de logement : écris-le dans le LISEZ-MOI de l'archive.

1. Export complet : indexe les lignes une fois par lot_id et bail_id au lieu de refiltrer chaque table pour chaque lot. Vérifie le nombre d'entrées avant creerZip : au-delà de 65 535, omets les dossiers par logement et écris-le dans le LISEZ-MOI (ou passe en ZIP64). Aujourd'hui l'export échoue dès ~6 000 lots, alors qu'il réussit sur main.
2. Ne copie pas deux fois les fichiers : l'index du logement renvoie vers fichiers/…, ou chaque fichier n'est compté qu'une fois dans la limite de 400 Mo.
3. Doublons : même clé que importer_parc (NFC, trim, espaces réduits, minuscules, accents gardés). Test : « Bien A / 1 rue X / Paris / Lot 1 » et « bien a / 1  rue x / PARIS / lot 1 » sont des doublons.
4. Entrée dans un champ de correction déclenche « Contrôler la correction », pas « Contrôler le fichier ».
5. Dossiers de logement : ajoute les documents liés au mandat et les photos d'état des lieux (edl_lignes via edl_id), ou écris qu'ils sont exclus.
6. Index vide : BOM et même en-tête que l'index rempli.
7. Relis les lignes depuis contenu dans le navigateur au lieu de renvoyer lignes dans l'état (limite de 4,5 Mo des actions serveur).
8. Ajoute les scénarios navigateur « mandat retiré », « tiers délégué » et « relais provisoire de supervision ». Cite decision-artisan-motifs.spec.ts:21 et lot61-espace-locataire.spec.ts:157 dans COUVERTURE.md.
9. Captures 390, 768 et 1440 px (1440 sans émulation mobile), mesures apercuMs et importMs dans la PR, et une vraie archive pour un patrimoine en nom propre + une SCI.

Puis CI verte sans relance sur la nouvelle tête, et sors la PR du brouillon.
```

## PR 374 | Mission 11 — Console de direction | corriger

```
Relecture de la PR #374 par Claude. Accès inchangés, aucun nouveau geste d'envoi. Corrections mineures avant fusion :

Décision du dirigeant : ne supprime pas « Derniers espaces créés » ni les quatre tuiles du développement commercial ; replie-les.

1. lireSuccesTraitements : même fenêtre de 30 jours que « Dernier passage » pour l'orchestrateur, la sauvegarde et le cycle mensuel, ou dis à l'écran que les passages portent sur 30 jours.
2. Un passage « service non configuré » n'est pas un succès : affiche « Service non configuré ».
3. CanauxAccueilAgence : quand l'avis d'échéance ou la relance est ouvert par la supervision mais désactivé dans l'agence, donne au responsable un lien vers les réglages (#quittances) avec le bon libellé.
4. ParcoursDemarrage : automatiqueProposeAilleurs = true quand CanauxAccueilAgence affiche déjà le lien de réglage (pas d'invitation en double).
5. Développement commercial : marque « en retard » une échéance la plus proche déjà passée, affiche le nombre d'actions en retard, et garde l'avertissement « une demande peut concerner le support ou des données personnelles ».
6. Ajoute un test Vitest de lireSuccesTraitements (missions, orchestrateur, sauvegarde, cycle ; erreur de lecture et absence de succès) et un test de l'accueil d'agence vu par un agent (pas de lien de réglage, pas d'envoi groupé).
7. Libellé : « Contrôler « {libellé} » dans Santé ».

Puis CI verte sans relance sur la nouvelle tête, et sors la PR du brouillon.
```

## PR 375 | Mission 5 — Visuel et accessibilité | corriger

```
Relecture de la PR #375 par Claude. Aucun fichier partagé avec les autres PR ; contrastes bons. Corrections mineures :

Décision du dirigeant : oui pour l'or #D3B677 du logo comme référence, mais plus tard, dans une PR dédiée qui change l'interface et les PDF ensemble (jamais en texte sur fond clair). Pas dans cette PR.

1. MenuSupervisionProvider : ne réagis à Échap que si la touche vient du panneau ou du bouton Menu. Test e2e à 768 px : Échap dans un champ de recherche de la page laisse le menu ouvert et le focus dans le champ.
2. tests/mouvement-maison.test.ts : lance Chromium avec la même recherche d'exécutable que feuilles-espaces-navigateur.test.ts (GERIMMO_CHROME / PLAYWRIGHT_CHROMIUM).
3. Corrige la description (« y compris dans une fenêtre » n'est vrai que pour les fenêtres rendues dans l'espace), ou porte les couleurs de l'agence dans Modale et Tiroir, avec une vérification en marque blanche.
4. Sous 900 px, contour de focus du menu de supervision en --prestige-champagne-texte (1,93:1 aujourd'hui sur fond blanc).

Puis CI verte sans relance sur la nouvelle tête. Cette PR sera fusionnée en dernier ; après la fusion, il faudra régénérer les références visuelles de e2e/visuel.spec.ts-snapshots.
```

## Seconde relecture (29/11) — message pour Codex

```
Seconde relecture de Claude (29/11). Prêtes à fusionner : #376, #371, #368, #373, #374, #370, #369, puis #375 en dernier. Deux suites :

PR #367 (CAF) — quatre corrections avant fusion :
1. capturer_composantes_fiscales (v2, migration 20261129102500) : dans l'ordre normal, la CAF reste « non ventilée » dans l'aide 2044. Cas : locataire 390 € le 01/10, 390 € le 01/11, CAF 210 € pour octobre le 05/11. Aujourd'hui : la CAF a non_ventile = 210 et novembre n'est ventilé qu'à 180. Attendu : non_ventile 0, octobre capté 600, novembre 390. Quand le mois d'une CAF est déjà capté, ventile le reste sur les trous les plus anciens, plafonné par terme au montant_couvert de etat_loyers_bail_brut. Test en base sur trois mois.
2. ajouterEncaissement : si le montant CAF dépasse le dû du mois choisi moins la CAF déjà rattachée à ce mois, refuse ou demande confirmation, et propose une saisie par mois. Test.
3. Ajoute la note CAF / virement à côté du bouton « Encaisser » de fenetre-lot.tsx (vers la ligne 1339).
4. Quand le dossier est déjà en cours, affiche « Repère indicatif » sans « Ce délai est dépassé » ; majuscule à « Répartition… ».
Puis, une fois #369 et #372 fusionnées, rebase sur main (ordre des migrations : 20261127210000, 20261128053102, 20261129102500), CI verte sans relance.

PR #372 (locataire) : dès que le dirigeant te dit que #369 est fusionnée, rebase sur main, ordre 20261127210000 puis 20261128053102, CI verte sans relance, et sors la PR du brouillon.
```

---

## Troisième relecture (29/11, soir) — PR #372, tête `aaaebb50`

Verdict : **fusionnable, avec trois suites**. Pas de faille ; migration `20261128053102` saine et rejouable (migration,
retour, retour, migration : fonctions identiques) ; les huit corrections demandées sont faites et testées ; contrôle
automatique vert au premier passage sur cette tête (run 46289840422, tentative 1). Vérifié par rôle : le locataire
principal et le colocataire parti voient le PDF de l'état des lieux signé ; ni le garant, ni un locataire d'un autre bail,
ni un autre espace, ni un visiteur.

Message à envoyer à Codex (une petite PR à part, avant la publication) :

```
Relecture de la PR #372 par Claude (tête aaaebb50) : fusionnable, pas de faille, les 8 corrections sont faites. Trois suites à traiter dans une petite PR à part (pas dans #367), avant la publication :

1. (Important, régression) mon_depart_individuel_locataire regarde toute l'organisation. Un colocataire parti du bail A, qui a un nouveau bail en préparation chez le même propriétaire, se voit refuser deposer_ma_piece et envoyer_message_locataire (« vous avez quitté ce logement ») et voit l'accueil « Vous avez quitté ce logement » au lieu de l'écran d'attente. Sur main, ces deux actions passent. Attendu : le départ s'apprécie bail par bail ; un autre bail (en préparation, actif ou en préavis) où la personne est locataire ou colocataire non partie la laisse agir. Test serveur : parti du bail A + bail B en préparation → dépôt et message acceptés, congé du bail A toujours refusé.

2. (Important, à faire valider par le juriste) « Loyer restant dû » de la vue historique additionne tous les impayés du bail, sans s'arrêter à la date de départ ni à la fin de la solidarité. Exemple joué : départ il y a 70 jours, solidarité finie il y a 40 jours, terme échu il y a 20 jours → 640 € affichés à l'ancien colocataire. Attendu : ne compter que les termes échus au plus tard à date_solidarite_fin (ou à date_depart sans solidarité), et écrire « Loyers restant dus pour la période où vous étiez engagé ». Test avec ces trois dates : rien à afficher.

3. (Mineur) layout.tsx (lignes 128 et 138) : un colocataire parti garde la pastille « Mes documents » quand une pièce lui est demandée, et le bouton « Urgence », alors que l'onglet « À transmettre » est masqué et le dépôt refusé. Attendu : ni pastille ni bouton d'urgence pour un colocataire parti.

Ensuite, rebase de #367 sur main (ordre du manifeste : 20261127210000, 20261128053102, 20261129102500). La PR #377 de Claude ajoutera 20261129120000 et 20261129130000 après. CI verte au premier passage.
```

## Quatrième relecture (29/11, nuit) — PR #378 (tête `e1454dd6`) et PR #367 (tête `a77cc421`)

Verdict : **aucune des deux n'est fusionnable en l'état**. La sécurité tient dans les deux ; les blocages sont des montants
(PR #378 : loyers déjà retenus sur le dépôt réclamés une seconde fois, époux et partenaires de PACS sous-comptés ; PR #367 :
aide supérieure au dû d'un terme qui disparaît, tests qui ne fixent pas les règles). Deux relecteurs indépendants, chacun sur
sa base de test ; constats reproduits en transactions annulées. Le point 2 de la PR #378 vient d'une consigne fausse de la
troisième relecture (« ou à date_depart sans solidarité »).

Essai de fusion à blanc des PR #367, #377 et #378 : pas de conflit de fond ; 583 migrations rejouées dans l'ordre sur une base
neuve ; tous les retours du lot passent. Seul `tests/retours-lot-publication-registre.test.ts` est à ajuster par le dernier à
fusionner (borne du lot, liste, deux compteurs).

Message pour Codex :

```
Relecture de Claude (relecteurs indépendants, bases de test à part) des PR #378 (tête e1454dd6) et #367 (tête a77cc421). Aucune des deux n'est fusionnable en l'état. La sécurité tient dans les deux ; les blocages sont des montants.

PR #378 — suites locataire

1. (Bloquant, régression) mon_reste_du_historique_locataire lit etat_loyers_bail_brut et perd la règle « au décompte » de mon_echeancier_locataire. Bail terminé, 3 termes impayés, restitution du dépôt au statut « finalise » : avant la PR le total était 0, il vaut maintenant 1 920 €, affiché à côté de la carte du dépôt qui les a déjà retenus. Touche tout ancien locataire, pas seulement les colocataires. Attendu : ne rien compter pour un bail dont la restitution est finalisée (même règle que l'échéancier). Test en base, et assertion dans l'étape « accueil-apres-depart ».

2. (Bloquant — la consigne précédente de Claude était fausse sur ce point) coalesce(date_solidarite_fin, date_depart) : l'application n'enregistre « départ sans fin de solidarité » que pour un bail « mariés ou pacsés », où cela veut dire « pas de fin » (enregistrer_depart_colocataire ; wiki Bail, « Solidarité et case mariés ou pacsés » ; reception-loyer.ts:124). Résultat : 640 € au lieu de 1 920 €. Attendu : fin de solidarité absente = aucune borne. Corriger le test qui fige 640 pour ce cas.

3. (Important) La borne n'existe que sur l'accueil « historique ». Parti du bail A avec un bail B actif : la tuile « Loyer restant à régler » (page.tsx:109 et :560) affiche 2 420 € (tout A, dont les 640 € échus après la fin de solidarité, plus B) et « Mes paiements » (loyers/page.tsx:170) liste ces termes « Reste à régler ». Attendu : même borne sur la tuile ; dans « Mes paiements », marquer les termes échus après la fin de l'engagement.

4. (Important) Avec un bail B en préparation, mon_dernier_bail_locataire rend B : les états des lieux et le décompte du bail A disparaissent de l'espace (1 → 0, reproduit). Attendu : l'historique du bail A reste accessible pendant la préparation de B.

5. (À borner) N'importe quel brouillon rouvre les droits, quel que soit son âge : un brouillon daté de deux ans avant le départ suffit (reproduit). Attendu : seulement une préparation postérieure au départ.

6. (Mineur) layout.tsx:98 : une erreur de lecture masque « Urgence » pour tous les locataires ; en cas d'erreur, garder le bouton. Le retour arrière (ligne 5) teste l'autre fonction.

7. Tests : trois mutations passent (garant au lieu de colocataire sur le brouillon ; bail « termine » qui rouvre ; filtre de statut retiré) ; ux-locataire-priorites.test.ts:85-86 obtient 640 des deux sources, il ne dit pas laquelle la page lit.

8. Texte : « Loyers » inclut les charges ; « où vous étiez engagé » affirme trop. Écrire « Loyers et charges restant dus (montant indicatif) ».

PR #367 — CAF

1. (Bloquant, argent) Une aide supérieure au dû d'un terme disparaît (20261129102500_mois_versement_caf.sql:71 et :83). Cas : octobre 600 € impayé, CAF 210 € pour novembre, puis fin de bail le 05/11 qui ramène novembre à 100 €. Reçu 210, couvert 100 : l'échéancier (écran locataire, dette_echue_bail, relances) dit 600 € de dette, le décompte de sortie (montants_reels_bail) dit 490 €, et l'écran du bail affiche « Reste dû 490 » au-dessus de lignes qui totalisent 600. Sans la migration : 490 partout. Attendu : l'excédent (versé − aide retenue) rejoint le reliquat libre, ou une ligne « trop-perçu CAF à régulariser ». Test avec un dernier mois proratisé.

2. (Bloquant, tests) Quatre mutations passent caf-mois-base et les tests d'action : priorité au mois CAF retirée (:193) ; plafond de couverture retiré (:212, celui que la seconde relecture exigeait) ; aide non plafonnée au dû (:71) ; garde de fin de bail retirée (:26). À couvrir aussi : suppression après capture, terme réduit après la CAF, locataire qui a tout payé puis CAF, mélange ancien et nouveau, passage d'année.

3. (Important) fenetre-lot.tsx:722 : « Ce bouton enregistre un virement » est faux, FormulairePartiel n'envoie pas de mode (NULL enregistré). Corriger le texte ou envoyer le mode.

4. (Important) Versements CAF déjà enregistrés : ils gardent un mois vide, sans moyen de le rattacher (ni droit de modification, ni fonction) ; supprimer puis ressaisir écrit une contre-passation datée du jour, qui déplace des paiements d'une année fiscale à l'autre. Attendu : une fonction dédiée « rattacher ce versement à un mois ».

5. (Important) actions-attendues.ts:299 additionne encore tous les encaissements : avec 1 200 € échus et une CAF de 210 € rattachée à un terme non échu, l'accueil dirait 990 € et le bail 1 200 €.

6. (À revoir) L'encadré de signalement s'ouvre chaque mois où la CAF est attendue (loyer 900, locataire 440, CAF 460 en attente : constitution au 01/02, échéance au 01/04/2027 pour un locataire à jour).

7. (À revoir) Une quittance déjà envoyée change sans trace (octobre « reçu 600 » devient 390 + 210) : le montant ne change pas, email_envoye_at n'est pas remis à zéro.

8. Textes : quittance.ts:217 « pour le compte de » se lit comme des fonds détenus pour le locataire, écrire « au titre du loyer dû par… » ; « à vérifier » ne dit pas par qui ; signalement-aide-logement.tsx:70-71 affirme une date limite sans règle ni source ; « CAF » est écrit en dur alors que la MSA existe ; fil-activite.tsx:123 dit « X a réglé » pour de l'argent de la CAF ; wiki RM-3.3.2 non mis à jour.

9. À la publication : entre la migration et le code, toute saisie CAF est refusée (« Choisissez le mois couvert… ») ; c'est un refus propre, à annoncer dans la procédure.

Ce qui tient (vérifié) : cas de référence correct (octobre 390 + 210, novembre 390 ; fiscal 600 et 390, non ventilé 0) ; 3 500 opérations aléatoires sans double compte ; aucun accès indu ; migrations et retours rejouables.

Intégration : les trois PR (#367, #377, #378) se fusionnent à blanc sans conflit de fond ; 583 migrations dans l'ordre 20261127210000, 20261128053102, 20261129102500, 20261129120000, 20261129130000, 20261129140000, 20261129210823. Le dernier à fusionner met à jour tests/retours-lot-publication-registre.test.ts (borne du lot, liste, deux compteurs : 55 devient 59). Deux fragilités du contrôle automatique sont corrigées dans la PR #377 : port occupé entre deux étapes navigateur (e2e/local/liberer-port.mjs) et test conservation-prospection-base B2, qui tombe chaque soir d'hiver de 22 h à 23 h UTC.

CI verte au premier passage sur chaque nouvelle tête.
```


## Note du 30/11 — réponses du juriste, pour les PR #378 et #367

Le 30/11, le dirigeant a collé les réponses reçues à nos questions de droit (`REPONSES-JURISTE-ET-COMPTABLE-2026-11-30.md`).
Elles ne sont pas signées ; les textes qu'elles citent ont été relus le même jour (page du wiki « Réponses du juriste et
de l'expert-comptable du 30 novembre 2026 », « Textes relus »). Cette note s'ajoute à la quatrième relecture. Une remarque
de la quatrième relecture est retirée : « pour le compte de » sur la quittance est une formule acceptée par la réponse.

```text
Note du 30/11 — réponses du juriste, à intégrer aux PR #378 et #367

Avant tout : repars de main (la PR #377 y est fusionnée, commit 213031b5). Dans e2e/local/ordre-migrations.txt, place 20261129102500 avant 20261129120000. Le dernier à fusionner met à jour tests/retours-lot-publication-registre.test.ts (borne du lot, liste, compteurs).

Le dirigeant a reçu des réponses à nos questions de droit (fichier REPONSES-JURISTE-ET-COMPTABLE-2026-11-30.md à la racine de la branche claude/inspiring-faraday-nz2i4q, § 2). Elles ne sont pas signées : règle habituelle, le texte officiel l'emporte. J'ai relu les textes cités le 30/11 (résultat dans wiki/sources/« Réponses du juriste et de l'expert-comptable du 30 novembre 2026 », section « Textes relus ») : pour chaque point, je dis s'il est confirmé par un texte relu ou s'il vient de la seule réponse. Cela s'ajoute à la quatrième relecture, sans la remplacer.

PR #378 — Suites locataire (historique des loyers d'un colocataire parti)

1. Dette personnelle du sortant : le dernier mois se compte au prorata quand son préavis finit en cours de mois (réponse du juriste, non relue sur un texte). Ne compte pas un mois entier au seul motif que son échéance tombe avant la fin de l'engagement.
2. Loyer à cheval sur la fin de la solidarité : aucune règle établie (la réponse le dit expressément ; non confirmé par un texte). Ne tranche pas d'après la seule date d'échéance. Garde le début et la fin de chaque période, et marque la période à cheval « à vérifier » dans l'historique, avec son montant à part, au lieu de l'ajouter ou de l'écarter en silence.
3. Fin de la solidarité (loi de 1989, art. 8-1, VI, relu : remplaçant inscrit au bail, sinon six mois au plus après la date d'effet du congé) : dis dans le code et à l'écran si la date est le dernier jour couvert ou le premier jour non couvert, et ajoute un test à chacune des deux bornes.
4. Sans clause de solidarité au bail : l'obligation du sortant cesse à la date d'effet de son congé, avec prorata. Les six mois de l'article 8-1 ne s'ajoutent pas (réponse du juriste, non relue sur un texte).
5. La fin de la solidarité n'efface pas les dettes nées avant elle : elles restent affichées et réclamables (réponse du juriste, non relue sur un texte).
6. Époux et partenaires de PACS (case cochée) : aucune fin au seul départ, comme l'a corrigé la quatrième relecture (loi de 1989, art. 8-1, I ; code civil, art. 220 et 515-4, relus). Mais n'affiche jamais cet engagement comme permanent : écris « fin d'engagement à déterminer sur justificatifs ». L'enregistrement de l'événement qui y met fin (divorce opposable, dissolution du PACS, attribution du bail, violences de l'article 8-2) n'est pas demandé dans cette PR : c'est une décision du dirigeant.

PR #367 — CAF

1. Quittance (réponse du juriste, non relue sur un texte) : la formule « reçu … au titre du loyer dû par …, dont … versés par la CAF » convient. La réponse propose aussi « versés directement par la CAF pour le compte du locataire » : je retire donc ma remarque de la quatrième relecture sur « pour le compte de » ; garde l'une des deux formules, la même partout. Distingue le loyer et les charges. La phrase « période intégralement acquittée » ne s'imprime que si la période est soldée ; une aide annoncée n'est pas un encaissement ; un paiement partiel donne un reçu, pas une quittance.
2. Signalement de l'impayé à la caisse (points 6 et 8 de la quatrième relecture) : le délai est de deux mois après la constitution de l'impayé, et c'est la constitution qui change au 1er janvier 2027. Textes relus le 30/11 :
   - Jusqu'au 31 décembre 2026 (code de la construction et de l'habitation, art. R. 824-1 et R. 824-4) : aide versée au bailleur, impayé constitué quand la dette atteint « deux fois le montant mensuel net du loyer et des charges », le net étant le loyer moins l'aide. La fiche service-public F31272 écrit « hors charges » : suis le code, pas la fiche.
   - À partir du 1er janvier 2027 (décret n° 2026-84 du 12 février 2026 ; nouveaux articles R. 824-2 et R. 824-3) : impayé constitué « trois mois après un premier défaut de paiement constaté par le bailleur, quel que soit son montant », ou « lorsque le montant de l'impayé dépasse 450 euros ». Le texte ne distingue plus selon qui reçoit l'aide. Signalement dans les deux mois, sauf dette réglée en totalité entre-temps.
   - Passage d'une année à l'autre (art. 5 du décret) : il s'applique aux impayés signalés à compter du 1er janvier 2027. Pas de remise à zéro : garde la date du premier défaut constaté, celle du franchissement du seuil et celle du signalement.
   - Cite l'article à l'écran, avec le bon numéro selon la date. Relis toi-même les deux versions sur Légifrance avant de coder : je les ai lues par fragments.
3. L'encadré de signalement ne doit s'ouvrir que lorsque l'impayé est constitué selon ces critères, pas chaque mois où la CAF est attendue.

Comme d'habitude : pas de fusion ni d'intervention en production ; un compte rendu par PR, avec la tête et le résultat du contrôle automatique.
```

## Cinquième relecture (30/11) — PR #378 (tête `e639d15b`) et PR #367 (tête `5bf2b9bc`)

Compte rendu de Codex transmis par le dirigeant le 30/11. Deux relectures indépendantes, sur des bases de test à part ;
fusion à blanc des deux PR avec `main` (`213031b5`). Verdict : **#378 non fusionnable** (deux défauts d'argent affiché au
locataire) ; **#367 fusionnable sur le fond**, une fois repartie de `main`, avec deux points à corriger dans le même envoi.

```text
Cinquième relecture (30/11) — PR #378 (tête e639d15b) et PR #367 (tête 5bf2b9bc)

Deux relectures indépendantes, sur des bases de test à part, avec leurs propres données et des mutations du code. Les constats que je cite ont été revus dans le code.

D'abord, pour les deux PR : repars de main (213031b5, la PR #377 y est fusionnée). GitHub refuse la fusion tant que le conflit n'est pas levé.
- e2e/local/ordre-migrations.txt, tests/relais-migrations-manifeste.test.ts : ordre des dates, soit 20261128053102, 20261129102500, 20261129120000, 20261129130000, 20261129140000, 20261129210823.
- supabase/retours-arriere/LISEZ-MOI.md, « Ordre complet » : 20261129210823, puis 20261129130000, puis 20261129102500, puis 20261128053102.
- tests/retours-lot-publication-registre.test.ts : le dernier à fusionner porte la borne à 20261129210823, la liste à sept noms après le rang 52, et les deux compteurs à 59.
- Les deux PR se touchent : src/app/locataire/[orgId]/loyers/page.tsx, vers la ligne 351. Garder les deux ajouts : `.map((l, rang) => {` puis `const parts = partsDuTerme(l.quittance_id);`.
Fusion à blanc faite de mon côté avec ces résolutions : 583 migrations rejouées dans l'ordre sur une base neuve, typage vert, 168 tests verts (manifeste, registre des retours à 59, caf-mois-base, invitations-cycle, ux-locataire-priorites, finance-dates-rejeu, schéma, fonctions fermées à l'anonyme).

PR #378 — Suites locataire : non fusionnable

Ce qui est corrigé et vérifié : 0 € après un décompte finalisé (bail terminé et colocataire resté) ; 1 920 € pour des époux ou partenaires de PACS sans date de fin ; documents du bail A visibles pendant la préparation du bail B ; brouillons anciens, redatés, d'un voisin ou d'un autre espace refusés ; lectures par rôle sans fuite ; quatre fonctions fermées à l'anonyme ; migration et retour rejouables, aller-retour-aller identique.

1. (Bloquant, argent affiché) Un troisième total n'est pas borné : src/components/fenetre-lot.tsx:1538. `dus` retient toute ligne non couverte, y compris « hors_engagement », « au_decompte » et « attendu ». Parti du bail A et occupant du bail B : « Mon logement », onglet « Mes loyers » donne 2 420 € quand l'accueil et « Mes paiements » donnent 1 780 €. Filtrer sur « impaye » et « partiel » comme les deux autres écrans, avec un test qui fixe le même total sur les trois.

2. (Bloquant, argent) Le critère est la seule date d'échéance (20261129210823_depart_locataire_par_bail.sql:48, `e.date_echeance > bp.date_solidarite_fin`). Bail payable à terme échu, jour 5, départ avec remplaçant à effet au 31/10 : octobre, occupé en entier avant la fin, échoit le 05/11 et sort du total (2 560 € au lieu de 3 200 €), avec la mention « Après la fin de votre engagement ». Juger sur la période du terme : période entièrement avant la fin, due ; entièrement après, hors engagement ; à cheval, montant à part marqué « à vérifier » (aucune règle établie : réponse du juriste du 30/11). Teste la veille, le jour même et le lendemain de la fin, en terme à échoir et en terme échu.

3. (Important) « Mes paiements » d'un colocataire parti se contredit : src/app/locataire/[orgId]/loyers/page.tsx:215 et :301-306. La carte dit « Rien à régler pour l'instant — votre échéancier apparaîtra ici dès l'activation de votre bail », puis plus bas « Il reste 1 280,00 € à régler » avec « Demander un plan de paiement », que la base refuse (« vous avez quitté ce logement »). Afficher le dû quand il existe sans bail actif ; ne pas proposer le plan à un locataire parti.

4. (Important) « Brouillon postérieur au départ » trop strict (migration :27) : restent bloqués le bail préparé quelques jours avant le départ, celui qui commence le jour même du départ, et celui sans date de début. Accepter un début égal ou postérieur au départ, ou vide, et revoir la condition sur la date de création.

5. (Texte) src/lib/baux.ts:57, « Après la fin de votre engagement » : c'est une conclusion de droit tirée d'une date. Écrire « Échéance postérieure à la fin de solidarité enregistrée — à vérifier ». Pour des époux ou partenaires de PACS : « fin d'engagement à déterminer sur justificatifs », jamais un engagement présenté comme permanent.

6. (À revoir, migration) Après cette migration, 20261112195752_relances_apres_decompte.sql ne se rejoue plus sur une base migrée (« Définition inattendue : mon_echeancier_locataire ») : c'est ce que ton second commit contourne dans tests/finance-dates-rejeu.test.ts. Le test n'est pas affaibli, mais écris cette perte de rejeu dans LISEZ-MOI.md, avec l'ordre à suivre. Le retour ne s'arrête pas sur une forme inattendue (retour :23, le texte cible est un préfixe du texte à retirer) : il passe et laisse « hors_engagement » en place. LISEZ-MOI.md ne dit pas que le retour réécrit aussi mon_echeancier_locataire et mon_dernier_bail_locataire.

7. (À revoir, tests) 9 mutations en base sur 23 passent : lendemain de la fin encore compté ; condition « parti » retirée du marquage ; date de création du brouillon retirée ; début du brouillon `>=` ; création `>` ; colocataire déjà parti du brouillon ; premier départ au lieu du dernier ; adhésion inactive ; départ du jour. Rien ne fixe les totaux de la tuile et de « Mes paiements » avec un bail A et un bail B.

8. (Antérieur à la PR, à signaler) Dès que le bail B devient actif, l'état des lieux et le décompte du bail A disparaissent de l'espace du locataire, alors que ses termes s'affichent « Repris au décompte ».

Note du 30/11 : le prorata du dernier mois et le cas « sans clause de solidarité » ne sont pas traités ; ils rejoignent le point 2.

PR #367 — CAF : fusionnable sur le fond, une fois repartie de main

Ce qui est corrigé et vérifié : le reliquat de 110 € est conservé, et toutes les lectures disent 490 € (échéancier, dette échue, décompte de sortie, écran du locataire, accueil du bailleur, reçu et quittance, capture fiscale) ; second cas à d'autres chiffres, 1 403,34 € partout ; les quatre mutations d'alors sont détectées ; rattachement refusé à l'anonyme, au locataire, au garant, au mandant, à l'artisan, à un autre espace, à l'agent hors portefeuille et à l'espace en lecture seule ; date, montant, écritures et totaux par année inchangés après rattachement ; migration et retour rejouables ; aucun test affaibli.

À corriger dans le même envoi que la reprise de main :

1. (Important, document) Reçu faux quand l'aide est rattachée à un mois devenu non dû : src/lib/quittance-conforme.ts:136-138. Termes d'octobre à décembre à 600 €, aide de 210 € rattachée à décembre, fin de bail au 30/11 : la base couvre octobre de 210 €, mais le document ne trouve aucun versement et écrit « déclare avoir reçu de [locataire] la somme de 210,00 € », « par virement, chèque, espèces… ». Le filtre des termes postérieurs à la fin du bail est à quittance.ts:367, pas ici. Même filtre avec la date de fin du bail, plus un test.

2. (Important, tests) Les droits du rattachement ne sont fixés par aucun test : retirer le contrôle du rôle (migration :59-62) ne fait rien échouer. Ajouter : locataire, autre espace, agent hors portefeuille et espace en lecture seule refusés ; un mois refusé sur un règlement qui n'est pas une aide (:13) ; le plafond de la capture fiscale au montant du versement (:277-278) ; sur l'accueil, l'aide plafonnée au dû et les termes après la fin du bail écartés (actions-attendues.ts:301-304).

À revoir ensuite, sans bloquer la fusion :

3. Document déjà envoyé dont la répartition change (migration :86-111 ; formulaire-loyers.tsx:718-720) : le gérant ne voit qu'une phrase générale. Une alerte par document dont les versements changent, avec l'ancienne répartition.

4. Rattachement définitif (migration :70-73) : un mois mal choisi ne se corrige que par suppression et ressaisie, donc par une contre-passation datée du jour. Écrire « choix définitif » avant de confirmer ; une aide supérieure au terme (rappel de deux mois) ne peut pas être rattachée (:41).

5. Repère de signalement (signalement-aide-logement.tsx:76-81) : citer R. 824-1 et R. 824-4 jusqu'au 31/12/2026, R. 824-2 et R. 824-3 à partir du 01/01/2027 ; écrire « plus de 450 € » sans « nette », et « trois mois après un premier défaut de paiement constaté » ; en 2027 le texte ne distingue plus selon qui reçoit l'aide ; l'encadré reste proposé chaque mois, replié.

6. Excédent d'aide accepté sans message (loyers.ts:488 ; migration :41) : 600 € d'aide sur un mois où 100 € restaient dus deviennent 500 € « versés d'avance », sans avertissement.

7. Règle antérieure à la PR : reçu du dernier mois déjà envoyé avant la fin de bail, le terme n'est pas réduit ; l'échéancier dit 990 €, le décompte de sortie 490 €.

8. Textes : « au titre du loyer dû par X, au titre du loyer et des charges » (quittance.ts:219, doublon) ; « CAF » seul dans trois messages de la base (migration :13, :21, :42) et quittancement-mois.tsx:130 ; LISEZ-MOI.md:272 dit 53 retours pour 52 ; pages du wiki modifiées sans `updated:` ni entrée dans log.md.

Comme d'habitude : pas de fusion ni d'intervention en production ; un compte rendu par PR, avec la tête et le résultat du contrôle automatique.
```

## Sixième relecture (30/11, après-midi) — PR #367, tête `b2dd6893`

Codex a repris la PR #367 sur `main` (`e1469460`) et ajouté un commit. Relecture limitée à ce qui a changé depuis la tête
`5bf2b9bc`. Verdict : **fusionnable**.

- Reprise de `main` : les commits déjà relus sont identiques, à la résolution des listes près (manifeste : `20261129102500`
  avant `20261129120000` ; chaîne des retours ; test du manifeste). GitHub ne signale plus de conflit. Contrôle
  automatique vert sur `b2dd6893` (12 h 01 – 12 h 40 UTC).
- Les deux points demandés sont corrigés : le reçu financé par une aide rattachée à un mois devenu non dû (le filtre des
  termes postérieurs à la fin du bail est passé dans `versementsDuTerme`, pour ses trois appelants) ; les droits du
  rattachement sont fixés par des tests (locataire, autre espace, agent hors portefeuille, espace en lecture seule).
- Vérifié sur une base neuve construite depuis la PR : 582 migrations dans l'ordre ; typage vert ; 315 tests verts sur
  12 fichiers (CAF, quittance, actions attendues, manifeste, registre des retours à 58, schéma, fonctions fermées à
  l'anonyme) ; cinq altérations volontaires, toutes détectées (rôle, portefeuille, lecture seule, mois sur un virement,
  termes après la fin du bail).
- Textes repris : « Le choix est définitif » avant de rattacher ; articles R. 824-1 et R. 824-4 jusqu'au 31/12/2026,
  R. 824-2 et R. 824-3 ensuite ; « plus de 450 € » ; « CAF ou MSA » ; doublon de la quittance retiré.
- Restent ouverts, sans bloquer la fusion (cinquième relecture, points 3, 4, 6 et 7) : alerte par document déjà envoyé dont
  la répartition change ; aide supérieure au terme impossible à rattacher ; excédent d'aide accepté sans message ; reçu du
  dernier mois déjà envoyé avant une fin de bail.
- La PR #378 n'a pas bougé (tête `e639d15b`) : toujours non fusionnable.

## Sixième relecture (30/11, fin d'après-midi) — PR #378, tête `924e27cc`

Codex a repris la PR #378 sur `main` (`e1469460`) ; elle est **empilée sur la PR #367** (ses huit commits, puis sept).
Relecture indépendante sur des bases à part (`gerimmo_ci_six_locataire`), puis vérification des deux défauts bloquants
dans le code et dans les écrans rendus. Verdict : **non fusionnable en l'état** — deux défauts d'écran dans le sujet même
de la PR ; la base, les droits des cinq fonctions touchées, la migration et son retour tiennent.

**Les huit constats de la cinquième relecture**

| # | Constat | État |
|---|---|---|
| 1 | Troisième total non borné dans la fenêtre | Corrigé (`fenetre-lot.tsx:254-262`, `:1545`, `:1566` ; 1 780 € en base et à l'écran) |
| 2 | Critère de la seule date d'échéance | Corrigé : période couverte, terme à échoir comme terme échu ; bornes vérifiées (veille, jour même, lendemain) |
| 3 | « Mes paiements » contradictoire | Partiellement : cas simple corrigé ; restent les défauts 1, 2 et 4 ci-dessous |
| 4 | Bail en préparation trop strict | Partiellement : 30 jours, un seul endroit en base ; trop court face à un préavis de trois mois |
| 5 | Texte « Après la fin de votre engagement » | Corrigé (« Échéance postérieure à la fin de solidarité enregistrée — à vérifier ») |
| 6 | Rejeu de la migration, retour arrière | Partiellement : rejouable, aller-retour-aller identique, arrêt propre sur trois formes inattendues ; une fonction réécrite sans contrôle |
| 7 | Mutations non détectées | Partiellement : 20 détectées sur 37 valides |
| 8 | Documents du bail A quand B devient actif | Non corrigé (Codex le dit) ; mieux qu'avant la PR |

**À corriger avant fusion**

1. **Attestation de bon paiement délivrée malgré un terme impayé « à vérifier ».** `attestation-loyer/[orgId]/page.tsx:92-93`
   et `locataire/[orgId]/loyers/page.tsx:296-301`, `:445-449` ne bloquent que « impaye » et « partiel ». Colocation A à
   640 €, départ et fin de solidarité le 15/09, septembre impayé ; bail B actif depuis le 01/10, soldé. Septembre devient
   « solidarite_a_verifier », le solde vaut 0 € : « Tous vos loyers sont à jour », puis « 640,00 € à vérifier », et
   l'attestation sort (« est à jour du paiement de ses loyers et charges », « 2 mois, d'août à novembre »). Sur `main`,
   ce terme est « impayé » et l'attestation est refusée.
2. **Plan de paiement du bail quitté non borné.** `loyers/page.tsx:506-512` passe `plan={planApurement}` sans condition.
   Engagement fini le 30/09, quatre termes de 640 € impayés d'août à novembre, plan du 25/11 sur 2 560 € : l'écran dit
   « Loyer restant à régler 1 280,00 € » puis « Mon plan de paiement — Reste à régler 2 560,00 € ». Antérieur à la PR,
   mais de même nature que le troisième total de la cinquième relecture.

**À traiter dans le même passage**

3. Fenêtre du logement, locataire ordinaire : un terme de 640 € exigible dans cinq jours, avec un acompte de 300 €, est
   affiché « Impayé 340,00 € » et « Impayé à traiter » (`fenetre-lot.tsx:257-259`, `:422`, `:530` ; le statut
   « partiel » est donné avant l'échéance). Sur `main` : « Aucun impayé échu ».
4. Demande de plan incohérente à deux baux : l'écran dit « Il reste 1 780,00 € », la demande part avec 500 € (bail B
   seul) ; bail B soldé, l'écran propose un plan pour 1 280 € et le serveur répond « Aucune échéance en retard » ; bail A
   créé après B, la demande part sur le bail quitté pour 1 920 € non bornés.
5. Tests : aucune altération de droit n'est détectée quand `auth.uid()` est retiré du calcul de l'engagement, ni quand
   le filtre d'espace est oublié sur le dernier départ ; de même le début de période (`>` contre `>=`), 30 → 31 jours,
   les partiels dans le total, la priorité du bail en vigueur sur le brouillon. Aucun test vitest ne garde « Mes
   paiements » de l'ancien occupant ni la fenêtre : seul le parcours navigateur le fait.
6. Retour arrière : `mon_depart_individuel_locataire` est réécrite sans contrôle de forme (retour l. 44), alors que
   `LISEZ-MOI.md:1159` dit le contraire ; l'empreinte après retour diffère (indentation).

**Non bloquant, à noter**

- 30 jours : un bail B créé 45 jours avant le départ n'est pas reconnu (« Vous avez quitté ce logement », dépôt de
  l'attestation d'assurance refusé). Recommandation : trois mois, le plus long préavis.
- Bail A puis bail B actif : l'état des lieux de sortie de A disparaît de « Mon logement » ; la carte « Votre dépôt de
  garantie » de A (suivi, décompte, retenues, solde à restituer) disparaît de l'accueil et de « Mes paiements ». Le PDF de
  l'état des lieux et les quittances restent dans « Mes documents ».
- Ancien colocataire : seul le total est borné ; il lit encore les termes, quittances et relances nés après la fin de son
  engagement, et `fiche_lot` en appel direct rend un impayé non borné et les coordonnées du titulaire restant. Antérieur
  à la PR.
- Écrans : « 640,00 € à vérifier… » suivi de « Rien à régler pour l'instant. » (`page.tsx:366`, `:380`) ; lecture du
  départ en échec, présentation « ancien occupant » sans bandeau de panne (`loyers/page.tsx:134`) ; fenêtre « Aucun
  contrat » si le bail quitté a été créé après le bail occupé ; la phrase sur les époux et le PACS s'affiche à tout
  colocataire parti.
- Sans clause de solidarité : `enregistrer_depart_colocataire` applique six mois à tous ; la réponse du 30/11 (non
  signée, § 4 b) dit que l'obligation cesse à la date d'effet du congé.

**Tests modifiés** : aucune assertion retirée ni affaiblie, aucun test sauté (comparé ligne retirée par ligne retirée sur
`app/tests` et `app/e2e`). Les onze échecs de la tête intermédiaire sont reproduits avec l'ancienne doublure de
`phase3-lot61-espace-locataire.test.ts` : l'explication de Codex est exacte.

**Intégration (essai à blanc)**

- Le dépôt n'autorise que la fusion « squash ». Après la fusion de la #367, la #378 est en conflit sur trois fichiers
  (`loyers/page.tsx`, `retours-arriere/LISEZ-MOI.md`, `retours-lot-publication-registre.test.ts`) : Codex devra reprendre
  `main` en gardant sa version.
- `main` + #367 + #378 = l'arbre de `924e27cc` : 583 migrations jouées, typage vert, registre des retours à 59.
- Avec la branche du décompte des jours du meublé par-dessus : 584 migrations ; conflits limités au manifeste, à son test
  et à `log.md` ; registre des retours à porter à 60. Suite complète aux réglages du contrôle automatique : 17 247 tests
  réussis ; restent en échec les quatre fichiers propres au banc local.

**Message pour Codex**

```
PR #378, tête 924e27cc — sixième relecture : non fusionnable en l'état. La base, les droits, la migration et son retour tiennent ; les constats 1, 2 et 5 sont corrigés ; aucun test n'a été affaibli et l'explication des onze échecs est exacte.

À corriger avant fusion
1. Attestation de bon paiement délivrée malgré un terme impayé « à vérifier ». attestation-loyer/[orgId]/page.tsx:92-93 et locataire/[orgId]/loyers/page.tsx:296-301, :445-449 ne bloquent que « impaye » et « partiel ». Cas : colocation A à 640 €, départ et fin de solidarité le 15/09, septembre impayé ; bail B actif depuis le 01/10, soldé. Septembre devient « solidarite_a_verifier », le solde vaut 0 € : « Tous vos loyers sont à jour », puis « 640,00 € à vérifier », et l'attestation sort (« est à jour du paiement de ses loyers et charges », « 2 mois, d'août à novembre »). Sur main, elle est refusée. Attendu : ni attestation ni « Tous vos loyers sont à jour » tant qu'un terme est à cheval ; un choix écrit et gardé par un test pour « hors_engagement ».
2. Plan de paiement du bail quitté non borné. loyers/page.tsx:506-512 passe plan={planApurement} sans condition. Cas : engagement fini le 30/09, quatre termes de 640 € impayés d'août à novembre, plan du 25/11 sur 2 560 €. L'écran dit « Loyer restant à régler 1 280,00 € » puis « Mon plan de paiement — Reste à régler 2 560,00 € ». Attendu : aucun montant incluant des dettes nées après la fin d'engagement.

À traiter dans le même passage
3. Fenêtre du logement, locataire ordinaire : un terme de 640 € exigible dans cinq jours, avec un acompte de 300 €, s'affiche « Impayé 340,00 € » et « Impayé à traiter » (fenetre-lot.tsx:257-259, :422, :530 ; « partiel » est donné avant l'échéance). Sur main : « Aucun impayé échu ». Attendu : ne pas dire « impayé » avant l'échéance.
4. Demande de plan incohérente à deux baux : l'écran dit « Il reste 1 780,00 € », la demande part avec 500 € (bail B seul) ; bail B soldé, l'écran propose un plan pour 1 280 € et le serveur répond « Aucune échéance en retard » ; bail A créé après B, la demande part sur le bail quitté pour 1 920 € non bornés.
5. Tests. Non détecté par aucun test : auth.uid() retiré du calcul de l'engagement ; filtre d'espace oublié sur le dernier départ ; début de période > contre >= ; 30 → 31 jours ; partiels oubliés dans le total ; priorité du bail en vigueur sur le brouillon. Aucun test vitest ne garde « Mes paiements » de l'ancien occupant ni la fenêtre. 20 altérations détectées sur 37.
6. Retour arrière : mon_depart_individuel_locataire est réécrite sans contrôle de forme (retour l. 44), alors que LISEZ-MOI.md:1159 dit le contraire ; l'empreinte après retour diffère (indentation).

Non bloquant, à noter dans le compte rendu
- 30 jours : un bail B créé 45 jours avant le départ (préavis de trois mois) n'est pas reconnu. Recommandation : trois mois.
- Bail A puis bail B actif : l'état des lieux de sortie de A disparaît de « Mon logement » ; la carte « Votre dépôt de garantie » de A disparaît de l'accueil et de « Mes paiements ».
- Ancien colocataire : il lit encore les termes, quittances et relances nés après son engagement ; fiche_lot en appel direct rend un impayé non borné et les coordonnées du titulaire restant.
- Écrans : « 640,00 € à vérifier… » suivi de « Rien à régler pour l'instant. » (page.tsx:366, :380) ; lecture du départ en échec sans bandeau de panne (loyers/page.tsx:134) ; fenêtre « Aucun contrat » si le bail quitté a été créé après le bail occupé.
- Sans clause de solidarité : enregistrer_depart_colocataire applique six mois à tous ; voir REPONSES-JURISTE-ET-COMPTABLE-2026-11-30.md, § 4 b.

Intégration
- Le dépôt n'autorise que la fusion « squash ». Dès que la #367 sera fusionnée, la #378 sera en conflit sur trois fichiers (loyers/page.tsx, retours-arriere/LISEZ-MOI.md, retours-lot-publication-registre.test.ts) : reprendre main en gardant la version de la #378.
- Si la PR du décompte des jours du meublé (migration 20261130120000) est fusionnée avant la #378 : placer 20261129210823 avant elle dans le manifeste et son test, et porter le registre des retours à 60.

Comme d'habitude : pas de fusion ni d'intervention en production ; un compte rendu avec la tête et le résultat du contrôle automatique.
```

## Septième relecture (30/11, soir) — PR #378, tête `03f265c5`

Codex a repris la PR #378 sur `main` (`23abc6c9`, après la fusion de la #367) ; contrôle automatique vert sur la tête.
Relecture indépendante sur des bases à part (`gerimmo_ci_sept_locataire`, `_mut`, `_avant`), puis vérification des
défauts dans le code. Verdict : **fusionnable**, avec trois corrections courtes à faire avant la publication.

**Les six demandes de la sixième relecture**

| # | Demande | État |
|---|---|---|
| 1 | Attestation malgré un terme à cheval | Corrigé : attestation refusée et « à jour » retiré ; un terme entièrement hors engagement n'empêche pas d'attester les seuls mois du bail occupé (choix écrit et gardé par un test) |
| 2 | Plan du bail quitté sans borne | Corrigé, en masquant le plan ; le masquage va trop loin (point 1 ci-dessous) |
| 3 | « Impayé » avant l'échéance | Corrigé : cinq jours avant et le jour même, « Aucun impayé échu » ; le lendemain, « Impayé 340 € » |
| 4 | Demande de plan à deux baux | Corrigé à l'écran et en base : la demande porte sur les 500 € échus du bail occupé ; refusée quand il est soldé |
| 5 | Tests | Partiellement : les six altérations d'origine sont détectées ; 31 altérations sur 46 du code nouveau le sont par les tests |
| 6 | Retour arrière | Corrigé : après retour, les 1 077 fonctions sont identiques à une base arrêtée avant la migration ; arrêt propre sur onze formes inattendues |

Aucune assertion retirée ni affaiblie ; l'assertion du terme partiel réduite dans un commit intermédiaire est rétablie à
l'identique de `main`. Sécurité : les neuf fonctions touchées sont fermées à l'anonyme ; aucune fuite entre baux ou espaces.

**À corriger avant la publication** (rien de faux à l'écran ; un plan caché et un libellé contradictoire)

1. Plan de paiement masqué trop largement, régression par rapport à `main` : `mon_plan_apurement` (migration, l. 75-78)
   et `loyers/page.tsx:141-143` ne gardent que le plan du bail le plus récent. Un locataire seul titulaire, bail A terminé
   avec 1 280 € impayés sous plan actif, bail B actif et soldé : sur `main` le plan est lu, avec la PR il disparaît
   (tranches et alerte « Tranche en retard »). Attendu : n'écarter que le plan d'un bail dont la personne est un
   colocataire parti.
2. Accueil du locataire : « ✓ À jour » à côté de « 640,00 € à vérifier… » quand un terme est à cheval
   (`locataire/[orgId]/page.tsx:567-573`) ; « Mes paiements » retire déjà cette étiquette dans le même cas.
3. Tests manquants : attestation refusée pour un impayé né dans l'engagement du bail quitté ; étiquette de l'accueil
   (point 2) ; fenêtre et accueil « Aucun impayé échu » ou « Rien à régler » malgré un terme à vérifier ; retour qui
   recrée l'échéancier sans retirer les droits ; terme soldé hors engagement qui perd « payé ».

**Non bloquant, noté** : fenêtre « Aucun contrat en cours » quand le bail quitté est le plus récent (cause antérieure à la
PR) ; ordre de publication : la migration doit passer avant le code (le plan de publication le prévoit) ; libellé « à
vérifier » d'un terme hors engagement alors que l'attestation est délivrée ; historique des deux baux mêlé par période ;
sans date de fin de solidarité, le total d'un colocataire parti compte encore les dettes nées après son départ (2 560 € au
lieu de 640 €), cas laissé au juriste.

**Intégration** : `main` + #378 + #381 essayés ensemble sur une base neuve : 586 migrations, typage vert, 771 tests ciblés
verts. Conflits limités aux trois listes de migrations, que la #381 résout (registre des retours à 62).

**Suite (30/11, nuit)** — PR #378 fusionnée (`19b89bd5`, « Fusionnel » puis « Continue »). Les trois corrections sont
faites dans la PR #381 : plan de paiement d'un ancien bail de nouveau lu par son seul titulaire (seul le plan d'un bail
quitté comme colocataire est écarté ; migration `20261130150000`, retour arrière vérifié, empreinte d'avant retrouvée) ;
« ✓ À jour » retiré de l'accueil quand un terme est à vérifier ; les sept tests manquants ajoutés. Huit altérations
volontaires, toutes détectées. Vérifié sur une base neuve à 587 migrations, sous PostgreSQL 16 et 18.
