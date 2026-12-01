# Gerimmo vu par un concurrent hostile — part de Claude (1er décembre 2026)

Demande du dirigeant : « L'objectif est de vous mettre en position de conçurent qui cherche à me nuit et donc qui cherches
les détails fonctionnel et Estetique à utiliser contre Gerimmo ». Partage du terrain : **Claude** couvre ce qu'un concurrent
voit **sans compte** (site public, prix, promesses, mentions, réseaux, marché) ; **Codex** couvre le produit **après
inscription** (rapport séparé, `AUDIT-CONCURRENT-CODEX-2026-12-01.md`). Les deux dossiers seront croisés ensuite.

**Méthode.** Site `https://www.gerimmo.app` (version `ae97089`) parcouru le 01/12/2026 vers 13 h UTC, en lecture seule :
19 pages, à 390 et 1 440 px (Chromium), avec mesures de vitesse, de taille des textes et des cibles, passe automatique
axe-core (WCAG 2.2 AA), contrôle des 42 liens internes. Aucun formulaire envoyé, aucun compte créé. Étude des concurrents
par un agent de recherche : **seul `gerimmo.app` était joignable depuis la session** ; les chiffres des concurrents
viennent de l'index d'un moteur de recherche, sur leurs propres domaines, et sont marqués **[I] : à confirmer** sur leurs
pages avant tout usage. Mesures : `audit-concurrent-20261201/mesures-vitrine.json` ; captures dans le même dossier.

Notation : **Dégâts** = tort causé si le concurrent le publie (1 à 5) ; **Crédibilité** = facilité à le prouver (1 à 5).

## 1. En bref

- **Deux risques sérieux, hors produit** : aucun **médiateur de la consommation** alors que la vente aux particuliers est
  ouverte ; un **nom déjà porté** dans l'immobilier (agence « GERIMMO » immatriculée en 1992, `gerimmo.fr`, page
  Facebook `facebook.com/gerimmo`) [I].
- **Le reste des attaques porte sur la confiance et l'étendue de l'offre** : marque inconnue sans aucun avis, éditeur
  seul en entreprise individuelle avec une adresse Gmail, pas de banque (ni synchronisation ni encaissement), pas
  d'appli, automatisations limitées, signature électronique décrite comme rationnée, offre agences absente.
- **La technique tient** : pages rapides (0,2 à 0,4 s hors accueil), aucun débordement sur téléphone, aucun lien cassé,
  aucune erreur relevée par la passe automatique d'accessibilité. Un concurrent n'attaquera pas là-dessus.

## 2. Les dix arguments qu'un concurrent utiliserait

| # | Ce qu'il dirait | Preuve | Dégâts | Crédibilité | Correction proposée | Effort |
|---|---|---|---|---|---|---|
| 1 | « Gerimmo vend aux particuliers sans médiateur de la consommation : c'est illégal. » | Mentions légales : « Médiateur de la consommation : aucun organisme n'est désigné à ce jour. » ; vente ouverte aux particuliers et SCI (page Tarifs : « Les souscriptions sont ouvertes »). Obligation du Code de la consommation (art. L.612-1) : **à faire confirmer par le juriste**. | 5 | 5 | Adhérer à un médiateur agréé et publier ses coordonnées (mentions, CGV, page Tarifs) **avant toute nouvelle souscription** ; sinon suspendre la vente aux particuliers jusque-là. | Démarche de 1 à 2 semaines ; quelques centaines d'euros par an |
| 2 | « Ce nom appartient déjà à une agence immobilière. » | [I] Société GERIMMO, agence immobilière (NAF 6831Z) en Seine-et-Marne, créée en 1992 ; `gerimmo.fr` (agence et syndic lyonnais) ; `facebook.com/gerimmo` pris par une régie ; quasi-homonyme concurrent **GestImmo** (`gestimmo.app`, prix proche). | 5 | 4 | Recherche d'antériorité à l'INPI (marques et dénominations) et avis du juriste **avant d'investir dans la marque** ; dépôt de la marque si elle est libre dans les classes utiles. | Recherche : 1 jour ; avis : selon le juriste |
| 3 | « Personne ne l'utilise : zéro avis, zéro client affiché, lancé il y a deux semaines. » | Accueil et Tarifs : aucun avis, témoignage, chiffre d'usage, logo de presse ni lien vers un réseau ; article « Gerimmo est lancé » du 14/11/2026. En face [I] : BailFacile « 4,6 sur 2 752 avis », Rentila « 50 000+ propriétaires ». | 4 | 5 | Recueillir les premiers avis (fiche Trustpilot ou Google), 2 ou 3 témoignages nominatifs avec accord, et les afficher ; transformer « nouveau » en argument (« fait avec ses premiers utilisateurs »). | 1 à 2 semaines d'actions du dirigeant |
| 4 | « Un développeur seul, une adresse Gmail : que deviennent vos données s'il arrête ? » | Mentions légales : éditeur « Entrepreneur individuel (EI) », contact `…@gmail.com` ; accueil : « le fondateur de Gerimmo vous rappelle ». | 4 | 5 | Adresse sur le domaine (`contact@gerimmo.app`) ; une rubrique « Et si Gerimmo s'arrêtait ? » qui met en avant ce qui existe déjà (export, lecture seule, aucun frais de sortie, préavis) ; à terme, structure en société. | Adresse : 1 h ; rubrique : 0,5 j |
| 5 | « Pas de lien avec la banque : tout se saisit à la main, et le loyer ne s'encaisse pas en ligne. » | Tarifs : « aucun service bancaire » ; FAQ : « Vous enregistrez les sommes effectivement reçues ». En face [I] : synchronisation chez Rentila, Gererseul, Qlower, Smovin ; prélèvement SEPA chez Monsieur Hugo. | 4 | 5 | Court terme : présenter l'absence d'accès bancaire comme un choix de confidentialité et proposer l'import d'un relevé (CSV). Moyen terme : décision produit sur une synchronisation (agrégateur payant). | Import CSV : 2 à 4 j ; synchronisation : chantier à chiffrer |
| 6 | « Rien n'est automatique : quittance après saisie, relance à préparer, révision IRL à votre initiative. » | Tarifs : « Vous pouvez préparer les relances de loyer en PDF » ; « La révision IRL se prépare à votre initiative ». En face [I] : quittances et relances automatiques chez BailFacile et Rentila. | 3 | 4 | Vérifier dans le produit ce qui est déjà automatique (alertes, quittance à l'encaissement) et le **dire** ; ajouter un rappel de révision IRL à date. | Texte : 0,5 j ; rappel IRL : 1 à 2 j |
| 7 | « Signature électronique rationnée, qui peut être coupée. » | Tarifs : « Elle n'est pas illimitée : elle dépend d'un volume mensuel commun et peut être momentanément suspendue » et « Si le service est ouvert pour votre dossier ». En face [I] : BailFacile « signatures illimitées ». | 3 | 5 | Garder l'honnêteté sans l'alarme : « incluse, dans une limite d'usage raisonnable de N signatures par mois ; au-delà, le bail papier reste possible ». | 0,5 j (texte, CGV) |
| 8 | « Pas d'application. » | Aucun lien vers une boutique d'applications. En face [I] : Gererseul (iOS, Android), GestImmo, Livimmo (EDL). | 3 | 5 | Rendre le site installable sur l'écran d'accueil (application web) et le dire : « s'installe sur votre téléphone, sans boutique ». | 1 à 2 j |
| 9 | « Plus cher que le gratuit. » | Gerimmo : 5,99 € pour 1 bien, 9,97 € pour 3, 19,90 € pour 8. En face [I] : Rentila gratuit pour 1 lot (environ 11,88 € TTC pour 8) ; GestImmo 5,90 € pour 3 lots avec 3 mois d'essai ; Smovin gratuit pour 2 unités. | 3 | 4 | Ne pas courir après le gratuit : afficher le tout-compris (signature, espace locataire, artisans) et la grille plafonnée (19,90 € de 8 à 20 biens) ; simplifier l'énoncé de la grille. | 0,5 j |
| 10 | « Vos données partent aux États-Unis et chez OpenAI. » | Mentions légales : hébergeurs « Supabase Pte. Ltd., Singapour » et « Vercel Inc., États-Unis » ; Confidentialité : sauvegardes chiffrées via GitHub Actions (États-Unis), aides facultatives via OpenAI. **Argument trompeur** : la base, les fichiers et les fonctions sont à Paris (page Confidentialité). | 3 | 2 | Écrire en tête des mentions et de la page Confidentialité : « Vos données sont stockées à Paris (France) » ; garder le détail des prestataires en dessous. | 1 h |

## 3. Autres constats

| Constat | Preuve | Dégâts | Correction |
|---|---|---|---|
| Offre agences absente, alors que la page de connexion promet des « rapports de gestion » | `/agences` : « en préparation », sans date ni prix ; `/connexion` : « Baux, quittances, régularisations, rapports de gestion… » | 2 | Retirer « rapports de gestion » de la connexion tant que l'offre n'existe pas |
| Journal maigre : 13 articles, aucun depuis le 18/11 (le post du 20/11 attend une validation), 4 relais « Rédigé avec l'aide de l'IA » dont un hors sujet (litige d'un commerce avec sa copropriété ; décarbonation des entreprises), adresses avec un identifiant technique (`…-veille-98a53b75-…`) | `/journal` ; capture `journal-1440.png` | 2 | Valider le post en attente ; retirer les relais hors sujet ; adresses lisibles |
| Image cassée sur la page du journal à 1 440 px | Réponse 400 sur `/_next/image?url=…facebook-premier-post.jpg` | 1 | Corriger la source de l'image |
| Aucun lien vers les réseaux, alors que la page Confidentialité cite « la page Facebook de Gerimmo » | Pied de page de toutes les pages | 2 | Lier la Page Facebook (et plus tard Instagram, LinkedIn) |
| Accueil très long sur téléphone : 11 750 px (environ 14 écrans) | `mesures-vitrine.json` | 2 | Raccourcir : une preuve, les trois étapes, le prix, l'appel |
| Beaucoup de textes sous 16 px : 63 sur l'accueil, 38 sur Tarifs, plus de 140 sur les CGU et la Confidentialité | `mesures-vitrine.json` | 2 | Texte courant à 16 px minimum (même demande que l'audit des écrans) |
| Cibles tactiles sous 44 px sur la plupart des pages (2 à 22 par page) | `mesures-vitrine.json` | 1 | Agrandir les zones d'appui |
| Exemple de premier prélèvement daté (« Pour un espace ouvert le 27 novembre 2026 ») | `/tarifs` | 1 | Calculer l'exemple à partir de la date du jour |
| Page 404 : « Retour à mon espace » proposé à un visiteur sans compte | `/une-page-qui-n-existe-pas` | 1 | Mettre « Retour à l'accueil » en premier |
| CGU, art. 10 : « L'Éditeur ne garantit pas une disponibilité ininterrompue » | `/conditions` | 1 | Clause usuelle ; à garder, sans la mettre en avant |
| Logo fin et pâle, signature illisible sous le logo à 390 px ; pictogramme saisonnier à côté du logo sur ordinateur | `accueil-390.png`, `accueil-1440.png` | 1 | Version du logo plus contrastée pour les petites tailles |

## 4. Ce qu'un concurrent n'oserait pas attaquer

- **Le prix de 8 à 20 biens** : 19,90 € par mois plafonnés, contre environ 66 à 119 € chez les tarifs par bien [I].
- **L'essai** : 2 mois sans carte et sans reconduction automatique, contre 7 à 15 jours ailleurs, parfois avec carte [I].
- **La signature électronique comprise**, essai compris (payante à l'unité ou en option chez Gererseul et Livimmo [I]).
- **Incidents, artisans et trois espaces** (propriétaire, locataire, artisan) : aucun concurrent lu ne le met en avant [I].
- **Des conditions honnêtes** : hausse soumise à accord, lecture seule et export après l'arrêt, rien supprimé pour impayé,
  SCI et indivision dans le même abonnement, base à Paris.
- **La qualité technique du site** : rapide, sans débordement, sans lien cassé, sans erreur d'accessibilité automatique.
- **Un humain joignable** : rappel par le fondateur sous un jour ouvré.

## 5. Concurrents relevés [I, à confirmer sur leurs pages]

| | 1 bien / mois | ~8 biens / mois | Essai ou gratuit | Preuve sociale affichée |
|---|---|---|---|---|
| **Gerimmo** [vérifié] | 5,99 € | 19,90 € | 2 mois sans carte | Aucune |
| Rentila | 0 € (1 lot) | ~11,88 € TTC | Gratuit permanent | « 50 000+ propriétaires » |
| BailFacile | 9,99 à ~12 € | ~80 € | 7 jours | « 4,6 sur 2 752 avis » |
| Gererseul | 14,90 € | ~66 € | 15 jours sans carte | « 45 000 » utilisateurs |
| Qlower | 299 €/an + 130 €/bien | ~100 € | ? | ? |
| Smovin | 0 € (2 unités) | 32 € HTVA | Gratuit 2 unités | ? |
| Livimmo | 8,90 à 9,90 € | ~21,90 € | 15 jours avec carte | ? |
| GestImmo | 5,90 € pour 3 lots | ~15,40 € | 3 mois sans carte | ? |
| Monsieur Hugo | 14,90 à 33,90 € | ~119 € | ? | ? |

Fonctions mises en avant ailleurs et absentes du site de Gerimmo : synchronisation bancaire, encaissement ou prélèvement
des loyers, application mobile, quittances et relances automatiques, télétransmission de la 2044. Gererseul publie déjà
des pages « Gererseul contre [concurrent] » : Gerimmo peut y apparaître dès qu'il sera connu.

## 6. Limites

- Sites des concurrents, Trustpilot, Facebook, boutiques d'applications et Google non joignables depuis la session :
  tout ce qui est marqué [I] vient d'un index de recherche et doit être relu sur la page source avant d'être cité.
- Les points juridiques (médiateur, nom) sont des **risques à faire confirmer par le juriste**, pas des conclusions.
- Le produit après inscription n'est pas couvert ici : c'est la part de Codex.
- La passe automatique d'accessibilité ne vaut pas conformité ; aucun essai sur un vrai téléphone.

## 7. Ordre proposé

1. **Cette semaine, hors code** : médiateur de la consommation (ou vente suspendue) ; recherche d'antériorité du nom à
   l'INPI et avis du juriste ; adresse de contact sur le domaine ; validation du post Facebook en attente.
2. **Petits correctifs du site** (1 à 2 jours) : « données stockées à Paris » en tête des mentions, texte de la signature
   électronique, « rapports de gestion » retiré de la connexion, liens vers les réseaux, image cassée du journal, exemple
   de prélèvement daté, page 404, rubrique « Et si Gerimmo s'arrêtait ? ».
3. **Confiance** : premiers avis et témoignages.
4. **Produit** (après croisement avec le dossier de Codex) : rappel IRL, application installable, import de relevé
   bancaire, textes à 16 px.
