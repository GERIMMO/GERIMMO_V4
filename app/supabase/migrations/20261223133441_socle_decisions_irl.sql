-- Simulation à part des révisions historiques, sans mutation du loyer
-- ni des appels. Une décision, puis la preuve privée d'une éventuelle demande.
create table if not exists socle.decisions_irl (
  organization_id uuid not null,
  bail_id uuid not null,
  echeance date not null,
  compte_id uuid not null,
  choix text not null check (choix in ('valider','ecarter')),
  decide_le date not null default public.aujourdhui_paris(),
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  proposition jsonb not null check (jsonb_typeof(proposition)='object'),
  clause jsonb not null check (jsonb_typeof(clause)='object'),
  preuve_id uuid,
  demande_le date,
  cree_le timestamptz not null default clock_timestamp(),
  recue_le timestamptz,
  primary key (organization_id,bail_id,echeance),
  foreign key (bail_id,organization_id) references public.baux(id,organization_id),
  unique (organization_id,preuve_id),
  check (decide_le >= echeance and decide_le < echeance + interval '1 year'),
  check ((preuve_id is null and demande_le is null and recue_le is null) or
    (choix='valider' and preuve_id is not null and demande_le is not null and recue_le is not null
     and demande_le >= decide_le and demande_le < echeance + interval '1 year'))
);
alter table socle.decisions_irl enable row level security;
revoke all on socle.decisions_irl from public, anon, authenticated, service_role;
