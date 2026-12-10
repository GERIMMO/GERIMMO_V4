-- À jouer après le retour du code, seulement avant les premiers dossiers.
do $$
begin
  lock table public.compta_dossiers_fiscaux in access exclusive mode;
  if exists (select 1 from public.compta_dossiers_fiscaux) then
    raise exception 'Un dossier fiscal existe : conservez les données et revenez au code précédent uniquement';
  end if;
  drop function public.preparer_resultat_fiscal_comptable(uuid,uuid,integer,bigint,bigint,bigint,text,boolean);
  drop table public.compta_dossiers_fiscaux;
end;
$$;
