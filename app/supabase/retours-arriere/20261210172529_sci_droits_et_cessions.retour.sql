do $$
begin
  lock table public.sci_droits_exercices in access exclusive mode;
  if exists (select 1 from public.sci_droits_exercices) then
    raise exception 'Des droits de SCI existent : conservez les données et revenez au code précédent uniquement';
  end if;
  drop function public.enregistrer_droits_sci(uuid,uuid,integer,integer,bigint,text,jsonb,jsonb,jsonb,boolean);
  drop table public.sci_droits_exercices;
end;
$$;
