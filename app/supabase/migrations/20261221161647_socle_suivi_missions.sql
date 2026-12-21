-- Réponses, réservations reçues et preuve de fin dans l’espace de 08.
create table if not exists socle.dates_missions (
  organization_id uuid not null,
  intervention_id uuid not null,
  creneau_id uuid not null,
  confirmation uuid,
  liberation uuid,
  primary key (organization_id, creneau_id),
  unique (organization_id, intervention_id, creneau_id),
  foreign key (organization_id, intervention_id) references socle.missions_artisans(organization_id,id),
  foreign key (organization_id, confirmation) references socle.evenements(organization_id,id),
  foreign key (organization_id, liberation) references socle.evenements(organization_id,id),
  check (confirmation is not null or liberation is not null)
);

create table if not exists socle.suivi_missions (
  organization_id uuid not null,
  intervention_id uuid not null,
  repondu_par uuid not null references public.accounts(id),
  repondu_le timestamptz not null default clock_timestamp(),
  motif_refus text check (length(btrim(motif_refus)) between 1 and 500),
  creneau_id uuid,
  debut timestamptz,
  fin timestamptz,
  travaux text check (length(btrim(travaux)) between 1 and 2000),
  cause text check (length(btrim(cause)) between 1 and 1000),
  a_revoir boolean,
  montant_centimes bigint check (montant_centimes between 1 and 9007199254740991),
  photo_id uuid,
  primary key (organization_id,intervention_id),
  unique (organization_id, photo_id),
  foreign key (organization_id, intervention_id) references socle.missions_artisans(organization_id,id),
  foreign key (organization_id, intervention_id, creneau_id)
    references socle.dates_missions(organization_id,intervention_id,creneau_id),
  check ((debut is null) = (creneau_id is null)),
  check (debut is null or motif_refus is null),
  check (num_nonnulls(fin,travaux,cause,a_revoir,montant_centimes,photo_id) in (0,6)),
  check (fin is null or (debut is not null and fin >= debut))
);
alter table socle.dates_missions enable row level security;
alter table socle.suivi_missions enable row level security;
revoke all on socle.dates_missions, socle.suivi_missions from public, anon, authenticated, service_role;
