-- File interne. Aucun accès PostgREST et aucun droit implicite sur les objets.
create schema if not exists socle;
revoke all on schema socle from public, anon, authenticated, service_role;

create table if not exists socle.evenements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  type text not null,
  version smallint not null default 1 check (version = 1),
  emetteur text not null,
  cle text not null check (length(btrim(cle)) between 1 and 160),
  donnees jsonb not null,
  cree_le timestamptz not null default clock_timestamp(),
  unique (organization_id, type, cle),
  unique (organization_id, id)
);

create table if not exists socle.livraisons (
  organization_id uuid not null,
  evenement_id uuid not null,
  domaine text not null,
  etat text not null default 'attente' check (etat in ('attente','succes','echec')),
  tentatives integer not null default 0,
  primary key (organization_id, evenement_id, domaine),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id)
);

create table if not exists socle.journal (
  numero bigint generated always as identity primary key,
  organization_id uuid not null,
  evenement_id uuid not null,
  domaine text not null,
  etat text not null,
  operateur text not null default session_user,
  ticket text,
  cree_le timestamptz not null default clock_timestamp(),
  foreign key (organization_id, evenement_id, domaine)
    references socle.livraisons(organization_id, evenement_id, domaine)
);

-- Refus par défaut. Seul le serveur de confiance propriétaire traite la file.
alter table socle.evenements enable row level security;
alter table socle.livraisons enable row level security;
alter table socle.journal enable row level security;
revoke all on all tables in schema socle from public, anon, authenticated, service_role;

create or replace function socle.emettre(org uuid, fait text, action text, contenu jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare
  contrat record;
  champ text;
  identifiant uuid;
begin
  select * into strict contrat from (values
    ('bail.signe', '01', '02,03,04,05,06,11', 'bail_id,lot_id'),
    ('loyer.recu', '01', '01,02,05', 'encaissement_id,bail_id'),
    ('quittance.emise', '01', '02', 'quittance_id,bail_id'),
    ('ecriture.creee', '05', '06', 'ecriture_id'),
    ('incident.signale', '07', '08,09', 'incident_id,lot_id'),
    ('intervention.planifiee', '09', '07,08', 'intervention_id,creneau_id'),
    ('facture.validee', '08', '01,05,07', 'facture_id,intervention_id'),
    ('conge.enregistre', '01', '03,09,11', 'conge_id,bail_id'),
    ('edl_sortie.signe', '01', '01,11', 'edl_id,bail_id'),
    ('depot.restitue', '01', '02,05', 'restitution_id,bail_id'),
    ('lot.vacant', '01', '03,11', 'lot_id'),
    ('candidat.inscrit', '12', '03', 'candidat_id'),
    ('candidature.retenue', '03', '01,04,12', 'candidature_id,lot_id')
  ) as c(nom, source, cibles, champs) where c.nom = fait;

  if jsonb_typeof(contenu) is distinct from 'object'
    or contenu - string_to_array(contrat.champs, ',') <> '{}'::jsonb then
    raise exception 'Objet hors contrat';
  end if;
  foreach champ in array string_to_array(contrat.champs, ',') loop
    if (contenu ->> champ) is null or (contenu ->> champ)::uuid::text <> contenu ->> champ then
      raise exception 'UUID requis pour %', champ;
    end if;
  end loop;

  insert into socle.evenements(organization_id, type, emetteur, cle, donnees)
    values (org, fait, contrat.source, action, contenu)
    on conflict (organization_id, type, cle) do nothing returning id into identifiant;
  if not found then
    select id into strict identifiant from socle.evenements
      where organization_id = org and type = fait and cle = action and donnees = contenu;
    return identifiant;
  end if;

  insert into socle.livraisons(organization_id, evenement_id, domaine)
    select org, identifiant, unnest(string_to_array(contrat.cibles, ','));
  insert into socle.journal(organization_id, evenement_id, domaine, etat)
    select org, identifiant, domaine, etat from socle.livraisons
      where organization_id = org and evenement_id = identifiant;
  return identifiant;
end $$;

create or replace function socle.reprendre(org uuid, evenement uuid, cible text, reference text)
returns void language plpgsql set search_path = '' as $$
begin
  if reference is null or reference !~ '^[A-Za-z0-9_-]{1,64}$' then
    raise exception 'Référence de reprise requise';
  end if;
  update socle.livraisons set etat = 'attente'
    where organization_id = org and evenement_id = evenement and domaine = cible and etat = 'echec';
  if not found then raise exception 'Aucun échec à reprendre'; end if;
  insert into socle.journal(organization_id, evenement_id, domaine, etat, ticket)
    values (org, evenement, cible, 'reprise', reference);
end $$;

revoke all on all functions in schema socle from public, anon, authenticated, service_role;
