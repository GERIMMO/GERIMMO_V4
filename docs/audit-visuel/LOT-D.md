# Lot D · Inventaire de recette

Le périmètre du 29 décembre compte 151 fichiers `page.tsx` distincts au commit `e29f517`. Le relevé recalcule ce périmètre au commit testé et rapproche les routes de leurs variantes par rôle dans le catalogue E2E.

## Banc fictif local

Utiliser une nouvelle base de recette et l’émulateur local. Respecter les deux bases distinctes de `preparer-ci.mjs`, appliquer les migrations du commit et démarrer un build ordinaire du même commit. Le catalogue et les sessions se préparent depuis `app/` avec les adresses locales du banc.

```bash
node e2e/local/seed-parcours.mjs
npm run e2e:matrice
npm run test:e2e -- --project=setup --reporter=list
node e2e/local/audit-lot-d.mjs /chemin/de/sortie/lot-d
```

`SUPALOCAL_DB` désigne la base API fictive. `E2E_BASE_URL` et `NEXT_PUBLIC_SUPABASE_URL` désignent le site et l’API en boucle locale. Le collecteur ouvre les variantes résolues dans Chromium à 390 × 844, 768 × 844 et 1 440 × 1 000 px. La première variante donne la couverture principale par page. `E2E_AUDIT_VARIANTES=1` couvre toutes les variantes résolues. Les arguments qui suivent le dossier de sortie filtrent par fragments de route pour reprendre un groupe. `E2E_AUDIT_SOURCES` permet de réunir des fichiers `audit.json` du même commit, dans l’ordre des passages et avec le séparateur de chemins de la plateforme. Le dernier passage d’un même cas est retenu.

Le dossier de sortie contient `index.html`, `audit.json`, `captures/` et `releves/`. La page HTML indique l’état de chacune des 151 pages. Chaque relevé contient le profil, le statut HTTP, le résultat de la navigation, le débordement horizontal, le texte du contenu et les commandes visibles. La description d’une commande vient de son libellé et de ses attributs. La vérification de son effet passe par les parcours correspondants, qui contrôlent le résultat et les données conservées lorsque le scénario en crée.

Les cellules vide et rempli qualifient un guide vide rendu, des lignes de tableau visibles ou un dossier de démonstration reconnu par son texte. Les preuves d’erreur comprennent la demande d’une fiche absente avec le rejet affiché par le site, et les refus fonctionnels constatés dans les parcours distincts. Les autres états exigent leurs propres données, leurs critères de réussite et leurs captures. Les dimensions sont émulées dans Chromium. Les variantes absentes du catalogue ou mal alimentées restent visibles dans les limites du rapport.

Le complément du lot D crée un immeuble fictif avec cave, stationnement et garage renseignés sur les lots, un brouillon meublé, un brouillon de contrat commun et deux brouillons individuels liés à deux chambres. Il repère aussi l’agence fictive vide et prépare un client, un chantier et une invitation de locataire fictifs. Les autres pièces et la mise en location restent à vérifier dans les parcours distincts.

```bash
node e2e/local/seed-audit-lot-d.mjs /chemin/de/sortie/scenarios-demo.json
E2E_AUDIT_PROFILS=1 npm run test:e2e -- --project=setup --reporter=list
E2E_AUDIT_SCENARIOS=/chemin/de/sortie/scenarios-demo.json E2E_AUDIT_COMPLEMENTS_SEULS=1 \
  node e2e/local/audit-lot-d.mjs /chemin/de/sortie/demonstration
```

`E2E_AUDIT_GESTES=1` ouvre et referme jusqu’à six blocs de détails visibles par page, relève l’effet et vérifie le retour à l’état initial.

Renseigner `E2E_AUDIT_COMMIT` avec le commit du build du banc si la branche du collecteur a avancé depuis ce build. Cette même référence rassemble les relevés déjà produits pour ce build.

## Parcours vérifiés indépendamment de la matrice de rendu

| Sujet | Preuve à réunir |
|---|---|
| Incident du locataire, rendez-vous, devis, facture, clôture, avis | déjà traité dans le lot 1 |
| Recherche d’adresse BAN | Preuves d’acceptation et de refus du lot 2, sur Tira Tests |
| Rappel lié à un bien ou un lot et artisan du carnet | Preuves du lot 3, sur Tira Tests |
| LMNP, GLI, Visale et quittance publique | `app/e2e/outils.spec.ts` |
| Agences et liste d’attente | `app/e2e/agences.spec.ts`, inscription fictive |
| Lecture d’un article du journal | `app/e2e/decisions-24-11-d1.spec.ts`, cas public |
| Import de lots | `app/e2e/import-patrimoine.spec.ts`, fichier fictif et contrôle des doublons |
| Pointage bancaire et plus-value | `app/e2e/rapprochement-bancaire.spec.ts`, rapprochement, calcul et PDF |
| Clôture et exports comptables | `app/e2e/livre-comptable.spec.ts` |
| Préférences du profil | `app/e2e/contre-audit-proprietaire.spec.ts` |
| Congé et clôture du bail | `app/e2e/conge-cloture-bail.spec.ts` |
| Régularisation annuelle | `app/e2e/consommations-patrimoine.spec.ts`, confirmation et décompte |
| Mobilier | `app/e2e/inventaire-meuble.spec.ts` |

Le résultat de chaque exécution doit être lu dans son rapport de test. Un nom de scénario dans le tableau indique comment produire une preuve. Les parcours agence, dépôt de documents et régularisation nécessitent le service local préparé comme dans la CI. Pour les parcours PDF, démarrer le site avec `GERIMMO_CHROME` vers le binaire Chromium installé sur le banc.

## Passage sur Tira Tests

1. Relever le déploiement affiché et son commit. Comparer les routes qui ont changé depuis le banc local avant de reprendre une preuve.
2. Ouvrir des sessions de recette par rôle et identifier les biens, lots, baux, locataires et artisans exclusivement fictifs. Laisser les identifiants de connexion dans le navigateur. Les comptes distincts servent à observer les effets chez le bon destinataire.
3. Créer d’abord un espace testé à vide. Pour la version remplie, utiliser un ensemble distinct avec un immeuble et ses annexes, un bail nu, un meublé, un bail commun de colocation et un contrat individuel pour chaque chambre. Photographier l’état vide avant de créer les données.
4. Rattacher les loyers fictifs, les quittances, la régularisation des charges et les états des lieux à leurs baux. Reprendre le parcours du congé. Conserver la preuve du parcours d’intervention du lot 1.
5. Pour chaque largeur, reporter les captures, les textes et les commandes. Ouvrir les liens et commandes d’affichage utiles, vérifier les résultats des opérations sur les seuls objets de recette et qualifier chaque résultat par route, rôle et état. Consigner séparément les routes qui nécessitent un rôle ou une donnée indisponibles.

### Observations du 31 décembre 2026

Le navigateur a chargé la révision `65ac09038f7c705b31623ff252a2bc2d12da8592` de la recette. Les essais utilisent des montants fictifs et se limitent à la consultation et au calcul. [Déploiement GitHub](https://api.github.com/repos/GERIMMO/GERIMMO_V4/deployments/8961064739) · [Prévisualisation Vercel](https://gerimmo-v4-cs6i8hex6-gerimmo.vercel.app)

| Parcours | Largeur | Résultat observé |
|---|---:|---|
| Révision de loyer, formulaire vide | 1 280 px | Le calcul demande le loyer et la date du bail. |
| Révision de loyer, DPE D | 1 280 px | Pour un loyer de 800 €, le résultat affiche 809,22 € avec les indices affichés 146,68 et 148,37. |
| Révision de loyer, DPE F | 1 280 px | La révision est bloquée et l'outil affiche le montant initial de 800 €. |
| Rentabilité, sans crédit | 1 280 px | Le calcul affiche 4,64 % nets de charges et 7 880 € nets par an pour un coût total de 170 000 €. |
| Rentabilité, durée de crédit nulle | 390 px | La durée d'au moins un mois est exigée. Le document occupe 390 px, sans défilement horizontal. |
| Lien direct vers un dossier privé sans session applicative | 1 280 px | Le navigateur arrive sur l'écran de connexion Thira. Le dossier lui-même reste à vérifier avec un compte habilité. |
