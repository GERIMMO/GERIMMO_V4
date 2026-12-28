-- Suspendre le service avant le retour, sans perdre une décision ou une preuve.
do $$
begin
  if to_regclass('socle.decisions_irl') is not null then
    lock table socle.decisions_irl in access exclusive mode;
    if exists (select 1 from socle.decisions_irl) then
      raise exception 'Retour refusé, des décisions IRL existent';
    end if;
    drop table socle.decisions_irl;
  end if;
end $$;
