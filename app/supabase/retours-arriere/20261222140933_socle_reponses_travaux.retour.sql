-- Après arrêt de l’horloge du banc et avant le retour des réceptions.
do $$
begin
  if to_regclass('socle.reponses_travaux') is not null then
    lock table socle.reponses_travaux in access exclusive mode;
    if exists (select from socle.reponses_travaux) then
      raise exception 'Retour refusé, des invitations existent';
    end if;
    drop table socle.reponses_travaux;
  end if;
end $$;
