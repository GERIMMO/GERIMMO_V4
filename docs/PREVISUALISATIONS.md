# Aperçus de branche gérés par la discussion 00

## Cible autorisée le 19 décembre 2026

Le projet Supabase indépendant [Tira Tests](https://supabase.com/dashboard/project/tzvlzfmmsaxyeekoslqm) est sur l’offre gratuite, à Paris. [Vercel recette](https://vercel.com/gerimmo/gerimmo-v4/settings/environments/recette) occupe l’emplacement personnalisé inclus. Toutes les branches de travail partagent cette base. Utiliser uniquement des données fictives, identifiables par branche.

Nommer chaque branche socle-NN-sujet, sans barre oblique. La première branche s’appelle socle. Le suivi Git de recette sélectionne les noms commençant par socle. Les autres noms ne bénéficient pas de cet aperçu. Ne jamais utiliser le Preview standard qui partage encore des variables avec Production.

## Vérifications d’un déploiement

1. Vérifier la révision Git, la cible recette et la protection d’accès Vercel. Le fichier app/vercel.json conserve les constructions de production et autorise recette. Les autres aperçus sont ignorés. Le réglage global « Only build production » reste inchangé.
2. Conserver les variables système et uniquement GERIMMO_PREPRODUCTION_VALIDEE=1, GERIMMO_PREVIEW_PROJECT_REF, NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY de Tira Tests. Laisser NEXT_PUBLIC_SITE_URL vide. Le garde vérifie le dépôt, la branche, la référence et l’origine. Il ne prouve pas l’origine de la clé publiable. Ne jamais importer les variables d’un autre environnement.
3. Vérifier le comparateur selon RAPPORT.md et contrôler la destination Supabase dans les journaux de Tira Tests. Révision vérifiée le 19 décembre [6e2a6d1](https://gerimmo-v4-eokc77bsv-gerimmo.vercel.app/outils/comparateur-gli-visale).
4. Si l’isolation échoue, désactiver le suivi de recette, retirer son drapeau de validation et bloquer l’accès aux déploiements concernés. Ne jamais promouvoir un aperçu en production. Attendre « Lint, types, tests, build », la revue Claude Code et la décision du propriétaire.

## Entretien de la base

La mise en place initiale suit les 615 entrées de app/e2e/local/ordre-migrations.txt, sans le bootstrap local. Les lots transactionnels sont consignés dans tira_recette.suivi. Les tâches planifiées sont simulées dans tira_recette.job et les appels réseau automatiques désactivés. Aucune copie de production. Vérification initiale sur les 266 tables publiques avec RLS activée et essai croisé de lecture de deux organisations sous rôle authenticated dans une transaction annulée.

Les déploiements Vercel ne migrent pas cette base. Pour chaque évolution, 00 vérifie la destination et le journal avant de jouer uniquement les nouvelles migrations compatibles avec les autres branches, sans réactiver les services sortants. Ne jamais rejouer tout l’historique avec la CLI sur ce projet déjà initialisé.
