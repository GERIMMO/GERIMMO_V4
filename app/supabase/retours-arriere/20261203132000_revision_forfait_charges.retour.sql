-- Remettre d’abord le code précédent. Si la révision du forfait a servi,
-- conserver la règle de calcul historique, les montants et le courrier.
do $retour$
declare
  declencheur regprocedure := to_regprocedure('public.appliquer_revision_a_l_appel()');
  lecture regprocedure := to_regprocedure('public.revisions_de_mon_loyer_locataire(uuid)');
  definition text;
  colonnes_forfait boolean;
  changements text[][] := array[
    ['rv.ancien_forfait as anciennes_charges, rv.nouveau_forfait as nouvelles_charges', 'null::numeric as anciennes_charges, null::numeric as nouvelles_charges'],
    ['where a.nouvelles_charges is not null order by a.effet desc, a.rang desc, a.ordre desc limit 1),', 'where a.nouvelles_charges is not null order by a.effet desc limit 1),'],
    ['where p.nouvelles_charges is not null order by p.effet, p.rang, p.ordre limit 1)) end', 'where p.nouvelles_charges is not null order by p.effet limit 1)) end']
  ];
  changement text[];
begin
  perform set_config('lock_timeout','10s',true);
  lock table public.revisions_loyer in access exclusive mode;
  select exists (select 1 from information_schema.columns where table_schema='public'
    and table_name='revisions_loyer' and column_name in ('ancien_forfait','nouveau_forfait')) into colonnes_forfait;
  if declencheur is null then
    if colonnes_forfait or to_regprocedure('public.reviser_loyer_et_forfait(uuid,uuid,numeric,text,date,boolean,numeric)') is not null then
      raise exception 'Le déclencheur du forfait est absent alors que la révision du forfait est encore installée.';
    end if;
    return;
  end if;
  definition := pg_get_functiondef(declencheur);
  if colonnes_forfait then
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
  if pg_get_function_result(lecture) = 'TABLE(bail_id uuid, ancien_loyer numeric, nouveau_loyer numeric, premier_terme date, ancien_forfait numeric, nouveau_forfait numeric)' then
    drop function public.revisions_de_mon_loyer_locataire(uuid);
    create function public.revisions_de_mon_loyer_locataire(p_org uuid)
    returns table(bail_id uuid, ancien_loyer numeric, nouveau_loyer numeric, premier_terme date)
    language sql
    stable
    security definer
    set search_path to ''
    as $fonction$
  select rv.bail_id, rv.ancien_loyer, rv.nouveau_loyer, rv.premier_terme
    from public.revisions_loyer rv
   where rv.organization_id = p_org
     and rv.premier_terme is not null
     and rv.bail_id in (select mb.bail_id from public.mon_bail_locataire(p_org) mb)
   order by rv.premier_terme, rv.created_at, rv.date_effet;
$fonction$;
    revoke all on function public.revisions_de_mon_loyer_locataire(uuid) from public, anon;
    grant execute on function public.revisions_de_mon_loyer_locataire(uuid) to authenticated, service_role;
  elsif pg_get_function_result(lecture) is distinct from 'TABLE(bail_id uuid, ancien_loyer numeric, nouveau_loyer numeric, premier_terme date)' then
    raise exception 'Définition inattendue : revisions_de_mon_loyer_locataire.';
  end if;
  drop function if exists public.reviser_loyer_et_forfait(uuid,uuid,numeric,text,date,boolean,numeric);
  alter table public.revisions_loyer drop column if exists ancien_forfait, drop column if exists nouveau_forfait;
  delete from supabase_migrations.schema_migrations where version = '20261203132000';
end;
$retour$;

notify pgrst, 'reload schema';
