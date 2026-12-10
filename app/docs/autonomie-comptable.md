# Parcours comptable du bailleur

## Location nue au réel en nom propre

1. Dans **Finances**, enregistrez les loyers reçus et les dépenses payées. Conservez leurs justificatifs. Pour un prélèvement d’emprunt, ouvrez **Livre recettes-dépenses → Rapprocher un relevé bancaire → Ventiler une échéance d’emprunt**. Choisissez un justificatif bancaire déposé sous **Autre** et rattaché au logement, puis reprenez les parts de capital, intérêts et assurance. Vous devez avoir confirmé la période fiscale de location nue.
2. Dans **Rapprocher un relevé bancaire**, vérifiez un mois terminé. Choisissez le relevé du compte principal en CSV ou OFX et saisissez les soldes de début et de fin. Vérifiez les associations proposées et les écritures hors relevé. Pour un prélèvement ventilé, cochez les écritures qui, ensemble, égalent le montant du relevé. Les libellés bancaires restent dans le navigateur.
3. Dans **Récapitulatif fiscal → Vérifier mon dossier de déclaration**, confirmez les mois et la continuité des soldes. Résolvez les pièces en attente et les changements du journal. Après vérification des opérations et de la situation fiscale, le dossier affiche les cases à reporter et donne accès à la fiche PDF par immeuble. La saisie se fait sur impots.gouv.fr.

Le dossier guidé couvre un bailleur en nom propre, en pleine propriété, pour une année terminée sur un formulaire vérifié. Les revenus fonciers hors Thira, les déficits antérieurs et les régimes spéciaux demandent une vérification distincte. La formation du résultat réutilise la fiche 2044 de Thira et ses règles existantes. [Formulaire et notices de la DGFiP](https://www.impots.gouv.fr/formulaire/2044/declaration-des-revenus-fonciers)

En **micro-foncier**, le récapitulatif présente les périodes et les qualifications des recettes. Le dossier guidé calcule le montant brut à reporter en 4BE, sans déduire les dépenses ni appliquer l’abattement. Pour le moment, le millésime contrôlé correspond aux revenus 2025. Vérifiez le seuil du foyer et les exclusions du régime avant de reporter ce montant. [DGFiP — location nue et micro-foncier](https://www.impots.gouv.fr/particulier/questions/je-mets-en-location-un-logement-vide-comment-declarer-les-loyers-percus)

## SCI simple à l’impôt sur le revenu

Depuis le récapitulatif de la SCI, enregistrez la répartition des parts pour l’année. Le capital déclaré doit correspondre au total de toutes les parts. L’édition précédente peut être reprise pour l’exercice suivant après confirmation. Toute correction de la répartition crée une version. La fiche 2072-S reste disponible en PDF pour les situations de pleine propriété sans changement d’associé ou cession en cours d’exercice.

## Comptabilité générale

1. Depuis **Livre recettes-dépenses** ou **Écritures & rapports de gestion**, ouvrez **Comptabilité générale**. Pour le meublé au réel ou une société à l’IS, confirmez d’abord le profil fiscal de l’année de clôture et sélectionnez l’entité qui déclare. Pour une agence, le livre couvre ses comptes propres. Le journal de gestion locative reste disponible pour suivre les opérations de mandants.
2. Ouvrez l’exercice avec ses dates et son SIREN. Lors d’une reprise, saisissez d’abord la balance d’ouverture ou collez les quatre colonnes du tableur (compte, intitulé, débit, crédit). Saisissez ensuite les dépenses, recettes et opérations d’inventaire par journal. Conservez une date et une référence de pièce par écriture. Une correction ajoute une contre-écriture et garde l’original.
3. Vérifiez la balance et les mouvements de chaque compte. Le bilan et le compte de résultat préparatoires signalent les soldes que le classement disponible ne couvre pas. Comparez les états aux justificatifs et complétez les opérations d’inventaire avant la clôture.
4. Clôturez l’exercice terminé. Thira fige les écritures, permet de télécharger le FEC et le document qui décrit ses colonnes et reporte les soldes des comptes de bilan, résultat compris, lors de l’ouverture de l’exercice suivant. Faites contrôler un fichier issu d’un dossier de référence avec le testeur de la DGFiP avant de présenter l’export en contrôle. [Spécifications du FEC](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000027804775/2026-07-15) · [Testeur DGFiP](https://www.economie.gouv.fr/dgfip/outil-de-test-des-fichiers-des-ecritures-comptables-fec)
5. Pour un exercice BIC réel ou IS clos en 2025 et relevant du régime simplifié, consignez les réintégrations et les déductions justifiées. À l’IS, saisissez les déficits imputés après vérification de leur solde disponible. Thira applique le plafond de la ligne 360. À l’IR, les déficits antérieurs se traitent sur la déclaration personnelle. Le dossier et le CSV donnent les repères vérifiés des tableaux 2033-A et 2033-B et le résultat à reprendre au cadre C1 de la déclaration 2031-SD ou 2065-SD. Pour un bénéfice à l’IS, vérifiez la répartition entre les taux sur le formulaire officiel. [Liasse 2033 et notice](https://www.impots.gouv.fr/formulaire/2033-sd/liasse-bicsi-regime-rsi-tableaux-ndeg-2033-sd-2033-g-sd)

Pour le LMNP au réel, un exercice civil terminé et encore ouvert peut reprendre les dotations du registre. Vérifiez la convention de décompte dans le registre, préparez l’écriture, puis complétez ou corrigez les sous-comptes du brouillon avant validation. Les biens sortis demandent aussi leurs propres écritures de sortie. L’amortissement comptable est distinct de la déduction et des reports du dossier fiscal.

## Changements en base

Appliquez les migrations du rapprochement, des échéances et des associés, puis `20261210161144_livre_comptable.sql` et `20261210162510_dossier_comptable_fiscal.sql`, selon le manifeste de recette. Les versions des rapprochements, des répartitions et des retraitements, ainsi que les écritures validées, restent dans l’archive de l’espace. Si le journal change, la dernière édition du rapprochement est signalée comme à revoir. Les échéances utilisent le journal locatif et ses qualifications fiscales, avec écriture atomique et protection contre le rejeu.

Une version antérieure de l’application peut être rétablie avec les migrations en place. Les scripts de retour SQL sont destinés aux bases où aucune donnée n’a encore été enregistrée par ces parcours. Appliquez-les dans l’ordre inverse des migrations. Les écritures et leurs qualifications restent conservées après usage.

## Conditions pour étendre le parcours

| Périmètre | Travail de validation et de développement |
|---|---|
| Location nue | Faire contrôler deux années fictives par un cabinet, en incluant charges de copropriété, travaux, intérêts et cas de correction. Étendre le dossier aux millésimes suivants dès leur vérification, aux reports antérieurs et aux cas de détention complexes. |
| SCI à l’IR | Étendre l’historique aux entrées, sorties et démembrements. Étendre les contrôles du dossier et produire les annexes adaptées, avec des exemples vérifiés. |
| LMNP au réel, SCI à l’IS | Vérifier le classement des comptes, les écritures d’inventaire et le FEC sur des dossiers de référence. Étendre le dossier aux sorties d’immobilisations, aux autres millésimes et aux annexes détaillées des liasses 2031 et 2065. |
| Agence | Le livre couvre les comptes propres. Le rapprochement des fonds de mandants et les exigences de garantie financière restent à traiter séparément. |
| Transmission fiscale | Choisir le mode de dépôt par déclaration. Une transmission EDI en production passe par un partenaire habilité et une recette de ses accusés et rejets. |
