-- 03 · Une fiche v1 immuable accompagne chaque correction. Le contenu
-- demeure privé, sans adresse précise ni identité. Aucun droit API.
create unique index if not exists cycle_location_lot
  on socle.cycles_occupation(organization_id,lot_id,evenement_id);

create table if not exists socle.fiches_location (
  organization_id uuid not null,
  id uuid not null,
  lot_id uuid not null,
  evenement_vacance_id uuid not null,
  evenement_id uuid not null,
  revision_source bigint not null check (revision_source between 1 and 9007199254740991),
  version smallint not null default 1 check (version = 1),
  contenu jsonb not null check (jsonb_typeof(contenu)='object'),
  primary key (organization_id,id),
  unique (organization_id,evenement_id),
  unique (organization_id,evenement_vacance_id,revision_source),
  foreign key (lot_id,organization_id) references public.lots(id,organization_id),
  foreign key (organization_id,lot_id,evenement_vacance_id) references socle.cycles_occupation(organization_id,lot_id,evenement_id),
  foreign key (organization_id,evenement_id) references socle.evenements(organization_id,id)
);

create table if not exists socle.offres_location (
  organization_id uuid not null,
  id uuid not null default gen_random_uuid(),
  lot_id uuid not null,
  evenement_vacance_id uuid not null,
  revision_source bigint,
  version bigint not null default 1 check (version > 0),
  etat text not null default 'brouillon' check (etat in ('brouillon','ouverte','suspendue','retenue','cloturee')),
  annonce jsonb check (jsonb_typeof(annonce)='object'),
  controles jsonb check (jsonb_typeof(controles)='object'),
  canaux jsonb not null default '{}'::jsonb check (jsonb_typeof(canaux)='object'),
  cree_le timestamptz not null default clock_timestamp(),
  modifie_le timestamptz not null default clock_timestamp(),
  cloture_le timestamptz,
  primary key (organization_id,id),
  unique (organization_id,evenement_vacance_id),
  check ((etat='cloturee') = (cloture_le is not null)),
  check (etat <> 'ouverte' or (annonce is not null and controles is not null and revision_source is not null)),
  foreign key (lot_id,organization_id) references public.lots(id,organization_id),
  foreign key (organization_id,lot_id,evenement_vacance_id) references socle.cycles_occupation(organization_id,lot_id,evenement_id),
  foreign key (organization_id,evenement_vacance_id,revision_source)
    references socle.fiches_location(organization_id,evenement_vacance_id,revision_source)
);
create unique index if not exists offre_location_en_cours
  on socle.offres_location(organization_id, lot_id) where etat <> 'cloturee';

alter table socle.offres_location enable row level security;
alter table socle.fiches_location enable row level security;
revoke all on socle.offres_location, socle.fiches_location from public, anon, authenticated, service_role;

-- Contrat v1 étendu. Chaque charge reste une liste fermée d’identifiants.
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
    ('incident.rattache', '07', '09', 'incident_id,bail_id'),
    ('incident.qualifie', '07', '08', 'incident_id,qualification_id'),
    ('artisan.choisi', '08', '07,09', 'incident_id,qualification_id,devis_id,artisan_id,intervention_id'),
    ('intervention.acceptee', '08', '07,09', 'incident_id,intervention_id'),
    ('intervention.refusee', '08', '07,09', 'incident_id,intervention_id'),
    ('creneau.libere', '09', '07,08', 'intervention_id,creneau_id'),
    ('intervention.planifiee', '09', '07,08', 'intervention_id,creneau_id'),
    ('intervention.demarree', '08', '09', 'intervention_id,creneau_id'),
    ('devis.envoye', '08', '07', 'incident_id,qualification_id,devis_id'),
    ('compte_rendu.depose', '08', '07', 'intervention_id,creneau_id'),
    ('compte_rendu.a_reexaminer', '08', '07', 'intervention_id,creneau_id'),
    ('intervention.terminee', '07', '08', 'intervention_id,compte_rendu_id'),
    ('facture.validee', '08', '01,05,07', 'facture_id,intervention_id'),
    ('conge.enregistre', '01', '03,09,11', 'conge_id,bail_id'),
    ('edl_sortie.signe', '01', '01,11', 'edl_id,bail_id'),
    ('depot.restitue', '01', '02,05', 'restitution_id,bail_id'),
    ('fiche_location.actualisee', '01', '03', 'fiche_id,lot_id'),
    ('lot.vacant', '01', '03,11', 'lot_id'),
    ('candidat.inscrit', '12', '03', 'candidat_id'),
    ('visite.demandee', '03', '09', 'demande_id,offre_id,creneau_id,candidat_id'),
    ('visite.planifiee', '09', '03', 'demande_id,visite_id,creneau_id'),
    ('visite.indisponible', '09', '03', 'demande_id,creneau_id'),
    ('visite.annulee', '09', '03', 'demande_id,visite_id,creneau_id'),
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

revoke all on function socle.emettre(uuid, text, text, jsonb) from public, anon, authenticated, service_role;
