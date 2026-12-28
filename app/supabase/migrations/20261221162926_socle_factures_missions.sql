-- Une facture refusée garde sa pièce et sa décision.
create table if not exists socle.factures_missions (
  organization_id uuid not null,
  intervention_id uuid not null,
  id uuid not null default gen_random_uuid(),
  revision integer not null check (revision>0),
  depose_par uuid not null references public.accounts(id),
  depose_le timestamptz not null default clock_timestamp(),
  document_id uuid not null,
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  centimes bigint not null check (centimes between 1 and 9007199254740991),
  statut text not null default 'deposee' check (statut in ('deposee','validee','refusee')),
  decide_par uuid references public.accounts(id),
  decide_le timestamptz,
  motif text,
  primary key (organization_id,id),
  foreign key (organization_id,intervention_id)
    references socle.suivi_missions(organization_id,intervention_id),
  unique (organization_id, intervention_id, revision),
  unique (organization_id, document_id),
  check (num_nonnulls(decide_par,decide_le) = case when statut='deposee' then 0 else 2 end),
  check ((statut='refusee') = (motif is not null)),
  check (length(btrim(motif)) between 1 and 500)
);
create unique index if not exists facture_en_vigueur
  on socle.factures_missions(organization_id,intervention_id) where statut<>'refusee';

alter table socle.factures_missions enable row level security;
revoke all on socle.factures_missions from public, anon, authenticated, service_role;
