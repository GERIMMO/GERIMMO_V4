# Essai guidé de la phase 1

Ouvrez la prévisualisation Vercel de la demande de fusion sur votre téléphone. Si Vercel vous demande de vous identifier, utilisez votre compte habituel. Gardez l’adresse de cet aperçu et remplacez tout ce qui suit `.vercel.app` par `/outils/recette-phase-1`. Vous devez voir **Essai guidé · Phase 1**. Cette adresse est réservée à l’environnement de recette des branches `socle`.

C’est une démonstration sur des dossiers fictifs. Vous changez de rôle au cours de l’essai. N’entrez aucune donnée réelle. Actualiser la page remet les deux parcours à zéro. Vous ne déclenchez ni paiement ni message.

## 1. Loyer et quittance

1. Choisissez **Loyer et quittance**, puis enregistrez les 300 € fictifs. Vérifiez le reçu partiel et le reste de 600 €.
2. Enregistrez le solde de 600 €. La quittance doit distinguer 800 € de loyer et 100 € de charges.
3. Choisissez **Rejouer le dernier versement**. Le solde reste à zéro et vous gardez une seule quittance.

## 2. Incident et facture

1. Revenez aux deux essais. Ouvrez **Incident et facture** puis **Démarrer avec l’assistant**. Lou signale une fuite au lavabo. Utilisez le dessin fourni. Renseignez « Salle d’eau » et « Lavabo » ou laissez les deux champs vides. Choisissez **Envoyer le signalement**.
2. Le bailleur retrouve le lieu saisi et deux devis. Vérifiez qu’aucun artisan n’est présélectionné. Choisissez **Plomberie Alpha** à 110 €, cochez votre accord puis **Confirmer le choix**. L’acceptation de l’artisan est simulée.
3. En tant qu’artisan, gardez 10 h à 12 h et choisissez **Enregistrer mes disponibilités**. Aucun rendez-vous ne doit encore être confirmé. En tant que locataire, enregistrez 9 h à 11 h le même jour. Le rendez-vous commun doit être de 10 h à 11 h, heure de Paris.
4. Cliquez sur **Simuler la fin des travaux**. Lou peut donner son avis sur les travaux. Pour essayer le silence, laissez le constat vide. **Avancer de 6 jours et 23 h** laisse la réponse en attente. **Avancer d’une heure** affiche la validation tacite d’essai. La facture reste à examiner.
5. Choisissez **Examiner la facture**. Vérifiez qu’aucune décision n’est cochée. Téléchargez le document fictif et comparez son montant à celui du devis. Pour tester une correction, refusez la facture avec le motif « Exemple fictif » puis simulez un nouveau dépôt. La version doit changer.
6. Validez la facture après avoir vérifié son montant. Cochez la confirmation, puis **Enregistrer la décision**. La panne qui apparaît est volontaire. Choisissez **Reprendre le suivi**. Il doit rester une seule validation de facture dans la liste des étapes et aucun paiement.

### Si Lou signale un problème

À l’étape 4, choisissez **J’ai des réserves**, indiquez « Le joint fuit encore », puis **Envoyer mon constat**. Faites avancer les sept jours. La réserve doit rester visible et empêcher la validation tacite. Examiner ou corriger la facture ne doit pas effacer la réserve. Essayez aussi **Les travaux sont terminés** pour confirmer vous-même les travaux.

Ce délai de 168 heures à partir du compte rendu est une hypothèse d’essai [suivie en Q143](../QUESTIONS.md). Il n’entraîne aucune réception juridique, aucun départ de garantie et aucun paiement. Vous pouvez examiner la facture séparément, sans attendre la réponse de Lou.

### Si les horaires ne se croisent pas

Recommencez **Incident et facture**. À l’étape 3, remplacez les horaires du locataire par **14 h à 15 h**. Le bailleur doit voir « Rendez-vous à arbitrer ». Pour simuler un accord, renseignez une date future de **15 h à 16 h**, cochez la confirmation des deux personnes et choisissez **Enregistrer l’accord**. Vérifiez la disparition de l’alerte et la confirmation de 15 h à 16 h.

### Pour refaire seulement la comparaison et la facture

L’**essai rapide** conserve le parcours court. **Signaler la fuite fictive** y simule le dialogue avec Lou. Les horaires de l’artisan sont fournis et le délai des travaux n’est pas joué.

## 3. Vérifier les agendas avec trois comptes de test

Utilisez une intervention d’essai sur la base de recette équipée des migrations. Ouvrez **Mes demandes** côté locataire et **Mon agenda** côté propriétaire et artisan. Dans **Rendez-vous partagés**, comparez la référence et l’heure de Paris après chaque rechargement.

1. Vérifiez le premier horaire. Demandez un report. Le créneau initial doit tenir jusqu’à l’accord.
2. Après l’accord, vérifiez que seule la nouvelle date apparaît. Annulez puis vérifiez que cette date est barrée pour tous.
3. Dans le carnet privé activé sur le compte artisan, essayez de réserver une heure occupée puis une heure libérée. Seule la deuxième doit être disponible. Les deux autres comptes ne doivent jamais voir le nom ni l’adresse du client privé.

L’essai guidé en mémoire ne crée pas de rendez-vous dans ces trois comptes.

## Avant de publier

Vérifiez aussi votre navigation habituelle sur l’aperçu avec des comptes de test. Si une étape échoue, relevez le bouton, ce que vous voyez et le téléphone utilisé. Gardez la publication en attente.

L’essai guidé montre le résultat à l’écran avec des exemples en mémoire. Les droits, les écritures et les reprises après panne sont éprouvés séparément sur une base locale jetable par les [tests du paiement](../app/tests/domaines/01-location/recette-paiement.test.ts) et le [parcours de l’intervention](../app/tests/socle/recette-intervention.ts). Cette démonstration ne raccorde pas ces services aux dossiers existants.
