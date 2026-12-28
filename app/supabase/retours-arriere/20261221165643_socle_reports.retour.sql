-- Arrêter les reports et annulations avant le retour.
do $$
begin
  if to_regclass('socle.liberations_planning') is not null then
    lock table socle.liberations_planning in access exclusive mode;
    if exists (select 1 from socle.liberations_planning) then
      raise exception 'Retour refusé, des libérations existent';
    end if;
    drop table socle.liberations_planning;
  end if;
  if to_regclass('socle.reports_planning') is not null then
    lock table socle.reports_planning in access exclusive mode;
    if exists (select 1 from socle.reports_planning) then
      raise exception 'Retour refusé, des reports existent';
    end if;
    drop table socle.reports_planning;
  end if;
end $$;
