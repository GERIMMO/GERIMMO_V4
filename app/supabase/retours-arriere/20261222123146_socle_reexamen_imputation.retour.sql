-- Après arrêt de 07. Garder les décisions, y compris les contestations.
do $$
begin
  if to_regclass('socle.reexamens_imputation') is not null then
    lock table socle.reexamens_imputation in access exclusive mode;
    if exists (select from socle.reexamens_imputation) then
      raise exception 'Retour refusé, des réexamens existent';
    end if;
    drop table socle.reexamens_imputation;
  end if;
end $$;
