-- Versions et décisions privées. Aucune URL de signature ni donnée d'identité
-- en clair dans le journal applicatif. Seul le service de 00 accède à ces pièces.
create table if not exists socle.versions_bail (
  organization_id uuid not null,
  bail_id uuid not null,
  version_id uuid not null default gen_random_uuid(),
  revision text not null check (length(btrim(revision)) between 1 and 200),
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  documents jsonb not null check (jsonb_typeof(documents) = 'array' and jsonb_array_length(documents) > 0),
  cree_le timestamptz not null default clock_timestamp(),
  invalidee_le timestamptz,
  primary key (organization_id, bail_id, version_id),
  foreign key (bail_id, organization_id) references public.baux(id, organization_id),
  unique (organization_id, bail_id, revision)
);
create unique index if not exists une_version_bail_courante on socle.versions_bail(organization_id,bail_id)
  where invalidee_le is null;

create table if not exists socle.invitations_bail (
  organization_id uuid not null,
  bail_id uuid not null,
  version_id uuid not null,
  invitation_id uuid not null default gen_random_uuid(),
  document_id uuid not null,
  personne_id uuid not null,
  compte_id uuid not null,
  qualite text not null check (qualite in ('proprietaire_direct','locataire','garant')),
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  primary key (organization_id, bail_id, version_id, invitation_id),
  unique (organization_id, bail_id, version_id, document_id, personne_id),
  foreign key (organization_id, bail_id, version_id)
    references socle.versions_bail(organization_id, bail_id, version_id)
);

-- Une décision par invitation. Ni une relance ni une réponse ultérieure
-- ne transforment un refus en accord. Chaque reprise retrouve la même preuve.
create table if not exists socle.preuves_bail (
  organization_id uuid not null,
  bail_id uuid not null,
  version_id uuid not null,
  invitation_id uuid not null,
  preuve_id uuid not null,
  decision text not null check (decision in ('signature','refus')),
  horodatage timestamptz not null,
  pouvoir_id text,
  attestation bytea not null check (octet_length(attestation) > 0),
  recue_le timestamptz not null default clock_timestamp(),
  primary key (organization_id, bail_id, version_id, invitation_id),
  unique (organization_id, preuve_id),
  foreign key (organization_id, bail_id, version_id, invitation_id)
    references socle.invitations_bail(organization_id, bail_id, version_id, invitation_id)
);

alter table socle.versions_bail enable row level security;
alter table socle.invitations_bail enable row level security;
alter table socle.preuves_bail enable row level security;
revoke all on socle.versions_bail, socle.invitations_bail, socle.preuves_bail
  from public, anon, authenticated, service_role;
