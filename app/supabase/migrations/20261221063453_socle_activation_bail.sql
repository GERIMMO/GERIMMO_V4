-- Une archive par pièce signée, partagée uniquement entre ses destinataires.
-- Les invitations et la preuve de chacun restent liées à la version figée.
create table if not exists socle.archives_bail (
  organization_id uuid not null,
  bail_id uuid not null,
  version_id uuid not null,
  document_id uuid not null,
  evenement_id uuid not null,
  nature text not null check (nature in ('bail','caution')),
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  pdf bytea not null check (octet_length(pdf) > 0),
  archive_le timestamptz not null default clock_timestamp(),
  primary key (organization_id, bail_id, version_id, document_id),
  foreign key (organization_id, bail_id, version_id)
    references socle.versions_bail(organization_id, bail_id, version_id),
  foreign key (organization_id, evenement_id)
    references socle.evenements(organization_id, id)
);
create unique index if not exists une_activation_bail on socle.archives_bail(organization_id,bail_id)
  where nature='bail';
alter table socle.archives_bail enable row level security;
revoke all on socle.archives_bail from public, anon, authenticated, service_role;
