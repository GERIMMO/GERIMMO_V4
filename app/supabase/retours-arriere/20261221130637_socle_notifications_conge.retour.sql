-- Retour à vide uniquement. Conserver même les présentations en attente.
do $$
begin
  if to_regclass('socle.notifications_conge') is not null then
    lock table socle.notifications_conge in access exclusive mode;
    if exists (select 1 from socle.notifications_conge) then
      raise exception 'Retour refusé, des notifications existent';
    end if;
    drop table socle.notifications_conge;
  end if;
end $$;
