-- Suspendre l'activation avant le retour, sans supprimer une copie remise.
do $$
begin
  if to_regclass('socle.archives_bail') is not null then
    lock table socle.archives_bail in access exclusive mode;
    if exists (select 1 from socle.archives_bail) then
      raise exception 'Retour refusé, des exemplaires signés existent';
    end if;
    drop table socle.archives_bail;
  end if;
end $$;
