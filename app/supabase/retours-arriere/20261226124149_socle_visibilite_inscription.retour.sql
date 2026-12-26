-- Revenir d'abord à l'écran historique. Préserver toute décision enregistrée.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema='public'
             and table_name='artisans' and column_name='publication_demandee_le') then
    if exists (select 1 from public.artisans where publication_demandee_le is not null) then
      raise exception 'Un accord est conservé. Corriger en avant.';
    end if;
  end if;
  drop trigger if exists appliquer_accord_publication on public.artisans;
  drop trigger if exists retirer_accord_publication on public.artisans;
  drop function if exists socle.appliquer_accord_publication();
  drop function if exists socle.retirer_accord_publication();
  drop function if exists public.ma_publication_en_attente();
  drop function if exists public.inscrire_entreprise_reseau_essai(text,text,text,text,public.artisan_metier[],text[],text,boolean);
  alter table public.artisans drop column if exists publication_demandee_le;
end;
$$;
