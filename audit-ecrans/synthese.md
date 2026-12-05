# Audit des écrans — synthèse Claude + Codex (04/12/2026, version 1.8)

> Sources : `claude.md` (version 3 et ajouts du soir, sur la branche `claude/inspiring-faraday-nz2i4q`) et
> `codex.md` (PR brouillon #412, tête `20b54d41`). Les deux audits ont été faits **chacun sur son propre banc**,
> avec des données fictives différentes (Karim Benali chez Claude ; Claire Moreau, Hugo Gauthier, Éloïs chez Codex).
> Un constat vu par les deux, sur deux jeux de données, est donc solide.

## En deux phrases

Les deux audits arrivent au même diagnostic : les écrans sont soignés mais **mettent en avant la mauvaise action ou
cachent l'essentiel** — clôturer un incident qui attend une décision de devis, des compteurs qui ne disent pas la
même chose, un retard qui ne se lit qu'à la couleur, des zéros répétés. Claude a en plus vérifié trois actions de bout
en bout (loyer reçu, incident jusqu'à la clôture, départ) et trouvé des risques sur l'argent : un devis accepté en
un clic, des travaux déclarés faits avant le rendez-vous, un décompte de sortie qui part d'un dépôt à 0 €.

## Comment lire

- **Vu par** : C = Claude, X = Codex, C+X = les deux.
- **Vérifié par l'autre** : « reproduit » (refait sur l'autre banc), « preuve lue » (capture de l'autre regardée),
  « même cause » (même défaut trouvé indépendamment), « confirmé dans le code » (le code produit bien ce que la
  capture montre, sans l'écran rejoué), « non rejoué » (état absent de l'autre banc), « non reproduit » (cherché, pas
  trouvé : plausible avec d'autres données).
- **Priorité** : définition de Claude (bloquant = le rôle prend une mauvaise décision ou ne voit pas l'essentiel).
  Codex réserve « bloquant » à un parcours impossible : il n'en a donc aucun ; ses « importants » sont repris tels
  quels sauf mention.

## Liste unique par priorité

### Bloquant

| # | Rôle, écran | En une ligne | Vu par | Vérifié par l'autre |
|---|---|---|---|---|
| 1 | Propriétaire, À faire et tableau de bord | Sur un incident qui attend une décision de devis, l'action mise en avant est de **clore** : bouton « Clore ou confier » (P-19, il ne peut confier à personne) et gros bouton « Clôturer l'incident » dans le volet prioritaire (PRO-07). Même famille que la photo du dirigeant | C+X | même cause ; preuve de Codex lue |
| 2 | Propriétaire, tableau de bord et À faire | Plusieurs compteurs pour la même liste : 24, 20, 2, 5 chez Claude ; 15, 13, 3 chez Codex (P-20, PRO-10) | C+X | même cause |
| 3 | Propriétaire, tableau de bord et À faire | Un retard de 39 jours se distingue d'une échéance future par la couleur seule ; même icône pour toutes les tâches (P-30, P-31, PRO-03) ; le mot « CRITIQUE » de la fenêtre d'alerte est à 3,99:1, sous le seuil de 4,5:1 (PRO-05) | C+X | PRO-05 reproduit (3,99:1, 12 px) |
| 4 | Propriétaire, Finances | Les impayés (1 680 € + 560 €) ne sont résumés nulle part (P-13) | C | non rejoué par Codex |
| 5 | Propriétaire, Biens et fiche de l'immeuble | La liste ne dit ni qui détient le bien (SCI), ni l'occupation, ni l'impayé ; l'immeuble de la SCI ne la nomme pas ; un lot « Disponible » sous « aucun lot ne peut passer en disponible » (P-08, P-09, PRO-11) | C+X | PRO-11 : même cause (c'était « à confirmer » chez Claude, confirmé) |
| 6 | Locataire en colocation, accueil, paiements, logement | Ne sait pas qu'il a deux colocataires ni que le reste dû est commun (L-01) | C | non rejoué par Codex |
| 7 | Locataire parti, accueil et paiements | « Votre bail n'est pas encore actif » à quelqu'un qui est parti et doit 560 € (L-06) ; « votre dépôt de 0,00 € doit vous être restitué » et des écarts d'état des lieux jamais saisis (LOC-04) | C+X | même famille ; revu à 22 h 31 : l'accueil reste « pas encore actif » même après la finalisation du décompte, que la locataire ne trouve que dans « Paiements » |
| 8 | Propriétaire qui démarre, tableau de bord | « Loyers du mois » dit zéro cinq fois ; « Patrimoine » en grand cadre vide (P-33, PRO-01) | C+X | même cause |

### Important

| # | Rôle, écran | En une ligne | Vu par | Vérifié par l'autre |
|---|---|---|---|---|
| 9 | Propriétaire, incident | « Retenir ce devis » engage 203,50 € en un clic, sans rappel ni message ; refuser demande deux temps (P-42) | C | action faite par Claude |
| 10 | Propriétaire, incident | Travaux déclarés faits 11 jours avant le rendez-vous convenu, sans alerte avant la clôture (P-44) | C | action faite par Claude ; l'alerte existe bien au moment de valider la facture (vérifié à 21 h 39) : le risque porte sur la clôture, pas sur l'argent |
| 11 | Propriétaire, départ | Décompte de sortie parti d'un dépôt à 0 € alors que le bail prévoit 640 €, sans avertissement (P-46) ; loyer de décembre pas encore échu appelé « impayé » (P-47) | C | action faite par Claude ; **P-46 revu à 22 h 31 sur un second bail, jusqu'à la finalisation** : la fenêtre « le décompte est figé, pas de rectificatif » ne rappelle pas les 520 € de dépôt prévus au bail. Claude propose de le passer en **bloquant** (argent, irréversible) |
| 12 | Artisan, facture | « l'agence le lira » alors que le client est un propriétaire direct (A-06) | C | — |
| 13 | Propriétaire et locataire, partout où s'affiche le bailleur | Le nom interne « Parc de Karim Benali » / « Parc de Hugo » sert d'identité : chez l'artisan, sur la quittance, sur le reçu du locataire (A-01, LOC-06) | C+X | même cause (vu sur la quittance du banc de Claude) |
| 14 | Propriétaire, Documents | « Aucun document » alors que 53 quittances existent ; le locataire les voit, lui (P-28) | C | — |
| 15 | Propriétaire, tableau de bord à 768 px | Loyers écrasés sur 15 lignes, Patrimoine et Locations hauts et vides (P-01, P-40, PRO-02) | C+X | même cause |
| 16 | Propriétaire, essai terminé | « Lecture seule » affiché, mais l'accueil propose toujours ses cinq actions rapides (ajouter un bien, créer une location, ajouter une opération, déclarer un incident, ajouter un document) et « Reprendre le bail » ; « Ajouter un bien » ouvre l'assistant complet (PRO-06) | X | reproduit, et plus large (`captures-claude/PRO-06-rejoue-accueil-essai-termine-390.png`) |
| 17 | Propriétaire, bail commun à 390 px | Le nom du colocataire coupé par « Départ du colocataire » (PRO-08) | X | non reproduit (noms courts chez Claude) : plausible |
| 18 | Propriétaire, Documents et Personnes à 390 et 768 px | Filtres en ruban coupé au bord : on ne voit pas qu'il y a d'autres biens (PRO-12) | X | reproduit (358 px visibles pour 1 077 px de boutons) |
| 19 | Propriétaire, bail | Le propriétaire lui-même, sa SCI, d'autres locataires proposés comme garants ; « Couvre le locataire » ressemble à un choix (P-14, PRO-09) | C+X | même cause |
| 20 | Locataire d'une chambre | La fiche décrit tout le logement ; la chambre n'est jamais nommée (L-08, LOC-02) | C+X | même cause |
| 21 | Locataire, Mes demandes ; propriétaire, Incidents | Deux incidents en cours, aucune carte ne dit lequel ; l'action à faire après l'information (LOC-01). Chez le propriétaire aussi : deux lignes « Fuite / robinetterie · Maison entière » identiques, la pièce (cuisine, salle d'eau) n'apparaît pas | X | reproduit chez les deux rôles (`captures-claude/LOC-01-rejoue-deux-incidents-meme-nom-1440.png`) |
| 22 | Locataire, bail en préparation | « Préférez Signaler un problème » mène à « nécessite un bail actif » (LOC-03) | X | confirmé dans le code (le conseil s'affiche dès que le compte est actif, sans regarder l'état du bail) |
| 23 | Locataire, Mes documents | Deux cartes « attestation d'assurance à déposer » sans dire si un dépôt suffit (LOC-05) | X | confirmé dans le code (la pièce demandée et la carte assurance ne se connaissent pas) |
| 24 | Artisan, Aujourd'hui | « Rendez-vous à fixer » sur une mission déjà commencée ; on lui redemande la photo déjà envoyée (AR-D01) | X | preuve lue |
| 25 | Artisan, fiche en attente et facture à 390 px | Deux encarts jaunes avant le geste utile (AR-D02) ; le solde de la facture relégué en bas (AR-D04) | X | confirmé dans le code : en attente, l'en-tête annonce la validation et renvoie à « Mes attestations » sans lien, puis l'accueil ajoute « Il vous manque : … » avec « Voir le détail » vers l'entreprise (AR-D02) ; sur une facture, les liens « Clients externes » et « Nouveau chantier et devis » passent avant la carte du solde (AR-D04). Mon banc n'a ni artisan en attente ni facture externe |
| 26 | Propriétaire, Reprendre mes comptes | « agence = votre gestionnaire / proprietaire = vous » (P-17) | C | — |
| 27 | Propriétaire, divers | P-02 trois mots pour la même liste ; P-10 logement par chambres « Loué » avec une chambre vide ; P-11 textes techniques du bail ; P-12 référente absente des colocataires ; P-16 logement vide proposé en meublé ; P-21 13 lignes DPE identiques, alerte critique à 2 800 px sur téléphone ; P-22 un état écrit de trois façons ; P-23 Personnes sans logement ni dette ; P-24 « 8 biens » pour 5 ; P-32 volets bruts ; P-34 guide de démarrage caché ; P-39 restitution du dépôt cachée | C | — |
| 28 | Locataire | L-02 montant coupé à 390 px ; L-04 « aucun versement de dépôt enregistré » | C | — |
| 29 | Super admin | S-01 « le rôle est indiqué » sans le rôle ; SA-01 l'action arrive sous le premier écran ; SA-02 chiffres seuls dans l'en-tête à 390 px ; SA-03 en-tête sur deux rangs à 768 px ; SA-05 « 1 blocage » sans lien vers le dossier ; SA-06 « État confirmé par Stripe » alors que c'est le dernier état connu ; SA-07 et SA-08 la santé des services mélange ce qui est à faire et ce qui est à configurer | C, X | **reproduits sur le banc de Claude** (5 écrans × 3 largeurs, premier écran seulement) : SA-01 (« À traiter » tout en bas à 1440 × 900, sous le premier écran à 390), SA-02 (« 3 » jaune seul puis cloche « 1 » à 390), SA-03 (en-tête de 131 px sur deux rangs à 768, contre 64 et 73 px), SA-04 (trois liens vers `/admin/devis` ; l'onglet dit aussi « Développement territorial » et le titre « Développement commercial »), SA-06 (« État confirmé par Stripe »), SA-07 (« bloqués » dit à la fois la protection et 2 courriels), SA-08 (20 points ; 39 volets tous titrés « Détails techniques »). SA-05 en partie : 0 blocage sur mon banc ; le chiffre est un lien, mais vers toute la liste (`#demandes`), pas vers le blocage |
| 30 | Propriétaire, départ | Pour un bail terminé le 31/10, « Remise des clés » proposée au 04/12 (le jour même) : le délai légal en découle (P-50) | C | action faite par Claude (22 h 31) |
| 31 | Propriétaire, Alertes | Au clavier, le focus se perd à l'ouverture de « J'ai reçu le loyer » ; un lecteur d'écran n'annonce rien (P-52) | C | essai clavier de Claude (23 h 24) ; les fenêtres « Tout mon logement » et « Finaliser le décompte » sont, elles, exemplaires |
| 32 | Tous les rôles, toute page privée | Pendant une panne, la personne est renvoyée à la connexion comme si sa session avait expiré, sans un mot sur la panne (T-01) ; la page de connexion, elle, dit bien « le service ne répond pas » | C | essai de panne de Claude sur le banc local (00 h 14) ; le double envoi de « Signaler un problème » sous réseau lent est, lui, bien bloqué |
| 33 | Locataire parti, Mes documents et Mon logement | On lui demande de « déposer » son assurance habitation ; « votre logement apparaîtra après l'activation du bail » (L-13, même cause que L-06 : seul un départ individuel ferme les dépôts) | C | vu à 768 px par Claude (01 h 04) ; cause lue dans le code |

### Confort

LOC-07 (onglet « Historique » coupé dans la fenêtre du logement à 390 px, « Fin : Non renseignée » pour un bail meublé
en cours) : reproduit chez Claude (`captures-claude/LOC-07-rejoue-fenetre-meuble-390.png`).

Claude : P-03, P-04, P-06, P-07, P-15, P-18, P-25, P-26, P-27, P-35, P-36, P-37, P-38, P-41, P-43, P-45, P-48, P-49 (conseil « contrôlez avant de valider » resté sur une facture réglée), P-51 (le propriétaire ne sait pas que le décompte est déjà visible chez le locataire), L-03,
L-05, L-07, L-09, L-10, A-02, A-03, A-04, A-07, A-08 (« 1 facture à valider » chez l'artisan qui attend son client), L-12 (deux messages pour la même coupure réseau), L-11 (« attestation de bon paiement… du bail en cours » chez une locataire partie), S-02, S-03, S-06. Codex : PRO-04 (même famille que P-32), LOC-07,
AR-D03, AR-D05, SA-04, et les « autres détails » de la partie locataire.

## Écartés (faux défauts, causes trouvées)

- **L-03** (quittances « en préparation » chez la locataire) : l'espace du propriétaire avait été créé sans e-mail
  dans le banc de Claude ; l'inscription réelle l'enregistre toujours. Après correction, 6 quittances visibles.
- **Créneau « 10 h – 12 h » au lieu de « 9 h – 11 h »** : navigateur d'essai réglé à l'heure UTC. Refait à l'heure
  de Paris : identique chez les trois rôles.
- **S-05** (bulle d'aide du super admin sur le contenu) : artefact de la capture pleine page.

## Ce que chacun a vu que l'autre n'a pas vu

- **Codex n'a pas vu P-19** (« Clore ou confier »), alors qu'il a ouvert la même fenêtre : il a vérifié que « Confier
  à » avait disparu, pas le libellé du bouton qui l'ouvre. C'est exactement le défaut de la photo du dirigeant, sur un
  autre écran. Il a en revanche trouvé PRO-07, le même défaut sur le tableau de bord.
- **Claude n'a pas vu** : l'essai terminé (PRO-06), deux incidents chez un même locataire (LOC-01), le bail en
  préparation côté locataire (LOC-03, LOC-05), l'artisan non validé (AR-D02, AR-D05), et la plupart des écrans
  « Santé » et « Assistance » du super admin (SA-01 à SA-08). Ces états n'existaient pas sur son banc.
- **Seul Claude a fait des actions de bout en bout** (loyer reçu, incident jusqu'à la clôture, facture de l'artisan
  jusqu'au règlement déclaré, restitution du dépôt jusqu'au décompte finalisé et lu par la locataire partie). Codex les a laissées hors de son périmètre (« les clics qui écrivent n'ont pas été confirmés »).

## Ce qui reste non testé par les deux

Agent et agence (hors périmètre) ; un vrai lecteur d'écran, et le clavier seul sur les fenêtres autres que les trois
essayées par Claude (la réduction des animations est vérifiée) ; un vrai téléphone ; la panne partielle (connexion valide, données illisibles).

## Prochaine étape proposée au dirigeant

Corriger d'abord les bloquants 1 à 3 (ce sont les défauts de ses photos, trouvés par les deux), puis 9 à 11 (argent),
puis 12 et 13 (vocabulaire d'agence et nom interne « Parc de … »). Rien n'est corrigé ni publié sans son accord.
