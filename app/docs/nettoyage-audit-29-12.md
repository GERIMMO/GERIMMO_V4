# Données de test de l’audit du 29 décembre

Le script `app/scripts/nettoyage-audit-29-12.mjs` produit un inventaire en transaction PostgreSQL en lecture seule. Le responsable doit autoriser l’inventaire sur la production, puis approuver séparément la liste des lignes et dépendances à supprimer. Les UUID de production restent à confirmer.

| Données à confirmer | Identification |
| --- | --- |
| Biens `AUDIT` et `TEST` | Libellé exact et UUID de chaque bien dans l’organisation |
| Appartement nu et immeuble de sept lots `TEST AUDIT CLAUDE` | Libellé exact, UUID et nombre de lots. Le plan joint les lots, la détention, le bail brouillon sans document signé, les contrats de fourniture, les compteurs et les dépenses liés |
| Incident `0004` et son devis | UUID dans l’organisation, avec référence `INC-2026-0004` ou l’ancien format `0004`. Le plan joint la consultation, les sollicitations et le devis |
| Locataire `Lucie TESTCLAUDE` | Prénom, nom et UUID de la fiche. Le plan joint ses messages |
| Rappel `TEST AUDIT CLAUDE` | Titre exact, alerte manuelle et UUID |
| Artisan fictif | UUID et raison sociale exacte. Le lien avec l’organisation ou l’incident sélectionné doit être confirmé |
| Comptes indiqués « 91360 » et `resend.dev` | UUID et courriel exact fournis par le responsable. Un code postal ou un domaine ne suffit jamais à choisir un compte |

## Recette locale

Depuis `app/`, passez `PGHOST`, `PGDATABASE`, `PGUSER` et, si nécessaire, `PGPORT` et `PGPASSWORD`. Les commandes `inventaire` et `appliquer` utilisent une base `gerimmo_ci_…` sur `localhost` ou `127.0.0.1`. Préparez un fichier privé `perimetre.json` contenant `organisation` avec l’UUID exact. Avec cette seule clé, l’inventaire affiche les candidats nommés.

```sh
node scripts/nettoyage-audit-29-12.mjs inventaire /chemin/prive/perimetre.json
node scripts/nettoyage-audit-29-12.mjs appliquer /chemin/prive/perimetre.json EMPREINTE /chemin/hors-depot/sauvegarde.json
```

Dans `selection`, renseignez les listes d’UUID à relire sous les clés `biens`, `incidents`, `persons` ou `alerts`. Renseignez au besoin `artisan` avec `id` et `raisonSociale`, et `comptes` avec une liste d’objets `id` et `email`.

## Production après accord

1. Après accord pour l’inventaire, relevez dans le tableau de bord Supabase la connexion directe ou **Session pooler** du projet approuvé, sur le port 5432, et récupérez son certificat racine. Dans le fichier privé `perimetre.json` hors du dépôt, ajoutez la section `production` avec `hote`, `utilisateur`, `base` et `certificat` (chemin absolu du certificat). Fournissez le mot de passe PostgreSQL via `NETTOYAGE_AUDIT_PRODUCTION_PGPASSWORD` dans la session de l’opérateur. Le script vérifie le certificat et le nom du serveur TLS. [Connexion à PostgreSQL et certificat](https://supabase.com/docs/guides/database/connecting-to-postgres#ssl).
2. Lancez `node scripts/nettoyage-audit-29-12.mjs inventaire-production /chemin/prive/perimetre.json`. Renseignez la sélection d’UUID, puis relancez l’inventaire. Relisez la cible, chaque identifiant et chaque dépendance. Si une référence hors liste, une pièce rattachée ou un objet Storage bloque le plan, reprenez ce point séparément.
3. Vérifiez le point de restauration de la base et des fichiers. Soumettez la liste complète et l’empreinte au responsable. Saisissez l’empreinte approuvée dans `production.empreinteApprouvee` uniquement après son accord explicite. L’empreinte couvre la cible, l’organisation, les candidats et les lignes du plan.
4. Lancez `node scripts/nettoyage-audit-29-12.mjs appliquer-production /chemin/prive/perimetre.json EMPREINTE_APPROUVÉE /chemin/hors-depot/sauvegarde.json`. Le fichier de sauvegarde doit être neuf. Le script vérifie l’empreinte renseignée avant toute connexion, recalcule le plan, contrôle les dépendances et écrit la sauvegarde privée avant les suppressions. Les contrôles et les déclencheurs SQL restent actifs. Un échec annule la transaction.

L’export privé conserve les lignes métier retenues et l’identification minimale des comptes Auth. Les sessions, les secrets d’authentification et les octets Storage relèvent du point de restauration, pas de l’export JSON. Conservez l’export hors du dépôt et des journaux partagés.
