-- Réexamen demandé par 01. Le congé ne libère jamais de créneau.
create table if not exists socle.conges_planning (
  organization_id uuid not null references public.organizations(id),
  conge_id uuid not null,
  bail_id uuid not null,
  primary key (organization_id,conge_id)
);

create table if not exists socle.rappels_planning (
  organization_id uuid not null,
  intervention_id uuid not null,
  creneau_id uuid not null,
  id uuid not null default gen_random_uuid(),
  destinataire text not null check (destinataire in ('artisan','locataire')),
  compte_id uuid not null references public.accounts(id),
  echeance text not null check (echeance in ('j7','veille')),
  etat text not null default 'attente' check (etat in ('attente','suspendu','echec','simule','obsolete')),
  primary key (organization_id,id),
  unique (organization_id,creneau_id,destinataire,echeance),
  foreign key (organization_id,intervention_id,creneau_id)
    references socle.creneaux_planning(organization_id,intervention_id,id)
);

-- Aucune adresse, aucun message ni texte libre dans le journal.
create table if not exists socle.traces_rappels (
  organization_id uuid not null,
  rappel_id uuid not null,
  numero bigint generated always as identity,
  instant timestamptz not null default clock_timestamp(),
  etat text not null check (etat in ('attente','suspendu','echec','simule','obsolete')),
  ticket text check (ticket ~ '^[A-Z][A-Z0-9-]{2,39}$'),
  primary key (organization_id,numero),
  foreign key (organization_id,rappel_id) references socle.rappels_planning(organization_id,id)
);
alter table socle.conges_planning enable row level security;
alter table socle.rappels_planning enable row level security;
alter table socle.traces_rappels enable row level security;
revoke all on socle.conges_planning,socle.rappels_planning,socle.traces_rappels
  from public, anon, authenticated, service_role;
