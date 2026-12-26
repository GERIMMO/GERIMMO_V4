-- 07-06, essai privé. Un seul donneur d'ordre par incident, choisi sous
-- le verrou du signalement. Le fichier ne rejoint jamais le coffre d'un devis.
create table if not exists socle.entretiens_personnels (
  organization_id uuid not null,
  incident_id uuid not null,
  locataire_id uuid not null references public.accounts(id),
  artisan text not null check (length(btrim(artisan)) between 1 and 100),
  choisi_le timestamptz not null default clock_timestamp(),
  rendez_vous timestamp without time zone,
  convenu_le timestamptz,
  diagnostic_le timestamptz,
  nature text check (nature in ('photo','facture')),
  preuve bytea check (octet_length(preuve) between 1 and 4194304),
  partage_le timestamptz,
  primary key (organization_id,incident_id),
  foreign key (organization_id,incident_id) references socle.signalements(organization_id,id),
  check ((rendez_vous is null) = (convenu_le is null)),
  check (rendez_vous is not null or (diagnostic_le is null and preuve is null)),
  check (num_nonnulls(nature,preuve,partage_le) in (0,3))
);
create index if not exists entretiens_personnels_locataire on socle.entretiens_personnels(locataire_id);
alter table socle.entretiens_personnels enable row level security;
revoke all on socle.entretiens_personnels from public,anon,authenticated,service_role;
