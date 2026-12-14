do $$
begin
  lock table public.compta_sorties_immobilisations in access exclusive mode;
  if exists (select 1 from public.compta_sorties_immobilisations) then
    raise exception 'Des sorties comptables existent : conservez les données et revenez au code précédent uniquement';
  end if;
  drop function public.comptabiliser_sortie_immobilisation(uuid,uuid,uuid,date,date,text,uuid,text,text,text,text,text,text,bigint,bigint,bigint,bigint,bigint,boolean);
  drop table public.compta_sorties_immobilisations;
end;
$$;
