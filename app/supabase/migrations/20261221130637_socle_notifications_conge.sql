-- Circuit privé de 01. Les justificatifs restent dans l'espace documentaire
-- habilité. Seuls leurs identifiants et les dates relues sont conservés ici.
create table if not exists socle.notifications_conge (
  organization_id uuid not null,
  conge_id uuid not null,
  bail_id uuid not null,
  acte_id uuid not null,
  lot_id uuid not null,
  enregistre_par uuid not null,
  auteur text not null check (auteur in ('locataire', 'bailleur')),
  sortant_id uuid,
  detail jsonb not null check (jsonb_typeof(detail) = 'object'),
  evenement_id uuid,
  modifie_le timestamptz not null default clock_timestamp(),
  primary key (organization_id, conge_id),
  unique (organization_id, acte_id),
  unique (organization_id, evenement_id),
  check ((auteur = 'locataire') = (sortant_id is not null)),
  foreign key (bail_id, organization_id) references public.baux(id, organization_id),
  foreign key (lot_id, organization_id) references public.lots(id, organization_id),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id)
);

alter table socle.notifications_conge enable row level security;
revoke all on socle.notifications_conge from public, anon, authenticated, service_role;
