-- Constat privé figé avant la première signature. Le texte exact conserve
-- l'ordre des champs et les photos pour la vérification de l'empreinte.
create table if not exists socle.constats_sortie (
  organization_id uuid not null,
  bail_id uuid not null,
  lot_id uuid not null,
  visite_id uuid not null,
  empreinte text not null check (length(empreinte) = 64),
  original text not null check (jsonb_typeof(original::jsonb) = 'object'),
  evenement_id uuid,
  unique (organization_id, evenement_id),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id),
  cree_le timestamptz not null default clock_timestamp(),
  primary key (organization_id, bail_id),
  unique (organization_id, visite_id),
  foreign key (bail_id, organization_id) references public.baux(id, organization_id),
  foreign key (lot_id, organization_id) references public.lots(id, organization_id)
);

-- Un exemplaire par signataire, accessible à la même date pour tous.
create table if not exists socle.signatures_sortie (
  organization_id uuid not null,
  bail_id uuid not null,
  compte_id uuid not null,
  preuve_id uuid not null,
  attestation bytea not null check (octet_length(attestation) > 0),
  signe_le timestamptz not null,
  remis_le timestamptz check (remis_le >= signe_le),
  primary key (organization_id, bail_id, compte_id),
  unique (organization_id, preuve_id),
  foreign key (organization_id, bail_id) references socle.constats_sortie(organization_id, bail_id)
);

alter table socle.constats_sortie enable row level security;
alter table socle.signatures_sortie enable row level security;
revoke all on socle.constats_sortie, socle.signatures_sortie from public, anon, authenticated, service_role;
