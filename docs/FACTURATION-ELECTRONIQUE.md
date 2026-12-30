# Facturation électronique · Cadrage ThiraHome

30 décembre 2026 · Complément à l’audit du 29 décembre, lot E

## Échéances

| Échéance | Obligation pour les entreprises concernées |
|---|---|
| 1er septembre 2026 | Réception pour les assujettis à la TVA établis en France, y compris ceux en franchise en base. Émission et transmission des données pour les grandes entreprises et les ETI, selon les opérations. |
| 1er septembre 2027 | Émission et transmission des données pour les PME et micro-entreprises, selon les opérations. |

La réception est déjà applicable. Vérifier dès le démarrage la catégorie de l’entité qui facture les abonnements ThiraHome, son régime de TVA et sa capacité à recevoir via une plateforme agréée. Les artisans gèrent la réception pour leur propre entreprise. [Calendrier de la DGFiP](https://www.impots.gouv.fr/professionnel/questions/partir-de-quand-suis-je-concerne-par-la-reforme-de-la-facturation) · [Démarche Service Public](https://entreprendre.service-public.gouv.fr/vosdroits/F39785)

## Flux à préparer

| Flux | Émetteur | Traitement |
|---|---|---|
| Facture d’intervention à une entreprise assujettie établie en France | Artisan qui réalise la prestation | Pour une opération dans le champ, facture électronique via la plateforme agréée de l’artisan. |
| Facture ou note d’intervention à un particulier | Artisan | Le client reçoit son document habituel. Pour une opération concernée, les données requises sont transmises à l’administration via la plateforme agréée. |
| Abonnement à ThiraHome | Entité qui vend l’abonnement | Facture électronique pour un client professionnel dans le champ B2B français. Pour une vente à un particulier dans le champ, transmission des données requises via la plateforme de ThiraHome. |
| Achat professionnel de ThiraHome ou d’un artisan | Fournisseur | Réception routée vers la plateforme agréée de l’acheteur pour les factures entrant dans le champ. |
| Quittance de loyer d’habitation | Bailleur ou mandataire | Justificatif distinct, maintenu dans le parcours locatif. La quittance est gratuite sur demande et détaille le loyer et les charges. L’envoi dématérialisé suppose l’accord exprès du locataire. En cas de paiement partiel, délivrer un reçu. |

Un artisan en franchise en base demeure assujetti. Un bailleur dont les loyers d’habitation sont exonérés peut devoir recevoir les factures de ses achats professionnels selon son statut et son identification, notamment son SIREN. Qualifier séparément les situations particulières, les flux internationaux et les prestations du bâtiment en autoliquidation. Pour les prestations dont la TVA est exigible à l’encaissement, qualifier également l’obligation et les échéances de la transmission des paiements. [Périmètre et paiements selon la DGFiP](https://www.impots.gouv.fr/japprofondis-mes-connaissances-sur-la-reforme) · [Opérations exonérées](https://www.impots.gouv.fr/professionnel/questions/je-nemets-pas-de-facture-ou-je-facture-sans-tva-suis-je-concerne-par-la) · [Fiche DGFiP pour les bailleurs](https://www.impots.gouv.fr/sites/default/files/media/1_metier/2_professionnel/EV/2_gestion/290_facturation_electronique/fiches_reforme/fiche-loueurmeuble.pdf) · [Article 21 de la loi du 6 juillet 1989](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000028806698/)

## Choix à valider avant développement

- Préparer **Factur-X** pour les flux où ThiraHome produit la facture. Le même fichier contient une représentation lisible PDF/A-3 et les données de facture en XML. Vérifier le profil et les règles de validation avec la plateforme sélectionnée. L’écosystème accepte aussi des formats structurés comme UBL et CII. [Formats du socle selon la DGFiP](https://www.impots.gouv.fr/sites/default/files/media/1_metier/2_professionnel/EV/2_gestion/290_facturation_electronique/specification_externes_b2b/version_2-1_du_29_07_2022/dossier-de-specifications-externes-de-la-facturation-electronique-v2.1.pdf#page=24) · [Fonction des plateformes agréées](https://entreprendre.service-public.gouv.fr/vosdroits/F39785)
- Raccorder ThiraHome à une plateforme agréée en qualité de solution compatible si ce modèle est retenu. Comparer les plateformes figurant sur la liste officielle pour la réception, l’émission, la déclaration des transactions et des paiements, l’accès aux statuts et aux motifs de refus, la portabilité et la disponibilité d’un environnement d’essai. Vérifier si plusieurs artisans peuvent raccorder leur propre compte sans partager les documents d’une entreprise avec une autre. [Liste officielle des plateformes agréées](https://www.impots.gouv.fr/je-consulte-la-liste-des-plateformes-agreees)
- Confirmer qui établit la facture, pour quel émetteur, et quelle entreprise est responsable de chaque déclaration. Préserver la numérotation propre à chaque émetteur et la cohérence avec son outil comptable. Si ThiraHome établit les factures de l’artisan en son nom et pour son compte, faire cadrer le mandat préalable et la remise des documents. L’artisan conserve sa responsabilité de fournisseur pour la facturation et la TVA. [BOFiP sur le mandat de facturation](https://bofip.impots.gouv.fr/export/pdf/334843#page=5)
- Fixer les données réellement requises et leur origine avec la comptabilité et la plateforme. Identifier l’émetteur et le destinataire, distinguer professionnel et particulier, déterminer le régime de TVA et tracer l’émission, la réception, les refus et les avoirs. Prévoir un rapprochement entre factures, encaissements et déclarations, une reprise sans double envoi et des droits limités à chaque organisation.

## Calendrier de préparation

| Fenêtre | Résultat attendu |
|---|---|
| Dès maintenant | État des lieux de la réception obligatoire, de l’identité de l’émetteur ThiraHome, des plateformes déjà utilisées et des justificatifs actuels. |
| Janvier à mars 2027 | Cartographie des flux et cas limites, responsabilité et mandat validés, plateforme retenue dans la liste agréée. |
| Avril à juin 2027 | Spécification du futur raccordement, du contenu Factur-X, des déclarations et du rapprochement. Plan d’essai avec des organismes et des documents fictifs. |
| Juillet à mi-août 2027 | Dans un lot de développement autorisé séparément, recette isolée et décision de mise en service avant le 1er septembre. Prévoir une marge pour les refus ou corrections. |

La recette future doit couvrir une facture d’artisan destinée à une entreprise française, une prestation à un particulier, un abonnement professionnel et un abonnement à un particulier, une facture fournisseur reçue, un avoir, un paiement partiel et le rejeu après refus ou interruption. Pour chaque cas, rapprocher le document, les données de la plateforme et les écritures. Vérifier à part le parcours quittance et l’isolation des organisations. Ce lot livre le cadrage documentaire.
