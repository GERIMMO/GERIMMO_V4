# Charte graphique ThiraHome

Version du 30 décembre 2026. Ces règles s’appliquent aux espaces propriétaire, agence, locataire,
artisan et supervision, ainsi qu’aux pages publiques.

La référence visuelle est la maquette validée par le propriétaire le 30 décembre 2026 : bleu nuit et or, pages gris très
clair, cartes blanches, une seule police (Figtree), bandeau de page avec la façade à droite. Le fond est le même dans les
quatre espaces. Le vert, l’ambre et le rouge disent un état, le bleu une information ; les statuts restent libellés.

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/app/jetons.css` | Palette, couleurs sémantiques, échelle typographique, rayons, ombres et mouvement. |
| `src/app/globals.css` | Tailwind, styles de base et classes historiques. |
| `src/app/composants.css` | Coquilles, boutons, fenêtres, listes et composants communs. |
| Modules CSS | Styles propres à un écran ou à un composant. |
| `src/components/ui/*` | Composants React partagés. |

Utiliser une variable de la charte pour chaque couleur et taille de texte. Le test `tests/jetons-charte.test.ts`
contrôle les feuilles de style et les classes JSX de l’interface.

## 3. Jetons

### Couleurs

| Jeton | Valeur | Emploi |
|---|---|---|
| `--marque` / `--prestige-nuit` | `#0b1b3b` | Action principale, menus, titres forts. |
| `--marque-sombre` | `#1c2d50` | Survol de l'action principale. |
| `--prestige-champagne` | `#c9942c` | Accent décoratif pour les liserés, pastilles et icônes. |
| `--prestige-champagne-texte` | `#7a5510` | Surtitres, anneau de focus (plus de 6:1 sur blanc). |
| `--champagne-vif` | `#e0b457` | Liseré et repère posés **sur le bleu nuit**. |
| `--creme` | `#f6f6f9` | Fond de page. |
| `--carte` / `--ivoire` | `#ffffff` | Fond des cartes et des champs. |
| `--filet` | `#e6e7ee` | Contour des cartes, séparateurs. |
| `--filet-leger` | Voir `jetons.css` | En-tête de tableau, fond discret. |
| `--filet-champ` | `#858ea4` | Contour des champs, de la recherche et des boutons secondaires (3:1 sur blanc, WCAG 1.4.11). Plus foncé que sur la maquette (`#c3c8d6`), qui n’atteignait pas 3:1. |
| `--survol` | Voir `jetons.css` | Fond d'un rang survolé. |
| `--encre` / `--corps` | `#0b1b3b` | Texte. |
| `--texte-secondaire` | `#4c5873` | Texte d'appoint (plus de 6:1 sur le fond de page). |
| `--palette-bleu`, `--palette-bleu-fond` | `#1e48a8`, `#e6edfb` | Information, chiffre mis en avant. |
| `--sauge`, `--sauge-fond` | Voir `jetons.css` | Indicateurs de loyer et états positifs. |
| `--terre`, `--terre-fond` | Voir `jetons.css` | Éléments à vérifier et interventions. |
| `--success`, `--warning`, `--destructive` et leurs `-soft` | Voir `jetons.css` | États métier. |

Une agence en marque blanche pose ses propres `--bouton-principal`, `--sur-bouton-principal` et
`--bouton-principal-survol` (voir `styleMarque`). Le Design System les respecte.

### Typographie

| Jeton | Valeur | Emploi |
|---|---|---|
| `--font-display` | Figtree | Titres `h1`, `h2`, titres de fenêtre. |
| `--font-interface` | Figtree | Tout le reste. |
| `--font-titres` | Alias de Figtree | Chiffres des tableaux de bord (alignés). |
| `--graisse-titre` | `700` | Graisse des titres. |
| `--titre-1` | `34px` (`28px` au téléphone) | Titre d’écran. |
| `--titre-2` | `20px` | Titre de section et de fenêtre. |
| `--titre-3` | `17px` | Titre de carte (Figtree, 600). |

L’échelle comporte huit tailles de 12 à 40 px, avec un texte courant à 15 ou 16 px et des mentions à 14 px. Le 12 px
(`--pas-compteur`) est réservé aux compteurs et aux libellés sous une icône (barre basse, rail de tablette).
Caladea reste la police des documents imprimés.

Fraunces n’est plus la police des titres depuis le 30 décembre 2026. Elle reste déclarée par le layout racine jusqu’à la
reprise des pages publiques, dernière étape du chantier.

**Règle de chargement des polices : une police déclarée est une police préchargée.** Ne jamais écrire `preload: false`
dans un appel à `localFont`. Dans WebKit (Safari), une police déclarée mais pas encore chargée fait croire au moteur que
« du contenu arrive encore » : tant que l'écran ne montre que « Chargement de la page… », il ne dessine rien avant la fin
du chargement des scripts, et la page reste figée sur un réseau lent. Il n'y a pas de fichier italique pour les titres (81 Ko pour une phrase) : un `<em>` dans un titre reste droit
(`font-synthesis: none`), et l'emphase se marque par la couleur, comme la phrase champagne du héros de l'accueil.
Gardé par `tests/polices-prechargees.test.ts` et par le parcours
WebKit `e2e/bouton-envoi-hydratation`.

Dans un module CSS, utiliser `font: var(--graisse-titre) var(--titre-2)/1.25 var(--font-display);`.

### Géométrie et élévation

| Jeton | Valeur | Emploi |
|---|---|---|
| `--rayon-champ`, `--rayon-bouton` | `13px`, `12px` | Champs, boutons. |
| `--rayon-carte` | `18px` | Cartes, panneaux, listes. |
| `--rayon-fenetre` | `18px` | Fenêtres, tiroirs. |
| `--ombre-1` | très légère | Carte au repos. |
| `--ombre-2` | portée | Carte survolée, menu flottant. |
| `--ombre-3` | profonde | Fenêtre, tiroir. |
| `--cible-tactile` | `44px` | Hauteur minimale de tout ce qui se touche. |

### Mouvement

| Jeton | Valeur | Emploi |
|---|---|---|
| `--duree-rapide` | `120ms` | Survol, pression, fondu d’onglet. |
| `--duree` | `180ms` | Ouverture, dépliage et confirmation. |
| `--duree-lente` | `240ms` | Jauge et arrivée d’un groupe de cartes. |
| `--courbe` | `cubic-bezier(0.2, 0.7, 0.2, 1)` | Toutes les transitions de position. |

## 4. Composants

| Besoin | À utiliser | À ne pas faire |
|---|---|---|
| Action principale | `<Button>` (variante par défaut), `<BoutonEnvoi>` ou `.btn-or` | Deux actions principales sur un écran. Un bouton principal qui ne fait que naviguer. |
| Action secondaire | `<Button variant="outline">` ou `.btn-secondaire` | Un lien souligné pour une action. |
| Action dangereuse | `<Button variant="destructive">` | Du rouge pour autre chose qu'une suppression ou une alerte. |
| Carte | `<Card>` ou `.loc-carte` | Fond en dégradé, bord gauche coloré décoratif. |
| Carte d'état | `data-tone="warning"`, `"destructive"` ou `"success"` sur la carte (bord gauche de 3 px) | Un bord coloré qui ne dit aucun état métier. |
| Titre de carte | `<h2 class="titre-carte">` (Figtree 600, `--titre-3`) | Un `h3` juste sous le `h1` (saut de niveau), un `h2` de carte en police d'affichage. |
| Titre d'écran | `TitreEcran` dans `.entete-page` : le bandeau (façade à droite) vient avec la classe | Un `h1` nu, une taille propre à la page, une photo propre à la page. |
| Lien de retour | `.lien-retour` : « ← Libellé de la page d'arrivée », au-dessus du titre | « ‹ », `router.back()` sans repli, un libellé qui ne correspond pas à la destination. |
| Statut | `.puce` + `.puce-loue` / `-prep` / `-rouge` / `-grise`, ou `<Statut>` | Une couleur d'état sans libellé. |
| Liste | `.colonne-liste` + `.rang` | Un tableau à plus de 4 colonnes sur téléphone. |
| Onglets d'un dossier | `.dossier-nav` ; l'onglet courant porte `aria-current="page"` | Une classe « actif » sans `aria-current`. |
| Tableau | `.tableau` dans `.tableau-defilant` | Un tableau qui fait défiler toute la page. |
| État vide | `.vide-guide` (titre, explication, geste) | Une liste vide sans explication ni action. |
| Erreur de formulaire | `<AlerteFormulaire>` | Un paragraphe rouge maison. |
| Fenêtre | `<Modale>` ; panneau : `<Tiroir>` | Une page hors coquille pour un détail. |
| Chiffre de tableau de bord | `<ValeurVivante valeur={n}>…</ValeurVivante>` | Un compteur qui défile au chargement. |
| Chargement | `loading.tsx` de l'espace (squelette), `<Spinner>` dans un bouton | Un écran blanc. |
| Erreur d'écran | `error.tsx` de l'espace → `<EcranErreur>` (réessayer, accueil de l'espace, assistance) | Une erreur qui fait disparaître le menu. |
| Page introuvable | `not-found.tsx` de l'espace → `<EcranIntrouvable>` | Un 404 hors coquille qui renvoie à « Mes espaces ». |

## 5. Navigation

- Les quatre espaces ont la même structure : menu bleu nuit à gauche (248 px, entrées de 46 px en 16 px, maison au
  crépuscule au pied), en-tête blanc, bandeau de page, contenu. Sur téléphone : barre basse de quatre entrées et bouton
  « Menu ».
- Au pied du menu, la pastille « Mon compte » (`PastilleCompte`) mène aux réglages du compte ou de l’entreprise. Dans
  l’en-tête du propriétaire et de l’agence, un raccourci mène aux messages ; chez le propriétaire, la cloche mène à
  « À faire ». Leurs compteurs sont ceux du menu.
- Les photos de saison restent aux pages publiques et à l’accueil de l’agence ; les menus, les bandeaux des espaces et les
  portes d’entrée (connexion, inscription) gardent la même image toute l’année.
- L'entrée active porte un **liseré champagne**.
- Une page servie hors d'un espace (conditions, confidentialité, aide, compte, quittance, outils, journal) affiche
  le bandeau **« Revenir à mon espace… »** dès que l'on vient d'un espace (`ContinuiteEspace`, layout racine). Les
  appels « Se connecter » et « Créer mon compte » s'effacent alors. Un bloc d'appel à l'inscription porte
  l'attribut `data-appel-inscription` pour suivre la même règle. Le bandeau ne nomme jamais la marque : le locataire
  d'une agence en marque blanche ne lit pas « Gerimmo ».
- Une erreur ou une page introuvable **dans** un espace garde sa coquille (menu, en-tête, marque) et ramène à
  l'accueil de cet espace. Une adresse inexistante sous un espace affiche la page 404 commune, dont le geste mène
  lui aussi à l'accueil de l'espace.

## 6. Mouvement : ce qui est en place

| Effet | Où | Détail |
|---|---|---|
| Arrivée d'un écran | Contenu des quatre espaces | **Aucune animation.** Un fondu rendait le texte semi-transparent un quart de seconde : contraste insuffisant, contrôles d'accessibilité faussés. Le contenu arrive net. |
| Retour au toucher | Tous les boutons | Enfoncement d'un pixel. |
| Survol d'une carte-lien | Cartes cliquables | Élévation de 2 px, ombre `--ombre-2`. |
| Entrée active du menu | Quatre menus | Fond et liseré en transition. |
| Focus d'un champ | Tous les champs | Contour bleu nuit et halo champagne. |
| Valeur qui change | `ValeurVivante` | Halo champagne d'une seconde, annoncé aux lecteurs d'écran. |
| Fenêtres, tiroirs, notifications, jauges | Composants `ui` | Animations existantes, conservées. |

Tout s'éteint sous `prefers-reduced-motion: reduce`.

## 7. Accessibilité (WCAG 2.2 AA)

- Texte : 4,5:1 au moins. Contour des champs : 3:1.
- Focus toujours visible : anneau de 3 px, champagne foncé sur clair, champagne vif sur le bleu nuit.
- Cibles tactiles : 44 px (boutons, liens de menu, lignes qui déplient, bouton de recherche).
- Aucun libellé sous 12 px. Exceptions tenues : pastilles de compteur, raccourcis clavier, libellés de la barre basse du téléphone.
- Un `h1` par écran, puis des `h2` : pas de saut de niveau.
- Le nom accessible d'un bouton contient son libellé visible.
- L'information ne passe jamais par la couleur seule.

## Liste et fiche (30/12/2026)

`components/liste-fiche.module.css` porte le dessin commun des listes du propriétaire : un tableau à gauche, la fiche de la
ligne choisie à droite, des filtres qui comptent, une recherche. Biens et locations et Personnes l'utilisent ; une nouvelle
liste le reprend au lieu de le redessiner.

- Toute la ligne se clique, le nom reste le vrai bouton ou le vrai lien (clavier, nouvel onglet).
- L'état se lit en mot et en couleur (`data-ton` : `bon`, `attente`, `urgent`), jamais en couleur seule.
- Sous 960 px, la fiche passe sous le tableau (Biens et locations) ou le nom mène à la page entière (Personnes).
- Une lecture en échec se dit (« Non lu »), elle ne devient ni zéro ni « À jour ».

## Deux densités (30/12/2026)

- Au doigt (téléphone, tablette) : texte courant 16 px, cibles de 44 px. C'est la règle par défaut.
- À la souris (`(min-width: 641px) and (hover: hover) and (pointer: fine)`) : texte courant 14 px, appui 13 px, mentions 12 px,
  gestes de 32 px. Le réglage tient dans `jetons.css` (taille de la racine, `--cible-tactile`, marges). Un composant n'ajoute
  un bloc à la souris que pour ses propres espacements.
- Le site public (`.site-public`) garde 16 px à la souris : on le lit, on n'y travaille pas. Ses extraits de l'application
  (`apercus-produit.tsx`) sont dessinés avec les jetons et portent la mention « données fictives ».
- Un choix court (type, période, vue) prend la forme d'onglets groupés sur fond gris, l'onglet actif en blanc. À la souris,
  un onglet mesure 26 à 32 px dans un rail d'environ 34 px (au-dessus des 24 px de WCAG 2.2, critère 2.5.8).
- Une animation automatique s'arrête avant cinq secondes (WCAG 2.2.2) : deux pulsations de 2,4 s au plus.
- Une page à deux temps utilise `.deux-colonnes` (contenu, puis ce qui l'accompagne) ; les accueils du locataire et de
  l'artisan utilisent `.loc-accueil`.
