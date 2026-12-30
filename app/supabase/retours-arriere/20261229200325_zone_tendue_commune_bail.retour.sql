-- Rétablit la priorité historique pour les futurs calculs du déclencheur.
-- Aucun bail, y compris les contrats signés, n’est écrit par ce retour.
do $$
declare
  v_avant constant text := $ancien$  new.zone_tendue := case
    when new.zone_honoraires$ancien$;
  v_apres constant text := $nouveau$  new.zone_tendue := case
    when v_bien is not null then v_bien
    when new.zone_honoraires$nouveau$;
  v_definition text := pg_get_functiondef('public.figer_zone_tendue_bail()'::regprocedure);
begin
  perform set_config('lock_timeout', '10s', true);
  if length(v_definition) - length(replace(v_definition, v_apres, '')) = length(v_apres) then
    execute replace(v_definition, v_apres, v_avant);
  elsif length(v_definition) - length(replace(v_definition, v_avant, '')) <> length(v_avant) then
    raise exception 'La définition du zonage du bail a changé : vérifiez le retour avant de poursuivre.';
  end if;
  comment on column public.baux.zone_tendue is
    'Zone tendue figée au bail à sa signature (RM-1.1.7, RM-1.10.7). Déduite en brouillon de zone_honoraires, sinon du bien ; figée ensuite.';
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261229200325';
  end if;
end $$;
