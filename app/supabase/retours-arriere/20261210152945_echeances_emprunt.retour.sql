-- À jouer après le retour du code, seulement avant les premières échéances.
do $$
begin
  lock table public.echeances_emprunt in access exclusive mode;
  if exists (select 1 from public.echeances_emprunt) then
    raise exception 'Des échéances d’emprunt existent : conservez les données et revenez au code précédent uniquement';
  end if;
  drop function public.enregistrer_echeance_emprunt(uuid,uuid,uuid,uuid,date,bigint,bigint,bigint,bigint,boolean,text);
  alter table public.ecritures drop column echeance_emprunt_id;
  drop table public.echeances_emprunt;
end;
$$;
