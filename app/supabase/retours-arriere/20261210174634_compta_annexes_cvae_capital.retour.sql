do $$
begin
  lock table public.compta_annexes_simplifiees in access exclusive mode;
  if exists (select 1 from public.compta_annexes_simplifiees) then
    raise exception 'Des annexes fiscales sont enregistrées : conservez les données et revenez au code précédent uniquement';
  end if;
  drop function public.preparer_annexes_simplifiees(uuid,uuid,integer,jsonb,boolean);
  drop table public.compta_annexes_simplifiees;
end;
$$;
