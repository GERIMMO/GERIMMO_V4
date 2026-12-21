-- Projection privée de 07. Les seuls détails sont les références
-- reçues par le contrat. Aucun accès aux tables de 08 ou de 09.
create table if not exists socle.suivi_incidents (
  organization_id uuid not null,
  incident_id uuid not null,
  intervention_id uuid not null,
  evenement_id uuid not null,
  nature text not null check (nature in (
    'artisan.choisi','intervention.acceptee','intervention.refusee',
    'intervention.planifiee','creneau.libere','facture.validee'
  )),
  reference_id uuid not null,
  primary key (organization_id, evenement_id),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id),
  foreign key (organization_id, incident_id) references socle.signalements(organization_id, id),
  unique (organization_id, nature, reference_id)
);
create unique index if not exists suivi_une_reponse on socle.suivi_incidents(organization_id, intervention_id)
  where nature in ('intervention.acceptee','intervention.refusee');
create unique index if not exists suivi_une_facture on socle.suivi_incidents(organization_id, intervention_id)
  where nature='facture.validee';
create index if not exists suivi_par_incident on socle.suivi_incidents(organization_id, incident_id);
alter table socle.suivi_incidents enable row level security;
revoke all on socle.suivi_incidents from public, anon, authenticated, service_role;
