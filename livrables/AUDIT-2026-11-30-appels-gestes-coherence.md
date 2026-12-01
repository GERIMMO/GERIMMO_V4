# Audit du 30 novembre 2026 — appels à la base, gestes jamais essayés, cohérence des montants

- **Demande du dirigeant**, mot pour mot : « Utilise les crédit restant pour faire un audit ou corriger !! »
- **Version examinée** : branche `claude/inspiring-faraday-nz2i4q`, partie de `main` `23abc6c9` (après la fusion de la PR #367).
- **Banc** : base locale fictive (583 migrations), aucun navigateur, aucun envoi réel. Une seule lecture en production, en
  lecture seule (§ 4, défaut P-1).
- **VÉRIFIÉ** veut dire exécuté ou relu dans le code, avec le lieu cité. Les défauts « à confirmer » ne sont pas comptés.
- Mots utiles : une *action serveur* est le geste que déclenche un bouton ; un *parcours* est un robot qui clique dans
  l'application ; la *clé de service* est l'accès qui passe au-dessus des protections de la base.

## 1. En bref

| Contrôle | Étendue | Résultat |
|---|---|---|
| Appels à la base (fonctions, paramètres, tables, colonnes) | 837 appels de fonctions, 1 238 accès aux tables, 7 203 colonnes | Aucun défaut. Test permanent ajouté. |
| Droits des comptes connectés sur ces appels | les mêmes | Aucun défaut (7 alertes lues une à une). |
| Champs de formulaire lus par le serveur mais jamais envoyés | 283 gestes | 15 signalés, lus un à un : aucun défaut. |
| Clé de service utilisée sans vérifier l'appelant | 38 gestes et routes | Aucun défaut (3 formulaires publics, voulus). |
| Gestes jamais cités par un test ni un parcours | 89 sur 391 ; 87 essayés pour de vrai | Tous fonctionnent sur leur parcours normal. 5 défauts importants, 23 mineurs. |
| Cohérence des montants du propriétaire | 38 états sur 31 baux fictifs, 89 quittances ou reçus, 26 avis | Aucun écart sur un bail en cours. 5 défauts importants aux frontières, 3 mineurs. |
| Wiki | 225 pages | Aucune page orpheline ni absente du catalogue ; en-têtes complets. |

Aucun défaut bloquant. Aucune fuite de données entre deux espaces n'a été observée en lecture ; un défaut d'écriture
entre espaces a été trouvé (P-1), sans effet en production.

## 2. Contrôles automatiques

- **Appels à la base.** Le client de la base n'est pas typé : un nom de fonction, de paramètre, de table ou de colonne
  mal écrit ne se voit qu'au clic. `app/tests/appels-base-schema.test.ts` lit tout `src/` par son arbre syntaxique et le
  compare au schéma réel, droits compris. Il voit une faute glissée exprès (essai fait sur une vraie colonne). 23 appels
  construits à l'exécution lui échappent ; leurs noms ont été vérifiés à la main.
- **Formulaires.** Pour chaque geste, les champs lus dans le formulaire ont été rapprochés des champs que les écrans
  envoient. Les 15 écarts sont des champs facultatifs ou fournis par un composant enfant. Contrôle non gardé comme test :
  trop de fausses alertes.
- **Clé de service.** Les 38 gestes et routes qui l'utilisent vérifient d'abord l'appelant (garde d'accès, signature du
  prestataire, ou formulaire public limité en débit par la base : devis, rappel, inscription d'agence).

## 3. Gestes jamais essayés (registre `NON-FAIT.md`, § 6)

Relevé refait : 391 actions serveur, 89 qu'aucun test ni parcours ne cite par leur nom. 87 ont été appelées pour de vrai
sur la base locale, sous le rôle de l'utilisateur, dans une transaction annulée : parcours normal relu en base, puis
refus utiles (mauvais rôle, autre espace, saisie invalide, double envoi). Les deux autres : `deposerMonDevis`, que plus
aucun écran n'appelle (code mort), et `inscrireMonEntreprise`, jouée par les parcours de l'artisan (lu, non rejoué).

| Lot | Gestes | Déjà cliqués par un parcours | Essayés ici | Tests ajoutés |
|---|---|---|---|---|
| Argent et bail du propriétaire | 27 | 4 | 27, tous fonctionnent | 102, plus 7 défauts figés |
| Logements, états des lieux, incidents, artisan, locataire | 37 | 13 | 37, tous fonctionnent | 93, plus 14 défauts figés |
| Console de direction, comptes, agences | 23 | 7 | 23, tous fonctionnent | 111, plus 13 défauts figés |

Console de direction : chaque garde a été essayée contre huit profils (visiteur, bailleur, administrateur d'agence,
locataire, artisan, superviseur temporaire, superviseur permanent sans second facteur, ancien superviseur). Tous sont
refusés, et aucune ligne n'est écrite ni même tentée. Aucune garde absente ni contournable.

Chaque défaut est figé par un test « échec attendu » dans `app/tests/audit-gestes-defauts-argent.test.ts`,
`app/tests/audit-gestes-defauts-parc.test.ts` et `app/tests/audit-gestes-defauts-console.test.ts` : la suite reste verte
et le défaut reste visible jusqu'à sa correction.

## 4. Défauts des gestes

| N° | Gravité | Défaut | Suite |
|---|---|---|---|
| P-1 | Important | Un gérant peut écrire les « informations pratiques » du bien d'un autre espace s'il en connaît l'identifiant ; le locataire de ce bien les lit, et son vrai gérant ne peut plus enregistrer les siennes. En production la table est vide : jamais exploité. | Corrigé (action et base) |
| D1 | Important | Un encaissement du dépôt de garantie peut être retiré après un décompte de départ finalisé : le journal passe à −780 € alors que le décompte figé annonce 780 €. | Corrigé (base et bouton) |
| A-2 | Important | « Alerte traitée. » alors que l'alerte reste ouverte (facture d'artisan ni validée ni refusée, close à la main). | Corrigé |
| A-1 | Important, agences | Un agent d'agence ne peut pas confier son alerte à un collègue : la base refuse. | Reporté au palier 2 (agences) |
| D2 | Mineur | Décompte finalisé : « 779.5 € » au lieu de « 779,50 € ». | Corrigé |
| D3, D4 | Mineur | Double envoi d'une annulation d'écriture ou d'une dépense : « Réessayez » alors que rien n'est à refaire. | Corrigé |
| D5 | Mineur | Clôture du mois, rapport : un mois mal saisi renvoie une erreur brute de la base. | Corrigé |
| D6 | Mineur | Règlement de copropriété « déposé » sur un bail introuvable. | Corrigé |
| D7 | Mineur | Dépense refusée, fiche du fournisseur créée quand même (réutilisée ensuite, sans doublon). | Non corrigé |
| P-2 | Mineur | « Rouvrir » une détention deux fois écrit deux traces. | Corrigé |
| P-3 | Mineur | Six gestes annoncent un succès alors qu'aucune ligne n'est touchée (identifiant d'un autre espace ou inexistant) ; rien n'est écrit ailleurs. | Corrigé |
| P-4 | Mineur | Une référence interne s'affiche à l'écran (« RM-A1.9 »). | Corrigé |
| A-3, A-4 | Mineur | Une alerte se confie à un compte étranger à l'espace (envoi forgé) ; « Confier » rejoué ajoute une ligne « de X vers X ». | Corrigé |
| C-1 | Important, console | « Enregistrer le nouveau bilan » d'une fermeture de compte élargit ce qui sera effacé (1 espace devient 2) sans aucune ligne au journal d'audit. | Corrigé |
| C-2 | Mineur, console | Après cet enregistrement, l'écran affiche encore l'échec et repropose le bouton. | Corrigé |
| C-6, C-8, C-13 | Mineur | Messages bruts de la base à l'écran (consigne, entrée dans la session d'un artisan, retrait d'un collaborateur). | Corrigé |
| C-3, C-4 | Mineur, console | Fermeture gelée annoncée « s'exécutera la nuit suivante » ; « Geler » avec un motif vide lève le gel. | Reste ouvert |
| C-5, C-7 | Mineur, console | Double envoi : deux relais de supervision actifs, deux consignes. | Reste ouvert |
| C-9, C-10 | Mineur, comptes | Acceptation des conditions écrite alors que l'ouverture de l'espace est refusée ; erreur de déconnexion non lue. | Reste ouvert |
| C-11, C-12 | Mineur, agences | « Mandat confié » ou « Lot retiré » alors que rien n'est modifié (envoi forgé). | Reporté au palier 2 |

## 5. Cohérence des montants du propriétaire

Sur un bail en cours, le reste dû, la dette échue, les quittances, les reçus, les avis et les relances sortent de la même
fonction de la base et concordent partout. Les défauts sont aux frontières.

| N° | Gravité | Défaut | Suite |
|---|---|---|---|
| I1 | Important | Un bail clôturé disparaît des loyers du mois, de l'historique et des exports, même pour les mois passés (octobre payé 960 € devient « Attendu 0,00 € »). | Corrigé (fonction `quittancement_mois`) |
| I2 | Important | Un loyer saisi avant la création de son terme (virement du 28 pour le mois suivant) reste « à qualifier » dans le récapitulatif fiscal : ligne 211 à 750 € au lieu de 3 000 €, fiche 2044 refusée tant que chaque pièce n'est pas qualifiée à la main. | À trancher avec l'expert-comptable (ventilation figée à l'encaissement) |
| I3 | Important | Décompte finalisé : le terme repris au décompte reste « impayé » ailleurs (alerte ouverte, avis d'échéance encore proposé, vues mensuelles). | Corrigé pour l'avis d'échéance et les vues mensuelles (« Repris au décompte », aucun geste). L'alerte reste ouverte. |
| I4 | Important | Terme payé en partie et échu (aide CAF reçue, part du locataire impayée) : « Partiel » sans relance sur deux écrans, « Loyer impayé » sur deux autres. | Corrigé |
| I5 | Important | Agenda : un terme devenu « non dû » y restait « Loyer attendu — échéance passée ». | Corrigé |
| M1 | Mineur | « Générer l'échéancier » à la main n'émet pas le reçu d'un trop-perçu reporté (le cycle mensuel le fait). | Reste ouvert (fonction de la base) |
| M2 | Mineur | Une quittance envoyée change de contenu sans signal quand un encaissement antérieur est supprimé. | Reste ouvert (déjà noté pour la PR #367) |
| M3 | Mineur | Libellés : « Reste dû » compte un terme non encore exigible ; créance du décompte affichée « -24,20 € ». | Reste ouvert |

Cas essayés sans défaut : acompte avant l'échéance, paiement partiel puis solde, trop-perçu reporté, aide au logement,
prorata d'entrée et de sortie, terme échu, révision du loyer, colocation à deux payeurs, suppression et correction d'un
encaissement. Sur les 89 quittances et reçus, le montant en base est égal à la somme des versements rejoués, et la page
délivrée est identique au PDF.

## 6. Corrections faites pendant l'audit

Dix-huit des vingt-huit défauts des gestes sont corrigés ; les dix autres restent figés par leur test « échec attendu ».
Quatre des cinq défauts importants de cohérence sont corrigés ; le cinquième (I2) attend l'expert-comptable.

- **Base** — migration `20261130130000` : les baux clôturés restent dans les vues mensuelles, un terme repris au
  décompte le dit. Migration `20261130140000` : la fiche d'informations pratiques est liée à l'espace de son bien ; un
  encaissement du dépôt ne se retire plus après un décompte finalisé ; la réouverture d'une détention et le nouveau bilan
  d'une fermeture de compte laissent une trace exacte. Chaque migration a son retour arrière, vérifié (aller, rejeu,
  retour, aller).
- **Gestes** — refus quand aucune ligne n'est touchée (six gestes) ; « Alerte traitée » seulement si l'alerte est fermée ;
  destinataire d'une alerte vérifié ; messages exacts au double envoi ; mois mal saisi refusé en français ; montants au
  format français ; plus de référence interne ni de message brut de la base à l'écran.
- **Écrans du propriétaire** — terme payé en partie et échu traité comme en retard (I4) ; agenda (I5) ; avis d'échéance
  refusé après un décompte finalisé (I3) ; bouton « Retirer l'encaissement » masqué après un décompte finalisé.
- **Simulateur du déficit foncier relevé à 21 400 €** — condition du DPE de départ (décret n° 2026-1062) dite à l'écran ;
  un DPE enregistré qui n'était plus valide au 01/01/2026 est signalé.
- **Suites de la PR #378** (fusionnée le 30/11) — plan de paiement d'un ancien bail de nouveau lu par son seul titulaire
  (migration `20261130150000`) ; « ✓ À jour » retiré de l'accueil à côté d'un montant à vérifier.
- **Tests** — 306 tests des gestes, le test permanent des appels à la base, les tests des corrections. Un test ancien
  lisait l'ordre de trois lignes écrites au même instant : il lit maintenant l'ordre réel d'écriture.

Vérification finale sur une base reconstruite de zéro (585 migrations) : les 38 fichiers de l'audit et des corrections
passent (574 tests, plus les 10 défauts laissés ouverts).

### Laissé à trancher

- Le « reste dû » d'un mois compte encore le terme repris au décompte (il est nommé à part, pas retiré).
- L'envoi groupé des quittances envoie tous les documents non envoyés du mois : il peut en annoncer un et en envoyer deux.
- « À faire maintenant » ne lit que les baux actifs ou en préavis : il ignore l'impayé d'un bail clôturé.
- La fiche du bail dit « Au décompte de départ », les vues mensuelles « Repris au décompte ».
- Après un décompte finalisé, un encaissement du dépôt saisi par erreur ne se corrige plus dans Gerimmo : le wiki prévoit
  un « décompte rectificatif » que l'application ne produit pas.
- Avant la publication : comparer en production, en lecture seule, les quatre fonctions que la migration `20261130140000`
  remplace à leur définition attendue.

## 7. Limites

- Aucun écran n'a été joué dans un navigateur pendant cet audit ; les PDF, le stockage et les e-mails sont simulés.
- Un « double envoi » est fait de deux envois à la suite, jamais simultanés.
- Non essayés : agent d'agence limité à un portefeuille, espace suspendu, traversée du superviseur, plan d'apurement,
  régularisation des charges, patrimoine à plusieurs détenteurs, espace du locataire (PR #378 en cours chez Codex).
- Aucun point de droit n'est présenté ici comme conforme.
