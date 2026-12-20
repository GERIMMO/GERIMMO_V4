# 03 · Mise en location — ordre de réalisation

[Critères A à L du cahier des charges](SPEC.md#recette-vérifiable) · Phase 3 · 19 décembre 2026

Une ligne par branche et par demande de fusion. Suivre le préfixe de recette imposé par AGENTS.md et docs/PREVISUALISATIONS.md, par exemple `socle-03-vacance`. Chaque estimation inclut les tests de la ligne. Cocher uniquement la ligne livrée, décrire en français le changement et les gestes de test sur l’aperçu isolé, puis attendre le verdict avant la suivante. Aucune fusion automatique.

Code dans `app/src/domaines/03-mise-en-location`, tests dans les répertoires correspondants de `app/tests/domaines` et `app/e2e/domaines`. Vitest pour les règles, Playwright pour les parcours raccordés. Données fictives propres à la branche, aucun service réel. Appliquer les contrôles d’AGENTS.md et signaler toute limite de recette.

## Travaux indépendants sur données fictives

La [nº 452](https://github.com/GERIMMO/GERIMMO_V4/pull/452) couvre uniquement la règle serveur de vacance et ses tests sur données fictives. Les prérequis de raccordement sont consignés dans [DEMANDES_SOCLE.md](../../DEMANDES_SOCLE.md). Les tâches suivantes attendent la phase 3. Les simulations ne modifient jamais le contrat v1.

- [x] **01 · vacance · ½ j** — A, L. Rejouer deux fois le même fait produit un brouillon. Un préavis, une inscription ou un ancien bail ne l’ouvrent ni ne le ferment.
- [ ] **02 · fiche · ½ j** — A, C. Une correction remplace la version précédente sans ressaisie. Une ancienne révision reste sans effet. Une surface manquante est signalée.
- [ ] **03 · loyers · 1 j** — B, C. Tester la limite au centime, le cumul des plafonds, le gel F et le complément non qualifié. Chaque blocage indique la règle concernée.
- [ ] **04 · energie · ½ j** — C. Une échéance dépassée, une classe interdite à la date cible ou un territoire non qualifié suspendent la sortie. Un dossier valide lève ce blocage.
- [ ] **05 · annonce · 1 j** — B, D. L’aperçu affiche 820 €, les charges, les classes, les dépenses et les mentions applicables. Vérifier les variantes nue, meublée et encadrée, sans donnée privée.
- [ ] **06 · export · 1 j** — C, D. Copier et télécharger produisent les mêmes montants, visuels requis dans le dossier, lien et médias autorisés. En cas de blocage, aucune sortie publiable.
- [ ] **07 · canaux · 1 j** — D, J. Deux partenaires simulés reçoivent chacun une intention. Sans contrat actif ou déduplication, seul l’export est disponible. Un échec ne relance pas les succès.
- [ ] **08 · disponibilites · ½ j** — E. L’écran propriétaire reprend les plages connues, refuse une fin antérieure au début et distingue retrait libre et annulation réservée.
- [ ] **09 · visite · 1 j** — E, F. L’écran candidat propose seulement les places libres. Simuler un conflit de déplacement conserve l’ancienne réservation. Aucune pièce demandée.
- [ ] **10 · dossier · 1 j** — F, H. Après visite, les deux modes de dépôt conduisent au parcours de 12 simulé. Une pièce interdite n’est jamais proposée. Un partage révoqué coupe la consultation.
- [ ] **11 · comparaison · 1 j** — G. Tester les fractions exactes, ex æquo, alternatives, doublons et valeurs absentes. Changer les données étrangères aux deux indicateurs ne change aucun rang.
- [ ] **12 · choix · 1 j** — G, H. L’écran explique chaque calcul. Retour, classement et retrait ne produisent aucune commande de choix. Seule la confirmation explicite en produit une.
- [ ] **13 · fermeture · ½ j** — J, L. Simuler le choix ferme les entrées, liste les retraits manuels et prépare les annulations. Le bail du même cycle clôt l’offre.

## Raccordements après livraison des dépendances de 00

N’activer chaque ligne qu’avec les contrats, tables, droits et routes correspondants fournis par 00. En cas de dépendance manquante, avancer sur la prochaine ligne indépendante. Conserver les changements de 03 dans ses seuls dossiers.

- [ ] **14 · projections · 1 j** — A, L. Sur banc isolé, rejouer vacance, correction et bail hors ordre conserve une seule offre à jour. Une panne annule les écritures, la reprise aboutit une fois.
- [ ] **15 · reservations · 1 j** — E, K. Deux réservations concurrentes donnent une place. Une annulation autorisée la libère et informe le visiteur une fois. Un tiers ne peut ni déplacer ni annuler.
- [ ] **16 · candidatures · 1 j** — F, G, H. L’inscription seule ne crée aucune sélection. Une projection liée alimente la comparaison. Correction, révocation et retrait actualisent uniquement le dossier visé.
- [ ] **17 · transaction · 1 j** — H, I. Vérifier sous concurrence le choix unique, les UUID exacts, les trois destinataires, le double clic, la révision périmée et le retour arrière sur panne.
- [ ] **18 · reprises · 1 j** — D, J. Sur partenaires factices, simuler une réponse perdue puis reprendre. Compter une publication et un retrait effectifs par destination, sans réémission du choix.
- [ ] **19 · confidentialite · 1 j** — K. Tester le refus interorganisation et entre candidats en lecture et écriture, l’absence de secrets au journal et la purge à échéance.
- [ ] **20 · parcours · 1 j** — A à L. Automatiser sur l’aperçu isolé le parcours vacance, annonce, visite, dossier, choix humain et clôture au fait de bail signé. Vérifier les résultats des tests ciblés de panne, doublon et isolation. Documenter les gestes de recette pour le propriétaire.

La sortie de phase requiert le contrôle de Claude Code et la validation humaine de l’aperçu isolé. Le propriétaire conserve la décision de publication.
