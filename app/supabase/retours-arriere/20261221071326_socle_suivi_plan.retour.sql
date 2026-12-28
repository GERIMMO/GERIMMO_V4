-- Suspendre le suivi avant le retour. Les plans publics ne sont pas modifiés.
do $$
begin
  if to_regclass('socle.suivis_plan') is not null then
    lock table socle.suivis_plan in access exclusive mode;
    if exists (select 1 from socle.suivis_plan) then
      raise exception 'Retour refusé, des plans ou relances sont suivis';
    end if;
    drop table if exists socle.relances_plan;
    drop table socle.suivis_plan;
  end if;
end $$;
