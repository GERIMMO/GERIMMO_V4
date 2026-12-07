-- THIRA, PHASE 5 — LA PÉRIODE DE LANCEMENT GRATUITE (mission du dirigeant du 06/12/2026).
--
-- POURQUOI. La page d'inscription promet désormais, mot pour mot : « Thira est gratuit pendant toute sa période de
-- lancement, sans limite de logements. […] rien ne sera jamais prélevé sans votre accord. » Or, jusqu'ici, un espace
-- propriétaire passait en LECTURE SEULE au lendemain de son essai de deux mois (`org_ecriture_ouverte`, branche « essai ») :
-- le premier essai de la production finit le 24/12/2026. Pendant le lancement, l'essai ne doit plus se fermer.
--
-- CE QUE POSE CETTE MIGRATION.
--   1. `lancement_gratuit` : une table d'une ligne, `actif` VRAI. Aucune lecture ni écriture directe ; aucune fonction
--      ne l'écrit : finir le lancement sera une décision du dirigeant, suivie d'une migration (avec la nouvelle offre,
--      les conditions générales qui vont avec et le préavis promis aux inscrits).
--   2. `lancement_gratuit_actif()` : la lecture. Ligne absente ou illisible = lancement en cours (le plus prudent :
--      rien ne se ferme, rien ne se paie).
--   3. `org_ecriture_ouverte(uuid)` est RÉÉCRITE avec une seule condition de plus, dans la branche « essai » :
--      « ou le lancement gratuit est en cours ». Le reste est la définition en production au 07/12/2026, à l'identique
--      (jour de Paris, grille historique, défaut de paiement à J+15, jamais de lecture seule sans courrier de relance).
--      C'est la seule fonction existante modifiée ; aucune donnée n'est modifiée, aucune date d'essai n'est touchée.
--   4. Un commentaire sur `accounts.created_at` : c'est la date d'inscription de chaque compte, posée par la base à la
--      création et non modifiable par l'application (privilèges de colonne). Elle servira à reconnaître les « premiers
--      inscrits » ; le contenu de l'avantage fondateur n'est pas décidé et n'est pas codé ici.
--
-- CE QUI NE CHANGE PAS. Un espace « actif » (abonné) garde sa règle de défaut de paiement ; un espace suspendu ou
-- archivé par la supervision reste fermé. Le refus de tout paiement pendant le lancement est dans le serveur de
-- l'application (lib/lancement.ts), avant tout appel au prestataire de paiement.
-- Rejouable. Retour arrière : supabase/retours-arriere/20261207300000_lancement_gratuit.retour.sql

-- ── 1. Le lancement gratuit : une ligne, en cours ────────────────────────────────────────────────────────────────
create table if not exists public.lancement_gratuit (
  singleton boolean primary key default true,
  actif boolean not null default true,
  en_vigueur_depuis timestamptz not null default now(),
  constraint lancement_gratuit_unique check (singleton)
);
comment on table public.lancement_gratuit is
  'Période de lancement gratuite (Thira, phase 5) : tant que « actif » est vrai, l''essai d''un espace ne se ferme pas et l''application refuse tout paiement. « en_vigueur_depuis » date l''entrée en vigueur de ce réglage dans la base ; il ne dit pas qui sont les « premiers inscrits ».';
insert into public.lancement_gratuit (singleton) values (true) on conflict (singleton) do nothing;

alter table public.lancement_gratuit enable row level security;
revoke all on public.lancement_gratuit from public, anon, authenticated, service_role;

-- ── 2. Lire ──────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.lancement_gratuit_actif()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select l.actif from public.lancement_gratuit l where l.singleton), true);
$$;
comment on function public.lancement_gratuit_actif() is
  'Vrai pendant la période de lancement gratuite (Thira, phase 5). Ligne absente : vrai (rien ne se ferme, rien ne se paie).';
revoke all on function public.lancement_gratuit_actif() from public, anon;
grant execute on function public.lancement_gratuit_actif() to authenticated, service_role;

-- ── 3. L'essai ne se ferme pas pendant le lancement ──────────────────────────────────────────────────────────────
create or replace function public.org_ecriture_ouverte(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case o.status
           when 'essai' then o.essai_fin is null
                          or o.essai_fin >= public.aujourdhui_paris()
                          or (o.grille_tarifaire = 'historique'
                              and public.abonnement_quantite_cible(o.id) < 1)
                          -- Thira, phase 5 (07/12/2026) : pendant la période de lancement gratuite, l'essai ne se ferme pas.
                          or public.lancement_gratuit_actif()
           when 'active' then
             a.paiement_en_defaut_depuis is null
             or (public.aujourdhui_paris() - a.paiement_en_defaut_depuis) < public.delai_defaut_paiement_jours()
             -- Plan du 23/10 (R27) : jamais de lecture seule sans qu'un courrier de relance soit parti.
             or coalesce(a.relances_paiement, 0) < 1
           else false
         end
  from public.organizations o
  left join public.abonnements a on a.organization_id = o.id
  where o.id = p_org;
$$;
comment on function public.org_ecriture_ouverte(uuid) is
  'L''écriture est-elle ouverte ? Essai non expiré ou période de lancement gratuite en cours (Thira, phase 5), ou compte actif dont le prélèvement n''est pas en défaut depuis quinze jours, ou dont aucun courrier de relance n''est encore parti (plan du 23/10, R27). Grille historique seulement : essai expiré sans rien à payer reste ouvert (24/09). Fermée, les données restent lisibles et exportables.';

-- ── 4. La date d'inscription de chaque compte ────────────────────────────────────────────────────────────────────
comment on column public.accounts.created_at is
  'Date d''inscription du compte, posée par la base à sa création ; l''application ne peut pas la modifier. Sert à reconnaître les « premiers inscrits » (Thira, phase 5).';

select public.fermer_fonctions_a_anon();
