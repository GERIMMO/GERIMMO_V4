# 06 · Comptabilité des SCI

Le propriétaire qui tient plusieurs sociétés dans son espace doit savoir à laquelle est rattaché un loyer et si les droits des associés sont renseignés pour la bonne année. Les quatre tâches sont celles de la [liste figée de phase 2](../05-fiscalite/BACKLOG.md). Elles répondent à la [feuille de route](../../ROADMAP.md) et à l’[inventaire](../../INVENTAIRE.md).

## R1 · Un loyer, une seule structure

Le [contrat v1](../../EVENEMENTS.md) apporte `ecriture.creee` avec la seule référence de la ligne. Le socle vérifie la provenance et l’organisation avant de fournir une copie privée des données nécessaires au rapprochement. Le domaine ne lit pas le journal de 05 et ne crée aucune seconde recette. Dédupliquer la livraison et la ligne. Refuser un fait hors contrat, une référence contradictoire ou une organisation étrangère. Deux lignes différentes de même montant restent distinctes.

Reprendre le classement existant des [finances](../../../app/src/lib/entites-patrimoine.ts) à la date d’imputation. Une seule détention active à 100 % et une qualité de SCI ou de SCI familiale permettent le rattachement. Une détention absente, partielle, ambiguë ou de qualité inconnue demande vérification. Exclure les autres titulaires connus. Une annulation vérifiée conserve la structure du loyer initial, à la date d’imputation de l’annulation.

Pour une SCI avec exercices comptables enregistrés, suivre leurs dates incluses, même à cheval sur deux années. Signaler un trou ou un chevauchement. À défaut d’exercice enregistré, présenter un total annuel de contrôle, sans inventer de clôture. Calculer en montants entiers et refuser tout dépassement. Ces contrôles ne déterminent aucun régime fiscal.

## R2 · Droits des associés

Contrôler la société, l’année et la version des droits confirmés sur la fiche complète. Vérifier la concordance des parts avec le capital sans compter deux fois une part démembrée. Identifier les dossiers manquants ou incompatibles. Les droits d’une autre année ou d’une autre société ne les remplacent jamais. Conserver les calculs des [fiches existantes](../../../app/src/lib/fiscal-2072). Aucun nouvel arbitrage juridique, aucune attribution automatique d’un écart d’arrondi.

## R3 · Raccordement par 00

Le socle reçoit `bail.signe` et `ecriture.creee`. Il vérifie les sources dans la même organisation. Conserver les références, le journal et la reprise sur ticket. Un bail seul ne produit aucune recette. Permettre le rapprochement des écritures issues de baux anciens sans simuler leur signature. Vérifier les droits en base et côté serveur, le rejet des dossiers étrangers, la concurrence et la reprise après interruption.

## R4 · Lecture et recette par 00

Depuis les finances, distinguer les structures, les périodes et les cas à vérifier. Relier le contrôle des droits à la fiche de la société et de l’année choisies. Montrer les absences et erreurs de lecture, sans code interne. Tester les résultats après rechargement et le refus depuis un autre espace, sur données fictives. Aucune déclaration, clôture ou mise en paiement.
