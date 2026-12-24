-- Un réglage par consultation en gestion directe. Les versions antérieures
-- restent lisibles pour expliquer la décision sur une mission même refusée.
create table if not exists socle.seuils_delegation (
  organization_id uuid not null,
  incident_id uuid not null,
  version integer not null check (version > 0),
  centimes bigint not null check (centimes between 0 and 9007199254740991),
  fixe_par uuid not null references public.accounts(id),
  fixe_le timestamptz not null default clock_timestamp(),
  primary key (organization_id, incident_id, version),
  foreign key (organization_id, incident_id)
    references socle.consultations_artisans(organization_id, incident_id)
);
alter table socle.seuils_delegation enable row level security;
revoke all on socle.seuils_delegation from public, anon, authenticated, service_role;

-- Le choix humain, son auteur et sa date existent déjà dans la mission.
-- Une mission antérieure ne se voit attribuer aucun accord rétroactif.
alter table socle.missions_artisans
  add column if not exists version_seuil integer,
  add column if not exists accord_depassement boolean not null default false;

do $seuil$
begin
  if not exists (select 1 from pg_catalog.pg_constraint
      where conrelid='socle.missions_artisans'::regclass and conname='mission_version_seuil') then
    alter table socle.missions_artisans add constraint mission_version_seuil
      foreign key (organization_id, incident_id, version_seuil)
      references socle.seuils_delegation(organization_id, incident_id, version);
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint
      where conrelid='socle.missions_artisans'::regclass and conname='mission_accord_seuil') then
    alter table socle.missions_artisans add constraint mission_accord_seuil
      check (not accord_depassement or version_seuil is not null);
  end if;
end
$seuil$;
