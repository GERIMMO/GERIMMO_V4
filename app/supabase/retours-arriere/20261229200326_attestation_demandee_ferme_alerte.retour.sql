-- Rétablit le filtre précédent pour les futures validations. Une attestation
-- contrôlée reste vérifiée et ses alertes déjà fermées restent dans l'historique.
do $retour$
declare
  avant constant text := $ancien$    and type = 'attestation_a_verifier'
    and details->>'document_id' = p_document::text;$ancien$;
  apres constant text := $nouveau$    and type in ('attestation_a_verifier', 'piece_deposee')
    and details->>'document_id' = p_document::text;$nouveau$;
  definition text := pg_get_functiondef('public.valider_attestation(uuid, uuid)'::regprocedure);
begin
  if strpos(definition, avant) = 0 then
    if length(definition) - length(replace(definition, apres, '')) <> length(apres) then
      raise exception 'La définition de la validation des attestations a changé : vérifiez le retour avant de poursuivre.';
    end if;
    execute replace(definition, apres, avant);
  end if;
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261229200326';
  end if;
end
$retour$;
