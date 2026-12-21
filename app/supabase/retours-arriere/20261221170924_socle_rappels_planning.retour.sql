-- Arrêter la simulation et les livraisons à 09 avant le retour.
do $$
begin
  if to_regclass('socle.conges_planning') is not null then
    lock table socle.conges_planning,socle.rappels_planning,socle.traces_rappels in access exclusive mode;
    if exists (select 1 from socle.conges_planning) or exists (select 1 from socle.rappels_planning) then
      raise exception 'Retour refusé, des congés ou rappels existent';
    end if;
    drop table socle.traces_rappels;
    drop table socle.rappels_planning;
    drop table socle.conges_planning;
  end if;
end $$;
