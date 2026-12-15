-- Promotions Facebook indépendantes des articles. Livraison en pause et en simulation.
create table public.marketing_promotions_reglages (
  singleton boolean primary key default true check (singleton),
  actif boolean not null default false,
  direct boolean not null default false,
  validation boolean not null default true,
  jour_1 smallint not null default 3 check (jour_1 between 1 and 7),
  jour_2 smallint not null default 7 check (jour_2 between 1 and 7 and jour_2 <> jour_1),
  heure_1 time not null default '18:30' check (heure_1 between '06:00' and '22:55' and extract(minute from heure_1)::int % 5 = 0 and extract(second from heure_1) = 0),
  heure_2 time not null default '18:00' check (heure_2 between '06:00' and '22:55' and extract(minute from heure_2)::int % 5 = 0 and extract(second from heure_2) = 0),
  version integer not null default 1,
  dernier_appel_le timestamptz,
  modifie_le timestamptz not null default now()
);
insert into public.marketing_promotions_reglages default values;

create table public.marketing_promotions (
  id uuid primary key default gen_random_uuid(),
  jour date not null unique,
  programmee_le timestamptz not null,
  theme text not null check (char_length(theme) between 2 and 50),
  titre text not null check (char_length(titre) between 3 and 100),
  texte text not null check (char_length(texte) between 10 and 1300),
  texte_groupe text not null check (char_length(texte_groupe) between 10 and 1300),
  gabarit text not null check (gabarit in ('fonction','tableau','gratuit','appareils','solution','nouveaute')),
  variante_visuelle smallint not null check (variante_visuelle between 0 and 359),
  gratuit boolean not null,
  modifiee boolean not null default false,
  revision integer not null default 1,
  statut text not null default 'brouillon' check (statut in ('brouillon','prete','en_cours','publiee','simulee','a_reprendre','a_verifier','echec','annulee')),
  valide_le timestamptz,
  tentatives integer not null default 0 check (tentatives between 0 and 3),
  reprise_le timestamptz,
  envoi_demarre_le timestamptz,
  message_envoye text,
  facebook_post_id text unique,
  publiee_le timestamptz,
  dernier_essai_le timestamptz,
  groupe_partage_le timestamptz,
  erreur text,
  interactions integer check (interactions >= 0),
  mesure_le timestamptz,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create index marketing_promotions_file_idx on public.marketing_promotions(statut, programmee_le);

create table public.marketing_promotions_alertes (
  promotion_id uuid not null references public.marketing_promotions(id) on delete cascade,
  type text not null check (type in ('validation','facebook','groupe')),
  cree_le timestamptz not null default now(),
  lue_le timestamptz,
  primary key (promotion_id,type)
);

-- Une inscription confirmée par compte, portée à l’écran via un total seulement.
create table public.marketing_promotions_inscriptions (
  compte_id uuid primary key references public.accounts(id) on delete cascade,
  promotion_id uuid not null references public.marketing_promotions(id) on delete restrict,
  audience text not null check (audience in ('page','groupe')),
  cree_le timestamptz not null default now()
);
create index marketing_promotions_inscriptions_promotion_idx on public.marketing_promotions_inscriptions(promotion_id);

alter table public.marketing_promotions_reglages enable row level security;
alter table public.marketing_promotions enable row level security;
alter table public.marketing_promotions_alertes enable row level security;
alter table public.marketing_promotions_inscriptions enable row level security;
revoke all on public.marketing_promotions_reglages, public.marketing_promotions, public.marketing_promotions_alertes, public.marketing_promotions_inscriptions from public, anon, authenticated;
grant select on public.marketing_promotions_reglages, public.marketing_promotions, public.marketing_promotions_alertes to authenticated;
grant select,insert,update on public.marketing_promotions_reglages, public.marketing_promotions, public.marketing_promotions_alertes to service_role;
grant select,insert on public.marketing_promotions_inscriptions to service_role;

create policy promotions_reglages_supervision on public.marketing_promotions_reglages for select to authenticated using ((select public.is_permanent_super_admin()));
create policy promotions_supervision on public.marketing_promotions for select to authenticated using ((select public.is_permanent_super_admin()));
create policy promotions_alertes_supervision on public.marketing_promotions_alertes for select to authenticated using ((select public.is_permanent_super_admin()));

create function public.compter_inscriptions_promotions()
returns table(promotion_id uuid, page bigint, groupe bigint)
language sql stable security definer set search_path = '' as $$
  select i.promotion_id, count(*) filter (where i.audience = 'page'), count(*) filter (where i.audience = 'groupe')
  from public.marketing_promotions_inscriptions i
  where (select auth.role()) = 'service_role' or (select public.is_permanent_super_admin())
  group by i.promotion_id;
$$;
revoke all on function public.compter_inscriptions_promotions() from public, anon, authenticated;
grant execute on function public.compter_inscriptions_promotions() to authenticated, service_role;

create function public.noter_inscription_promotion(p_compte uuid, p_id uuid, p_audience text)
returns void language sql set search_path = '' as $$
  insert into public.marketing_promotions_inscriptions(compte_id,promotion_id,audience)
  select p_compte,p.id,p_audience from public.marketing_promotions p
  where p.id=p_id and (
    (p_audience='page' and p.statut='publiee' and p.publiee_le >= now()-interval '90 days')
    or (p_audience='groupe' and p.groupe_partage_le >= now()-interval '90 days')
  )
  on conflict (compte_id) do nothing;
$$;
revoke all on function public.noter_inscription_promotion(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.noter_inscription_promotion(uuid,uuid,text) to service_role;

-- La réservation est la dernière écriture avant le POST Meta. Un processus qui
-- s'arrête après cette réservation ne libère jamais le créneau tout seul.
create function public.reserver_promotion_facebook(p_id uuid,p_revision integer,p_version integer,p_message text,p_manuel boolean)
returns boolean language plpgsql set search_path = '' as $$
declare r public.marketing_promotions_reglages%rowtype;
begin
  select * into r from public.marketing_promotions_reglages where singleton for share;
  if r.version is distinct from p_version or not r.actif or not r.direct then return false; end if;
  if not public.verifier_arret_supervision('marketing', null) then return false; end if;
  update public.marketing_promotions p
    set statut='en_cours', tentatives=p.tentatives+1, envoi_demarre_le=now(),
      message_envoye=p_message, reprise_le=null, erreur=null, modifie_le=now()
    where p.id=p_id and p.revision=p_revision and p.statut in ('brouillon','prete','a_reprendre')
      and p.tentatives<3 and (not (r.validation or p.modifiee) or p.valide_le is not null)
      and (p_manuel or (p.programmee_le <= now() and (p.reprise_le is null or p.reprise_le <= now())
        and p.programmee_le = ((p.jour + case when extract(isodow from p.jour)=r.jour_1 then r.heure_1 else r.heure_2 end) at time zone 'Europe/Paris')))
      and extract(isodow from p.jour) in (r.jour_1,r.jour_2)
      and not exists(select from public.marketing_reglages e where e.singleton and p.jour is not null
        and extract(isodow from p.jour)::int=any(e.jours_semaine));
  return found;
end $$;
revoke all on function public.reserver_promotion_facebook(uuid,integer,integer,text,boolean) from public, anon, authenticated;
grant execute on function public.reserver_promotion_facebook(uuid,integer,integer,text,boolean) to service_role;

-- Même relais pg_net et même authentification serveur, sur une mission distincte.
-- Les réglages, tâches et publications éditoriales restent hors de cette file.
insert into public.supervision_taches_arret(tache,cle) values ('thira-promotions-declencheur','marketing');

create function public.declencher_promotions_thira()
returns void language plpgsql security definer set search_path = '' as $$
declare d public.declencheur_marketing%rowtype; r public.marketing_promotions_reglages%rowtype;
begin
  if not public.tache_planifiee_autorisee('thira-promotions-declencheur') then return; end if;
  select * into r from public.marketing_promotions_reglages where singleton for update;
  if not found or not r.actif or r.dernier_appel_le > now()-interval '4 minutes' then return; end if;
  if r.dernier_appel_le > now()-interval '6 hours' and not exists (
    select from public.marketing_promotions p where p.programmee_le <= now()
      and ((p.statut in ('brouillon','prete','a_reprendre') and (p.reprise_le is null or p.reprise_le <= now())
          and (not (r.validation or p.modifiee) or p.valide_le is not null))
        or (p.statut='en_cours' and p.envoi_demarre_le <= now()-interval '10 minutes'))
  ) then return; end if;
  if not exists(select from pg_catalog.pg_extension where extname='pg_net') then return; end if;
  select * into d from public.declencheur_marketing where singleton;
  if not found or not d.actif then return; end if;
  update public.marketing_promotions_reglages set dernier_appel_le=now() where singleton;
  perform net.http_get(url := d.site_url || '/api/cron/equipes?mission=promotions',
    headers := jsonb_build_object('authorization','Bearer ' || d.jeton), timeout_milliseconds := 20000);
end $$;
revoke all on function public.declencher_promotions_thira() from public, anon, authenticated;
select cron.schedule('thira-promotions-declencheur','*/5 * * * *',$$select public.declencher_promotions_thira()$$);
