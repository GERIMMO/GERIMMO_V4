-- THIRA, PHASE 3 — GARDE-FOUS SUR LES E-MAILS ET LE STOCKAGE (mission du dirigeant du 06/12/2026).
--
-- POURQUOI. Les e-mails restent actifs pendant le lancement gratuit, mais un espace ne doit jamais pouvoir épuiser à lui
-- seul le quota du service d'envoi, et un fichier trop lourd ne doit pas remplir le stockage. Le superviseur règle les
-- deux limites sans nouvelle mise en ligne.
--
-- CE QUE POSE CETTE MIGRATION (ADDITIVE : quatre tables et sept fonctions nouvelles ; aucune table ni fonction
-- existante n'est modifiée, aucune donnée n'est touchée).
--   1. `garde_fous_reglage` : le plafond d'e-mails par espace et par jour (50 par défaut, de 1 à 1 000) et la taille
--      maximale d'un fichier déposé (10 Mo par défaut, de 4 à 10 Mo : 10 Mo est la limite technique actuelle des
--      espaces de stockage et de la table des documents, 4 Mo celle des formulaires classiques).
--   2. `courriels_plafond_envois` : un compteur, une ligne par e-mail compté (identifiant du message du journal des
--      e-mails, espace, jour de Paris). Ni adresse ni contenu. Un nouvel essai du même message n'est jamais recompté.
--   3. `courriels_plafond_attente` : les e-mails retenus au-delà du plafond, contenu CHIFFRÉ par l'application (même clé
--      que le journal des e-mails). Ils repartent seuls, du plus ancien au plus récent, dès que le plafond le permet (le
--      lendemain, ou tout de suite si le superviseur le relève). Rien n'est perdu : un message retenu plus de sept jours
--      passe « expiré », reste visible du superviseur et n'est jamais effacé.
--   4. `courriels_plafond_alertes` : une ligne par espace et par jour de dépassement, pour n'alerter le superviseur
--      qu'une fois par jour et par espace.
--
-- QUI EST COMPTÉ. Chaque e-mail envoyé au nom d'un espace (propriétaire ou agence), qu'il soit déclenché par un clic ou
-- par une tâche automatique. Les e-mails de la plateforme elle-même (connexion, mot de passe, alertes au superviseur,
-- décisions sur un artisan, courriers de l'abonnement) ne sont jamais comptés ni retenus : l'application ne les présente
-- pas au compteur (lib/plafond-courriels.ts, `compteAuPlafond`).
--
-- QUI PEUT ÉCRIRE À QUI. Inchangé et déjà garanti avant cette migration : un e-mail ne part que s'il porte un contexte
-- métier admis, et la base revérifie juste avant l'envoi que l'adresse est celle d'une personne enregistrée dans l'espace
-- (locataire, garant, artisan, membre, invitation) — fonctions `attacher_contexte_courriel` et `verifier_contexte_courriel`.
--
-- Rejouable. Retour arrière : supabase/retours-arriere/20261207100000_garde_fous_courriels_fichiers.retour.sql

-- ── 1. Le réglage ─────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.garde_fous_reglage (
  singleton boolean primary key default true,
  plafond_courriels_jour integer not null default 50,
  taille_max_fichier_mo integer not null default 10,
  modifie_le timestamptz,
  modifie_par uuid references public.accounts(id),
  constraint garde_fous_reglage_unique check (singleton),
  constraint garde_fous_reglage_plafond check (plafond_courriels_jour between 1 and 1000),
  constraint garde_fous_reglage_taille check (taille_max_fichier_mo between 4 and 10)
);
create index if not exists garde_fous_reglage_modifie_par on public.garde_fous_reglage(modifie_par);
comment on table public.garde_fous_reglage is
  'Garde-fous du lancement (Thira, phase 3) : plafond d''e-mails par espace et par jour, taille maximale d''un fichier déposé. Écrit par regler_garde_fous seulement.';
insert into public.garde_fous_reglage (singleton) values (true) on conflict (singleton) do nothing;
alter table public.garde_fous_reglage enable row level security;
revoke all on public.garde_fous_reglage from public, anon, authenticated, service_role;

-- ── 2. Le compteur des envois ─────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.courriels_plafond_envois (
  courrier_id text primary key,
  organization_id uuid not null references public.organizations(id),
  jour date not null,
  cree_le timestamptz not null default now(),
  constraint courriels_plafond_envois_id check (courrier_id ~ '^[0-9a-f]{64}$')
);
create index if not exists courriels_plafond_envois_espace_jour on public.courriels_plafond_envois(organization_id, jour);
comment on table public.courriels_plafond_envois is
  'Un e-mail compté au plafond du jour de son espace (Thira, phase 3). Identifiant du journal des e-mails ; ni adresse ni contenu.';
alter table public.courriels_plafond_envois enable row level security;
revoke all on public.courriels_plafond_envois from public, anon, authenticated, service_role;

-- ── 3. Les e-mails retenus ────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.courriels_plafond_attente (
  courrier_id text primary key,
  organization_id uuid not null references public.organizations(id),
  empreinte text not null,
  charge_chiffree text,
  etat text not null default 'en_attente',
  tentatives integer not null default 0,
  reprendre_apres timestamptz not null default now(),
  cree_le timestamptz not null default now(),
  expire_le timestamptz not null,
  traite_le timestamptz,
  motif text,
  constraint courriels_plafond_attente_id check (courrier_id ~ '^[0-9a-f]{64}$'),
  constraint courriels_plafond_attente_empreinte check (empreinte ~ '^[0-9a-f]{64}$'),
  constraint courriels_plafond_attente_charge check (charge_chiffree is null or length(charge_chiffree) <= 8388608),
  constraint courriels_plafond_attente_etat check (etat in ('en_attente', 'a_renvoyer', 'transmis', 'expire'))
);
create index if not exists courriels_plafond_attente_file on public.courriels_plafond_attente(etat, reprendre_apres, cree_le);
create index if not exists courriels_plafond_attente_espace on public.courriels_plafond_attente(organization_id, etat);
comment on table public.courriels_plafond_attente is
  'E-mails retenus au-delà du plafond du jour (Thira, phase 3). Contenu chiffré par l''application. en_attente : repart seul ; a_renvoyer : sans contenu gardé, l''action d''origine le refait ; transmis : remis au journal des e-mails, qui revérifie sa preuve et l''envoie ; expire : plus de sept jours, gardé.';
alter table public.courriels_plafond_attente enable row level security;
revoke all on public.courriels_plafond_attente from public, anon, authenticated, service_role;

-- ── 4. Une alerte par espace et par jour ──────────────────────────────────────────────────────────────────────────
create table if not exists public.courriels_plafond_alertes (
  organization_id uuid not null references public.organizations(id),
  jour date not null,
  cree_le timestamptz not null default now(),
  primary key (organization_id, jour)
);
comment on table public.courriels_plafond_alertes is
  'Jours où un espace a atteint son plafond d''e-mails (Thira, phase 3) : le superviseur n''est alerté qu''une fois par espace et par jour.';
alter table public.courriels_plafond_alertes enable row level security;
revoke all on public.courriels_plafond_alertes from public, anon, authenticated, service_role;

-- ── 5. Compter un envoi (serveur de l'application seulement) ──────────────────────────────────────────────────────
-- 'ok' : l'envoi peut partir (compté une seule fois, ou déjà compté, ou sans espace, ou déjà traité par le journal des
-- e-mails, qui n'émettra pas une seconde fois). 'plafond' : le plafond du jour de cet espace est atteint.
create or replace function public.reserver_envoi_courriel(p_id text, p_org uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_jour date := (now() at time zone 'Europe/Paris')::date;
  v_plafond integer;
  v_etat text;
begin
  if p_id is null or p_id !~ '^[0-9a-f]{64}$' then
    raise exception 'Référence du message requise';
  end if;
  if p_org is null then
    return 'ok';
  end if;
  if exists (select 1 from public.courriels_plafond_envois where courrier_id = p_id) then
    return 'ok';
  end if;
  select d.etat into v_etat from public.courriels_durables d where d.id = p_id;
  if v_etat is not null and v_etat <> 'en_attente' then
    return 'ok';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('courriels_plafond:' || p_org::text, 0));
  if exists (select 1 from public.courriels_plafond_envois where courrier_id = p_id) then
    return 'ok';
  end if;
  select coalesce((select r.plafond_courriels_jour from public.garde_fous_reglage r where r.singleton), 50) into v_plafond;
  if (select count(*) from public.courriels_plafond_envois e where e.organization_id = p_org and e.jour = v_jour) >= v_plafond then
    return 'plafond';
  end if;
  insert into public.courriels_plafond_envois (courrier_id, organization_id, jour) values (p_id, p_org, v_jour)
  on conflict (courrier_id) do nothing;
  return 'ok';
end;
$$;
comment on function public.reserver_envoi_courriel(text, uuid) is
  'Compte un e-mail au plafond du jour de son espace (Thira, phase 3). Rend ok ou plafond. Un même message n''est compté qu''une fois.';
revoke all on function public.reserver_envoi_courriel(text, uuid) from public, anon, authenticated;
grant execute on function public.reserver_envoi_courriel(text, uuid) to service_role;

-- ── 6. Retenir un e-mail au-delà du plafond (serveur de l'application seulement) ──────────────────────────────────
-- Rend vrai si c'est le premier dépassement du jour pour cet espace : l'application alerte alors le superviseur.
create or replace function public.garder_courriel_plafond(p_id text, p_org uuid, p_empreinte text, p_charge text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  m public.courriels_plafond_attente;
  v_jour date := (now() at time zone 'Europe/Paris')::date;
  v_nouvelle integer;
begin
  if p_id is null or p_id !~ '^[0-9a-f]{64}$' or p_org is null or p_empreinte is null or p_empreinte !~ '^[0-9a-f]{64}$' then
    raise exception 'Message à retenir invalide';
  end if;
  if p_charge is not null and length(p_charge) > 8388608 then
    raise exception 'Contenu trop volumineux';
  end if;
  insert into public.courriels_plafond_attente (courrier_id, organization_id, empreinte, charge_chiffree, etat, expire_le)
  values (p_id, p_org, p_empreinte, p_charge, case when p_charge is null then 'a_renvoyer' else 'en_attente' end, now() + interval '7 days')
  on conflict (courrier_id) do nothing;
  select * into m from public.courriels_plafond_attente where courrier_id = p_id for update;
  if m.organization_id is distinct from p_org or m.empreinte <> p_empreinte then
    raise exception 'Identité de message incompatible';
  end if;
  -- L'action d'origine retente un message expiré ou gardé sans contenu : il reprend sa place dans la file.
  if p_charge is not null and m.etat in ('a_renvoyer', 'expire') then
    update public.courriels_plafond_attente
       set charge_chiffree = p_charge, etat = 'en_attente', expire_le = now() + interval '7 days',
           reprendre_apres = now(), traite_le = null, motif = null
     where courrier_id = p_id;
  end if;
  insert into public.courriels_plafond_alertes (organization_id, jour) values (p_org, v_jour)
  on conflict (organization_id, jour) do nothing;
  get diagnostics v_nouvelle = row_count;
  return v_nouvelle = 1;
end;
$$;
comment on function public.garder_courriel_plafond(text, uuid, text, text) is
  'Retient un e-mail au-delà du plafond du jour (Thira, phase 3), contenu chiffré par l''application. Vrai au premier dépassement du jour de l''espace.';
revoke all on function public.garder_courriel_plafond(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.garder_courriel_plafond(text, uuid, text, text) to service_role;

-- ── 7. La file des e-mails retenus (tâche planifiée seulement) ────────────────────────────────────────────────────
-- Dix au plus par passage, du plus ancien au plus récent, seulement pour les espaces encore sous leur plafond du jour.
-- Chaque message rendu est réservé deux minutes, pour qu'un passage concurrent ne le reprenne pas en même temps.
create or replace function public.courriels_plafond_a_reprendre()
returns table (courrier_id text, organization_id uuid, charge_chiffree text, expire_le timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_jour date := (now() at time zone 'Europe/Paris')::date;
  v_plafond integer;
begin
  update public.courriels_plafond_attente a
     set etat = 'expire', traite_le = now(), motif = 'Retenu plus de sept jours'
   where a.etat = 'en_attente' and a.expire_le <= now();
  select coalesce((select r.plafond_courriels_jour from public.garde_fous_reglage r where r.singleton), 50) into v_plafond;
  return query
  with candidats as (
    select a.courrier_id from public.courriels_plafond_attente a
     where a.etat = 'en_attente' and a.reprendre_apres <= now() and a.expire_le > now() and a.charge_chiffree is not null
       and (select count(*) from public.courriels_plafond_envois e where e.organization_id = a.organization_id and e.jour = v_jour) < v_plafond
     order by a.cree_le, a.courrier_id
     limit 10
     for update skip locked
  ),
  reserves as (
    update public.courriels_plafond_attente a
       set reprendre_apres = now() + interval '2 minutes'
      from candidats c
     where a.courrier_id = c.courrier_id
    returning a.courrier_id, a.organization_id, a.charge_chiffree, a.expire_le, a.cree_le
  )
  -- Un UPDATE … RETURNING ne garde pas l'ordre des candidats : l'ordre « du plus ancien » est rétabli ici.
  select r.courrier_id, r.organization_id, r.charge_chiffree, r.expire_le from reserves r order by r.cree_le, r.courrier_id;
end;
$$;
comment on function public.courriels_plafond_a_reprendre() is
  'Les e-mails retenus qui peuvent repartir (Thira, phase 3) : dix au plus, du plus ancien, pour les espaces sous leur plafond du jour.';
revoke all on function public.courriels_plafond_a_reprendre() from public, anon, authenticated;
grant execute on function public.courriels_plafond_a_reprendre() to service_role;

create or replace function public.finir_courriel_plafond(p_id text, p_etat text, p_motif text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_etat is null or p_etat not in ('transmis', 'en_attente') then
    raise exception 'État invalide';
  end if;
  if p_etat = 'en_attente' then
    update public.courriels_plafond_attente
       set tentatives = tentatives + 1, reprendre_apres = now() + interval '5 minutes', motif = left(p_motif, 200)
     where courrier_id = p_id and etat = 'en_attente';
  else
    -- Remis au journal des e-mails, qui garde sa propre copie le temps de l'envoi : la copie retenue n'est plus utile.
    update public.courriels_plafond_attente
       set etat = 'transmis', traite_le = now(), motif = left(p_motif, 200), charge_chiffree = null
     where courrier_id = p_id and etat = 'en_attente';
  end if;
  return found;
end;
$$;
comment on function public.finir_courriel_plafond(text, text, text) is
  'Issue d''une reprise d''e-mail retenu (Thira, phase 3) : transmis au journal des e-mails, ou nouvel essai dans cinq minutes.';
revoke all on function public.finir_courriel_plafond(text, text, text) from public, anon, authenticated;
grant execute on function public.finir_courriel_plafond(text, text, text) to service_role;

-- ── 8. La taille maximale d'un fichier (lecture pour le serveur de l'application) ────────────────────────────────
-- Réglage absent : 10 Mo, la valeur par défaut. Jamais au-delà de 10 Mo, la limite technique actuelle.
create or replace function public.taille_max_fichier_octets()
returns integer language sql stable security definer set search_path = '' as $$
  select least(10, greatest(4, coalesce((select r.taille_max_fichier_mo from public.garde_fous_reglage r where r.singleton), 10))) * 1048576;
$$;
comment on function public.taille_max_fichier_octets() is
  'Taille maximale d''un fichier déposé, en octets (Thira, phase 3). Un nombre, rien de confidentiel.';
revoke all on function public.taille_max_fichier_octets() from public, anon;
grant execute on function public.taille_max_fichier_octets() to authenticated, service_role;

-- ── 9. La console du superviseur ──────────────────────────────────────────────────────────────────────────────────
create or replace function public.lire_garde_fous()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r public.garde_fous_reglage;
  v_jour date := (now() at time zone 'Europe/Paris')::date;
begin
  if public.is_super_admin() is not true then
    raise exception 'Accès réservé à la supervision' using errcode = '42501';
  end if;
  select * into r from public.garde_fous_reglage where singleton;
  return jsonb_build_object(
    'plafond_courriels_jour', coalesce(r.plafond_courriels_jour, 50),
    'taille_max_fichier_mo', coalesce(r.taille_max_fichier_mo, 10),
    'modifie_le', r.modifie_le,
    'envoyes_aujourdhui', (select count(*) from public.courriels_plafond_envois e where e.jour = v_jour),
    'en_attente', (select count(*) from public.courriels_plafond_attente a where a.etat = 'en_attente'),
    'a_renvoyer', (select count(*) from public.courriels_plafond_attente a where a.etat = 'a_renvoyer'),
    'expires', (select count(*) from public.courriels_plafond_attente a where a.etat = 'expire'),
    'espaces', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.organization_id, 'nom', x.nom, 'retenus', x.retenus,
                                          'envoyes_aujourdhui', x.envoyes, 'plus_ancien', x.plus_ancien)
                       order by x.retenus desc, x.plus_ancien)
        from (
          select a.organization_id, o.name as nom, count(*) as retenus, min(a.cree_le) as plus_ancien,
                 (select count(*) from public.courriels_plafond_envois e where e.organization_id = a.organization_id and e.jour = v_jour) as envoyes
            from public.courriels_plafond_attente a
            join public.organizations o on o.id = a.organization_id
           where a.etat in ('en_attente', 'a_renvoyer')
           group by a.organization_id, o.name
           order by count(*) desc
           limit 20
        ) x), '[]'::jsonb));
end;
$$;
comment on function public.lire_garde_fous() is
  'Garde-fous du lancement (Thira, phase 3) pour la console du superviseur : réglages, e-mails comptés aujourd''hui, e-mails retenus par espace (nombres seulement, ni adresse ni contenu).';
revoke all on function public.lire_garde_fous() from public, anon, service_role;
grant execute on function public.lire_garde_fous() to authenticated;

create or replace function public.regler_garde_fous(p_plafond_courriels_jour integer, p_taille_max_fichier_mo integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.garde_fous_reglage;
begin
  if public.is_permanent_super_admin() is not true then
    raise exception 'Supervision permanente et double vérification requises';
  end if;
  if p_plafond_courriels_jour is null or p_plafond_courriels_jour not between 1 and 1000 then
    raise exception 'Le plafond d''e-mails doit être compris entre 1 et 1 000 par jour';
  end if;
  if p_taille_max_fichier_mo is null or p_taille_max_fichier_mo not between 4 and 10 then
    raise exception 'La taille maximale d''un fichier doit être comprise entre 4 et 10 Mo';
  end if;
  insert into public.garde_fous_reglage (singleton) values (true) on conflict (singleton) do nothing;
  select * into r from public.garde_fous_reglage where singleton for update;
  update public.garde_fous_reglage
     set plafond_courriels_jour = p_plafond_courriels_jour, taille_max_fichier_mo = p_taille_max_fichier_mo,
         modifie_le = now(), modifie_par = auth.uid()
   where singleton;
  insert into public.supervision_operations (objet, action, auteur, details)
  values (null, 'garde_fous', auth.uid(),
          jsonb_build_object('plafond_courriels_jour', p_plafond_courriels_jour, 'taille_max_fichier_mo', p_taille_max_fichier_mo,
                             'precedent', jsonb_build_object('plafond_courriels_jour', r.plafond_courriels_jour,
                                                             'taille_max_fichier_mo', r.taille_max_fichier_mo)));
end;
$$;
comment on function public.regler_garde_fous(integer, integer) is
  'Le superviseur permanent règle le plafond d''e-mails par espace et par jour et la taille maximale d''un fichier (Thira, phase 3) ; geste journalisé (supervision_operations, action « garde_fous »).';
revoke all on function public.regler_garde_fous(integer, integer) from public, anon, service_role;
grant execute on function public.regler_garde_fous(integer, integer) to authenticated;

select public.fermer_fonctions_a_anon();
