-- Arrêter 08 avant le retour, sans supprimer une facture ni une décision.
do $$
begin
  if to_regclass('socle.factures_missions') is not null then
    lock table socle.factures_missions in access exclusive mode;
    if exists (select 1 from socle.factures_missions) then
      raise exception 'Retour refusé, des factures existent';
    end if;
    drop table socle.factures_missions;
  end if;
end $$;
