-- Préserver toute preuve du registre déjà enregistrée. Après usage, corriger en avant.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'artisans' and column_name = 'siret_registre_verifie_le') then
    if exists (select 1 from public.artisans where siret_registre_verifie_le is not null) then
      raise exception 'Des contrôles de SIRET sont conservés. Corriger en avant.';
    end if;
  end if;
  drop trigger if exists controler_validation_inscription_artisan on public.artisan_validations;
  drop trigger if exists invalider_constat_siret_artisan on public.artisans;
  drop function if exists socle.controler_validation_inscription_artisan();
  drop function if exists socle.invalider_constat_siret_artisan();
  drop function if exists public.consigner_siret_registre_artisan(uuid, text, public.artisan_statut_plateforme);
  alter table public.artisans drop column if exists siret_registre_verifie_le;
end;
$$;
notify pgrst, 'reload schema';
