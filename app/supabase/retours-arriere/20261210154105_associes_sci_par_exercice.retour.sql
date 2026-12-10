-- Après le retour du code, seulement avant les premières répartitions enregistrées.
do $$
begin
  lock table public.sci_associes_exercices in access exclusive mode;
  if exists (select 1 from public.sci_associes_exercices) then
    raise exception 'Des répartitions existent : conservez les données et revenez au code précédent uniquement';
  end if;
  drop function public.enregistrer_associes_sci(uuid,uuid,integer,integer,bigint,jsonb,boolean,boolean);
  drop table public.sci_associes_exercices;
end;
$$;
