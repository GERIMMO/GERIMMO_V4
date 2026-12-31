-- Rétablit le contrôle en base retiré pour la transition. Seulement si la version en ligne consigne le registre.
do $$
begin
  if to_regprocedure('socle.controler_validation_inscription_artisan()') is not null then
    create or replace trigger controler_validation_inscription_artisan
      before insert on public.artisan_validations
      for each row when (new.decision = 'validation')
      execute function socle.controler_validation_inscription_artisan();
  end if;
end;
$$;
