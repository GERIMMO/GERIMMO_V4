-- Le contrat de paiement reste dans plans_apurement. Ici on conserve les
-- appels couverts par l'accord, les attestations et les intentions du banc.
create table if not exists socle.suivis_plan (
  organization_id uuid not null,
  bail_id uuid not null,
  cycle_id uuid not null,
  plan_id uuid not null,
  compte_id uuid not null,
  accord jsonb not null check (jsonb_typeof(accord) = 'object'),
  preuves jsonb not null default '[]'::jsonb check (jsonb_typeof(preuves) = 'array'),
  bareme jsonb check (jsonb_typeof(bareme) = 'object'),
  reste_centimes bigint not null check (reste_centimes >= 0),
  cree_le timestamptz not null default clock_timestamp(),
  primary key (organization_id, bail_id, cycle_id),
  unique (organization_id, plan_id),
  foreign key (bail_id, organization_id) references public.baux(id, organization_id),
  foreign key (plan_id, organization_id) references public.plans_apurement(id, organization_id)
);

create table if not exists socle.relances_plan (
  organization_id uuid not null,
  bail_id uuid not null,
  cycle_id uuid not null,
  palier text not null check (palier in ('rappel','detail')),
  montant_centimes bigint not null check (montant_centimes > 0),
  etat text not null check (etat in ('attente','annulee','simulee')),
  preparee_le timestamptz not null default clock_timestamp(),
  modifiee_le timestamptz not null default clock_timestamp(),
  primary key (organization_id, bail_id, cycle_id, palier),
  foreign key (organization_id, bail_id, cycle_id)
    references socle.suivis_plan(organization_id, bail_id, cycle_id)
);
alter table socle.suivis_plan enable row level security;
alter table socle.relances_plan enable row level security;
revoke all on socle.suivis_plan, socle.relances_plan from public, anon, authenticated, service_role;
