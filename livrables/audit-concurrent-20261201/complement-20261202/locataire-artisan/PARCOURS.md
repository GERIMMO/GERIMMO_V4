# Complément locataire et artisan

Vérifications du 2 décembre 2026 sur `09599e7e`, base Postgres fictive préparée pour l’audit avec 587 migrations. Chromium simule les trois largeurs. Les états de la campagne initiale ont été recréés sur des dossiers fictifs équivalents quand le scénario avait déjà pris fin.

## Couverture et preuves

| Profil | Écran ou état | 390 px | 768 px | 1440 px |
|---|---|---:|---:|---:|
| ancien-locataire | Accueil après départ | [390](captures/ancien-locataire-accueil-390.jpg) | [768](captures/ancien-locataire-accueil-768.jpg) | [1440](captures/ancien-locataire-accueil-1440.jpg) |
| ancien-locataire | Mon logement après départ | [390](../../roles/captures/ancien-locataire-logement-390.jpg) | [768](captures/ancien-locataire-logement-768.jpg) | [1440](captures/ancien-locataire-logement-1440.jpg) |
| ancien-locataire | Mes documents après départ | [390](captures/ancien-locataire-documents-390.jpg) | [768](captures/ancien-locataire-documents-768.jpg) | [1440](../../roles/captures/ancien-locataire-documents-1440.jpg) |
| ancien-locataire | Échéancier historique | [390](captures/ancien-locataire-paiements-390.jpg) | [768](captures/ancien-locataire-paiements-768.jpg) | [1440](captures/ancien-locataire-paiements-1440.jpg) |
| ancien-locataire | Mes demandes après départ | [390](../../roles/captures/ancien-locataire-demandes-390.jpg) | [768](../../roles/captures/ancien-locataire-demandes-768.jpg) | [1440](captures/ancien-locataire-demandes-1440.jpg) |
| artisan | Mission et agenda partagé | [390](captures/artisan-mission-390.jpg) | [768](captures/artisan-mission-768.jpg) | [1440](captures/artisan-mission-1440.jpg) |
| artisan | Détail d’une sollicitation et préparation du devis | [390](captures/artisan-fiche-devis-390.jpg) | [768](captures/artisan-fiche-devis-768.jpg) | [1440](captures/artisan-fiche-devis-1440.jpg) |
| artisan-prive-fictif | Client fictif retrouvé après recharge | [390](captures/artisan-prive-fictif-fiche-client-390.jpg) | [768](captures/artisan-prive-fictif-fiche-client-768.jpg) | [1440](captures/artisan-prive-fictif-fiche-client-1440.jpg) |
| artisan-prive-fictif | Devis brouillon, 85 € HT et 102 € TTC | [390](captures/artisan-prive-fictif-devis-brouillon-390.jpg) | [768](captures/artisan-prive-fictif-devis-brouillon-768.jpg) | [1440](captures/artisan-prive-fictif-devis-brouillon-1440.jpg) |
| artisan-prive-fictif | PDF validé, consigne sans promesse d’envoi | [390](captures/artisan-prive-fictif-devis-valide-390.jpg) | [768](captures/artisan-prive-fictif-devis-valide-768.jpg) | [1440](captures/artisan-prive-fictif-devis-valide-1440.jpg) |
| artisan-prive-fictif | Rendez-vous fictif enregistré | [390](captures/artisan-prive-fictif-chantier-planifie-390.jpg) | [768](captures/artisan-prive-fictif-chantier-planifie-768.jpg) | [1440](captures/artisan-prive-fictif-chantier-planifie-1440.jpg) |
| artisan-prive-fictif | Confirmation avant dépôt | [390](captures/artisan-prive-fictif-facture-relecture-390.jpg) | [768](captures/artisan-prive-fictif-facture-relecture-768.jpg) | [1440](captures/artisan-prive-fictif-facture-relecture-1440.jpg) |
| artisan-prive-fictif | Détail de facture déposée, 102 € | [390](captures/artisan-prive-fictif-facture-detail-390.jpg) | [768](captures/artisan-prive-fictif-facture-detail-768.jpg) | [1440](captures/artisan-prive-fictif-facture-detail-1440.jpg) |
| artisan-prive-fictif | Déclaration fictive relue, reste 62 € | [390](captures/artisan-prive-fictif-facture-solde-62-390.jpg) | [768](captures/artisan-prive-fictif-facture-solde-62-768.jpg) | [1440](captures/artisan-prive-fictif-facture-solde-62-1440.jpg) |
| locataire-complement | État juste après le dépôt de la pièce | [390](captures/locataire-complement-piece-deposee-390.jpg) | [768](captures/locataire-complement-piece-deposee-768.jpg) | [1440](captures/locataire-complement-piece-deposee-1440.jpg) |
| locataire-complement | Pièce disponible après rechargement | [390](captures/locataire-complement-piece-relue-390.jpg) | [768](captures/locataire-complement-piece-relue-768.jpg) | [1440](captures/locataire-complement-piece-relue-1440.jpg) |
| locataire-complement | Confirmation du signalement fictif | [390](captures/locataire-complement-signalement-envoye-390.jpg) | [768](captures/locataire-complement-signalement-envoye-768.jpg) | [1440](captures/locataire-complement-signalement-envoye-1440.jpg) |
| locataire-complement | Signalement retrouvé avec photo | [390](captures/locataire-complement-signalement-relu-390.jpg) | [768](captures/locataire-complement-signalement-relu-768.jpg) | [1440](captures/locataire-complement-signalement-relu-1440.jpg) |
| locataire-complement | Message envoyé dans le fil | [390](captures/locataire-complement-message-envoye-390.jpg) | [768](captures/locataire-complement-message-envoye-768.jpg) | [1440](captures/locataire-complement-message-envoye-1440.jpg) |
| locataire-complement | Réponse du bailleur retrouvée dans le fil | [390](captures/locataire-complement-conversation-relue-390.jpg) | [768](captures/locataire-complement-conversation-relue-768.jpg) | [1440](captures/locataire-complement-conversation-relue-1440.jpg) |
| bailleur-complement | Le bailleur reçoit le message dans sa session | [390](captures/bailleur-complement-message-recu-390.jpg) | [768](captures/bailleur-complement-message-recu-768.jpg) | [1440](captures/bailleur-complement-message-recu-1440.jpg) |

**21 états aux trois largeurs et 63 captures utiles.** Les trois vues incomplètes de l’ancien locataire et la mission artisan à 1440 px ont un rendu exploitable.

## Observations

- Sur l’ancien colocataire, deux termes dans la période d’engagement donnent 1 280 € affichés à l’accueil, cohérents avec l’historique des paiements. En revanche, la page des demandes rappelle encore que le signalement s’ouvrira après activation du bail. La nouvelle capture d’accueil à 1440 px permet de rapprocher les deux messages sur ordinateur.
- Le détail de la mission confirme le créneau du jeudi 3 décembre, 9 h–11 h, choisi lors de la recette précédente. La fiche de la demande de devis du parc est consultable. Aucun devis n’a été envoyé depuis cette fiche.
- Après création d’un client fictif sur les modules privés locaux, le chantier a conservé le brouillon de 85 € HT et 102 € TTC après recharge. L’application a généré le PDF du devis et conservé un accord de recette, puis un rendez-vous fictif et un bilan avec photo. Le dépôt de la facture de 102 € impose une relecture. Le détail affiche une déclaration privée fictive de 40 € et un solde de 62 € après recharge.

- Le locataire charge une pièce fictive demandée. La base enregistre le dépôt et la pièce se retrouve dans « Mes fichiers » après recharge. Lors de deux essais, la demande disparaît de « À transmettre » sans laisser le message de confirmation visible. Donner un accusé durable ou proposer « Voir la pièce déposée » à cet endroit. Dégâts 2/5, crédibilité 5/5, 0,5 j.
- Un signalement non urgent accompagné d’une image est créé depuis l’espace locataire. La liste montre le dossier et la photo. Un seul incident correspondant est présent dans la base fictive.
- Le message apparaît dans la session du bailleur fictif. Sa réponse est visible dans le fil du locataire après retour à la page de contact.

## Limites

L’instance 3318 est utilisée pour les espaces usuels. Les deux modules artisan privés sont activés exclusivement dans le processus local distinct 3319 du même build, branché à l’émulateur fictif. Aucune signature, intervention physique, transaction bancaire ni expédition réelle. La facture est une pièce d’essai, distincte du PDF du devis généré. Le règlement est une déclaration locale, sans mouvement d’argent. Le chantier fictif a été avancé jusqu’au bilan sans attendre la date réservée. Aucune lecture de données de production.
