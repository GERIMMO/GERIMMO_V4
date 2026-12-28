-- 09 ne connaît la mission que par les événements reçus.
create extension if not exists btree_gist with schema extensions;

create table if not exists socle.dossiers_planning (
  organization_id uuid not null references public.organizations(id),
  incident_id uuid not null,
  lot_id uuid not null,
  bail_id uuid,
  primary key (organization_id,incident_id)
);

create table if not exists socle.missions_planning (
  organization_id uuid not null,
  intervention_id uuid not null,
  incident_id uuid not null,
  artisan_id uuid not null references public.artisans(id),
  compte_id uuid not null references public.accounts(id),
  reponse text check (reponse in ('acceptee','refusee')),
  primary key (organization_id,intervention_id),
  unique (organization_id,intervention_id,artisan_id),
  foreign key (organization_id,incident_id) references socle.dossiers_planning(organization_id,incident_id)
);

create table if not exists socle.creneaux_planning (
  organization_id uuid not null,
  intervention_id uuid not null,
  artisan_id uuid not null,
  id uuid not null default gen_random_uuid(),
  proposition_id uuid not null,
  propose_par uuid not null references public.accounts(id),
  debut timestamptz not null,
  fin timestamptz not null,
  statut text not null default 'propose' check (statut in ('propose','confirme','ecarte','libere')),
  confirme_le timestamptz,
  confirme_par uuid references public.accounts(id),
  demarrage_id uuid,
  primary key (organization_id,id),
  unique (organization_id,intervention_id,id),
  unique (organization_id,intervention_id,proposition_id,debut),
  foreign key (organization_id,intervention_id,artisan_id)
    references socle.missions_planning(organization_id,intervention_id,artisan_id),
  check (isfinite(debut) and isfinite(fin) and fin > debut),
  check (num_nonnulls(confirme_le,confirme_par) = case when statut in ('confirme','libere') then 2 else 0 end),
  check (demarrage_id is null or statut='confirme'),
  -- Un agenda par artisan, même pour deux organisations. Une fin à 11 h laisse 11 h libre.
  constraint disponibilite_artisan exclude using gist
    (artisan_id with =, tstzrange(debut,fin,'[)') with &&) where (statut='confirme')
);
create unique index if not exists une_confirmation
  on socle.creneaux_planning(organization_id,intervention_id) where statut='confirme';

alter table socle.dossiers_planning enable row level security;
alter table socle.missions_planning enable row level security;
alter table socle.creneaux_planning enable row level security;
revoke all on socle.dossiers_planning, socle.missions_planning, socle.creneaux_planning
  from public, anon, authenticated, service_role;
