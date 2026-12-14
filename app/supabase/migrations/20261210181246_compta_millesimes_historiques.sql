-- Les tableaux millésimés 2024, 2025 et 2026 couvrent les clôtures 2023 à 2025.
-- Les protections et contrôles métier des deux procédures existantes restent en place.
do $$
declare code regprocedure; definition text;
  ancienne text := 'extract(year from exercice.fin) <> 2025';
  nouvelle text := 'extract(year from exercice.fin) not between 2023 and 2025';
begin
  foreach code in array array[
    'public.preparer_resultat_fiscal_comptable(uuid,uuid,integer,bigint,bigint,bigint,text,boolean)'::regprocedure,
    'public.preparer_annexes_simplifiees(uuid,uuid,integer,jsonb,boolean)'::regprocedure
  ] loop
    definition := pg_get_functiondef(code);
    if strpos(definition, nouvelle) > 0 then continue; end if;
    if strpos(definition, ancienne) = 0 then raise exception 'Définition inattendue de %', code; end if;
    execute replace(definition, ancienne, nouvelle);
  end loop;
end;
$$;
