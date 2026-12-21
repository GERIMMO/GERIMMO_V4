# Journal des décisions

- 2026-12-18 • 00 conserve le code historique et réserve un dossier par domaine pour les évolutions.
- 2026-12-18 • Les identifiants de marque restent inchangés jusqu’au chantier dédié.
- 2026-12-18 • Une livraison transactionnelle par destinataire permet de reprendre uniquement les échecs.
- 2026-12-18 • Le schéma privé socle reste fermé aux clients. Aucun branchement métier dans cette demande.
- 2026-12-18 • Vitest, Playwright et le manifeste PostgreSQL existants restent les outils de référence.
- 2026-12-18 • Toute branche doit utiliser une base Supabase de test existante validée par 00 et refuser les accès externes réels.
- 2026-12-19 • Les essais utilisent le projet indépendant gratuit Tira Tests, sans copie de données de production.
- 2026-12-19 • Vercel suit le préfixe socle dans recette, sans import des paramètres partagés de Preview.
- 2026-12-20 • 00 prépare en phase 1 les paiements, le cycle de vacance et les créneaux d’intervention. Les raccordements de 03 et 04 attendent la phase 3 et les contrôles de [DEMANDES_SOCLE.md](DEMANDES_SOCLE.md).
- 2026-12-20 • 00 réutilise la clé d’envoi de l’encaissement pour `loyer.recu` dans la même transaction. Une ancienne saisie sans événement ne déclenche aucun rattrapage automatique.
- 2026-12-20 • 00 fige la part du versement et le reste dû par appel avant de libérer le bail. La livraison de 01 retrouve le reçu initial même si le règlement du solde arrive en premier.
- 2026-12-20 • 00 archive le texte imprimable et émet `quittance.emise` dans la même transaction. La remise fictive conserve l’identifiant de la pièce et permet une reprise tracée après échec ou après 15 minutes sans réponse.
- 2026-12-20 • 00 vérifie le paiement et la remise avec deux fenêtres Chrome reliées à la copie PostgreSQL jetable. Les droits du locataire sont relus à chaque téléchargement, y compris si son écran est resté ouvert.
- 2026-12-20 • 00 parallélise les contrôles vers socle et y maintient les tests de sécurité et d’isolation. La [suite complète](CI.md) reste obligatoire vers main. Le contrôle final exige la réussite de chaque travail prévu pour la cible.
- 2026-12-21 • 00 rend la preuve de révision et les comptes de tests visibles dans le contrôle obligatoire reçu par Claude sur commentaire. La recette de paiement et les vérifications historiques des formulaires, lots et baux font partie du contrôle rapide.
- 2026-12-21 • 00 complète la preuve de test envoyée à Claude pour Q129 et Q130. Le contrôle obligatoire indique les comptes de chaque fichier Vitest de domaine modifié et de la recette de paiement, sans joindre les journaux.
- 2026-12-21 • Pour 17-pieces, 00 vérifie le titulaire et les rapports du brouillon dans la base isolée. 01 refuse les dossiers incomplets et les loyers sans référence applicable. Le zonage et les justificatifs complémentaires restent simulés en recette. Aucune signature automatique.
- 2026-12-21 • 00 aligne le fichier de vérification Claude sur celui de la [n° 457](https://github.com/GERIMMO/GERIMMO_V4/pull/457) pour lever le conflit de la n° 447. Le contrôle final transmet la preuve de révision aux deux déclencheurs. Chaque nouvelle révision de la n° 447 exige sa propre suite complète.
