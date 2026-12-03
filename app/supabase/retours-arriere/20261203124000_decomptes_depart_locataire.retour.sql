do $retour$
begin
  drop function if exists public.mes_decomptes_depart_locataire(uuid, uuid[]);
  drop function if exists public.pdf_decomptes_depart_finalises(uuid, uuid[], boolean);
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261203124000';
  end if;
end
$retour$;
