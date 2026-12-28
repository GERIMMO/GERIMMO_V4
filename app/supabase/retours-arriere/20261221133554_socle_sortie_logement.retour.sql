-- Retour à vide uniquement. Arrêter les traitements avant de l'exécuter.
do $$
begin
  if to_regclass('socle.constats_sortie') is not null then
    lock table socle.constats_sortie in access exclusive mode;
    if exists (select 1 from socle.constats_sortie) then
      raise exception 'Retour refusé, des constats existent';
    end if;
  end if;
  drop table if exists socle.signatures_sortie;
  drop table if exists socle.constats_sortie;
end $$;
