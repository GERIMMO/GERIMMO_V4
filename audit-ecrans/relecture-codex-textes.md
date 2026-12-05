# Relecture de la branche Codex « textes essentiels » (05/12/2026)

## Deuxième relecture — commit `bfda5a5b` (05/12, 15 h)

Codex a ajouté **un seul commit** (`bfda5a5b`, 14 fichiers) : les trois corrections de l'audit sont terminées. Ni PR,
ni fusion, ni mise en ligne.

**Verdict : les trois corrections sont bonnes, mais la branche ne peut toujours pas être fusionnée telle quelle.** Les
neuf textes de « À remettre en clair » (plus bas) et les points « Plus légers » n'ont pas été touchés : aucun des
fichiers concernés n'a changé depuis `b69645ec`. Par exemple, « le fichier est retiré trois ans après la fin du bail »
reste caché chez le locataire, et la facturation de l'artisan dit toujours « Les virements se font hors de Gerimmo ».

Essai à l'écran sur le banc de Claude (comptes fictifs, heure de Paris) à 1440, 768 et 390 px. Pour le n° 1, un devis
fictif de 187 € a été posé sur un incident de test et son alerte passée en « critique » pour qu'elle monte sur
l'accueil ; tout a été remis en place après l'essai.

| N° | Vu à l'écran | Verdict |
|---|---|---|
| 1 | **Accueil**, volet « Réception des loyers et demandes prioritaires » : l'incident n'offre plus que « Examiner le devis reçu » (en premier) et « Ajouter une photo ». Le bouton « Clôturer l'incident » a disparu. Le clic ouvre l'incident sur l'onglet « Devis et facture », avec « Examiner le devis » visible. **À faire** : « Clore » (2 fois) et « Traiter » (4 fois), plus de « Clore ou confier ». La fenêtre n'a plus « Confier à » ni « confiée à ». Si les devis ne peuvent pas être lus, aucune clôture rapide n'est proposée. [Accueil](captures-claude/codex-bfda5a5b-n1-examiner-le-devis-accueil-390.png), [après le clic](captures-claude/codex-bfda5a5b-n1-apres-clic-1440.png), [fenêtre](captures-claude/codex-bfda5a5b-n1-fenetre-sans-confier-390.png) | **Bon.** Détail : à 1440 px, la liste des devis reste sous le premier écran (le lien vise `#devis-recus`, mais le volet ne défile pas jusque-là) ; le bouton « Examiner le devis » est, lui, visible. |
| 8 | Patrimoine et Locations réunis dans une seule carte de 147 px de haut : « 5 biens · 8 lots », « 8 contrats · 7 lots occupés ». Chez le propriétaire qui démarre : « 1 bien · 1 lot », « 0 contrat · 0 lot occupé ». Rien ne déborde, aux trois largeurs. [Propriétaire actif](captures-claude/codex-bfda5a5b-n8-patrimoine-compact-1440.png), [propriétaire qui démarre](captures-claude/codex-bfda5a5b-n8-proprietaire-qui-demarre-768.png) | **Bon.** |
| 28 | Colocataire sans versement enregistré : « Dépôt de garantie 1 650,00 € · Montant prévu au bail », puis « Le dépôt de garantie est restitué dans un délai maximal d'un mois… ». [Capture](captures-claude/codex-bfda5a5b-n28-depot-prevu-au-bail-390.png) | **Bon.** |

**Contrôles** : les 5 fichiers de tests modifiés par Codex passent (107 tests). Relecture automatique du code des
fichiers changés : sans erreur. Construction de l'application : réussie.

**Avec la branche de Claude** : deux petits conflits (`alertes/liste-alertes.tsx`, `alertes/modale-alerte.tsx`). Les deux
branches avaient ajouté la même règle (« confier » seulement à plusieurs). On gardera la version de Codex, qui exclut
aussi les alertes informatives, avec le retard écrit en mots de Claude (P-30). À régler en réunissant les deux branches.

**Effet sur la suite** : le point 1 de « À décider » est terminé par Codex. Le point 5 l'est à moitié : les zéros et
les cadres vides sont réglés (P-33, PRO-01), mais pas les compteurs qui se contredisent (P-20). Le n° 28 de la liste
est terminé (L-02, L-04).

**Message proposé pour Codex** (inchangé sur le fond) :

> Sur `codex/textes-essentiels-20261205` (après `bfda5a5b`) : les trois corrections sont bonnes, garde-les. Il reste à
> faire ce que demande `audit-ecrans/relecture-codex-textes.md` (branche `claude/inspiring-faraday-nz2i4q`) : remettre en
> texte visible les neuf points de « À remettre en clair », corriger les points « Plus légers », et rétablir les tests
> qui vérifiaient ces textes. Pousse sur ta branche, sans PR, sans fusion, sans déploiement, et donne le nouveau commit.

## Première relecture — commit `b69645ec`

Branche `codex/textes-essentiels-20261205`, commit `b69645ec`, partie de `main` (`7aa99a2b`). 92 fichiers, environ
990 lignes ajoutées et 440 retirées. Ni PR, ni fusion, ni mise en ligne. Aucune migration ni dépendance touchée.

### Verdict

**Ne pas fusionner en l'état.** Les trois corrections de l'audit sont bonnes et vérifiées à l'écran. Mais
l'allègement général cache derrière des ⓘ des informations qu'il faut voir sans cliquer : la durée de conservation
des documents, la raison d'un nouveau lien de mot de passe, ce que l'autre partie lira. Deux phrases deviennent aussi
inexactes. Le plus simple : garder les trois corrections et le composant ⓘ, et remettre en clair les textes listés
plus bas.

### Contrôles

- Relecture automatique du code : sans erreur. Types : sans erreur. Construction de l'application : réussie.
- Tests unitaires : voir le résultat en fin de page.
- Essai à l'écran sur le banc de Claude (comptes fictifs, navigateur en français, heure de Paris), à 390 et 1440 px.
  Pour le point 1, un devis fictif de 187 € a été posé sur un incident de test, puis retiré après l'essai.
- Lecture complète du changement par un second relecteur (agent de Claude). Les constats marqués « vu par Claude »
  ont été revérifiés dans le code ou à l'écran.

### Les trois points de l'audit

| N° | Vu à l'écran | Verdict |
|---|---|---|
| 1 | Incident avec un devis reçu : « Ce qu'il vous reste à faire · Devis reçu · 187,00 € TTC · **Examiner le devis →** · Valable jusqu'au 20/12/2026 ». Le clic ouvre la liste des devis, à 390 comme à 1440. | **Bon.** Restent, comme Codex le dit : « Clore ou confier » dans À faire, et le bouton « Clôturer l'incident » plus bas dans la fiche. |
| 8 | Propriétaire qui démarre : « Aucun loyer attendu en décembre 2026. » à la place des cinq zéros. | **Bon.** Mais chez un propriétaire actif, deux « reçu » différents se suivent (« Reçu 1 880,00 € » puis « 2 720,00 € reçus ce mois-ci ») : la précision « toutes échéances confondues » est passée dans l'ⓘ. Même famille que le n° 2 de la synthèse (compteurs qui se contredisent). |
| 28 | « Mes paiements » du colocataire à 390 px : montants entiers, pastille « Paiement partiel » en dessous, rien ne déborde. | **Bon.** |

### À remettre en clair avant fusion

Du plus grave au moins grave.

1. **Locataire, « Mes documents » et « Mes paiements »** : « le fichier est retiré trois ans après la fin du bail ;
   enregistrez-les en PDF » n'est plus que dans un ⓘ. C'est une information de conservation, avec un geste à faire.
   (`locataire/[orgId]/documents/page.tsx:227`, `loyers/page.tsx:335`) — vu par Claude.
2. **Mot de passe oublié, après confirmation de l'adresse** : la raison (« un mot de passe choisi avant cette
   confirmation ne permet plus d'entrer ») a disparu du texte visible. La personne essaiera son ancien mot de passe.
   (`mot-de-passe-oublie/page.tsx:24`, `formulaire-reinitialisation.tsx:43`) — vu par Claude.
3. **Facturation de l'artisan** : « c'est une déclaration de sa part, pas un virement de Gerimmo » devient « Les
   virements se font hors de Gerimmo ». C'est inexact, car un client peut déclarer un chèque, et la notion de
   déclaration disparaît. Le test a été modifié pour suivre la nouvelle phrase. (`artisan/facturation/page.tsx:75`) — vu par Claude.
4. **Accueil du propriétaire** : remettre « toutes échéances confondues » à côté des encaissements du mois (voir point 8
   ci-dessus). (`accueil-proprietaire.tsx:151-156`) — vu par Claude à l'écran.
5. **Déclarer un incident** : on ne voit plus que le locataire suivra l'incident et lira la description. L'ⓘ est
   repoussé au bord droit, loin du titre. (`incidents/nouveau/page.tsx:107`)
6. **Mandats** : ce que reçoit le propriétaire mandant et l'endroit où agir passent dans l'ⓘ ; « n'accède pas à
   l'application depuis ce parcours » laisse croire qu'un autre accès existe. (`mandats/page.tsx:145-146`)
7. **Contact du locataire** : « pour un problème dans le logement, préférez Signaler un problème » devient un lien seul.
   (`locataire/[orgId]/contact/page.tsx:100-106`)
8. **Super admin** : sur Santé, la limite « ne teste pas un paiement, un e-mail ou une signature » n'est plus visible, et
   la phrase visible promet davantage (`admin/sante/page.tsx:205`). Sur la fiche d'une organisation, la journalisation
   des entrées dans un espace client (conservée trois ans) passe dans un ⓘ (`admin/organisations/[orgId]/page.tsx:194,220`).
9. **Pages publiques et ⓘ en général** : le contenu d'un ⓘ n'existe pas dans la page tant qu'on ne l'a pas ouvert. Il
   est donc absent sans JavaScript, à l'impression, dans la recherche de la page et pour les moteurs de recherche. Sur
   l'accueil public, « le réseau grandit avec ses inscrits » n'est plus lisible d'emblée ; sur le comparateur
   GLI/Visale, « le taux saisi n'est qu'un point de départ, comparez les contrats » est retiré.

### Plus légers

- **Plusieurs devis** : « Première échéance : » désigne une fin de validité, alors qu'« échéance » veut dire loyer
  partout ailleurs. Le bandeau compte les devis encore valables, la liste compte tous les devis déposés : le test de
  Codex produit lui-même « Devis reçu · 145 € » au-dessus de « 2 devis reçus ».
- **« Réponse attendue avant le … »** : la date peut être déjà passée sans que rien ne le dise.
- **Attestation de l'artisan** : « c'est cette date qui fait foi » passe dans un ⓘ ; une règle de mise en page devient
  inutile et laisse une moitié de ligne vide sur ordinateur.
- **ⓘ éloignés de ce qu'ils expliquent** : comptabilité (« Ce que comptent ces totaux » devient un texte inerte suivi
  d'un bouton nommé autrement), incident du locataire, compte, encaissements du propriétaire.
- **Textes incohérents** : « vacance locative » dans un message d'erreur, « Mois sans locataire par an » dans le champ ;
  « Examiner le devis », « Examiner les devis reçus » et « Examiner le devis reçu » selon l'écran ; « en décembre
  2026 » sur l'accueil, « ce mois-ci » sur la page des biens.
- **Statistiques** : le mot « imputation » est retiré, avec le commentaire de la refonte du 20/11 qui disait « Le mot du
  métier garde sa place » — vu par Claude.
- **Tests** : plusieurs vérifient désormais que les textes sont absents, ce qui fige leur masquage. Le contenu des ⓘ
  n'est ouvert et vérifié que pour deux d'entre eux.

### Ce qui est bien fait

- Le composant ⓘ : vrai bouton de 44 px, nom accessible, fenêtre titrée ; Échap rend le focus au bouton (vérifié à
  390 et 1440 px). Sur 75 usages, aucun n'est placé dans un lien ou un bouton.
- Les mentions lourdes restent visibles : LMNP, prix de la page Tarifs, contenu légal du générateur de quittance,
  conservation six mois des signalements.
- Aucun lien ni aucune ancre cassés.

### Message proposé pour Codex

> Lis `audit-ecrans/relecture-codex-textes.md` sur la branche `claude/inspiring-faraday-nz2i4q`. Sur ta branche
> `codex/textes-essentiels-20261205` : garde les trois corrections (n° 1, 8, 28) et le composant ⓘ ; remets en texte
> visible les neuf points de « À remettre en clair » ; corrige les points « Plus légers » ; rétablis les tests qui
> vérifiaient ces textes. Pousse sur ta branche, sans PR, sans fusion, sans déploiement, et donne le nouveau commit.

### Résultat des tests unitaires

**13 055 tests réussis.** Les 20 fichiers en échec viennent de l'environnement de Claude, pas du changement :
- 14 exigent une base de données de test isolée, que ce banc ne fournit pas (« Base fictive isolée obligatoire », etc.) ;
- 4 ne trouvaient pas le navigateur. Relancés avec le bon chemin, 2 passent (dont la réduction des animations). Les 2
  autres (accueil et console du dirigeant, des écrans que Codex a modifiés) imposent un navigateur absent ici : ils
  restent à confirmer par le contrôle automatique de GitHub, à l'ouverture d'une PR.
