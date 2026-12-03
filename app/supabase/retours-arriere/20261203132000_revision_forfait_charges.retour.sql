-- Remettre d’abord le code précédent. Si la révision du forfait a servi,
-- conserver la règle de calcul historique, les montants et le courrier.
do $retour$
declare
  definition text := pg_get_functiondef('public.appliquer_revision_a_l_appel()'::regprocedure);
  changements text[][] := array[
    ['rv.ancien_forfait as anciennes_charges, rv.nouveau_forfait as nouvelles_charges', 'null::numeric as anciennes_charges, null::numeric as nouvelles_charges'],
    ['where a.nouvelles_charges is not null order by a.effet desc, a.rang desc, a.ordre desc limit 1),', 'where a.nouvelles_charges is not null order by a.effet desc limit 1),'],
    ['order by p.effet, p.rang, p.ordre limit 1)) end', 'order by p.effet limit 1)) end']
  ];
  changement text[];
begin
  perform set_config('lock_timeout','10s',true);
  lock table public.revisions_loyer in access exclusive mode;
  if exists (select 1 from information_schema.columns where table_schema='public'
    and table_name='revisions_loyer' and column_name='ancien_forfait') then
    if exists (select 1 from public.revisions_loyer where ancien_forfait is not null or nouveau_forfait is not null) then
      raise exception 'Des forfaits révisés sont déjà enregistrés. Conservez la migration et l’historique ; préparez un correctif en avant.';
    end if;
  end if;
  foreach changement slice 1 in array changements loop
    if (length(definition)-length(replace(definition,changement[2],'')))/length(changement[2]) = 1 then continue; end if;
    if (length(definition)-length(replace(definition,changement[1],'')))/length(changement[1]) <> 1 then
      raise exception 'Définition inattendue : appliquer_revision_a_l_appel.';
    end if;
    definition := replace(definition,changement[1],changement[2]);
  end loop;
  execute definition;
  drop function if exists public.reviser_loyer_et_forfait(uuid,uuid,numeric,text,date,boolean,numeric);
  alter table public.revisions_loyer drop column if exists ancien_forfait, drop column if exists nouveau_forfait;
  delete from supabase_migrations.schema_migrations where version = '20261203132000';
end;
$retour$;

notify pgrst, 'reload schema';
