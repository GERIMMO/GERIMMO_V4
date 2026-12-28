-- Références v1 sans contenu de facture. Une seule projection par organisation
-- et facture, même si deux événements distincts portent la même référence.
create table if not exists socle.references_facture (
  organization_id uuid not null,
  facture_id uuid not null,
  intervention_id uuid not null,
  evenement_id uuid not null,
  primary key (organization_id, facture_id),
  unique (organization_id, evenement_id),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id)
);

-- Le banc simule la communication par mise à disposition dans l'espace privé.
-- Figer le détail, les destinataires et les copies communicables ensemble.
create table if not exists socle.decomptes_charges (
  organization_id uuid not null,
  bail_id uuid not null,
  exercice integer not null check (exercice between 1000 and 9999),
  lot_id uuid not null,
  auteur_id uuid not null,
  destinataires uuid[] not null check (cardinality(destinataires) > 0),
  envoye_le timestamptz not null default clock_timestamp(),
  detail jsonb not null check (jsonb_typeof(detail) = 'object'),
  pieces jsonb not null check (jsonb_typeof(pieces) = 'object'),
  primary key (organization_id, bail_id, exercice),
  foreign key (bail_id, organization_id) references public.baux(id, organization_id),
  foreign key (lot_id, organization_id) references public.lots(id, organization_id)
);

alter table socle.references_facture enable row level security;
alter table socle.decomptes_charges enable row level security;
revoke all on socle.references_facture, socle.decomptes_charges
  from public, anon, authenticated, service_role;
