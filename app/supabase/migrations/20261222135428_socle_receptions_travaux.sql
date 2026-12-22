-- 07 ne conserve que les références reçues. Pour le devis, reference_id
-- désigne l’offre. Pour le compte rendu, il désigne l’intervention.
create table if not exists socle.receptions_incidents (
  organization_id uuid not null,
  incident_id uuid not null,
  evenement_id uuid not null,
  nature text not null check (nature in ('devis','compte_rendu')),
  reference_id uuid not null,
  recu_le timestamptz not null default clock_timestamp(),
  primary key (organization_id,evenement_id),
  unique (organization_id,nature,reference_id),
  foreign key (organization_id,incident_id) references socle.signalements(organization_id,id),
  foreign key (organization_id,evenement_id) references socle.evenements(organization_id,id)
);
create index if not exists receptions_par_incident on socle.receptions_incidents(organization_id,incident_id);
alter table socle.receptions_incidents enable row level security;
revoke all on socle.receptions_incidents from public,anon,authenticated,service_role;

-- 08 conserve la réponse du dossier, sans accès aux données de 07.
create table if not exists socle.validations_missions (
  organization_id uuid not null,
  intervention_id uuid not null,
  evenement_id uuid not null,
  compte_rendu_id uuid not null,
  recu_le timestamptz not null default clock_timestamp(),
  primary key (organization_id,intervention_id),
  unique (organization_id,evenement_id),
  unique (organization_id,compte_rendu_id),
  foreign key (organization_id,intervention_id) references socle.suivi_missions(organization_id,intervention_id),
  foreign key (organization_id,evenement_id) references socle.evenements(organization_id,id),
  foreign key (organization_id,compte_rendu_id) references socle.evenements(organization_id,id)
);
alter table socle.validations_missions enable row level security;
revoke all on socle.validations_missions from public,anon,authenticated,service_role;
