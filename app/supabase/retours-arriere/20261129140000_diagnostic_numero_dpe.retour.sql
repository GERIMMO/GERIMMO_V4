-- RETOUR ARRIÈRE de 20261129140000_diagnostic_numero_dpe.sql (numéro du DPE enregistré avec le diagnostic, 29/11/2026).
--
-- REVENIR D'ABORD AU CODE PRÉCÉDENT : l'écran « Rénovation et aides » de ce lot lit la colonne.
--  · Si un diagnostic porte un numéro, le retour REFUSE sans rien modifier : effacer une saisie du propriétaire est une
--    décision du dirigeant, pas celle d'un script (même règle que le retour de 20261129130000). Le code précédent
--    fonctionne avec la colonne en place : rien n'oblige à la retirer.
--  · Sinon il retire la contrainte et la colonne.
-- Rejouable.
do $retour$
declare
  n bigint;
begin
  perform set_config('lock_timeout','10s',true);
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'diagnostics' and column_name = 'numero_dpe') then
    execute 'select count(*) from public.diagnostics where numero_dpe is not null' into n;
    if n > 0 then
      raise exception 'Retour refusé : % diagnostic(s) portent un numéro de DPE ; décision du dirigeant requise avant de les effacer', n;
    end if;
    alter table public.diagnostics drop constraint if exists diagnostics_numero_dpe_check;
    alter table public.diagnostics drop column numero_dpe;
  end if;
end $retour$;

select public.fermer_fonctions_a_anon();

-- Registre des migrations : la version est retirée en DERNIER, une fois tout le reste joué (constat RET-01 du 25/11).
do $registre$
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261129140000';
  end if;
end $registre$;
