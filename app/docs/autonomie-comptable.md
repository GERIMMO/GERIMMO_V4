# Parcours comptable du bailleur

## Location nue au réel en nom propre

1. Dans **Finances**, enregistrez les loyers reçus et les dépenses payées. Conservez leurs justificatifs. Pour un prélèvement d’emprunt, ouvrez **Livre recettes-dépenses → Rapprocher un relevé bancaire → Ventiler une échéance d’emprunt**. Choisissez un justificatif bancaire déposé sous **Autre** et rattaché au logement, puis reprenez les parts de capital, intérêts et assurance. Vous devez avoir confirmé la période fiscale de location nue.
2. Dans **Rapprocher un relevé bancaire**, vérifiez un mois terminé. Choisissez le relevé du compte principal en CSV ou OFX et saisissez les soldes de début et de fin. Vérifiez les associations proposées et les écritures hors relevé. Pour un prélèvement ventilé, cochez les écritures qui, ensemble, égalent le montant du relevé. Les libellés bancaires restent dans le navigateur.
3. Dans **Récapitulatif fiscal → Vérifier mon dossier de déclaration**, confirmez les mois et la continuité des soldes. Résolvez les pièces en attente et les changements du journal. Après vérification des opérations et de la situation fiscale, le dossier affiche les cases à reporter et donne accès à la fiche PDF par immeuble. La saisie se fait sur impots.gouv.fr.

Le dossier guidé couvre un bailleur en nom propre, en pleine propriété, pour une année terminée sur un formulaire vérifié. Les revenus fonciers hors Thira, les déficits antérieurs et les régimes spéciaux demandent une vérification distincte. La formation du résultat réutilise la fiche 2044 de Thira et ses règles existantes. [Formulaire et notices de la DGFiP](https://www.impots.gouv.fr/formulaire/2044/declaration-des-revenus-fonciers)

En **micro-foncier**, le récapitulatif présente les périodes et les qualifications des recettes. Le dossier guidé calcule le montant brut à reporter en 4BE, sans déduire les dépenses ni appliquer l’abattement. Pour le moment, le millésime contrôlé correspond aux revenus 2025. Vérifiez le seuil du foyer et les exclusions du régime avant de reporter ce montant. [DGFiP — location nue et micro-foncier](https://www.impots.gouv.fr/particulier/questions/je-mets-en-location-un-logement-vide-comment-declarer-les-loyers-percus)

## SCI simple à l’impôt sur le revenu

Depuis le récapitulatif de la SCI, enregistrez la répartition des parts pour l’année. Le capital déclaré doit correspondre au total de toutes les parts. L’édition précédente peut être reprise pour l’exercice suivant après confirmation. Toute correction de la répartition crée une version. La fiche 2072-S reste disponible en PDF pour les situations de pleine propriété sans changement d’associé ou cession en cours d’exercice.

## Changements en base

Appliquez `20261210151703_rapprochements_bancaires.sql`, `20261210152945_echeances_emprunt.sql` et `20261210154105_associes_sci_par_exercice.sql` dans cet ordre sur le banc de recette. Les éditions successives du rapprochement et des répartitions restent dans l’archive de l’espace. Si le journal change, la dernière édition du rapprochement est signalée comme à revoir. Les échéances utilisent le journal locatif et ses qualifications fiscales, avec écriture atomique et protection contre le rejeu.

Une version antérieure de l’application peut être rétablie avec les migrations en place. Les scripts de retour SQL sont destinés aux bases où aucune donnée n’a encore été enregistrée par ces parcours. Appliquez-les dans l’ordre inverse des migrations. Les écritures et leurs qualifications restent conservées après usage.

## Conditions pour étendre le parcours

| Périmètre | Travail de validation et de développement |
|---|---|
| Location nue | Faire contrôler deux années fictives par un cabinet, en incluant charges de copropriété, travaux, intérêts et cas de correction. Étendre le dossier aux millésimes suivants dès leur vérification, aux reports antérieurs et aux cas de détention complexes. |
| SCI à l’IR | Étendre l’historique aux entrées, sorties et démembrements. Étendre les contrôles du dossier et produire les annexes adaptées, avec des exemples vérifiés. |
| LMNP au réel, SCI à l’IS | Tenir les comptes en partie double, traiter les écritures d’inventaire et la clôture, produire les états et les liasses, puis vérifier le FEC sur des dossiers de référence. |
| Agence | Traiter à part les rapprochements des fonds de mandants, les mandats et les exigences de garantie financière. |
| Transmission fiscale | Choisir le mode de dépôt par déclaration. Une transmission EDI en production passe par un partenaire habilité et une recette de ses accusés et rejets. |
