-- Arrêter la transmission et les livraisons. Ne pas supprimer de dossiers.
do $$
begin
  if to_regclass('socle.selections_location') is not null then
    lock table socle.selections_location in access exclusive mode;
    if exists (select from socle.selections_location) then
      raise exception 'Des candidatures existent. Corriger en avant.';
    end if;
  end if;
  if to_regclass('socle.projections_candidatures') is not null then
    lock table socle.projections_candidatures in access exclusive mode;
    if exists (select from socle.projections_candidatures) then
      raise exception 'Des transmissions existent. Corriger en avant.';
    end if;
  end if;
  drop table if exists socle.selections_location;
  drop table if exists socle.projections_candidatures;
end $$;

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
