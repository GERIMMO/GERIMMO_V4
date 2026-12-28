-- Retour à vide uniquement. Arrêter les traitements avant de l'exécuter.
do $$
begin
  if to_regclass('socle.restitutions_depot') is not null then
    lock table socle.restitutions_depot in access exclusive mode;
    if exists (select 1 from socle.restitutions_depot) then
      raise exception 'Retour refusé, des dossiers de restitution existent';
    end if;
  end if;
  drop table if exists socle.reglements_depot;
  drop table if exists socle.restitutions_depot;
end $$;
