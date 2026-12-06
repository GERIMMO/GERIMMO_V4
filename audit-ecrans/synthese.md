# Audit des écrans — synthèse Claude + Codex (06/12/2026, version 3.3, PR #413 : dernier point de Codex corrigé)

> Sources : `claude.md` (version 3 et ajouts de la nuit, sur la branche `claude/inspiring-faraday-nz2i4q`) et
> `codex.md` (PR brouillon #412, tête `bafb5d49`, poussée le 05/12 à 10 h 44 : mission 2, contre-vérifications). Les deux audits ont été faits
> **chacun sur son propre banc**, avec des données fictives différentes (Karim Benali chez Claude ; Claire Moreau,
> Hugo Gauthier, Éloïs chez Codex). Un constat vu par les deux, sur deux jeux de données, est donc solide.

## En deux phrases

Les écrans sont soignés et les parcours marchent de bout en bout (loyer reçu, incident jusqu'à la clôture, facture de
l'artisan jusqu'au règlement, départ jusqu'au décompte lu par le locataire parti), mais ils **mettent en avant la mauvaise
action ou cachent l'essentiel** : « clore » un incident qui attend un choix de devis, des compteurs qui se contredisent,
un retard qu'on ne lit qu'à la couleur, des impayés résumés nulle part, un locataire parti à qui l'on dit que son bail
« n'est pas encore actif ». Les vrais risques sur l'argent sont peu nombreux et petits à corriger : un devis accepté en
un clic, et un décompte de sortie figé sur un dépôt à 0 € alors que le bail en prévoit un. Le 05/12, Codex a refait
chacun de ces points sur ses propres données : tous se confirment, sauf la panne, qu'il n'a pas essayée.

## Corrigé le 05/12 après-midi (étape 2 du plan)

Plan accepté par le dirigeant : « Ok pour le plan ». P-46 passe donc en **bloquant**. Pendant que Codex reprend sa
branche de textes, Claude a corrigé les points qui ne touchent pas les fichiers de Codex. Tout est sur la branche
`claude/inspiring-faraday-nz2i4q` : **rien n'est fusionné ni publié**. Chaque point a été essayé à l'écran sur le banc
de Claude (comptes fictifs, heure de Paris) à 1440, 768 et 390 px, avec des tests automatiques qui échouent sans la
correction.

| Point | Ce qui a changé | Preuve | Commit |
|---|---|---|---|
| **2 — Décompte sur un dépôt à 0 €** (P-46, bloquant) | Au-dessus du décompte : « Le bail prévoit 640,00 € de dépôt de garantie ; aucun versement n'est enregistré », avec un lien vers « Dépôt de garantie ». Dans la fenêtre « Finaliser », « Finaliser » reste grisé tant que la case « Je confirme que le locataire n'a versé aucun dépôt de garantie » n'est pas cochée. Le serveur refuse aussi sans cette case. | [rappel](captures-claude/corrige-P-46-rappel-du-depot-prevu-1440.png), [case à cocher](captures-claude/corrige-P-46-case-a-cocher-avant-finaliser-390.png) | `93b07a7f` |
| **6 — Retard lu à la couleur** (P-30, PRO-05) | Dans « À faire », chez le propriétaire : « En retard de 40 jours », « À faire avant le 31/12/2026 ». Les retards passent en tête, du plus ancien au plus récent. Le texte rouge est foncé : 7,29:1 dans la liste ; le mot « Critique » de la fenêtre passe de 3,99:1 à 6,13:1. | [liste](captures-claude/corrige-P-30-retards-en-mots-et-en-tete-1440.png), [fenêtre](captures-claude/corrige-PRO-05-critique-fonce-390.png) | `aebafaf4` |
| **8 — Liste des biens** (P-08, P-09) | Chaque bien dit « Détenu par SCI Les Tilleuls », « 4 lots · 3/4 loués », avec les pastilles « Impayé 840,00 € » et « Préavis · 1 lot ». L'immeuble nomme la SCI sous l'adresse, le lot impayé porte sa pastille, et le bandeau dit ce que la base bloque vraiment : « un lot en préparation ne peut pas passer en disponible ». | [liste](captures-claude/corrige-P-08-biens-detenteur-occupation-impaye-1440.png), [téléphone](captures-claude/corrige-P-08-biens-390.png), [immeuble](captures-claude/corrige-P-09-immeuble-sci-1440.png) | `febe1994` |
| **10 — Panne prise pour une déconnexion** (T-01) | Si le service de connexion ou la base ne répond pas : page « Gerimmo est momentanément indisponible. Votre session n'a pas été fermée et vos données sont conservées. », avec un bouton « Réessayer ». Essayé sur trois rôles (propriétaire, locataire, artisan), service arrêté puis base arrêtée. Au retour, la page revient sans reconnexion. Une session vraiment expirée renvoie toujours à la connexion. | [propriétaire](captures-claude/corrige-T-01-page-de-panne-proprietaire-1440.png), [locataire](captures-claude/corrige-T-01-page-de-panne-locataire-390.png), [artisan](captures-claude/corrige-T-01-page-de-panne-artisan-768.png) | `67dc0bd8` |
| **n° 34 — « 050 % »** | **Défaut des deux bancs, pas de la production** : le faux service local rend les nombres en texte, et le vrai service les rend en nombres. Correction gardée quand même : les parts s'additionnent en nombres et s'écrivent à la française (« 33,33 % », au lieu de « 33.33 % » en production). | essayé à 768 et 390 px (« quote-part cumulée 100 % ») | `be995e79` |
| **n° 35 — Mois en anglais** | « Décembre 2026 » chez le propriétaire et chez le locataire. Correction dans la base : elle demande une **migration**, à appliquer à la publication par le chantier GitHub, après la sauvegarde. La définition en production a été lue (lecture seule) : c'est la même que sur le banc. | [propriétaire](captures-claude/corrige-n35-mois-en-francais-proprietaire-1440.png), [locataire](captures-claude/corrige-n35-mois-en-francais-locataire-390.png) | `697a2e32` |

**À savoir sur ces corrections**

- **840 € et non 1 680 €** : la pastille compte ce qui est **échu et non payé**, comme « Loyers & charges ». Le loyer de
  décembre de Sarah Roux est dû le 5 : il n'est pas encore en retard aujourd'hui.
- **P-46 sur un bail déjà terminé** : la base refuse d'y enregistrer un dépôt. L'écran le dit (« Gerimmo ne permet plus
  d'enregistrer ce versement. S'il a été versé, ne finalisez pas et écrivez-nous depuis Aide et retours »). **Décision
  métier à prendre plus tard** : faut-il permettre d'enregistrer, après coup, un dépôt reçu au début d'un bail
  maintenant terminé ?
- **Reste du n° 35** : « Terme appelé » au lieu de « Échéance de loyer » n'est pas changé (vocabulaire, à voir avec
  les textes de Codex).
- **Nouveau, vu en vérifiant le n° 35** (n° 42) : dans l'historique du logement, « Incident clos » est suivi du code
  brut « resolu » au lieu de « Résolu ». La base renvoie le code ; l'écran ne le traduit pas. Petite correction, à
  faire à l'étape 3.
- **PRO-03** (« Échéance : 26/10/2026 » sur le tableau de bord) est dans un fichier que la branche de Codex modifie :
  repoussé à l'étape 3, pour éviter un conflit.

**Fait par Codex** (branche `codex/textes-essentiels-20261205`, commit `bfda5a5b`, relu et essayé à l'écran par Claude
le 05/12 à 15 h, voir `relecture-codex-textes.md`) : le **point 1** en entier (« Examiner le devis reçu » en premier,
« Clore » sans « confier » chez un propriétaire seul), la moitié du **point 5** (zéros et cadres vides : P-33, PRO-01) et
le n° 28 (L-02, L-04). **Mise à jour vers 15 h 30, commit `20ac2aad`** : les neuf textes cachés sont de nouveau
visibles (vérifié à l'écran à 1440 et 390 px) et les points « Plus légers » sont corrigés. Sa branche est bonne et peut
être réunie avec celle de Claude (quatre petits conflits, réglés par Claude à ce moment-là).

## Étape 3 (faite par Claude, 05/12 après-midi ; contre-vérification de Codex attendue)

Lancée sur « Oui, commence pendant que je transmets à Codex ». Tout est sur la branche de Claude, **rien n'est fusionné
ni publié**.

| Point | Ce qui a changé | État | Commit |
|---|---|---|---|
| **3 — Retenir un devis** (P-42) | « Retenir ce devis » ouvre une fenêtre : « Retenir le devis de … ? », le montant TTC, **qui paie** (« Vous (charge propriétaire) », le locataire…), puis « Annuler » ou « Confirmer ». Un message confirme ensuite le choix. | tests verts ; **vérifié à l'écran** (1440 et 390 px, devis fictif posé puis retiré ; « Annuler » ne change rien) [capture](captures-claude/p42-confirmation-390.png) | `b2c67eea` |
| **PRO-03** et **n° 42** | Tableau de bord : « En retard de 40 jours », « À faire avant le 31/12/2026 » au lieu de « Échéance : 26/10/2026 ». Historique du logement : « Résolu », « Bail meublé », « Échéance de loyer », « Virement » au lieu des codes. | tests verts ; **vérifié à l'écran** (1440 et 390 px : « En retard de 40 jours », « À faire avant le 31/12/2026 » ; l'historique dit « Résolu », « Échéance de loyer », « Virement », plus aucun code) [capture](captures-claude/pro03-accueil-1440.png) | `297f208f` |
| **4 — Locataire parti** (L-06, L-13) | **Cause trouvée dans la base** : la clôture du bail met l'accès du locataire en lecture seule, mais une invitation acceptée **après** la clôture ouvrait un accès complet sans bail en cours. Tous les écrans le prenaient alors pour un futur locataire. Corrigé dans la base : l'accès s'ouvre alors en lecture seule. Les écrans existants disent déjà « Votre bail est terminé », montrent le décompte et le dépôt, et ne demandent plus l'assurance. **Demande une migration** (à appliquer à la publication, après la sauvegarde). En production, aucun locataire n'est dans ce cas aujourd'hui (lecture seule). Mon banc y était arrivé par un raccourci de données ; le cas réel est l'invitation acceptée après la fin du bail. | 7 tests en base (dont retour arrière et rejeu) ; **vérifié à l'écran** (390 px) : accueil « Votre bail est terminé » et le décompte (560 € à régler), « Mon logement » et « Mes documents » sans phrase de futur locataire ni demande d'assurance [capture](captures-claude/l06-apres-accueil-390.png) | `6f620aaf` |
| **5 — Un seul compteur** (P-20) | L'accueil et « À faire » disent le même chiffre : **30** sur le banc (8 échéances de loyer, 12 sur les locations, 4 autres tâches, 6 alertes). « À faire » détaille ce chiffre et liste les 4 tâches qu'il ne montrait pas (préparer la location du studio, trois avis de taxe foncière). Si une lecture échoue, il dit « liste incomplète » au lieu de « rien à traiter ». | 30 tests verts ; **vérifié à l'écran** (1440, 768, 390 px) [accueil](captures-claude/p20-accueil-carte-390.png), [À faire](captures-claude/p20-a-faire-390.png) | `d23d86b3` |
| **7 — Impayés en tête de Finances** (P-13) | Nouveau bloc « Impayés à ce jour » en haut de Finances : qui doit, quel logement, combien, depuis quand, avec un lien vers le bail. Le locataire parti y figure (« bail terminé », « Repris au décompte de départ du 04/12/2026 »). Une échéance du jour n'est pas un retard. Le bloc suit le bien choisi. Sur le banc : **1 400 € en retard** (Marc Lefebvre 560 €, depuis 61 jours ; Sarah Roux 840 €, depuis 30 jours). | 10 tests verts ; **vérifié à l'écran** (1440, 768, 390 px) [capture](captures-claude/p13-impayes-390.png) | `e5d80f8c` |
| **9 — Votre colocation** (L-01) | Chez la colocataire : bloc « Votre colocation » (« Vous êtes 3 colocataires sur un seul bail », les noms, la part de chacun quand le propriétaire l'a saisie, un départ éventuel). Le reste dû est dit commun : « Il reste 600,00 € à régler **pour toute la colocation** », « Montant commun à toute la colocation ». La solidarité n'est dite que sous condition (« si votre bail contient une clause de solidarité… ») : Gerimmo n'enregistre pas cette clause. Rien pour un bail d'une seule personne, ni pour deux époux ou pacsés. Garants et coordonnées ne sont jamais montrés. **Demande une migration** (une fonction en lecture seule). | 5 tests en base (dont refus aux visiteurs, retour arrière, rejeu) et 6 tests d'écran ; **vérifié à l'écran** (1440, 768, 390 px) [bloc](captures-claude/l01-bloc-accueil-390.png), [paiements](captures-claude/l01-paiements-390.png) | `cc74c3ee` |

**Contre-vérification de Codex** (sur `955e0c4b`) : « Étape 3 à corriger avant intégration », quatre points. Sur
l'ordre « Ouvre une PR », Claude a réuni la branche de Codex (`88058480`, quatre conflits réglés), ouvert la
[PR #413](https://github.com/GERIMMO/GERIMMO_V4/pull/413), puis corrigé les quatre points dans cette PR :

| Point de Codex | Cause | Correction | Commit |
|---|---|---|---|
| **P-13** : après une cession, le même impayé de 640 € apparaît en nom propre **et** dans la SCI | Le bloc filtrait par « lots détenus dans l'année » : après une cession, le lot appartient aux deux | Chaque échéance impayée revient au détenteur du lot **à sa date**, comme dans le tableau des loyers. Une échéance du mois de la cession n'est attribuée à personne : elle s'affiche à part, « Impayés à rattacher », hors du total | `e064e637` |
| **L-01** : 730 € dus sur un bail personnel présentés comme une dette commune de la colocation | La mention suivait le premier bail lu, pas l'échéance affichée | « Pour toute la colocation » et « Montant commun » ne s'affichent que si toutes les échéances du montant sont celles du bail de colocation ; le bloc « Votre colocation » suit ce bail, quel que soit l'ordre | `1316a32c` |
| **Locataire parti** : une personne seulement **garante** d'un autre bail obtient un accès locataire complet | La règle comptait aussi les garants | Seuls comptent le locataire principal et les colocataires (dans la migration `20261205160000`, non publiée, corrigée sur place) | `86adca37` |
| **Test des impayés** : une erreur orpheline fait échouer le lot de tests | Une lecture lancée en parallèle restait sans suite quand la suivante échouait sur-le-champ | Chaque lecture parallèle démarre dans une promesse | `86adca37` |

Chaque défaut a d'abord été reproduit par un test qui échouait, puis corrigé. **P-13 vérifié à l'écran** (1440 et
390 px) avec une cession simulée sur le banc, puis retirée. Cession au 01/11 : les 840 € de novembre ne s'affichent plus
que dans la SCI, comme dans le tableau des loyers ; rien en nom propre
([nom propre](captures-claude/p13-cession-nom-propre-390.png), [SCI](captures-claude/p13-cession-sci-390.png)).
Cession au 16/11 : l'échéance du 05/11 n'est comptée dans aucun des deux totaux et s'affiche « à rattacher »
([capture](captures-claude/p13-a-rattacher-390.png)). La colocation du banc garde son bloc et sa mention « commune ».
Aucune erreur dans la console.

**CI de la PR** : verte le 05/12 à 23 h 57 (tête `7375ec5c`) après trois rondes. Les échecs venaient des parcours
navigateur, pas des tests de logique :

| Échec | Cause | Correction | Commit |
|---|---|---|---|
| Test « devis expirés » | Codex a changé la règle (un devis déposé mais échu passe directement en « Devis expirés ») ; le test suivait l'ancienne | Test aligné sur la règle de Codex | `4625f3ee` |
| Parcours artisan (fin de mission), au téléphone | La flèche « → » des liens de l'incident entrait dans leur nom lu à voix haute | Flèche masquée aux lecteurs d'écran | `6b4aba48` |
| Contrôle d'accessibilité des alertes | Le bouton « Confier / clore » (texte de Codex) n'avait pas ce texte dans son nom lu à voix haute | Nom lu = texte visible + titre de l'alerte | `6b4aba48` |
| Parcours « mot de passe » du compte | L'aide « Pourquoi saisir le mot de passe actuel ? » (Codex) portait le même nom que le champ | Le parcours vise le champ par son nom exact | `6b4aba48` |
| Parcours artisan et démonstration | Depuis P-42, « Retenir ce devis » ouvre une fenêtre ; le parcours ne cliquait pas « Confirmer » | Le parcours confirme dans la fenêtre | `862da9ae` |
| Dossier d'incident du propriétaire | Le contrôle « pas de lien Prendre une décision » ne passait que par accident (la flèche changeait le nom) | Contrôle précis : pas de bandeau « Prochaine étape » en double, un seul lien, celui de « Ce qu'il vous reste à faire » | `862da9ae` |
| **Meublé au réel (LMNP), iPhone simulé** | **Défaut réel, antérieur à la PR** : un montant tapé avant la fin du chargement de la page était ignoré puis effacé ; le contrôle du plafond micro-BIC répondait « à vérifier » avec les deux montants remplis. La page de Codex, un peu plus lente à charger, l'a révélé | Les deux champs gardent ce qui est tapé et le calcul les relit à chaque saisie et au chargement. **Reproduit puis vérifié** sur le banc avec un chargement ralenti de 4 s (390 px) : montants gardés, résultat juste | `7375ec5c` |

Résultat de la dernière ronde : 13 287 tests de logique, 18 239 tests en base, 408 parcours navigateur, 75 parcours sur
iPhone simulé, tous verts.

**Dernière contre-vérification de Codex** (06/12, sur `25fde2f2`) : tout est validé, LMNP compris (iPhone simulé,
JavaScript retardé de 4 s : montants gardés, résultat juste), **sauf un point** :

| Point de Codex | Cause | Correction | Commit |
|---|---|---|---|
| **P-13, loyer payable à terme échu** : le loyer d'octobre (640 €), exigible le 5 novembre, après une cession au 1er novembre, s'affiche « en retard » dans la SCI, alors que « Loyers et charges », sur la même page, le classe « à rattacher » | Le bloc Impayés attribuait l'échéance d'après le **mois de sa date** (novembre) ; le tableau des loyers, d'après la **période du loyer** (octobre) et sa date | Le bloc Impayés applique la même règle : période du loyer et date d'échéance, y compris pour la créance d'un décompte de départ | `395b2c83` |

Reproduit d'abord par un test qui échouait. **Vérifié à l'écran** (1440 et 390 px) sur le banc, avec une cession au
01/12 et le loyer de novembre exigible le 05/12, puis tout remis en place : les 840 € de Sarah Roux sont « à
rattacher » dans les deux blocs, pour la SCI comme pour l'ancien détenteur, et exclus des deux totaux
([Impayés](captures-claude/p13-terme-echu-impayes-sci-390.png), [Loyers et charges](captures-claude/p13-terme-echu-loyers-sci-390.png)).
Aucune erreur dans la console. Conséquence à connaître (règle existante du tableau des loyers, inchangée) : avec un
patrimoine choisi, un loyer payable à terme échu est toujours « à rattacher », cession ou non, car sa période et son
échéance ne tombent pas dans le même mois.

**Encore à faire** : la CI de `395b2c83`, une vérification de ce seul point par Codex, puis votre ordre « Fusionne ».
Pas de fusion avant.

**Une question pour vous (produit, pas urgente)** : quand un locataire parti paie le solde de son décompte de départ,
Gerimmo n'a **aucun moyen de l'enregistrer**. Sa dette reste donc affichée dans « Impayés à ce jour », et l'alerte
« Solde de tout compte » se ferme dès l'envoi du décompte, pas à son paiement. Proposition : un bouton « Solde reçu »
sur le décompte. À décider plus tard ; rien n'est changé sans votre accord.

## À décider ce matin (décidé le 05/12 : « Ok pour le plan »)

Dix points, du plus urgent au moins urgent. Effort : **petit** = un texte, un bouton ou un avertissement à changer ;
**moyen** = un bloc d'écran à ajouter ou un calcul à regrouper ; **grand** = plusieurs écrans ou la base de données
(aucun ici). Le numéro entre parenthèses renvoie à la liste détaillée plus bas. **Les points 1 à 9 ont été vus par les
deux auditeurs** ; le point 10 par Claude seul.

1. **« Clore » mis en avant sur un incident qui attend un choix de devis** (n° 1). Le propriétaire voit « Clore ou
   confier » et un gros bouton « Clôturer l'incident », alors qu'il doit choisir un devis et ne peut confier à
   personne. Risque : il ferme l'incident sans réparation. Correction : mettre en avant « Choisir un devis » ; chez un
   propriétaire seul, écrire « Clore », sans « confier ». Effort : petit. [Capture](captures-claude/P-19-clore-ou-confier-1440.png)
2. **Décompte de sortie figé sur un dépôt à 0 €** (n° 11, **à passer en bloquant : votre accord ?** Codex le
   classe aussi en bloquant). Le bail prévoit
   520 € de dépôt, aucun versement n'est enregistré ; la fenêtre « le décompte est figé, pas de rectificatif » n'en dit
   rien. Risque : un décompte faux, définitif, déjà visible chez le locataire. Correction : avant de finaliser, « Le
   bail prévoit 520 € de dépôt ; aucun versement n'est enregistré. Confirmez ou enregistrez-le d'abord. » Effort :
   petit. [Capture](captures-claude/P-46-finalisation-sans-rappel-du-depot-prevu-1440.png)
3. **Un devis de 203,50 € accepté en un clic** (n° 9). « Retenir ce devis » engage la dépense sans rappel du montant,
   alors que refuser demande deux étapes. Risque : dépense engagée par erreur. Correction : une fenêtre « Retenir le
   devis de … pour 203,50 € ? » avec « Confirmer ». Effort : petit. [Capture](captures-claude/P-42-retenir-le-devis-en-un-clic-1440.png)
4. **Le locataire parti traité comme un futur locataire** (n° 7 et 33). Son accueil dit « Votre bail n'est pas
   encore actif », son logement « apparaîtra après l'activation du bail », et on lui demande de déposer son assurance,
   alors que son bail est terminé et qu'il reste 560 € à régler. Une seule cause : seul un départ individuel ferme
   ces écrans, pas un bail terminé. Risque : il ne comprend ni ce qu'il doit, ni où en est son dépôt. Correction :
   « Votre location est terminée depuis le 31/10 », le reste dû et l'état du dépôt. Effort : moyen. [Accueil](captures-claude/L-06-locataire-parti-accueil-390.png),
   [documents](captures-claude/L-13-locataire-partie-assurance-a-deposer-768.png)
5. **Tableau de bord : des compteurs qui se contredisent et des zéros répétés** (n° 2 et 8). 24, 20, 2 et 5 pour la
   même liste de tâches ; chez un propriétaire qui démarre, « Loyers du mois » dit zéro cinq fois. Risque : il ne sait
   plus ce qui compte et cesse de regarder. Correction : un seul nombre, calculé à un seul endroit ; sans loyer
   attendu, une ligne « Aucun loyer ce mois-ci ». Effort : moyen. [Compteurs](captures-claude/P-20-quatre-compteurs-1440.png),
   [zéros](captures-claude/P-33-zeros-et-cadres-vides-en-cours-1440.png)
6. **Un retard de 39 jours ne se lit qu'à la couleur** (n° 3). Il ressemble à une échéance future ; le mot
   « CRITIQUE » est trop pâle pour être lu facilement. Risque : un impayé passe inaperçu, surtout pour un daltonien.
   Correction : écrire « En retard de 39 jours », trier par retard, foncer le texte. Effort : petit.
   [Capture](captures-claude/P-30-retard-et-futur-meme-couleur-1440.png)
7. **Les impayés ne sont résumés nulle part** (n° 4). Finances parle de « décembre » ; les 1 680 € de Sarah Roux sont
   cachés dans un volet, les 560 € du locataire parti n'apparaissent pas. Risque : le bailleur ne sait pas qui lui
   doit quoi. Correction : un bloc « Impayés » en tête de Finances (personne, logement, montant, depuis), baux terminés
   compris. Effort : moyen. Pas de capture : détail dans `claude.md`, P-13.
8. **La liste des biens ne dit ni qui les détient, ni s'ils sont loués** (n° 5). L'immeuble de la SCI ne nomme pas la
   SCI ; un lot affiche « Disponible » sous « aucun lot ne peut passer en disponible ». Risque : confusion entre nom
   propre et SCI, impôts compris. Correction : « Détenu par SCI Les Tilleuls », « 3/4 loués », pastille « Impayé ».
   Effort : moyen. [Biens](captures-claude/P-08-biens-1440.png), [immeuble](captures-claude/P-09-immeuble-sci-1440.png)
9. **Le colocataire ne sait pas qu'il a des colocataires** (n° 6), ni que le reste dû est commun. Risque : il croit ne
   rien devoir alors qu'il est solidaire. Correction : un bloc « Votre colocation » (colocataires, part de chacun, reste
   dû commun). Effort : moyen. [Capture](captures-claude/L-01-L-02-colocation-paiements-390.png)
10. **Une panne ressemble à une déconnexion** (n° 32). Si le service ne répond pas, chaque rôle est renvoyé à la
    connexion comme si sa session avait expiré. Risque : il retape son mot de passe, croit à un piratage ou appelle.
    Correction : « Le service est momentanément indisponible, vos données ne sont pas perdues, réessayez. » Effort :
    petit (une seule porte d'entrée), à essayer ensuite sur les quatre rôles.
    [Capture](captures-claude/T-01-panne-renvoi-a-la-connexion-1440.png)

Juste après, sans décision particulière : les dates (travaux déclarés faits avant le rendez-vous, n° 10 ; remise des
clés proposée au jour même, n° 30), puis le vocabulaire (« l'agence » chez l'artisan d'un propriétaire, n° 12 ; nom
interne « Parc de … » sur la quittance, n° 13). Deux petites corrections trouvées par Codex le 05/12 et vérifiées par
Claude : le total des parts d'une colocation affiché « 050 % » (n° 34, une ligne de code) et les mois en anglais dans
l'historique du logement, « December 2026 », visibles aussi en production (n° 35).

## Comment lire

- **Vu par** : C = Claude, X = Codex, C+X = les deux.
- **Vérifié par l'autre** : « reproduit » (refait sur l'autre banc), « preuve lue » (capture de l'autre regardée),
  « même cause » (même défaut trouvé indépendamment), « confirmé dans le code » (le code produit bien ce que la
  capture montre, sans l'écran rejoué), « non rejoué » (état absent de l'autre banc), « non reproduit » (cherché, pas
  trouvé : plausible avec d'autres données).
- **Priorité** : définition de Claude (bloquant = le rôle prend une mauvaise décision ou ne voit pas l'essentiel).
  Codex réserve « bloquant » à un parcours impossible : il n'en avait aucun le 04/12 ; le 05/12, il classe P-46
  « bloquant pour la fiabilité du décompte ». Ses « importants » sont repris tels quels sauf mention.

## Liste unique par priorité

### Bloquant

| # | Rôle, écran | En une ligne | Vu par | Vérifié par l'autre |
|---|---|---|---|---|
| 1 | Propriétaire, À faire et tableau de bord | **Corrigé par Codex le 05/12 (`bfda5a5b`), vérifié par Claude.** Sur un incident qui attend une décision de devis, l'action mise en avant est de **clore** : bouton « Clore ou confier » (P-19, il ne peut confier à personne) et gros bouton « Clôturer l'incident » dans le volet prioritaire (PRO-07). Même famille que la photo du dirigeant | C+X | même cause ; preuve de Codex lue ; **reproduit par Codex le 05/12** (390, 768, 1440) |
| 2 | Propriétaire, tableau de bord et À faire | Plusieurs compteurs pour la même liste : 24, 20, 2, 5 chez Claude ; 15, 13, 3 chez Codex (P-20, PRO-10) | C+X | même cause |
| 3 | Propriétaire, tableau de bord et À faire | **Corrigé le 05/12 pour À faire et la fenêtre (`aebafaf4`) ; reste PRO-03 sur le tableau de bord.** Un retard de 39 jours se distingue d'une échéance future par la couleur seule ; même icône pour toutes les tâches (P-30, PRO-03 ; P-31, classé confort dans `claude.md`) ; le mot « CRITIQUE » de la fenêtre d'alerte est à 3,99:1, sous le seuil de 4,5:1 (PRO-05) | C+X | PRO-05 reproduit (3,99:1, 12 px) |
| 4 | Propriétaire, Finances | Les impayés (1 680 € + 560 €) ne sont résumés nulle part (P-13) | C+X | **reproduit par Codex** (05/12) : le loyer de novembre échu n'apparaît qu'en « dette antérieure » dans un volet ; les 740 € d'un bail terminé manquent à la synthèse |
| 5 | Propriétaire, Biens et fiche de l'immeuble | **Corrigé le 05/12 (`febe1994`).** La liste ne dit ni qui détient le bien (SCI), ni l'occupation, ni l'impayé ; l'immeuble de la SCI ne la nomme pas ; un lot « Disponible » sous « aucun lot ne peut passer en disponible » (P-08, P-09, PRO-11) | C+X | PRO-11 : même cause (c'était « à confirmer » chez Claude, confirmé) ; P-08 **reproduit par Codex** (05/12) |
| 6 | Locataire en colocation, accueil, paiements, logement | Ne sait pas qu'il a deux colocataires ni que le reste dû est commun (L-01) | C+X | **reproduit par Codex** (05/12) : « Il reste 600,00 € à régler » sans dire que c'est le reste du bail commun à trois |
| 7 | Locataire parti, accueil et paiements | « Votre bail n'est pas encore actif » à quelqu'un qui est parti et doit 560 € (L-06) ; « votre dépôt de 0,00 € doit vous être restitué » et des écarts d'état des lieux jamais saisis (LOC-04) | C+X | même famille ; revu à 22 h 31 : l'accueil reste « pas encore actif » même après la finalisation du décompte, que le locataire ne trouve que dans « Paiements » ; **reproduit par Codex** (05/12), y compris après la finalisation |
| 8 | Propriétaire qui démarre, tableau de bord | **Corrigé par Codex le 05/12 (`b69645ec`, `bfda5a5b`), vérifié par Claude.** « Loyers du mois » dit zéro cinq fois ; « Patrimoine » en grand cadre vide (P-33, PRO-01) | C+X | même cause |

### Important

| # | Rôle, écran | En une ligne | Vu par | Vérifié par l'autre |
|---|---|---|---|---|
| 9 | Propriétaire, incident | « Retenir ce devis » engage 203,50 € en un clic, sans rappel ni message ; refuser demande deux temps (P-42) | C+X | action faite par Claude ; **reproduit par Codex** (240 € retenus en une activation, mission créée) |
| 10 | Propriétaire, incident | Travaux déclarés faits 11 jours avant le rendez-vous convenu, sans alerte avant la clôture (P-44) | C+X | action faite par Claude ; **reproduit par Codex** (05/12) ; l'alerte existe bien au moment de valider la facture (vérifié à 21 h 39) : le risque porte sur la clôture, pas sur l'argent |
| 11 | Propriétaire, départ | **P-46 passé en bloquant et corrigé le 05/12 (`93b07a7f`) ; P-47 reste à faire.** Décompte de sortie parti d'un dépôt à 0 € alors que le bail prévoit 640 €, sans avertissement (P-46) ; loyer de décembre pas encore échu appelé « impayé » (P-47) | C+X | action faite par Claude ; **P-46 revu à 22 h 31 sur un second bail, jusqu'à la finalisation** : la fenêtre « le décompte est figé, pas de rectificatif » ne rappelle pas les 520 € de dépôt prévus au bail. Claude propose de le passer en **bloquant** (argent, irréversible). **Reproduits par Codex** (P-46 et P-47), qui classe aussi P-46 en bloquant : décision au dirigeant |
| 12 | Artisan, facture | « l'agence le lira » alors que le client est un propriétaire direct (A-06) | C+X | **reproduit par Codex** (05/12) |
| 13 | Propriétaire et locataire, partout où s'affiche le bailleur | Le nom interne « Parc de Karim Benali » / « Parc de Hugo » sert d'identité : chez l'artisan, sur la quittance, sur le reçu du locataire (A-01, LOC-06) | C+X | même cause (vu sur la quittance du banc de Claude) ; Codex le retrouve aussi dans « Aide et retours », « Mes espaces » après un départ, et en tête du PDF du décompte |
| 14 | Propriétaire, Documents | « Aucun document » alors que 53 quittances existent ; le locataire les voit, lui (P-28) | C+X | **reproduit par Codex** (quittance de 825 € ouverte depuis Finances, « Aucun document » dans Documents). Même famille côté locataire : l'onglet Documents de la fenêtre du logement dit « Aucun document partagé » alors que la quittance est dans « Mes documents » (Codex) |
| 15 | Propriétaire, tableau de bord à 768 px | Loyers écrasés sur 15 lignes, Patrimoine et Locations hauts et vides (P-01, P-40, PRO-02) | C+X | même cause |
| 16 | Propriétaire, essai terminé | « Lecture seule » affiché, mais l'accueil propose toujours ses cinq actions rapides (ajouter un bien, créer une location, ajouter une opération, déclarer un incident, ajouter un document) et « Reprendre le bail » ; « Ajouter un bien » ouvre l'assistant complet (PRO-06) | X | reproduit, et plus large (`captures-claude/PRO-06-rejoue-accueil-essai-termine-390.png`) ; Codex (05/12) : aussi « Inviter un artisan », « Déposer un document », « Déclarer un incident », « Ajouter une dépense » |
| 17 | Propriétaire, bail commun à 390 px | Le nom du colocataire coupé par « Départ du colocataire » (PRO-08) | X | non reproduit (noms courts chez Claude) : plausible |
| 18 | Propriétaire, Documents et Personnes à 390 et 768 px | Filtres en ruban coupé au bord : on ne voit pas qu'il y a d'autres biens (PRO-12) | X | reproduit (358 px visibles pour 1 077 px de boutons) |
| 19 | Propriétaire, bail | Le propriétaire lui-même, sa SCI, d'autres locataires proposés comme garants ; « Couvre le locataire » ressemble à un choix (P-14, PRO-09) | C+X | même cause |
| 20 | Locataire d'une chambre | La fiche décrit tout le logement ; la chambre n'est jamais nommée (L-08, LOC-02) | C+X | même cause |
| 21 | Locataire, Mes demandes ; propriétaire, Incidents | Deux incidents en cours, aucune carte ne dit lequel ; l'action à faire après l'information (LOC-01). Chez le propriétaire aussi : deux lignes « Fuite / robinetterie · Maison entière » identiques, la pièce (cuisine, salle d'eau) n'apparaît pas | X | reproduit chez les deux rôles (`captures-claude/LOC-01-rejoue-deux-incidents-meme-nom-1440.png`) |
| 22 | Locataire, bail en préparation | « Préférez Signaler un problème » mène à « nécessite un bail actif » (LOC-03) | X | confirmé dans le code (le conseil s'affiche dès que le compte est actif, sans regarder l'état du bail) |
| 23 | Locataire, Mes documents | Deux cartes « attestation d'assurance à déposer » sans dire si un dépôt suffit (LOC-05) | X | confirmé dans le code (la pièce demandée et la carte assurance ne se connaissent pas) |
| 24 | Artisan, Aujourd'hui | « Rendez-vous à fixer » sur une mission déjà commencée ; on lui redemande la photo déjà envoyée (AR-D01) | X | preuve lue ; Codex (05/12) : l'agenda « À organiser » propose aussi des créneaux sur des dossiers commencés, et un compte refusé garde une carte « validation manquante » |
| 25 | Artisan, fiche en attente et facture à 390 px | Deux encarts jaunes avant le geste utile (AR-D02) ; le solde de la facture relégué en bas (AR-D04) | X | confirmé dans le code : en attente, l'en-tête annonce la validation et renvoie à « Mes attestations » sans lien, puis l'accueil ajoute « Il vous manque : … » avec « Voir le détail » vers l'entreprise (AR-D02) ; sur une facture, les liens « Clients externes » et « Nouveau chantier et devis » passent avant la carte du solde (AR-D04). Mon banc n'a ni artisan en attente ni facture externe |
| 26 | Propriétaire, Reprendre mes comptes | « agence = votre gestionnaire / proprietaire = vous » (P-17) | C | — |
| 27 | Propriétaire, divers | P-02 trois mots pour la même liste ; P-10 logement par chambres « Loué » avec une chambre vide ; P-11 textes techniques du bail ; P-12 référente absente des colocataires ; P-16 logement vide proposé en meublé ; P-21 13 lignes DPE identiques, alerte critique à 2 800 px sur téléphone ; P-22 un état écrit de trois façons ; P-23 Personnes sans logement ni dette ; P-24 « 8 biens » pour 5 ; P-32 volets bruts ; P-34 guide de démarrage caché ; P-39 restitution du dépôt cachée | C | — |
| 28 | Locataire | **Corrigé par Codex le 05/12 (`b69645ec`, `bfda5a5b`), vérifié par Claude.** L-02 montant coupé à 390 px ; L-04 « aucun versement de dépôt enregistré » | C+X | L-02 retrouvé par Codex (05/12) : dans l'historique des paiements, la pastille « Paiement partiel · à venir » couvre le montant à 390 et 1440 px |
| 29 | Super admin | S-01 « le rôle est indiqué » sans le rôle ; SA-01 l'action arrive sous le premier écran ; SA-02 chiffres seuls dans l'en-tête à 390 px ; SA-03 en-tête sur deux rangs à 768 px ; SA-05 « 1 blocage » sans lien vers le dossier ; SA-06 « État confirmé par Stripe » alors que c'est le dernier état connu ; SA-07 et SA-08 la santé des services mélange ce qui est à faire et ce qui est à configurer | C, X | **reproduits sur le banc de Claude** (5 écrans × 3 largeurs, premier écran seulement) : SA-01 (« À traiter » tout en bas à 1440 × 900, sous le premier écran à 390), SA-02 (« 3 » jaune seul puis cloche « 1 » à 390), SA-03 (en-tête de 131 px sur deux rangs à 768, contre 64 et 73 px), SA-04 (trois liens vers `/admin/devis` ; l'onglet dit aussi « Développement territorial » et le titre « Développement commercial »), SA-06 (« État confirmé par Stripe »), SA-07 (« bloqués » dit à la fois la protection et 2 courriels), SA-08 (20 points ; 39 volets tous titrés « Détails techniques »). SA-05 en partie : 0 blocage sur mon banc ; le chiffre est un lien, mais vers toute la liste (`#demandes`), pas vers le blocage |
| 30 | Propriétaire, départ | Pour un bail terminé le 31/10, « Remise des clés » proposée au 04/12 (le jour même) : le délai légal en découle (P-50) | C | action faite par Claude (22 h 31) |
| 31 | Propriétaire, Alertes ; artisan, devis ; super admin, sécurité | Au clavier, le focus se perd à l'ouverture de « J'ai reçu le loyer » ; un lecteur d'écran n'annonce rien (P-52). Même famille chez l'artisan : « Ajouter une prestation » laisse le focus sur le bouton, poussé hors de l'écran, et « Retirer cette ligne » le perd (A-09). Et sur la double authentification : après « Configurer mon application » et après un mauvais code, le focus tombe sur la page, et le Tab suivant mène à « Annuler la configuration » (S-07) | C+X | essais clavier de Claude (23 h 24, 03 h 32, 05 h 10) ; les fenêtres « Tout mon logement » et « Finaliser le décompte », et le formulaire « Signaler un problème » du locataire, sont, eux, exemplaires ; **les trois reproduits par Codex** aux trois largeurs (05/12) |
| 32 | Tous les rôles, toute page privée | **Corrigé le 05/12 (`67dc0bd8`).** Pendant une panne, la personne est renvoyée à la connexion comme si sa session avait expiré, sans un mot sur la panne (T-01) ; la page de connexion, elle, dit bien « le service ne répond pas » | C | essai de panne de Claude sur le banc local (00 h 14) ; le double envoi de « Signaler un problème » sous réseau lent est, lui, bien bloqué |
| 33 | Locataire parti, Mes documents et Mon logement | On lui demande de « déposer » son assurance habitation ; « votre logement apparaîtra après l'activation du bail » (L-13, même cause que L-06 : seul un départ individuel ferme les dépôts) | C+X | vu à 768 px par Claude (01 h 04) ; cause lue dans le code ; **reproduit par Codex** (05/12) |
| 34 | Propriétaire, bail en colocation, Contrat | **Défaut des bancs, pas de la production ; format français corrigé le 05/12 (`be995e79`).** « Quote-part cumulée 050 % » au-dessus d'une ligne à 50 % : le total des parts est faux | X | **reproduit par Claude** (« 0500 % ») ; cause lue dans le code : les parts sont additionnées comme du texte. Correction d'une ligne |
| 35 | Propriétaire et locataire, historique du logement | **Mois corrigé le 05/12 (`697a2e32`, migration) ; « Terme appelé » reste.** Mois en anglais (« December 2026 ») ; « Terme appelé » au lieu de « Échéance de loyer » | X | **cause trouvée par Claude** : la base écrit le mois dans la langue du serveur ; **même résultat en production** (lecture seule). Codex le classe confort ; Claude le remonte, car tous les utilisateurs le voient |
| 36 | Propriétaire, Finances à 768 px | Dans « Voir les 2 loyers de décembre », le bouton « Encaisser 870,00 € » est à moitié hors du cadre et la ligne suivante coupée | X | preuve lue (`captures-codex/m2-pro-quittancement-768.png`) |
| 37 | Propriétaire sans logement, Incidents | « Déclarer un incident » ouvre un formulaire qui exige un logement, alors qu'il n'y en a aucun | X | **confirmé dans le code** : la liste des logements n'a pas de cas vide |
| 38 | Propriétaire, colocation, onglet Argent | « Aucun loyer prévu » et 0 € en décembre pour un bail actif à 1 260 € par mois | X | cause à trouver (Codex aussi) |
| 39 | Super admin, Assistance | Une demande « En cours de traitement » s'ouvre avec « En examen » présélectionné : répondre sans regarder la fait revenir en arrière | X | **confirmé dans le code** : l'état proposé est toujours « En examen », quel que soit l'état actuel |
| 40 | Super admin, organisation dont l'essai a expiré | Pastille « Essai » sous le nom, « Essai terminé » juste en dessous ; ailleurs, un bloc « Offrir des mois d'abonnement » sans action possible | X | preuve lue (`captures-codex/m2-sa-essai-expire-390.png`) |
| 41 | Locataire parti, PDF du décompte | Le solde arrive en page 2, après un très haut en-tête ; le nom interne du patrimoine en tête et en pied | X | non vérifié par Claude |
| 42 | Propriétaire et locataire, historique du logement | « Incident clos » suivi du code brut « resolu » | C | vu par Claude le 05/12 en vérifiant le n° 35 : la base renvoie le code du motif, l'écran ne le traduit pas |

### Confort

LOC-07 (onglet « Historique » coupé dans la fenêtre du logement à 390 px, « Fin : Non renseignée » pour un bail meublé
en cours) : reproduit chez Claude (`captures-claude/LOC-07-rejoue-fenetre-meuble-390.png`).

Claude : P-03, P-04, P-06, P-07, P-15, P-18, P-25, P-26, P-27, P-35, P-36, P-37, P-38, P-41, P-43, P-45, P-48, P-49 (conseil « contrôlez avant de valider » resté sur une facture réglée), P-51 (le propriétaire ne sait pas que le décompte est déjà visible chez le locataire), P-53 (un champ refusé remonte sous l'en-tête fixe, libellé caché), L-03,
L-05, L-07, L-09, L-10, A-02, A-03, A-04, A-07, A-08 (« 1 facture à valider » chez l'artisan qui attend son client), L-12 (deux messages pour la même coupure réseau), L-11 (« attestation de bon paiement… du bail en cours » chez un locataire parti), S-02, S-03, S-06. Codex : PRO-04 (même famille que P-32), LOC-07,
AR-D03, AR-D05, SA-04, et les « autres détails » de la partie locataire. Codex, le 05/12 : « Expire le (assurance) »
proposé pour une pièce d'identité ; à 768 px, une créance de 50 € rangée sous « Délai légal » ; une attestation « de
novembre 2026 à novembre 2026 ». Vus par les deux : P-49 et A-08 (« 2 factures à valider » chez l'artisan qui attend
ses clients).

## Écartés (faux défauts, causes trouvées)

- **L-03** (quittances « en préparation » côté locataire) : l'espace du propriétaire avait été créé sans e-mail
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
- **Claude n'a pas vu, avant le 05/12** : le total des parts « 050 % » (n° 34), les mois en anglais (n° 35), le bouton
  coupé de Finances à 768 px (n° 36), l'incident sans logement (n° 37), l'onglet Argent vide (n° 38), l'état présélectionné
  de l'Assistance (n° 39), l'essai expiré du super admin (n° 40) et le PDF du décompte (n° 41).
- **Les deux ont fait les parcours de bout en bout.** Claude le 04/12 (loyer reçu, incident jusqu'à la clôture, facture
  de l'artisan jusqu'au règlement déclaré, décompte finalisé et lu par le locataire parti). Codex le 05/12 : facture de
  l'artisan jusqu'au règlement déclaré (une seule écriture de 203,50 €), décompte jusqu'au PDF téléchargé par le
  locataire parti (fichier identique, vérifié par empreinte).
- **Codex n'a pas essayé** : la panne (T-01, n° 32), la remise des clés au jour même (P-50, n° 30), le champ refusé sous
  l'en-tête (P-53), les deux messages pour une même coupure (L-12).

## Ce qui reste non testé par les deux

Agent et agence (hors périmètre) ; un vrai lecteur d'écran, et le clavier seul sur les écrans autres que les huit
essayés par Claude (trois fenêtres, le formulaire « Signaler un problème », les lignes du devis de l'artisan, l'assistant « Ajouter un bien », la connexion et la double authentification ; la réduction des animations est vérifiée), dont trois refaits par Codex (« J'ai reçu le loyer », les lignes du devis, la double authentification) ; un vrai téléphone ; la panne partielle (connexion valide, données illisibles).

## Prochaine étape

Décidé le 05/12 (« Ok pour le plan ») : P-46 en bloquant, les dix points corrigés en deux temps. Fait par Claude : 2,
6, 8, 10, n° 34 et n° 35, puis 3, 4, 5 (P-20), 7, 9, PRO-03 et n° 42 (étape 3, tout vérifié à l'écran). Fait par
Codex : 1, la moitié de 5, n° 28, et les neuf textes remis en clair (`20ac2aad`, bon). Contre-vérification de
l'étape 3 par Codex : faite, quatre points, corrigés dans la [PR #413](https://github.com/GERIMMO/GERIMMO_V4/pull/413).
Dernière contre-vérification de Codex : tout validé sauf un point P-13 (loyer à terme échu), corrigé (`395b2c83`).
Reste : CI verte et vérification de ce point par Codex, puis fusion sur « Fusionne », mise en ligne sur « Publie »
(sauvegarde d'abord, puis les **trois** migrations par le chantier GitHub : mois en français, n° 35 ; accès du
locataire parti, point 4 ; colocation, point 9). Rien n'est fusionné ni publié sans son ordre.

Côté audit, les deux bancs convergent : Codex n'a plus de mission en cours. Une dernière mission courte est possible
(refaire T-01, P-50, P-53 et L-12, et trouver la cause du n° 38), mais elle ne change pas les dix points à décider.
