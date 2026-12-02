-- Rétablit le compteur de pièces liées, sans toucher aux fichiers ni aux droits d'accès.
do $retour_compteur_photos$
declare
  definition text := pg_get_functiondef('public.mes_incidents_locataire(uuid)'::regprocedure);
  avant constant text := $ancien$join public.documents d on d.id = dl.document_id and d.purged_at is null
          where dl.organization_id = p_org$ancien$;
  apres constant text := $nouveau$join public.documents d on d.id = dl.document_id and d.purged_at is null
            and d.type = 'photo_incident' and d.mime_type like 'image/%'
          where dl.organization_id = p_org$nouveau$;
begin
  if cardinality(string_to_array(definition, apres)) = 2 and strpos(definition, avant) = 0 then
    execute replace(definition, apres, avant);
  elsif cardinality(string_to_array(definition, avant)) <> 2 or strpos(definition, apres) <> 0 then
    raise exception 'Définition inattendue de mes_incidents_locataire : compteur de photos inchangé.';
  end if;
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261201195435';
  end if;
end $retour_compteur_photos$;
