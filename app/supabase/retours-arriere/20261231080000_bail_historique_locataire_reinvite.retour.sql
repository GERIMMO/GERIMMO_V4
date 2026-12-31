-- Remettre d’abord la version précédente du portail.
do $retour$
begin
  drop function if exists public.mon_bail_historique_consultable(uuid);
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261231080000';
  end if;
  perform pg_notify('pgrst', 'reload schema');
end
$retour$;
