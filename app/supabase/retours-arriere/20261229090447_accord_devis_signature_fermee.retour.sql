set local lock_timeout = '10s';

-- Rétablir la règle précédente sans réécrire les accords, missions ou preuves.
do $retour$
declare
  definition text := pg_get_functiondef('public.retenir_devis(uuid,uuid)'::regprocedure);
  ancien constant text := '(select devis_actif from public.signature_budget where singleton)';
  nouveau constant text := 'public.signature_devis_ouverte()';
begin
  if to_regprocedure('gerimmo_session_interne.retenir_devis(uuid,uuid,boolean)') is not null then
    raise exception 'Jouez d''abord le retour 20261229091955 qui rétablit la transaction publique de sélection.';
  end if;
  if to_regprocedure('public.signature_devis_ouverte()') is null and strpos(definition, nouveau) = 0 then return; end if;
  if strpos(definition, ancien) > 0 and strpos(definition, nouveau) = 0 then return; end if;
  if strpos(definition, ancien) > 0
    or (length(definition) - length(replace(definition, nouveau, ''))) / length(nouveau) <> 1 then
    raise exception 'La définition de retenir_devis ne correspond pas au retour attendu.';
  end if;
  execute replace(definition, nouveau, ancien);
end $retour$;

drop function if exists public.signature_devis_ouverte();
