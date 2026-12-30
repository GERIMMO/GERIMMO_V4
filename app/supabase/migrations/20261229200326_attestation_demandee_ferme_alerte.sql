-- Un dépôt en réponse à une demande crée une alerte « pièce déposée »,
-- même lorsque le document est une attestation d'assurance. La validation
-- déjà autorisée pour ce document ferme aussi cette alerte.
do $migration$
declare
  avant constant text := $ancien$    and type = 'attestation_a_verifier'
    and details->>'document_id' = p_document::text;$ancien$;
  apres constant text := $nouveau$    and type in ('attestation_a_verifier', 'piece_deposee')
    and details->>'document_id' = p_document::text;$nouveau$;
  definition text := pg_get_functiondef('public.valider_attestation(uuid, uuid)'::regprocedure);
begin
  if strpos(definition, apres) = 0 then
    if length(definition) - length(replace(definition, avant, '')) <> length(avant) then
      raise exception 'La définition de la validation des attestations a changé : vérifiez la migration avant de poursuivre.';
    end if;
    execute replace(definition, avant, apres);
  end if;

  -- Réparer les alertes laissées ouvertes par une validation passée. La preuve
  -- de vérification reste sur la pièce ; la fermeture relève de la migration.
  update public.alerts a
     set statut = 'fermee',
         closed_at = now(),
         closed_by = null,
         closed_action = 'Attestation déjà vérifiée'
    from public.documents d
   where a.statut = 'ouverte'
     and a.type = 'piece_deposee'
     and d.organization_id = a.organization_id
     and d.id::text = a.details->>'document_id'
     and d.type = 'attestation_assurance'
     and d.verifie_le is not null;
end
$migration$;
