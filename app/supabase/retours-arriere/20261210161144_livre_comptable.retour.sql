-- À jouer après le retour du code et du dossier fiscal, tant que les tables sont vides.
do $$
begin
  lock table public.compta_exercices, public.compta_ecritures_validees in access exclusive mode;
  if exists (select 1 from public.compta_exercices) then
    raise exception 'Un livre comptable existe : conservez les données et revenez au code précédent uniquement';
  end if;
  drop function public.cloturer_exercice_comptable(uuid,uuid,boolean);
  drop function public.extourner_ecriture_comptable(uuid,uuid,uuid,uuid,date,text);
  drop function public.valider_ecriture_comptable(uuid,uuid,uuid,text,date,date,text,uuid,text,jsonb);
  drop function public.ouvrir_exercice_comptable(uuid,uuid,text,text,date,date,boolean);
  drop function support_interne.valider_compta(public.compta_exercices,uuid,text,date,date,text,uuid,text,jsonb,uuid);
  drop function support_interne.exiger_responsable_compta(uuid);
  drop table public.compta_ecritures_validees;
  drop table public.compta_exercices;
end;
$$;
