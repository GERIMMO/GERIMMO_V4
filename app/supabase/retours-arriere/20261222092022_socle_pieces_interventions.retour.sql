-- Retirer les écrans avant de retirer le coffre. Ne perdre aucune pièce.
do $$
begin
  if to_regclass('socle.pieces_interventions') is not null then
    lock table socle.pieces_interventions in access exclusive mode;
    if exists (select 1 from socle.pieces_interventions) then
      raise exception 'Retour refusé, des pièces existent';
    end if;
    drop table socle.pieces_interventions;
  end if;
end $$;
