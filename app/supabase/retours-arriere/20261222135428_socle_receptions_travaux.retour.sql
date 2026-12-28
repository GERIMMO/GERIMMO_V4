-- Arrêter la distribution et les producteurs. Conserver toute réception.
do $$
begin
  if to_regclass('socle.validations_missions') is not null then
    lock table socle.validations_missions in access exclusive mode;
    if exists (select from socle.validations_missions) then
      raise exception 'Retour refusé, des validations existent';
    end if;
    drop table socle.validations_missions;
  end if;
  if to_regclass('socle.receptions_incidents') is not null then
    lock table socle.receptions_incidents in access exclusive mode;
    if exists (select from socle.receptions_incidents) then
      raise exception 'Retour refusé, des réceptions existent';
    end if;
    drop table socle.receptions_incidents;
  end if;
end $$;
