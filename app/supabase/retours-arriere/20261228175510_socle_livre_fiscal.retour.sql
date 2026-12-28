-- Retour à vide uniquement. Arrêter les traitements avant de l'appliquer.
do $$
begin
  if to_regclass('socle.sources_livre') is null then return; end if;
  lock table public.encaissements in share row exclusive mode;
  lock table socle.sources_livre, socle.pieces_livre, public.fiscal_loyers_rapproches in access exclusive mode;
  if exists (select 1 from socle.sources_livre) or exists (select 1 from socle.pieces_livre)
     or exists (select 1 from public.fiscal_loyers_rapproches) then
    raise exception 'Le livre contient des liens. Corriger en avant.';
  end if;
  drop view if exists public.fiscal_controles_livre;
  drop trigger if exists z_source_livre on public.encaissements;
  drop function if exists socle.figer_source_livre();
  drop function if exists socle.rapprocher_recette(uuid,uuid,uuid);
  drop table public.fiscal_loyers_rapproches, socle.pieces_livre, socle.sources_livre;
end $$;
