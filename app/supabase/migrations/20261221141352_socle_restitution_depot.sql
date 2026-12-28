-- Un seul dossier privé par bail. La livraison de la sortie l'ouvre
-- sans créer de pièce de règlement ni déclarer un paiement.
create table if not exists socle.restitutions_depot (
  organization_id uuid not null,
  bail_id uuid not null,
  edl_id uuid not null,
  sortie_id uuid not null,
  id uuid not null default gen_random_uuid(),
  auteur_id uuid,
  decompte jsonb,
  emis_le timestamptz,
  evenement_id uuid,
  primary key (organization_id, bail_id),
  unique (organization_id, id),
  unique (organization_id, sortie_id),
  unique (organization_id, evenement_id),
  check (decompte is null or jsonb_typeof(decompte) = 'object'),
  check ((decompte is null) = (emis_le is null) and (emis_le is null) = (auteur_id is null)),
  check (evenement_id is null or decompte is not null),
  foreign key (organization_id, bail_id) references socle.constats_sortie(organization_id, bail_id),
  foreign key (organization_id, sortie_id) references socle.evenements(organization_id, id),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id)
);

-- Preuves du règlement hors application, distinctes pour le solde
-- initial et pour le reliquat de la provision collective.
create table if not exists socle.reglements_depot (
  organization_id uuid not null,
  restitution_id uuid not null,
  terme text not null check (terme in ('initial','regularisation')),
  preuve_id uuid not null,
  regle_le date not null,
  principal_centimes bigint not null check (principal_centimes > 0),
  majoration_centimes bigint not null check (majoration_centimes >= 0),
  enregistre_par uuid not null,
  enregistre_le timestamptz not null default clock_timestamp(),
  primary key (organization_id, restitution_id, terme),
  unique (organization_id, preuve_id),
  foreign key (organization_id, restitution_id) references socle.restitutions_depot(organization_id, id)
);

alter table socle.restitutions_depot enable row level security;
alter table socle.reglements_depot enable row level security;
revoke all on socle.restitutions_depot, socle.reglements_depot from public, anon, authenticated, service_role;
