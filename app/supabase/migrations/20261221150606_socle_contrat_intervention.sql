-- Extension du contrat v1. Les treize émetteurs et livraisons existants sont conservés.
-- Aucun champ libre ni identité dans l’enveloppe. Les contrôles métier
-- restent à la charge de l’émetteur, avant l’appel dans la même transaction.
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

revoke all on function socle.emettre(uuid, text, text, jsonb) from public, anon, authenticated, service_role;
