-- À jouer après le retour du code, seulement avant les premiers contrôles.
do $$
begin
  lock table public.rapprochements_bancaires in access exclusive mode;
  if exists (select 1 from public.rapprochements_bancaires) then
    raise exception 'Des rapprochements existent : conservez les données et revenez au code précédent uniquement';
  end if;
  drop function public.enregistrer_rapprochement_bancaire(uuid,date,integer,bigint,bigint,jsonb,uuid[]);
  drop function public.etats_rapprochements_bancaires(uuid,integer);
  drop function support_interne.empreinte_journal_bancaire(uuid,date);
  drop table public.rapprochements_bancaires;
end;
$$;
