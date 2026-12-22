-- Retour à vide uniquement. Arrêter 08 et 09 avant de l’exécuter.
do $$
begin
  if to_regclass('socle.suivi_missions') is not null then
    lock table socle.suivi_missions in access exclusive mode;
    if exists (select 1 from socle.suivi_missions) then
      raise exception 'Retour refusé, des réponses existent';
    end if;
  end if;
  if to_regclass('socle.dates_missions') is not null then
    lock table socle.dates_missions in access exclusive mode;
    if exists (select 1 from socle.dates_missions) then
      raise exception 'Retour refusé, des créneaux existent';
    end if;
  end if;
  drop table if exists socle.suivi_missions;
  drop table if exists socle.dates_missions;
end $$;
