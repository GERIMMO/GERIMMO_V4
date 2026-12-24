-- Arrêter le service puis exécuter dans une transaction. Ne jamais perdre
-- la copie d’un devis signé ni une confirmation de l’artisan.
do $$
begin
  if to_regclass('socle.brouillons_factures') is not null then
    lock table socle.brouillons_factures in access exclusive mode;
    if exists (select 1 from socle.brouillons_factures) then
      raise exception 'Retour refusé : des brouillons de facture existent';
    end if;
    drop table socle.brouillons_factures;
  end if;
  drop index if exists socle.missions_devis_brouillon;
end $$;
