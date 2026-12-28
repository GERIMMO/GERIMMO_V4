-- Arrêter la préparation et la remise. Ne perdre aucune pièce ni sa trace.
do $$
begin
  if to_regclass('socle.archives_loyer') is not null then
    lock table socle.archives_loyer in access exclusive mode;
    if exists (select 1 from socle.archives_loyer) then
      raise exception 'Retour refusé, des pièces de loyer existent';
    end if;
    drop table if exists socle.journal_archives_loyer;
    drop table socle.archives_loyer;
  end if;
end $$;
