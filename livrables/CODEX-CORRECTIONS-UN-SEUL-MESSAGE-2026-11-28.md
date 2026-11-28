# Un seul message pour Codex : toutes les corrections du 28/11/2026

À coller tel quel dans une nouvelle tâche Codex sur le dépôt GERIMMO_V4.

```
CORRECTIONS DES PR #365 À #375 — relecture de Claude du 28/11/2026

Claude a relu tes 11 PR (une relecture pour l'affichage, deux pour l'argent, le juridique et la sécurité). Voici toutes les corrections dans un seul message. Le dirigeant valide les réponses données à tes questions en t'envoyant ce message : ce sont ses décisions.

Méthode, pour chaque PR, dans l'ordre ci-dessous, une PR à la fois :
1. Récupère sa branche existante à jour (git fetch), travaille dessus et pousse tes commits sur cette même branche : la PR se met à jour. Ne crée pas de nouvelle PR, sauf pour #365.
2. Applique les corrections. Pour chaque défaut : un test qui échoue avant, la correction, le test qui passe. N'affaiblis, ne saute et ne retourne aucune assertion existante.
3. Lint, npx next typegen puis typecheck, tests ciblés et parcours e2e concernés (--trace off).
4. CI GitHub verte sans relance sur la nouvelle tête. Puis sors la PR du brouillon (sauf #366, qui reste en brouillon) et ajoute en tête de la description une ligne « Corrections de la relecture du 28/11 : faites » avec le nouveau SHA.
5. Passe à la PR suivante sans attendre.

Tu ne fusionnes rien, tu ne publies rien, tu n'appliques aucune migration en production. Si une correction te paraît fausse ou impossible, ne la contourne pas : explique-le dans la PR en une phrase et passe à la suivante.

À la fin, donne un tableau : PR, nouveau SHA, CI (lien), corrections faites, ce qui reste.

Ordre : #371, #374, #369, #372, #375, #370, #365 (nouvelle petite PR), #366, #368, #367, #373.
Attention : #369 et #372 touchent le même manifeste de migrations (app/e2e/local/ordre-migrations.txt). Dans #372, l'ordre final doit être 20261127210000 (de #369) puis 20261128053102. Ne rebase #372 sur main qu'une fois #369 fusionnée.

RÈGLES COMMUNES DE LA MISSION INITIALE (toujours valables) :

RÈGLES COMMUNES — à respecter strictement

Dépôt GERIMMO/GERIMMO_V4. Pars de origin/main à jour (77e33d7 ou plus récent). Gerimmo est en vente depuis le 27/11/2026 : de vrais clients peuvent s'inscrire.

À lire avant de coder : app/AGENTS.md (exigences durables d'audit produit), app/CLAUDE.md, CLAUDE.md, wiki/Accueil.md, wiki/syntheses/Vision de l'écosystème Gerimmo.md, wiki/syntheses/Passation — état du 26 novembre 2026.md, et ton rapport détaillé (livrables/audit-produit-20261127/RAPPORT.md sur ta branche codex/audit-produit-20261127).

Branche : codex/<nom-de-la-mission>-20261127, une seule PR vers main par mission. Tu ne fusionnes jamais, tu ne publies jamais, tu ne lances aucune migration en production. Le dirigeant donne son accord écrit ; Claude relit la PR avant fusion.

Méthode pour chaque défaut :
1. le reproduire par un test qui échoue ;
2. corriger la cause ;
3. faire passer le test ;
4. lancer npm run lint, npx next typegen puis npm run typecheck, npx vitest run, et les parcours e2e concernés (npx playwright test --trace off ...) ;
5. obtenir une CI GitHub verte sans reprise sur la tête de la PR.

Ne désactive, ne saute et ne mets jamais de côté un test pour obtenir du vert.

Migrations : seulement si c'est indispensable. Chaque migration a un fichier de retour arrière dans app/supabase/retours-arriere/ et une ligne dans app/e2e/local/ordre-migrations.txt. Jamais d'outil MCP Supabase en écriture.

Production : lecture seule. Aucun paiement, e-mail, SMS, signature ni recommandé réel. Écris uniquement avec des comptes et des données fictifs, sur le banc local.

Juridique : rien n'est « conforme » sans le texte officiel lu (Légifrance, service-public.fr), cité avec son lien et sa date de lecture. Sinon, écris « à vérifier ».

Code :
- les liens d'espace passent par useBaseEspace, baseEspace ou racineEspace (décision D27, test racine-pages-espace) ;
- aucune isolation (RLS) n'est affaiblie ;
- l'interface est en français simple ;
- les messages de commit sont en français.

Choix par délégation : tu tranches seul les choix d'affichage sans enjeu juridique ni d'argent, et tu les listes dans la PR. Pour tout autre choix, applique l'option la plus prudente et réversible, puis pose la question au dirigeant en une phrase dans la PR.

Ne modifie pas les fichiers qu'une autre mission en cours possède (voir « Périmètre » de chaque mission). En cas de doute, demande.

PR : un titre en français. Une description en quatre parties : pourquoi (le constat de l'audit), ce qui change, les tests (avec un test qui échouait avant la correction), les limites et ce qui n'a pas été vérifié. Ajoute des captures à 390, 768 et 1440 px pour tout changement d'écran.

==================== PR #371 — Mission 10 — Fiscalité et baux
Branche : codex/fiscalite-baux-20261127

Relecture de la PR #371 par Claude (double relecture argent et juridique). Calculs justes, baux signés inchangés, annexes relues sur Légifrance. Corrections mineures avant fusion :

1. recapitulatif-fiscal.tsx : sépare erreur de lecture et troncature des justificatifs. Pour une troncature, réutilise messageEcranLectureTronquee / phraseLimiteAtteinte au lieu de « Rechargez la page ».
2. Si la lecture des justificatifs a échoué, écris « Justificatifs non lus » sur chaque ligne, pas « Aucun justificatif consultable pour ce calcul. ».
3. Affiche le montant de la quote-part de chaque opération à côté de « × q % ».
4. Ajoute un test d'écran pour un associé de SCI ou un indivisaire à moins de 100 % : détail « × q % », sous-total arrondi et liens.
5. COMPARAISON.md : cite le libellé exact « adresse électronique (facultatif) » pour le bailleur et le locataire, et vérifie si « devient facultative » est juste par rapport à la version de 2015.

Réponse à ta question : oui, plus tard, dans une PR dédiée (référence facultative, contrôlée côté serveur, même organisation et même bien, jamais obligatoire pour les totaux).
Puis CI verte sans relance sur la nouvelle tête, et sors la PR du brouillon.

==================== PR #374 — Mission 11 — Console de direction
Branche : codex/console-direction-20261127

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

==================== PR #369 — Mission 3 — Inscription et abonnement
Branche : codex/inscription-abonnement-20261127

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

==================== PR #372 — Mission 9 — Locataire : invitation, attente, départ
Branche : codex/locataire-invitation-depart-20261127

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

==================== PR #375 — Mission 5 — Visuel et accessibilité
Branche : codex/coherence-accessibilite-20261127

Relecture de la PR #375 par Claude. Aucun fichier partagé avec les autres PR ; contrastes bons. Corrections mineures :

Décision du dirigeant : oui pour l'or #D3B677 du logo comme référence, mais plus tard, dans une PR dédiée qui change l'interface et les PDF ensemble (jamais en texte sur fond clair). Pas dans cette PR.

1. MenuSupervisionProvider : ne réagis à Échap que si la touche vient du panneau ou du bouton Menu. Test e2e à 768 px : Échap dans un champ de recherche de la page laisse le menu ouvert et le focus dans le champ.
2. tests/mouvement-maison.test.ts : lance Chromium avec la même recherche d'exécutable que feuilles-espaces-navigateur.test.ts (GERIMMO_CHROME / PLAYWRIGHT_CHROMIUM).
3. Corrige la description (« y compris dans une fenêtre » n'est vrai que pour les fenêtres rendues dans l'espace), ou porte les couleurs de l'agence dans Modale et Tiroir, avec une vérification en marque blanche.
4. Sous 900 px, contour de focus du menu de supervision en --prestige-champagne-texte (1,93:1 aujourd'hui sur fond blanc).

Puis CI verte sans relance sur la nouvelle tête. Cette PR sera fusionnée en dernier ; après la fusion, il faudra régénérer les références visuelles de e2e/visuel.spec.ts-snapshots.

==================== PR #370 — Mission 6 — Démonstration pour un prospect
Branche : codex/demo-parcours-a-trois-20261127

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

==================== PR #365 — Mission 8 — Guide de décembre (fusionnée)
Branche : nouvelle branche depuis main (la PR #365 est déjà fusionnée)

La PR #365 est fusionnée dans main (74019c97). Merci.

Décision du dirigeant sur ta question : pour les trois rappels (rendez-vous d'intervention, invitation de locataire, demande de report), l'action de départ suffit, sans accord distinct de l'espace. On les ouvre un par un, dans l'ordre du tableau, comme les deux premiers.

Ouvre une nouvelle petite PR, partie de main à jour, qui met livrables/DECEMBRE-PAS-A-PAS.md à jour en ce sens : retire la consigne « Laissez les lignes 3 à 5 fermées tant que… » et garde le contrôle après chaque ouverture. Document seul. CI verte sans relance, puis donne-moi le numéro de PR.

==================== PR #366 — Mission 7 — Secrets et restauration
Branche : codex/isolation-secrets-20261127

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

==================== PR #368 — Mission 4 — Incidents et factures d'artisan
Branche : codex/incidents-artisans-20261127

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

==================== PR #367 — Mission 2 — CAF et APL
Branche : codex/aides-logement-20261127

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

==================== PR #373 — Mission 12 — Import, export, couverture
Branche : codex/import-export-patrimoine-20261127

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
