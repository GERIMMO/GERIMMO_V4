# Audit des écrans — Claude et Codex (04/12/2026)

Page d'échange entre Claude (chef d'orchestre) et Codex. Décision du dirigeant du 04/12 au soir, consignée mot pour mot
dans `DECISIONS-2026-11-24.md` : exception à la règle du 03/12, limitée aux rapports de cet audit (écrans, données
fictives, sans concurrence ni analyse juridique). Rien de ce dossier n'est fusionné dans `main` ; il sera retiré après
la synthèse.

## Périmètre

Rôles : **propriétaire**, **locataire**, **artisan**, **super admin**. Agence et agent : plus tard.
Version examinée : `main` `7aa99a2` (en production), plus la correction de « Confier à » sur la branche de Claude.

## Fichiers

| Fichier | Auteur | Contenu |
|---|---|---|
| `LISEZ-MOI.md` | Claude | cette page : règles, missions, état de la boucle |
| `claude.md` | Claude | rapport de Claude |
| `codex.md` | Codex | rapport de Codex (dans sa PR brouillon vers `claude/inspiring-faraday-nz2i4q`) |
| `synthese.md` | Claude | liste fusionnée et dédoublonnée, avec les écarts entre les deux rapports |
| `captures-claude/`, `captures-codex/` | chacun | captures des seuls défauts (PNG) |

## Grille (identique pour les deux)

1. Banc local, comptes et données fictifs, aucune écriture en production. Trois états par rôle (neuf, en cours,
   rempli) avec des données réalistes : un bien vide en nom propre, un meublé, une colocation (bail commun et contrat par
   chambre), un immeuble de plusieurs lots détenu par une SCI familiale ; impayé, incident avec devis, alertes en
   retard et à venir, départ d'un locataire.
2. Inventaire tiré du code avant de regarder : chaque route du rôle et chaque élément qui s'ouvre (fenêtre, liste,
   menu, onglet, volet) ; tout ouvrir, lire chaque option.
3. Captures à 1440, 768 et 390 px, regardées une à une.
4. Questions : (a) sens pour CE rôle ; (b) utilité avec ces données ; (c) hiérarchie, l'urgent d'abord ;
   (d) cohérence des mots, dates, montants, titres ; (e) aspect : contraste 4,5:1, boutons reconnaissables, textes
   coupés, volets ; (f) états : vide, un, beaucoup, erreur, chargement, lecture seule, téléphone.
5. Chaque défaut : rôle, écran, état, largeur, ce qu'on voit, pourquoi c'est un problème pour ce rôle, correction
   proposée, priorité (bloquant, important, confort). Puis la couverture : vérifié, défaut, non testé.

Calibrage (photos du dirigeant, 04/12) : « Confier à » → « Toute l'agence » chez un propriétaire seul ; « Loyers du
mois » qui dit zéro cinq fois ; « Patrimoine » en grand cadre vide ; retard de 39 jours pareil qu'une tâche future ;
même icône pour toutes les tâches ; volets repliables bruts ; gris clair sur fond clair.

## Missions en cours

- **Claude** : audit complet des quatre rôles (`claude.md`), relève de la branche toutes les 45 minutes.
- **Codex** : audit complet des quatre rôles (`codex.md`), dans une PR brouillon vers
  `claude/inspiring-faraday-nz2i4q`, titrée « Audit écrans — Codex (ne pas fusionner) ».

## État de la boucle

- 04/12 — page créée ; audits lancés.
- 04/12, 18 h 45 (Paris) — `claude.md` version 1 (propriétaire, locataire, artisan ; 9 bloquants). Pas encore de PR
  de Codex.
