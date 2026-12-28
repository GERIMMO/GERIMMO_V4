-- Retour à vide uniquement. Arrêter les traitements avant de l'exécuter.
do $$
begin
  if to_regclass('socle.references_facture') is not null then
    lock table socle.references_facture in access exclusive mode;
    if exists (select 1 from socle.references_facture) then
      raise exception 'Retour refusé, des références de facture existent';
    end if;
  end if;
  if to_regclass('socle.decomptes_charges') is not null then
    lock table socle.decomptes_charges in access exclusive mode;
    if exists (select 1 from socle.decomptes_charges) then
      raise exception 'Retour refusé, des décomptes existent';
    end if;
    drop table socle.decomptes_charges;
  end if;
  drop table if exists socle.references_facture;
end $$;
