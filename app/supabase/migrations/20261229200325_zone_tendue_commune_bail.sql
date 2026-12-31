-- Lot 3 de l’audit du 29/12 : le zonage locatif connu de la commune
-- prévaut pour un bail en préparation. Le zonage des honoraires reste disponible
-- si le bien n’est pas qualifié. La protection des contrats engagés est inchangée.
do $$
declare
  v_avant constant text := $ancien$  new.zone_tendue := case
    when new.zone_honoraires$ancien$;
  v_apres constant text := $nouveau$  new.zone_tendue := case
    when v_bien is not null then v_bien
    when new.zone_honoraires$nouveau$;
  v_definition text := pg_get_functiondef('public.figer_zone_tendue_bail()'::regprocedure);
begin
  if strpos(v_definition, v_apres) = 0 then
    if length(v_definition) - length(replace(v_definition, v_avant, '')) <> length(v_avant) then
      raise exception 'La définition du zonage du bail a changé : vérifiez la migration avant de poursuivre.';
    end if;
    execute replace(v_definition, v_avant, v_apres);
  end if;
  comment on column public.baux.zone_tendue is
    'Zone tendue du bail (RM-1.1.7, RM-1.10.7). En brouillon, priorité au zonage du bien quand il est connu, puis au zonage des honoraires. Figée à la signature.';
end $$;
