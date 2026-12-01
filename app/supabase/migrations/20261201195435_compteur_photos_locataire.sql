-- Le devis et la facture sont liés à l'incident, mais le compteur locataire ne compte que les photos.
-- Modifier le seul comptage de la fonction en place conserve ses règles d'accès et ses privilèges.
do $compteur_photos$
declare
  definition text := pg_get_functiondef('public.mes_incidents_locataire(uuid)'::regprocedure);
  avant constant text := $ancien$join public.documents d on d.id = dl.document_id and d.purged_at is null
          where dl.organization_id = p_org$ancien$;
  apres constant text := $nouveau$join public.documents d on d.id = dl.document_id and d.purged_at is null
            and d.type = 'photo_incident' and d.mime_type like 'image/%'
          where dl.organization_id = p_org$nouveau$;
begin
  if cardinality(string_to_array(definition, apres)) = 2 and strpos(definition, avant) = 0 then
    return;
  end if;
  if cardinality(string_to_array(definition, avant)) <> 2 or strpos(definition, apres) <> 0 then
    raise exception 'Définition inattendue de mes_incidents_locataire : compteur de photos inchangé.';
  end if;
  execute replace(definition, avant, apres);
end $compteur_photos$;

select public.fermer_fonctions_a_anon();
