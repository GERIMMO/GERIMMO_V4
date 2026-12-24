-- Le brouillon appartient à la mission. La version signée et les lignes restent
-- privées. Aucun numéro de facture, paiement ou événement à ce stade.
create unique index if not exists missions_devis_brouillon
  on socle.missions_artisans(organization_id, id, devis_id);

create table if not exists socle.brouillons_factures (
  organization_id uuid not null,
  intervention_id uuid not null,
  id uuid not null default gen_random_uuid(),
  devis_id uuid not null,
  version_signee integer not null check (version_signee > 0),
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  lignes jsonb not null check (jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) > 0),
  devis_centimes bigint not null check (devis_centimes between 1 and 9007199254740991),
  final_centimes bigint not null check (final_centimes between 1 and 9007199254740991),
  auteur_id uuid not null references public.accounts(id),
  cree_le timestamptz not null default clock_timestamp(),
  mandat_id uuid,
  justification text check (length(btrim(justification)) between 1 and 500),
  confirme_le timestamptz,
  primary key (organization_id, intervention_id),
  unique (organization_id, id),
  unique (organization_id, devis_id),
  foreign key (organization_id, intervention_id)
    references socle.suivi_missions(organization_id, intervention_id),
  foreign key (organization_id, intervention_id, devis_id)
    references socle.missions_artisans(organization_id, id, devis_id),
  check ((confirme_le is null) = (mandat_id is null)),
  check ((justification is not null) = (confirme_le is not null and devis_centimes <> final_centimes))
);
create index if not exists brouillons_factures_auteur on socle.brouillons_factures(auteur_id);
alter table socle.brouillons_factures enable row level security;
revoke all on socle.brouillons_factures from public, anon, authenticated, service_role;
