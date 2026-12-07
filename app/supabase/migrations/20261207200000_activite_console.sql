-- THIRA, PHASE 4 — LE BLOC « ACTIVITÉ » DE LA CONSOLE (mission du dirigeant du 06/12/2026).
--
-- POURQUOI. Pendant le lancement gratuit, le dirigeant doit voir d'un coup d'œil si Thira est utilisé : inscriptions,
-- espaces actifs, retours, dernières actions, pages vues, e-mails envoyés face à la limite gratuite du service d'envoi.
-- Les comptes de test qu'il désigne lui-même sont exclus des chiffres.
--
-- CE QUE POSE CETTE MIGRATION (ADDITIVE : deux tables et trois fonctions nouvelles ; aucune table ni fonction
-- existante n'est modifiée, aucune donnée n'est touchée).
--   1. `comptes_test` : le marqueur « compte de test », posé ou retiré par le superviseur permanent. VIDE à la
--      livraison : aucun compte n'est marqué par cette migration. Retirer le marqueur ne supprime aucune ligne (test =
--      false) ; chaque geste est inscrit au journal de la supervision (action « compte_test »).
--   2. `visites_pages` : le nombre de pages vues par jour (heure de Paris) sur les pages publiques du site. Un simple
--      compteur : ni adresse IP, ni cookie, ni identifiant de visiteur ou de compte.
--   3. `lire_activite()` : les chiffres du bloc, réservés au superviseur.
--   4. `marquer_compte_test(compte, test)` : le marqueur, réservé au superviseur permanent en double vérification.
--   5. `noter_visite(page)` : le compteur des pages vues, réservé au serveur de l'application.
--
-- DÉFINITIONS (affichées aussi dans la console).
--   - Inscription : un espace propriétaire ou agence créé (date de création de l'espace).
--   - Espace actif du mois : au moins un loyer enregistré ou une quittance émise depuis le 1er du mois (heure de Paris).
--   - Retour (définition de la mission, mot pour mot) : « part des bailleurs actifs le mois précédent qui le sont encore
--     ce mois-ci ». Actif = la même règle que « espace actif du mois », appliquée au mois précédent puis au mois en
--     cours (heure de Paris) ; les espaces des propriétaires et des agences, comme pour « actifs ». Le mois en cours
--     n'étant pas fini, le taux monte jusqu'à son dernier jour.
--   - Espace de test : un espace dont TOUS les titulaires (propriétaire, responsable d'agence) sont marqués « test ».
--     Les comptes de supervision ne sont jamais comptés.
--   - E-mails : ceux que l'application a remis au service d'envoi (journal des e-mails, état accepté ou livré), depuis
--     le 1er du mois et depuis minuit en temps universel, comme les compteurs du service d'envoi. Les e-mails des comptes
--     de test sont comptés : ils consomment la même limite.
--
-- Rejouable. Retour arrière : supabase/retours-arriere/20261207200000_activite_console.retour.sql

-- ── 1. Le marqueur « compte de test » ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.comptes_test (
  account_id uuid primary key references public.accounts(id) on delete cascade,
  test boolean not null,
  modifie_le timestamptz not null default now(),
  modifie_par uuid references public.accounts(id) on delete set null
);
create index if not exists comptes_test_modifie_par on public.comptes_test(modifie_par);
comment on table public.comptes_test is
  'Comptes de test désignés par le superviseur permanent (Thira, phase 4), exclus des chiffres du bloc « Activité ». Écrit par marquer_compte_test seulement ; vide à la livraison.';
alter table public.comptes_test enable row level security;
revoke all on public.comptes_test from public, anon, authenticated, service_role;

-- ── 2. Les pages vues ─────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.visites_pages (
  jour date not null,
  page text not null,
  vues integer not null default 0,
  primary key (jour, page),
  constraint visites_pages_page check (page ~ '^[a-z0-9-]{1,40}$'),
  constraint visites_pages_vues check (vues >= 0)
);
comment on table public.visites_pages is
  'Pages vues par jour (heure de Paris) sur les pages publiques (Thira, phase 4). Un compteur : ni IP, ni cookie, ni identifiant. Écrit par noter_visite seulement.';
alter table public.visites_pages enable row level security;
revoke all on public.visites_pages from public, anon, authenticated, service_role;

-- ── 3. Le compteur des pages vues (serveur de l'application seulement) ──────────────────────────────────────────
-- L'application ne présente que des pages publiques connues (lib/activite.ts, `pageVisitee`). Une page mal formée est
-- ignorée sans erreur : un compteur ne doit jamais faire échouer l'affichage d'une page.
create or replace function public.noter_visite(p_page text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_page is null or p_page !~ '^[a-z0-9-]{1,40}$' then return; end if;
  insert into public.visites_pages (jour, page, vues) values ((now() at time zone 'Europe/Paris')::date, p_page, 1)
  on conflict (jour, page) do update set vues = least(public.visites_pages.vues + 1, 100000000);
end;
$$;
comment on function public.noter_visite(text) is
  'Ajoute une page vue au compteur du jour (Thira, phase 4). Serveur de l''application seulement.';
revoke all on function public.noter_visite(text) from public, anon, authenticated;
grant execute on function public.noter_visite(text) to service_role;

-- ── 4. Le marqueur, posé ou retiré par le superviseur permanent ─────────────────────────────────────────────────
create or replace function public.marquer_compte_test(p_compte uuid, p_test boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_avant boolean;
begin
  if public.is_permanent_super_admin() is not true then
    raise exception 'Supervision permanente et double vérification requises';
  end if;
  if p_compte is null or p_test is null or not exists (select 1 from public.accounts a where a.id = p_compte) then
    raise exception 'Compte introuvable';
  end if;
  if exists (select 1 from public.memberships m where m.account_id = p_compte and m.role = 'super_admin') then
    raise exception 'Un compte de supervision n''est jamais compté dans l''activité : inutile de le marquer';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('compte_test:' || p_compte::text, 0));
  select c.test into v_avant from public.comptes_test c where c.account_id = p_compte;
  -- Même état qu'avant (double envoi, deux onglets) : rien n'est écrit ni journalisé.
  if coalesce(v_avant, false) = p_test then return false; end if;
  insert into public.comptes_test (account_id, test, modifie_le, modifie_par) values (p_compte, p_test, now(), auth.uid())
  on conflict (account_id) do update set test = excluded.test, modifie_le = excluded.modifie_le, modifie_par = excluded.modifie_par;
  insert into public.supervision_operations (objet, action, auteur, details)
  values (p_compte, 'compte_test', auth.uid(), jsonb_build_object('test', p_test, 'avant', coalesce(v_avant, false)));
  return true;
end;
$$;
comment on function public.marquer_compte_test(uuid, boolean) is
  'Le superviseur permanent marque ou démarque un compte de test (Thira, phase 4) ; renvoie false si rien ne change ; geste journalisé (supervision_operations, action « compte_test »).';
revoke all on function public.marquer_compte_test(uuid, boolean) from public, anon, service_role;
grant execute on function public.marquer_compte_test(uuid, boolean) to authenticated;

-- ── 5. Les chiffres du bloc « Activité » (superviseur seulement) ───────────────────────────────────────────────
create or replace function public.lire_activite()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_aujourdhui date := (now() at time zone 'Europe/Paris')::date;
  v_mois_paris timestamptz := date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  v_mois_precedent_paris timestamptz := (date_trunc('month', now() at time zone 'Europe/Paris') - interval '1 month') at time zone 'Europe/Paris';
  v_mois_utc timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  v_jour_utc timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  v jsonb;
begin
  if public.is_super_admin() is not true then
    raise exception 'Accès réservé à la supervision' using errcode = '42501';
  end if;
  with
  supervision as (
    select distinct m.account_id from public.memberships m where m.role = 'super_admin' and m.account_id is not null
  ),
  marques as (select c.account_id from public.comptes_test c where c.test),
  titulaires as (
    select m.organization_id, m.account_id from public.memberships m
     where m.status = 'active' and m.role in ('admin_agence', 'proprietaire_direct')
       and m.organization_id is not null and m.account_id is not null
  ),
  espaces as (
    select o.id, o.type, o.created_at, (o.created_at at time zone 'Europe/Paris')::date as cree_jour
      from public.organizations o
     where o.type in ('agence', 'proprietaire_direct')
       -- Un espace de test : tous ses titulaires sont marqués. Un espace sans titulaire reste compté.
       and not (exists (select 1 from titulaires t where t.organization_id = o.id)
                and not exists (select 1 from titulaires t where t.organization_id = o.id
                                 and t.account_id not in (select account_id from marques)))
  ),
  -- Actif sur un mois : au moins un loyer enregistré ou une quittance émise dans ce mois (heure de Paris).
  activite as (
    select e.id,
           exists (select 1 from public.encaissements x where x.organization_id = e.id and x.created_at >= v_mois_paris)
             or exists (select 1 from public.quittances q where q.organization_id = e.id and q.est_quittance
                         and q.created_at >= v_mois_paris) as actif_mois,
           exists (select 1 from public.encaissements x where x.organization_id = e.id
                     and x.created_at >= v_mois_precedent_paris and x.created_at < v_mois_paris)
             or exists (select 1 from public.quittances q where q.organization_id = e.id and q.est_quittance
                         and q.created_at >= v_mois_precedent_paris and q.created_at < v_mois_paris) as actif_mois_precedent
      from espaces e
  ),
  comptes as (
    select a.id, a.email, a.created_at, u.last_sign_in_at,
           coalesce(c.test, false) as test,
           (select m.role::text from public.memberships m where m.account_id = a.id and m.status = 'active'
             order by array_position(array['admin_agence','proprietaire_direct','agent','proprietaire_mandant','locataire','garant','artisan']::text[], m.role::text) nulls last
             limit 1) as role,
           (select string_agg(distinct o.name, ', ') from public.memberships m join public.organizations o on o.id = m.organization_id
             where m.account_id = a.id and m.status = 'active') as espaces,
           exists (select 1 from public.artisans x where x.account_id = a.id) as artisan,
           l.action as derniere_action, l.created_at as derniere_action_le
      from public.accounts a
      left join auth.users u on u.id = a.id
      left join public.comptes_test c on c.account_id = a.id
      left join lateral (select g.action, g.created_at from public.audit_log g where g.account_id = a.id
                          order by g.created_at desc limit 1) l on true
     where a.efface_le is null and a.id not in (select account_id from supervision)
  )
  select jsonb_build_object(
    'genere_le', now(),
    'inscriptions', (select jsonb_build_object(
        'total', count(*),
        'trente_jours', count(*) filter (where e.created_at >= now() - interval '30 days'),
        'proprietaires', count(*) filter (where e.type = 'proprietaire_direct'),
        'agences', count(*) filter (where e.type = 'agence')) from espaces e),
    'actifs_mois', (select count(*) from activite a where a.actif_mois),
    -- Retour : parmi les espaces actifs le mois précédent (« eligibles »), ceux qui le sont encore ce mois-ci (« revenus »).
    'retour', (select jsonb_build_object('eligibles', count(*) filter (where a.actif_mois_precedent),
                                         'revenus', count(*) filter (where a.actif_mois_precedent and a.actif_mois))
                 from activite a),
    'pages', jsonb_build_object(
        'aujourdhui', coalesce((select sum(p.vues) from public.visites_pages p where p.jour = v_aujourdhui), 0),
        'sept_jours', coalesce((select sum(p.vues) from public.visites_pages p where p.jour > v_aujourdhui - 7), 0),
        'trente_jours', coalesce((select sum(p.vues) from public.visites_pages p where p.jour > v_aujourdhui - 30), 0),
        'depuis', (select min(p.jour) from public.visites_pages p),
        'detail', coalesce((select jsonb_agg(jsonb_build_object('page', d.page, 'vues', d.vues) order by d.vues desc, d.page)
                              from (select p.page, sum(p.vues) as vues from public.visites_pages p
                                     where p.jour > v_aujourdhui - 30 group by p.page) d), '[]'::jsonb)),
    'courriels', jsonb_build_object(
        'mois', (select count(*) from public.courriels_durables d where d.etat in ('accepte', 'livre') and d.cree_le >= v_mois_utc),
        'aujourdhui', (select count(*) from public.courriels_durables d where d.etat in ('accepte', 'livre') and d.cree_le >= v_jour_utc)),
    'comptes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'email', c.email, 'role', coalesce(c.role, case when c.artisan then 'artisan' end), 'espaces', c.espaces,
        'cree_le', c.created_at, 'derniere_connexion', c.last_sign_in_at,
        'derniere_action', c.derniere_action, 'derniere_action_le', c.derniere_action_le, 'test', c.test)
        order by greatest(c.last_sign_in_at, c.derniere_action_le, c.created_at) desc nulls last, c.id)
      from (select * from comptes c order by greatest(c.last_sign_in_at, c.derniere_action_le, c.created_at) desc nulls last, c.id limit 50) c), '[]'::jsonb),
    'comptes_test', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'email', a.email, 'modifie_le', c.modifie_le) order by c.modifie_le desc, a.id)
        from public.comptes_test c join public.accounts a on a.id = c.account_id where c.test), '[]'::jsonb)
  ) into v;
  return v;
end;
$$;
comment on function public.lire_activite() is
  'Chiffres du bloc « Activité » de la console (Thira, phase 4) : inscriptions, espaces actifs du mois, retour, pages vues, e-mails du mois, dernières actions par compte, comptes de test. Superviseur seulement.';
revoke all on function public.lire_activite() from public, anon, service_role;
grant execute on function public.lire_activite() to authenticated;

select public.fermer_fonctions_a_anon();
