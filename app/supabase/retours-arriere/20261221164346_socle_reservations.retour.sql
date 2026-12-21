-- Arrêter les traitements de 09. L’extension partagée reste disponible aux autres tables.
do $$
begin
  if to_regclass('socle.dossiers_planning') is not null then
    lock table socle.dossiers_planning in access exclusive mode;
    if exists (select 1 from socle.dossiers_planning) then
      raise exception 'Retour refusé, des dossiers de planning existent';
    end if;
    drop table if exists socle.creneaux_planning;
    drop table if exists socle.missions_planning;
    drop table socle.dossiers_planning;
  end if;
end $$;
