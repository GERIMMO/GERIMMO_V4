# Données de test de l’audit du 29 décembre

Le script `app/scripts/nettoyage-audit-29-12.mjs` produit un inventaire en transaction PostgreSQL en lecture seule. Il reste à identifier les UUID dans l’organisation de test et à faire valider la liste avant toute opération sur la production.

| Données à confirmer | Identification |
| --- | --- |
| Biens `AUDIT` et `TEST` | Libellé exact et UUID de chaque bien dans l’organisation |
| Appartement nu et immeuble de sept lots `TEST AUDIT CLAUDE` | Libellé exact, UUID et nombre de lots. Le plan joint les lots, la détention, le bail brouillon sans document signé, les contrats de fourniture, les compteurs et les dépenses liés |
| Incident `0004` et son devis | UUID dans l’organisation, avec référence `INC-2026-0004` ou l’ancien format `0004`. Le plan joint la consultation, les sollicitations et le devis |
| Locataire `Lucie TESTCLAUDE` | Prénom, nom et UUID de la fiche. Le plan joint ses messages |
| Rappel `TEST AUDIT CLAUDE` | Titre exact, alerte manuelle et UUID |
| Artisan fictif | UUID et raison sociale exacte. Le lien avec l’organisation ou l’incident sélectionné doit être confirmé |
| Comptes indiqués « 91360 » et `resend.dev` | UUID et courriel exact fournis par le responsable. Un code postal ou un domaine ne suffit jamais à choisir un compte |

1. Préparez un fichier privé `perimetre.json` contenant `organisation` avec l’UUID exact. Avec cette seule clé, l’inventaire affiche les candidats nommés. Le script utilise les variables `PGHOST`, `PGDATABASE`, `PGUSER` et `PGPASSWORD` fournies par l’opérateur. Le banc local utilise une base `gerimmo_ci_…` sur l’interface de boucle locale.
2. Exécutez `node scripts/nettoyage-audit-29-12.mjs inventaire /chemin/prive/perimetre.json` depuis `app/`. Renseignez `selection` avec les listes d’UUID approuvées, sous les clés `biens`, `incidents`, `persons` ou `alerts`. Renseignez au besoin `artisan` avec `id` et `raisonSociale`, et `comptes` avec une liste d’objets `id` et `email`.
3. Relancez l’inventaire. Relisez chaque identifiant retenu, chaque dépendance et l’empreinte affichée. Faites confirmer le plan et l’existence d’un point de restauration de la base et des fichiers avant une application en production. Une dépendance extérieure, un objet Storage, une pièce rattachée ou une référence inattendue demande un traitement séparé.
4. Après accord, lancez `node scripts/nettoyage-audit-29-12.mjs appliquer /chemin/prive/perimetre.json EMPREINTE /chemin/hors-depot/sauvegarde.json`. Le fichier doit être neuf. Le script reprend le plan, verrouille les seules lignes retenues et valide l’existence d’une sauvegarde privée écrite avant les suppressions. Les contrôles et les déclencheurs SQL restent actifs. Un échec annule la transaction.

L’export privé conserve les lignes métier retenues et l’identification minimale des comptes Auth. Les sessions, les secrets d’authentification et les octets Storage relèvent du point de restauration, pas de l’export JSON. Conservez l’export hors du dépôt et des journaux partagés.
