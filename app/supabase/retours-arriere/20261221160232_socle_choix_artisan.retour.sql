-- Aucune consultation, même sans devis, ne peut être perdue.
do $$
begin
  if to_regclass('socle.consultations_artisans') is not null then
    lock table socle.consultations_artisans in access exclusive mode;
    if exists (select 1 from socle.consultations_artisans) then
      raise exception 'Retour refusé, des consultations existent';
    end if;
  end if;
  drop table if exists socle.missions_artisans;
  drop table if exists socle.devis_artisans;
  drop table if exists socle.consultations_artisans;
end $$;
