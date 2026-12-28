-- Dossiers privés de la chaîne de recette. Les faits ne portent aucun texte.
create table if not exists socle.signalements (
  organization_id uuid not null references public.organizations(id),
  id uuid not null default gen_random_uuid(),
  auteur_id uuid not null references public.accounts(id),
  cle uuid not null,
  lot_id uuid not null,
  bail_id uuid,
  demande jsonb not null check (jsonb_typeof(demande) = 'object'),
  photo_id uuid,
  alerte_prete boolean not null,
  cree_le timestamptz not null default clock_timestamp(),
  qualification_id uuid,
  qualifie_par uuid references public.accounts(id),
  imputation text,
  justification text,
  qualifie_le timestamptz,
  primary key (organization_id, id),
  foreign key (lot_id, organization_id) references public.lots(id, organization_id),
  foreign key (bail_id, lot_id, organization_id) references public.baux(id, lot_id, organization_id),
  unique (organization_id, auteur_id, cle),
  unique (organization_id, photo_id),
  unique (organization_id, qualification_id),
  check (num_nonnulls(qualification_id, qualifie_par, imputation, justification, qualifie_le) in (0,5)),
  check (imputation in ('bailleur','locataire','tiers')),
  check (length(btrim(justification)) between 1 and 1000)
);
alter table socle.signalements enable row level security;
revoke all on socle.signalements from public, anon, authenticated, service_role;
