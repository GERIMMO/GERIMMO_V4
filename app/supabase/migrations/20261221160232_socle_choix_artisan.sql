-- Références reçues par 08 uniquement via les événements de 07.
create table if not exists socle.consultations_artisans (
  organization_id uuid not null references public.organizations(id),
  incident_id uuid not null,
  lot_id uuid not null,
  qualification_id uuid,
  metier public.artisan_metier,
  nature public.nature_travaux,
  primary key (organization_id, incident_id),
  foreign key (lot_id, organization_id) references public.lots(id, organization_id),
  unique (organization_id, qualification_id),
  check (num_nonnulls(metier,nature) in (0,2)),
  check (metier is null or qualification_id is not null)
);

-- Une sollicitation peut recevoir un seul devis, figé au dépôt.
create table if not exists socle.devis_artisans (
  organization_id uuid not null,
  incident_id uuid not null,
  artisan_id uuid not null references public.artisans(id),
  demande_id uuid not null default gen_random_uuid(),
  demande_par uuid not null references public.accounts(id),
  demande_le date not null,
  devis_id uuid,
  depose_par uuid references public.accounts(id),
  montant_centimes bigint check (montant_centimes between 1 and 9007199254740991),
  emis_le date,
  valable_jusqu_au date,
  primary key (organization_id, demande_id),
  unique (organization_id, incident_id, artisan_id),
  unique (organization_id, incident_id, devis_id, artisan_id),
  unique (organization_id, devis_id),
  foreign key (organization_id, incident_id)
    references socle.consultations_artisans(organization_id, incident_id),
  check (num_nonnulls(devis_id,depose_par,montant_centimes,emis_le,valable_jusqu_au) in (0,5)),
  check (emis_le >= demande_le and valable_jusqu_au >= emis_le)
);

create table if not exists socle.missions_artisans (
  organization_id uuid not null,
  incident_id uuid not null,
  devis_id uuid not null,
  artisan_id uuid not null,
  id uuid not null default gen_random_uuid(),
  choisi_par uuid not null references public.accounts(id),
  choisi_le timestamptz not null default clock_timestamp(),
  reponse text check (reponse in ('acceptee','refusee')),
  primary key (organization_id, id),
  foreign key (organization_id, incident_id, devis_id, artisan_id)
    references socle.devis_artisans(organization_id, incident_id, devis_id, artisan_id),
  unique (organization_id, devis_id)
);
create unique index if not exists missions_un_seul_choix
  on socle.missions_artisans(organization_id, incident_id) where reponse is distinct from 'refusee';

alter table socle.consultations_artisans enable row level security;
alter table socle.devis_artisans enable row level security;
alter table socle.missions_artisans enable row level security;
revoke all on socle.consultations_artisans, socle.devis_artisans, socle.missions_artisans
  from public, anon, authenticated, service_role;
