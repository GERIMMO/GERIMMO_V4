# Rejouer les preuves de l’audit

La révision examinée est `09599e7e32ee8680790225e5909afc265ee98e62`. Les preuves datent du 1er décembre 2026. La version publique relevée est `ae97089bcdbf3559eec09b018a5d86957d507b35`.

## Banc

Base PostgreSQL 17.6 créée de zéro sur la boucle locale. Exécuter `app/e2e/local/preparer-ci.mjs` sur une base vierge fictive au nom attendu par le garde du script, puis démarrer l’émulateur sur sa base API. Le registre local doit indiquer 587 migrations dont la dernière est `20261130150000_plan_apurement_titulaire.sql`. Le jeu de départ est produit par `app/e2e/local/seed-parcours.mjs`.

Le serveur de test utilise le mode simulation, uniquement des services sur la boucle locale et le garde `app/e2e/local/reseau-demo-parcours-a-trois.cjs`. Indiquer `GERIMMO_CHROME` pour activer le rendu de PDF sur le banc. Garder les paramètres et données de production séparés du banc.

## Jeux et points de contrôle

| Parcours | Situation fictive et résultat attendu |
|---|---|
| LMNP | Un meublé en nom propre, mobilier à 7 000 €, mise en service distincte de l’acquisition. Un seul élément, convention de jours exacts persistante, élément présent dans le CSV. |
| CAF/MSA | Deux termes à 600 €, paiements locataire de 390 €, aide de 210 € pour le premier. Le scénario de `app/e2e/aide-logement.spec.ts` vérifie saisie, reçu, quittance, rattachement et répartition. |
| Départ et plan | Trois termes de 640 € pour le bail A, fin de solidarité avant le troisième. Bail B préparé puis activé avec 500 € échus. Comparer les totaux de 1 280 € et 1 780 €, puis proposer trois échéances sur les 500 € du bail courant. |
| Marque | Propriétaire direct, SCI, agence avec image valide, agence sans image et agence avec une image indisponible. Lire le logo et utiliser le lien d’accueil. |
| Aide fiscale | `app/e2e/fiscalite-qualifiee.spec.ts` donne le scénario 229/230 et le CSV à comparer. Ajouter un profil SCI à l’IR, qualifier la dépense et l’exercice, puis télécharger les PDF par les commandes de l’interface. |
| Portefeuille | Deux lots de la même agence fictive, un seul sous mandat confié à l’agent. Mettre fin au mandat dans le jeu de recette puis recharger le même compte. |
| Supervision et suspension | Utiliser un second facteur fictif via l’écran. Consulter le dossier d’un client depuis la console. Dans un autre dossier, suspendre l’espace avec une justification et rouvrir le bien et le lot en lecture seule. |
| Décompte de charges | Sur un bail fictif à provisions, affecter 720 € de charges sur l’exercice 2025, appeler douze provisions pour 480 €, préparer et émettre le PDF puis notifier le locataire dans Gerimmo. Relire l’avis, le PDF à 240 €, « Mes fichiers » et le journal. Préparer les ressources PDF.js via le script standard du dépôt si Next est démarré directement sur le banc. |
| Indivision | Lot avec une part de 60 %. Dans « Compléter le lot » → « Propriétaires », tenter 50 %, puis choisir le second titulaire et enregistrer 40 %. Relire l’état après navigation. |
| Incident jusqu’à la clôture | Depuis le compte locataire, déclarer la fuite avec une photo et ouvrir la demande depuis l’alerte du bailleur. Qualifier et solliciter un artisan disponible pour l’adresse fictive. Transmettre et vérifier le devis PDF, puis l’accepter. Proposer trois créneaux, en retenir un, demander un report et le faire accepter. Déclarer les travaux terminés avec une photo et un compte rendu, déposer une facture de 100 €, puis la valider sans déclarer de règlement. Donner l’avis du locataire sur la résolution, clôturer comme bailleur et relire le dossier clos dans la session locataire. Les sept étapes suivent le même dossier. |

Les navigateurs sont configurés en français, avec le fuseau Europe/Paris. Les mesures de largeur décrivent des fenêtres simulées. Les captures nommées « zoom 200 » proviennent du zoom natif de Chromium. La passe axe-core cible les règles A et AA de WCAG 2.0, 2.1 et 2.2 présentes dans la bibliothèque. Les écrans marqués « – » n’ont pas de résultat à la largeur ou dans l’état en question.
