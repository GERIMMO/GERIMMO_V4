-- 09 · Une seule alerte ouverte par mission. Les changements de disponibilités
-- actualisent sa version sans déclencher une nouvelle notification.
create table if not exists socle.arbitrages_planning (
  organization_id uuid not null,
  intervention_id uuid not null,
  id uuid not null default gen_random_uuid(),
  revision integer not null default 1 check (revision>0),
  ouverture timestamptz not null default clock_timestamp(),
  cloture timestamptz,
  decision text check (decision in ('accord','arbitrage','caduc')),
  arbitre_id uuid references public.accounts(id),
  creneau_id uuid,
  primary key (organization_id,intervention_id,id),
  foreign key (organization_id,intervention_id)
    references socle.missions_planning(organization_id,intervention_id),
  foreign key (organization_id,intervention_id,creneau_id)
    references socle.creneaux_planning(organization_id,intervention_id,id),
  check ((cloture is null) = (decision is null)),
  check ((arbitre_id is not null) = coalesce(decision='arbitrage',false)),
  check ((creneau_id is not null) = coalesce(decision in ('arbitrage','accord'),false))
);

create unique index if not exists arbitrage_ouvert
  on socle.arbitrages_planning(organization_id,intervention_id) where cloture is null;
create index if not exists arbitrage_par_creneau
  on socle.arbitrages_planning(organization_id,intervention_id,creneau_id);
create index if not exists arbitrage_par_compte on socle.arbitrages_planning(arbitre_id);
alter table socle.arbitrages_planning enable row level security;
revoke all on socle.arbitrages_planning from public, anon, authenticated, service_role;
