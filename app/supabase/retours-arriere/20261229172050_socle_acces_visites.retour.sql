-- Arrêter les traitements. Ne jamais effacer d'accès ni de demande.
-- Revenir avant les offres et les réservations. Les faits restent intacts.
do $$
begin
  if to_regclass('socle.intentions_visite') is not null then
    lock table socle.intentions_visite in access exclusive mode;
    if exists (select from socle.intentions_visite) then
      raise exception 'Des demandes de visite existent. Corriger en avant.';
    end if;
  end if;
  if to_regclass('socle.acces_visites') is not null then
    lock table socle.acces_visites in access exclusive mode;
    if exists (select from socle.acces_visites) then
      raise exception 'Des accès de visite existent. Corriger en avant.';
    end if;
  end if;
  drop table if exists socle.intentions_visite;
  drop table if exists socle.acces_visites;
end $$;
