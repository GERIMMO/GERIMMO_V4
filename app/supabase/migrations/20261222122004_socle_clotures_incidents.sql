-- 07 · Conserver les périodes closes pour comparer deux incidents à la date
-- du second signalement. Une réouverture ne doit pas réécrire le passé.
create table if not exists socle.clotures_incidents (
  organization_id uuid not null,
  incident_id uuid not null,
  numero integer not null check (numero > 0),
  motif text not null check (motif in ('sans_suite','resolu')),
  clos_par uuid not null references public.accounts(id),
  clos_le timestamptz not null default clock_timestamp(),
  rouvert_par uuid references public.accounts(id),
  rouvert_le timestamptz,
  primary key (organization_id,incident_id,numero),
  foreign key (organization_id,incident_id) references socle.signalements(organization_id,id),
  check ((rouvert_par is null) = (rouvert_le is null)),
  check (rouvert_le >= clos_le)
);
create unique index if not exists cloture_incident_active on socle.clotures_incidents(organization_id,incident_id)
  where rouvert_le is null;
create index if not exists clotures_par_auteur on socle.clotures_incidents(clos_par);
create index if not exists reouvertures_par_auteur on socle.clotures_incidents(rouvert_par);
alter table socle.clotures_incidents enable row level security;
revoke all on socle.clotures_incidents from public,anon,authenticated,service_role;

-- Les dossiers sans localisation restent valides et ne sont jamais rapprochés.
create index if not exists signalements_par_element on socle.signalements
  (organization_id, lot_id, bail_id, (demande->'localisation'), cree_le desc, id desc)
  where demande ? 'localisation';
