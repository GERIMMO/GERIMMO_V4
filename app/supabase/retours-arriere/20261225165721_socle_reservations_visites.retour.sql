-- Couper les demandes, réservations et annulations avant le retour.
-- Les événements et leur journal restent présents. Ne perdre aucune visite.
do $$
begin
  if to_regclass('socle.demandes_visites') is not null then
    if exists (select 1 from socle.demandes_visites) then
      raise exception 'Des demandes de visite existent. Corriger en avant.';
    end if;
  end if;
  if to_regclass('socle.plages_visites') is not null then
    if exists (select 1 from socle.plages_visites) then
      raise exception 'Des plages de visite existent. Corriger en avant.';
    end if;
  end if;
  drop table if exists socle.demandes_visites;
  drop table if exists socle.plages_visites;
end;
$$;
