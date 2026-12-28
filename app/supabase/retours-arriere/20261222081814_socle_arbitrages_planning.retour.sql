-- Arrêter 09. Les alertes et arbitrages forment l’historique de la décision.
do $$
begin
  if to_regclass('socle.arbitrages_planning') is not null then
    lock table socle.arbitrages_planning in access exclusive mode;
    if exists (select 1 from socle.arbitrages_planning) then
      raise exception 'Retour refusé, des arbitrages existent';
    end if;
    drop table socle.arbitrages_planning;
  end if;
end $$;
