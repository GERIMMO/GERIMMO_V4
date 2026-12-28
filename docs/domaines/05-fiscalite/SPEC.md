# 05 · Comptabilité et fiscalité du particulier

Le propriétaire retrouve un seul loyer dans son livre, même après une interruption ou une seconde saisie du même envoi. Il peut vérifier l’origine des montants par logement et par exercice. Le [journal existant](../../../wiki/concepts/Comptabilité.md) et les aides fiscales restent en place.

## Du versement à l’écriture

Le [contrat v1](../../EVENEMENTS.md) limite `loyer.recu` aux références du versement et du bail. Le socle vérifie l’accès et l’origine du versement avant de fournir à 05 les éléments de rapprochement à partir de la source figée. Ils restent privés. Le domaine ne lit ni le bail ni le paiement chez 01.

La base crée déjà la recette à l'encaissement avec [ecrire_encaissement](../../../app/supabase/migrations/20260803_encaissement_supprime_contre_ecritures.sql). Le domaine rapproche cette ligne par son lien au versement. Deux paiements identiques sur le même bail le même jour ont chacun leur ligne. Un montant partiel est rapproché pour sa valeur reçue. Une quittance ne crée aucune seconde recette.

- **R1** — Vérifier l’organisation, les références du fait, le lot, la date civile du paiement et le montant entier en centimes. Une seule recette de loyer d’origine doit correspondre. Une dépense, une contre-écriture ou une ligne d'un autre versement ne peut la remplacer. Refuser toute ambiguïté ou incohérence.
- **R2** — Préparer `ecriture.creee` avec le seul `ecriture_id` et l'identifiant de la ligne comme clé. Sur reprise après panne avant enregistrement, fournir le même résultat. Si le rapprochement a déjà été sauvegardé, ne rien réémettre. Refuser un rapprochement contradictoire. Le socle enregistrera le lien, le fait et la réussite dans la même transaction, avec journal et reprise sur ticket.
- **R3** — Distinguer dates de pièce et d’imputation. Conserver l’original et l’inverse à leurs dates respectives, y compris si l’exercice change. Écarter du total validé un cas non rapproché et signaler l'écart.
- **R4** — Comparer les totaux aux éléments fiscaux existants sans déclarer à la place du bailleur. Ne changer ni l'ordre de répartition des paiements ([Q73](../../../QUESTIONS.md)) ni la numérotation du journal (Q59). Toute nouvelle option en attente de réponse reste fermée côté serveur.
- **R5** — Une facture validée ou une restitution signalée arrive avec des références, sans preuve suffisante pour créer un mouvement supplémentaire ou établir sa qualification fiscale. Conserver le lien pour vérification.
- **R6** — Rendre le rapprochement lisible depuis le livre du propriétaire, sans identifiant technique. Tester séparément le contrat métier, la transaction et les écrans. Vérifier les accès, le double envoi et la reprise sur données fictives.

L’[inventaire](../../INVENTAIRE.md) et la [feuille de route](../../ROADMAP.md) fixent le périmètre. La ventilation entre associés appartient à 06. Les mandats appartiennent à 02.
