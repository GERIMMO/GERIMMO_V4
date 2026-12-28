-- Aucun dossier ou rattachement à une photo ne doit disparaître.
do $$
begin
  if to_regclass('socle.signalements') is not null then
    lock table socle.signalements in access exclusive mode;
    if exists (select 1 from socle.signalements) then
      raise exception 'Retour refusé, des signalements existent';
    end if;
    drop table socle.signalements;
  end if;
end $$;
