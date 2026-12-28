# 05 · Phase 2

Liste figée le 28 décembre 2026 à partir de la [feuille de route](../../ROADMAP.md), de l’[inventaire](../../INVENTAIRE.md) et du [contrat](../../EVENEMENTS.md). Six tâches pour 05, suivies de quatre pour 06. Le rôle 00 prend les raccordements partagés sur des branches séparées. Chaque ligne renvoie à la [spécification](SPEC.md).

- [x] **05-01 · Rapprochement des loyers** — R1 et R2. Pour un versement même partiel, retrouver la seule recette existante et préparer le fait destiné à 06. Tester paiements identiques distincts, reprise, doublon, conflit et organisation étrangère. Règle isolée, sans accès à la base.
- [x] **05-02 · Corrections par exercice** — R3. Totaliser par lot et par exercice. Vérifier l’inverse exact, les dates, le passage de décembre à janvier et l’arrivée désordonnée sans double correction.
- [x] **05-03 · Contrôle fiscal** — R4. Comparer les éléments fiscaux fournis au journal, montrer les écarts et les éléments manquants. Vérifier que la variante de répartition Q73 reste fermée.
- [ ] **05-04 · Factures et dépôts** — R5. Rapprocher les références reçues, sans inventer de paiement, de déduction ou de recette. Refuser les liens incompatibles.
- [ ] **05-05 · Livraison des événements (00)** — R1 à R5. Raccorder le chemin réel et la reprise dans le socle, avec les données autorisées, les protections SQL, les tests de concurrence, de panne, de reprise et d’isolation. Conserver les écritures historiques.
- [ ] **05-06 · Livre et recette (00)** — R6. Afficher les contrôles par exercice dans le parcours existant. Prouver sur navigateur que deux envois identiques ne comptent qu’une fois et qu’un autre espace ne voit rien.

La suite figée pour 06 comprend le rapprochement par SCI, les droits des associés par exercice, le raccordement des événements et l’affichage avec recette.
