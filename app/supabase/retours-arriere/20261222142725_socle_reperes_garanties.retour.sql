-- Préserver les pièces de 07. Ne retirer qu’un suivi jamais utilisé.
do $$
begin
  if to_regclass('socle.reperes_garanties') is not null then
    lock table socle.reperes_garanties in access exclusive mode;
    if exists (select from socle.reperes_garanties) then
      raise exception 'Retour refusé, des repères existent';
    end if;
    drop table socle.reperes_garanties;
  end if;
end $$;
