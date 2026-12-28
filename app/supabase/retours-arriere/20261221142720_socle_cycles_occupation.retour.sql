-- Retour à vide uniquement. Arrêter les traitements avant de l'exécuter.
do $$
begin
  if to_regclass('socle.cycles_occupation') is not null then
    lock table socle.cycles_occupation in access exclusive mode;
    if exists (select 1 from socle.cycles_occupation) then
      raise exception 'Retour refusé, des cycles existent';
    end if;
  end if;
  drop table if exists socle.preuves_occupation;
  drop table if exists socle.baux_occupation;
  drop table if exists socle.cycles_occupation;
end $$;
