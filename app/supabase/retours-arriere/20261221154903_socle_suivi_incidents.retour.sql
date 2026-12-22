-- Retour à vide uniquement. Arrêter les traitements avant de l’exécuter.
do $$
begin
  if to_regclass('socle.suivi_incidents') is not null then
    lock table socle.suivi_incidents in access exclusive mode;
    if exists (select 1 from socle.suivi_incidents) then
      raise exception 'Retour refusé, des suivis existent';
    end if;
    drop table socle.suivi_incidents;
  end if;
end $$;
