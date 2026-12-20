-- Un retour applicatif conserve toujours les répartitions déjà enregistrées.
-- Sur un banc vierge seulement, après arrêt du producteur et du consommateur.
do $$
begin
  if to_regclass('socle.imputations_loyer') is not null then
    lock table socle.imputations_loyer in access exclusive mode;
    if exists (select 1 from socle.imputations_loyer) then
      raise exception 'Retour refusé, des imputations de loyer existent';
    end if;
    drop table socle.imputations_loyer;
  end if;
end $$;
