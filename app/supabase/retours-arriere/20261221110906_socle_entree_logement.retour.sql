-- Retour à vide uniquement. Arrêter les traitements avant de l'exécuter.
do $$
begin
  if to_regclass('socle.constats_entree') is not null then
    lock table socle.constats_entree in access exclusive mode;
    if exists (select 1 from socle.constats_entree) then
      raise exception 'Retour refusé, des constats existent';
    end if;
  end if;
  drop table if exists socle.complements_entree;
  drop table if exists socle.signatures_entree;
  drop table if exists socle.constats_entree;
end $$;
