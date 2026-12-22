-- Arrêter 09. Ne jamais effacer les disponibilités ou la trace d'un accord.
do $$
begin
  if to_regclass('socle.disponibilites_planning') is not null then
    lock table socle.disponibilites_planning in access exclusive mode;
    if exists (select 1 from socle.disponibilites_planning) then
      raise exception 'Retour refusé, des disponibilités existent';
    end if;
    drop table socle.disponibilites_planning;
  end if;
end $$;
