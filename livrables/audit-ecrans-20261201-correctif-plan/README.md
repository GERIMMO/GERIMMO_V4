# Résumé du plan de paiement

Le bailleur propose un plan de 500 € pour le bail actif. Dans les deux espaces, la version auditée annonce « 3 tranches de 166,66 € ». Trois fois cette somme donnent 499,98 €. Le détail enregistré indique 166,67 €, 166,67 € et 166,66 €, ce qui donne exactement 500 €.

La correction présente le nombre de tranches et renvoie vers leur détail lorsque leurs montants diffèrent. Si elles sont toutes du même montant et que le détail est complet, le montant unitaire est repris de ce détail. Les tests de rendu protègent les deux vues, les trois cas d’affichage et les sommes du cas fictif.

| Écran | Avant à 390 / 768 / 1440 px | Après à 390 / 768 / 1440 px |
|---|---|---|
| Locataire | [390](locataire-avant-390.jpg) · [768](locataire-avant-768.jpg) · [1440](locataire-avant-1440.jpg) | [390](locataire-apres-390.jpg) · [768](locataire-apres-768.jpg) · [1440](locataire-apres-1440.jpg) |
| Bailleur | [390](bailleur-avant-390.jpg) · [768](bailleur-avant-768.jpg) · [1440](bailleur-avant-1440.jpg) | [390](bailleur-apres-390.jpg) · [768](bailleur-apres-768.jpg) · [1440](bailleur-apres-1440.jpg) |
