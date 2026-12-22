-- Un cycle décrit l'occupation physique du lot, indépendamment de la
-- publication d'une annonce, du dépôt et de l'état administratif du bien.
create table if not exists socle.cycles_occupation (
  organization_id uuid not null,
  lot_id uuid not null,
  id uuid not null default gen_random_uuid(),
  revision bigint not null check (revision > 0),
  vacant_le date,
  evenement_id uuid,
  bail_suivant_id uuid,
  primary key (organization_id, id),
  unique (organization_id, lot_id, revision),
  unique (organization_id, evenement_id),
  unique (organization_id, bail_suivant_id),
  check ((vacant_le is null) = (evenement_id is null)),
  check (bail_suivant_id is null or evenement_id is not null),
  foreign key (lot_id, organization_id) references public.lots(id, organization_id),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id),
  foreign key (bail_suivant_id, organization_id) references public.baux(id, organization_id)
);

create unique index if not exists cycle_courant_par_lot
  on socle.cycles_occupation(organization_id,lot_id) where bail_suivant_id is null;

-- Plusieurs contrats individuels peuvent participer au même cycle.
create table if not exists socle.baux_occupation (
  organization_id uuid not null,
  cycle_id uuid not null,
  bail_id uuid not null,
  primary key (organization_id, bail_id),
  foreign key (organization_id, cycle_id) references socle.cycles_occupation(organization_id, id),
  foreign key (bail_id, organization_id) references public.baux(id, organization_id)
);

-- Le retour des dernières clés d'un contrat n'est pas le départ d'une
-- personne. Conserver les preuves séparément pour les deux ordres d'arrivée.
create table if not exists socle.preuves_occupation (
  organization_id uuid not null,
  bail_id uuid not null,
  preuve_id uuid not null,
  nature text not null check (nature in ('depart','cles')),
  personne_id uuid,
  constate_le date not null,
  auteur_id uuid not null,
  enregistre_le timestamptz not null default clock_timestamp(),
  primary key (organization_id, preuve_id),
  unique nulls not distinct (organization_id, bail_id, nature, personne_id),
  check ((nature='depart') = (personne_id is not null)),
  foreign key (organization_id, bail_id) references socle.baux_occupation(organization_id, bail_id)
);

alter table socle.cycles_occupation enable row level security;
alter table socle.baux_occupation enable row level security;
alter table socle.preuves_occupation enable row level security;
revoke all on socle.cycles_occupation, socle.baux_occupation, socle.preuves_occupation
  from public, anon, authenticated, service_role;
