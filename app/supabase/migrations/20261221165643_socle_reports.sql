-- Historique privé des demandes. Un retrait compte aussi dans la limite.
create table if not exists socle.reports_planning (
  organization_id uuid not null,
  intervention_id uuid not null,
  id uuid not null,
  initial_id uuid not null,
  demande_par uuid not null references public.accounts(id),
  motif text not null check (length(btrim(motif)) between 1 and 1000),
  demande_le timestamptz not null,
  expire_le timestamptz not null check (expire_le>demande_le),
  statut text not null default 'attente'
    check (statut in ('attente','accepte','refuse','retire','expire','annule','conflit')),
  traite_le timestamptz,
  traite_par uuid references public.accounts(id),
  retenu_id uuid,
  primary key (organization_id,intervention_id,id),
  foreign key (organization_id,intervention_id,initial_id)
    references socle.creneaux_planning(organization_id,intervention_id,id),
  foreign key (organization_id,intervention_id,retenu_id)
    references socle.creneaux_planning(organization_id,intervention_id,id),
  check ((statut='attente') = (traite_le is null)),
  check ((statut in ('attente','expire')) = (traite_par is null)),
  check ((statut='accepte') = (retenu_id is not null))
);
create unique index if not exists un_report_en_attente
  on socle.reports_planning(organization_id,intervention_id) where statut='attente';

create table if not exists socle.liberations_planning (
  organization_id uuid not null,
  intervention_id uuid not null,
  creneau_id uuid not null,
  libere_par uuid not null references public.accounts(id),
  libere_le timestamptz not null default clock_timestamp(),
  report_id uuid,
  motif text check (length(btrim(motif)) between 1 and 1000),
  tardive boolean not null,
  primary key (organization_id,creneau_id),
  foreign key (organization_id,intervention_id,creneau_id)
    references socle.creneaux_planning(organization_id,intervention_id,id),
  foreign key (organization_id,intervention_id,report_id)
    references socle.reports_planning(organization_id,intervention_id,id),
  check (num_nonnulls(report_id,motif)=1),
  check (report_id is null or not tardive)
);
alter table socle.reports_planning enable row level security;
alter table socle.liberations_planning enable row level security;
revoke all on socle.reports_planning,socle.liberations_planning
  from public, anon, authenticated, service_role;
