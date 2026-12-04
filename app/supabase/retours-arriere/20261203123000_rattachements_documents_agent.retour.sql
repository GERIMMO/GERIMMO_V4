-- Remettre le code précédent avant de retirer la fonction. Les liens créés sont conservés.
do $$
begin
  drop function if exists public.rattacher_liens_ged(uuid, uuid, jsonb);
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261203123000';
  end if;
end $$;
