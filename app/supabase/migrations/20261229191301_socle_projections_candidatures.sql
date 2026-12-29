-- 12 transmet une révision du seul dossier partagé à cette offre.
-- Jamais d'identité civile, de pièce, d'adresse ou d'URL dans la projection.
create table if not exists socle.projections_candidatures (
  organization_id uuid not null,
  id uuid not null,
  offre_id uuid not null,
  candidat_id uuid not null,
  candidature_id uuid not null,
  visite_id uuid not null,
  evenement_id uuid not null,
  revision_source bigint not null check (revision_source between 1 and 9007199254740991),
  etat text not null check (etat in ('active','revoquee','retiree')),
  mode text check (mode in ('classique','dossierfacile')),
  partage_id uuid,
  ressources_mensuelles_centimes bigint check (ressources_mensuelles_centimes between 0 and 9007199254740991),
  rubriques_applicables text[] check (rubriques_applicables <@ array['A','B','C','D']),
  rubriques_satisfaites text[] check (rubriques_satisfaites <@ rubriques_applicables),
  primary key (organization_id,id),
  unique (organization_id,evenement_id),
  unique (organization_id,offre_id,candidature_id,revision_source),
  foreign key (organization_id,offre_id,candidat_id)
    references socle.acces_visites(organization_id,offre_id,candidat_id),
  foreign key (organization_id,visite_id) references socle.demandes_visites(organization_id,visite_id),
  foreign key (organization_id,evenement_id) references socle.evenements(organization_id,id),
  check (rubriques_satisfaites is null or rubriques_applicables is not null),
  check ((etat='active' and mode is not null and partage_id is not null)
    or (etat<>'active' and mode is null and partage_id is null and ressources_mensuelles_centimes is null
      and rubriques_applicables is null and rubriques_satisfaites is null))
);
create unique index if not exists premiere_projection_candidature
  on socle.projections_candidatures(organization_id,candidature_id) where revision_source=1;
create index if not exists projection_par_visiteur
  on socle.projections_candidatures(organization_id,offre_id,candidat_id,revision_source desc);
create index if not exists projection_par_visite on socle.projections_candidatures(organization_id,visite_id);

-- 03 conserve un pointeur vers la révision livrée. Le numéro de présentation
-- reste le même si l'ordre de comparaison change. Aucune sélection par défaut.
create table if not exists socle.selections_location (
  organization_id uuid not null,
  id uuid not null default gen_random_uuid(),
  offre_id uuid not null,
  candidature_id uuid not null,
  numero integer not null check (numero>0),
  revision_source bigint not null,
  etat text not null check (etat in ('active','retiree','retenue')),
  choisi_par uuid references public.accounts(id),
  choisi_le timestamptz,
  purger_le timestamptz,
  primary key (organization_id,id),
  unique (organization_id,candidature_id),
  unique (organization_id,offre_id,numero),
  foreign key (organization_id,offre_id,candidature_id,revision_source)
    references socle.projections_candidatures(organization_id,offre_id,candidature_id,revision_source),
  check ((etat='retenue')=(choisi_par is not null) and (etat='retenue')=(choisi_le is not null))
);
create unique index if not exists candidature_unique_retenue
  on socle.selections_location(organization_id,offre_id) where etat='retenue';
create index if not exists selections_par_decideur on socle.selections_location(choisi_par) where choisi_par is not null;
alter table socle.projections_candidatures enable row level security;
alter table socle.selections_location enable row level security;
revoke all on socle.projections_candidatures,socle.selections_location from public,anon,authenticated,service_role;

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
    ('candidature.actualisee', '12', '03', 'projection_id,candidature_id,offre_id'),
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
