-- Suspendre le service avant le retour. Conserver les versions déjà confiées.
do $$
begin
  if to_regclass('socle.versions_bail') is not null then
    lock table socle.versions_bail in access exclusive mode;
    if exists (select 1 from socle.versions_bail) then
      raise exception 'Retour refusé, des versions ou preuves de signature existent';
    end if;
    drop table if exists socle.preuves_bail;
    drop table if exists socle.invitations_bail;
    drop table socle.versions_bail;
  end if;
end $$;
