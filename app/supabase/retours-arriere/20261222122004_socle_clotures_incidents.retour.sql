-- Retirer uniquement les index et la table à vide. Les pièces et les
-- localisations déjà déclarées dans les dossiers restent intactes.
do $$
begin
  if to_regclass('socle.clotures_incidents') is not null then
    lock table socle.clotures_incidents in access exclusive mode;
    if exists (select from socle.clotures_incidents) then
      raise exception 'Retour refusé, des clôtures existent';
    end if;
    drop table socle.clotures_incidents;
  end if;
  drop index if exists socle.signalements_par_element;
end $$;
