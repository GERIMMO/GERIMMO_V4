-- Arrêter la livraison. Aucun retrait d'une référence déjà établie.
do $$
begin
  if to_regclass('public.sci_references') is null then return; end if;
  lock table socle.journal, socle.archives_bail in share row exclusive mode;
  lock table public.sci_references in access exclusive mode;
  if exists (select 1 from public.sci_references) then
    raise exception 'Des références SCI existent. Corriger en avant.';
  end if;
  drop trigger if exists livraison_sci on socle.journal;
  drop trigger if exists signature_sci on socle.archives_bail;
  drop function if exists socle.transmettre_sci();
  drop function if exists socle.livrer_sci(uuid,uuid);
  drop table public.sci_references;
end $$;
