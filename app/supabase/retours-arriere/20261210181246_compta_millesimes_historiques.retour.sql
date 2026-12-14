do $$
declare code regprocedure; definition text;
  ancienne text := 'extract(year from exercice.fin) <> 2025';
  nouvelle text := 'extract(year from exercice.fin) not between 2023 and 2025';
begin
  lock table public.compta_exercices in share row exclusive mode;
  if exists (
    select 1 from public.compta_dossiers_fiscaux d join public.compta_exercices e on e.id = d.exercice_id
    where extract(year from e.fin) in (2023, 2024)
  ) then raise exception 'Conservez les dossiers historiques et revenez au code précédent uniquement'; end if;
  foreach code in array array[
    'public.preparer_resultat_fiscal_comptable(uuid,uuid,integer,bigint,bigint,bigint,text,boolean)'::regprocedure,
    'public.preparer_annexes_simplifiees(uuid,uuid,integer,jsonb,boolean)'::regprocedure
  ] loop
    definition := pg_get_functiondef(code);
    if strpos(definition, ancienne) > 0 then continue; end if;
    if strpos(definition, nouvelle) = 0 then raise exception 'Définition inattendue de %', code; end if;
    execute replace(definition, nouvelle, ancienne);
  end loop;
end;
$$;
