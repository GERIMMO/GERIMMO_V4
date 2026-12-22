-- 07 · La première décision reste dans le signalement. Un motif ou une
-- contestation ne doit jamais se retrouver dans les événements communs.
create table if not exists socle.reexamens_imputation (
  organization_id uuid not null,
  incident_id uuid not null,
  etape text not null check (etape in ('diagnostic','revision','contestation_initiale','contestation_revision')),
  id uuid not null default gen_random_uuid(),
  auteur_id uuid references public.accounts(id),
  intervention_id uuid,
  imputation text check (imputation in ('bailleur','locataire','tiers')),
  motif text check (length(btrim(motif)) between 1 and 1000),
  cree_le timestamptz not null default clock_timestamp(),
  primary key (organization_id,id),
  foreign key (organization_id,incident_id) references socle.signalements(organization_id,id),
  check ((etape='revision') = (imputation is not null)),
  check ((etape='diagnostic') = (intervention_id is not null)),
  check ((etape='diagnostic') = (auteur_id is null)),
  check ((etape='diagnostic') = (motif is null))
);
create unique index if not exists imputation_un_reexamen
  on socle.reexamens_imputation(organization_id,incident_id,etape)
  where etape in ('diagnostic','revision');
create unique index if not exists imputation_une_contestation
  on socle.reexamens_imputation(organization_id,incident_id,etape,auteur_id)
  where etape in ('contestation_initiale','contestation_revision');
create index if not exists imputation_par_incident on socle.reexamens_imputation(organization_id,incident_id,cree_le);
create index if not exists imputation_par_auteur on socle.reexamens_imputation(auteur_id);
alter table socle.reexamens_imputation enable row level security;
revoke all on socle.reexamens_imputation from public,anon,authenticated,service_role;
