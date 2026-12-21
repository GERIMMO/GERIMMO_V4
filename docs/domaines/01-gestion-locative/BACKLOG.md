# 01 · Ordre de réalisation

19 décembre 2026 · Chaque ligne représente au plus une journée, tests inclus. Le suffixe donne le nom de tâche. Commencer uniquement après le verdict **VALIDÉ** de Claude Code sur la demande documentaire. Une branche, une demande de fusion et une case cochée avec ses tests par tâche. La discussion unique reprend les travaux. Seules les demandes validées sur leur dernière révision avec les tests au vert peuvent être intégrées à `socle`. La publication reste réservée au propriétaire.

## Cadre commun

- Suivre AGENTS.md en priorité. Dossier réservé au code `app/src/domaines/01-location`, tests sous `app/tests/domaines/01-location` et `app/e2e/domaines/01-location`. Documents dans `docs/domaines/01-gestion-locative`. Partir de la dernière version de `socle` et nommer les branches `socle-01-sujet` pour activer la recette isolée.
- Commencer avec des données fictives et des services simulés dans le domaine. Les tâches marquées **00** exigent une interface autorisée pour leur raccordement. Si elle manque, consigner le besoin séparément dans docs/DEMANDES_SOCLE.md, laisser la case ouverte et passer à la première tâche indépendante. Toute incertitude juridique passe par QUESTIONS.md via 00.
- Pour chaque ligne, prouver le résultat indiqué par un test automatisé, y compris les refus d'accès R4 sur les opérations concernées. Pour chaque écrit, tester double soumission et échec. Pour chaque écran, tester le parcours en français et les états vide et erreur. Aucun envoi réel.
- Depuis app, lancer npm run lint, npm run typecheck, npm test, npm run build et npm run test:e2e sur banc isolé. Dans la demande, donner le changement pour l'utilisateur, le rôle, les données fictives, les clics et le résultat attendu en prévisualisation, puis les contrôles et limites datés. Une simulation ne vaut pas validation du raccordement.
- Les références R1 à R11 renvoient à [SPEC.md](SPEC.md). Aucune activation de route, migration, abonnement ou tâche périodique par 01.

## Priorité de phase 1 · Paiement et pièce unique

- [x] 01-acces · Établir le contexte de bail. Quand le rôle, l'organisation ou le lien manque, refuser lecture et écriture, même pour un compte membre de deux structures (R4).
- [x] 02-terme · Calculer un mois. Quand le bail couvre la moitié d'avril, produire R5, et en février bissextile utiliser 29 jours.
- [x] 03-echeancier · Construire la suite mensuelle. Quand le calcul est relancé, conserver un appel par période et isoler le solde antérieur.
- [x] 04-imputation · Répartir un versement. Quand une dette est désignée, la servir en premier. À égalité d'intérêt entre dettes échues sans indication, servir la plus ancienne et conserver tout crédit.
- [x] 05-encaissement **00** · Écrire paiement et fait ensemble. Quand la commande est simultanée, obtenir R1 côté paiement. Si montant nul, négatif ou différent à clé identique, refuser sans second fait.
- [x] 06-recu · Préparer la pièce partielle. Quand deux versements distincts laissent un reste, fournir deux reçus datés de leurs montants respectifs, aucune quittance.
- [x] 07-quittance · Construire le document final. Quand R2 est soldé, afficher identités, période et ventilation. Si identité incomplète, conserver le paiement et signaler la pièce en attente.
- [x] 08-livraison **00** · Traiter loyer.recu. Quand deux livraisons arrivent à rebours, obtenir R1 et R2 sans double affectation, y compris si un paiement couvre deux termes.
- [x] 09-archivage **00** · Finaliser les pièces. Quand la pièce finale est disponible, émettre quittance.emise une fois. Sans accord numérique, préparer le papier. Simuler R3.
- [x] 10-loyers · Afficher échéancier et saisie bailleur. Quand le bouton est pressé deux fois, réutiliser la commande, montrer le montant reçu et le reste.
- [x] 11-mes-loyers · Afficher les pièces locataire. Quand le terme est soldé, retrouver la quittance gratuite et les reçus antérieurs. Un changement de canal est daté.
- [x] 12-recette-paiement **00** · Rejouer R1 à R4 sur le chemin isolé fourni par 00. Vérifier les comptes SQL et le journal après coupure et reprise, et le refus RLS entre deux organisations.

## Bien, lot et engagement

- [x] 13-parc · Relier bien et lots. Quand deux lots sont ajoutés, partager l'adresse du bien et conserver deux états indépendants. Refuser un bien étranger.
- [x] 14-bailleur · Présenter les parties. Quand le titulaire est une indivision ou SCI, afficher les représentés et empêcher une signature sans pouvoir établi.
- [x] 15-regime · Contrôler dates et dépôt. Quand le nu est porté par une SCI non familiale, refuser trois ans en régime ordinaire. Vérifier aussi SCI familiale, nom propre, étudiant et plafonds.
- [x] 16-colocation · Distinguer contrat commun et individuel. Quand une chambre est louée séparément, vérifier surface, volume et cumul des loyers. Ne pas traiter un couple seul marié comme colocation.
- [x] 17-pieces **00** · Contrôler pièces et éligibilité. Quand un diagnostic requis manque, une restriction énergétique s'applique ou le plafond local est dépassé sans fondement, expliquer le blocage.
- [x] 18-modele-nu · Préremplir et prévisualiser le modèle nu. Quand un champ réglementaire manque, l'indiquer sans ouvrir la signature. Refuser les régimes exclus.
- [x] 19-modele-meuble · Produire la variante meublée. Quand le mobilier est incomplet, signaler les éléments manquants. Vérifier durée et inventaire joint.
- [x] 20-modele-colocation · Générer la variante commune ou individuelle. Quand trois personnes partagent un bail commun, obtenir trois signataires locataires. En individuel, isoler les contrats.
- [x] 21-caution · Préparer l'acte et l'espace garant. Quand la caution est incompatible, la mention manque ou la personne garantie est ambiguë, bloquer. Vérifier R4 et l'accès à la copie.
- [x] 22-signature **00** · Figer les versions et preuves. Quand une version change, invalider les invitations précédentes. Un refus ou une preuve incomplète ne produit aucun bail signé. Avant chaque signature bailleur, relire les droits et appeler `exigerPouvoirSignature` de 14-bailleur sur le dossier à jour. Tester le retrait du pouvoir après affichage et avant signature.
- [x] 23-activation **00** · Finaliser le parcours bailleur et locataire. Quand la dernière preuve est rejouée, vérifier R5 et un exemplaire par partie. Aucune vacance au renouvellement.

## Suivi du bail

- [x] 24-relances · Appliquer les seuils. Quand le seuil est franchi, générer une seule intention par palier. Solde, montant sous seuil ou barème absent empêchent l'envoi.
- [x] 25-plan · Préparer acompte et tranches. Quand leur somme diffère de la dette, signaler l'écart. Quand tous signent, couvrir uniquement la dette convenue.
- [x] 26-suivi-plan **00** · Afficher les paliers et la dette restante. Quand les paiements arrivent, obtenir R6 sans double déduction ni pénalité.
- [x] 27-irl · Calculer la proposition. Vérifier R7 avec clause et R7 bis sans clause. Empêcher la hausse si la série est incohérente, la hausse gelée ou le délai expiré.
- [ ] 28-validation-irl **00** · Afficher indices et choix. Quand la proposition est écartée, conserver le loyer. Après demande valide en cours de mois, ne modifier que la période applicable.
- [x] 29-facture · Projeter facture.validee. Quand les UUID sont rejoués, vérifier R11. Avec données complètes simulées, exclure tout poste non récupérable et suspendre les postes non justifiés.
- [ ] 30-prorata · Calculer la part annuelle. Quand l'année est bissextile, obtenir R8. Exclure les jours vacants et traiter séparément la consommation mesurée.
- [ ] 31-decompte **00** · Afficher et dater le détail. Quand le délai d'un mois n'est pas écoulé, ne produire aucun appel. Vérifier justificatifs accessibles pendant six mois.
- [ ] 32-solde-charges · Calculer complément ou avoir. Quand le locataire est parti, intégrer une seule fois le solde au décompte. Quand les douzièmes sont dus et demandés, préserver le total au centime.

## Visite et départ

- [ ] 33-visite-mobile · Saisir pièce et équipements sur écran de 390 px. Quand la visite est interrompue, retrouver observations, photos privées, compteurs et clés sans doublon.
- [ ] 34-entree **00** · Signer l'entrée et remettre les copies. Quand un complément est demandé dans le délai applicable, dater l'ajout sans modifier le constat initial. Tester le premier mois de chauffe.
- [ ] 35-conge-locataire · Calculer le préavis. Quand seule la première présentation est connue, ne pas lancer le délai. Vérifier nu ordinaire, réduction justifiée et meublé.
- [ ] 36-conge-bailleur · Préparer le congé motivé. Quand le délai est insuffisant, la protection non résolue ou la reprise interdite, bloquer l'édition définitive.
- [ ] 37-notification **00** · Enregistrer preuve et destinataires. Quand une notification est rejouée, produire un seul conge.enregistre. Distinguer jours dus selon l'auteur et la relocation.
- [ ] 38-sortant · Suivre le colocataire. Quand le remplaçant entre avant six mois, arrêter la solidarité applicable à la bonne date. Sinon vérifier la borne de six mois, sans fermer le bail commun.
- [ ] 39-sortie **00** · Comparer les constats et signer. Quand la dernière preuve de sortie arrive deux fois, produire un seul edl_sortie.signe. Une entrée ne produit jamais ce fait.
- [ ] 40-depot · Préparer la restitution. Quand les clés sont rendues, calculer le délai selon conformité, distinguer vétusté, justificatifs et retenues validées. Sans entrée, bloquer les retenues pour dégradation.
- [ ] 41-retard · Suivre provision collective et échéance. Quand le plafond de 20 % est dépassé, refuser l'excédent. Tester majoration et exception de l'adresse manquante imputable au locataire.
- [ ] 42-restitution **00** · Consommer edl_sortie.signe et enregistrer le règlement. Quand seule la signature existe, aucun fait de paiement. Vérifier R10 et conserver un décompte même à solde nul.
- [ ] 43-vacance **00** · Recalculer l'occupation après chaque changement. Quand clés et départ arrivent dans les deux ordres, obtenir R9 même si le dépôt reste en attente. Un nouveau cycle permet une nouvelle vacance.
- [ ] 44-recette-depart **00** · Traverser congé, sortie mobile, clés, dépôt et vacance sur le banc. Quand une livraison échoue puis reprend, retrouver R9 et R10 et aucune fuite interorganisation.

## Préparation de la phase 3

- [ ] 45-candidature · Simuler candidature.retenue. Quand le lot appartient à l'organisation, obtenir R11. Sinon refuser. Sans données autorisées, ne créer ni personne ni contrat signé.
- [ ] 46-projections **00** · Tester les contrats enrichis une fois disponibles. Quand les données autorisées complètent les références 03 ou 08, enrichir une seule ébauche ou ligne de dépense sans accès direct aux tables sources.
