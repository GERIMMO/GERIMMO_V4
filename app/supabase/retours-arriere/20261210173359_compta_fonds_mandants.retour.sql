do $$
begin
  lock table public.comptes_fonds_mandants, public.rapprochements_fonds_mandants, public.mouvements_mandants in access exclusive mode;
  if exists (select 1 from public.comptes_fonds_mandants) then
    raise exception 'Des comptes de fonds de mandants existent : conservez les données et revenez au code précédent uniquement';
  end if;
  drop function public.rapprocher_fonds_mandants(uuid,uuid,date,integer,bigint,bigint,jsonb);
  drop function public.pointages_fonds_mandants(uuid,uuid,integer);
  drop function support_interne.empreinte_fonds_mandants(uuid,date);
  drop function public.enregistrer_mouvement_fonds(uuid,uuid,uuid,uuid,date,text,text,bigint,bigint,text,uuid);
  drop function public.ouvrir_compte_fonds_mandants(uuid,text,date);
  drop function support_interne.exiger_admin_fonds(uuid);
  drop trigger abonnement_fonds_mouvement on public.mouvements_mandants;
  drop policy mouvements_fonds_admin_lecture on public.mouvements_mandants;
  alter table public.mouvements_mandants drop column compte_fonds_id, drop column annule_mouvement, drop column saisi_par;
  drop table public.rapprochements_fonds_mandants;
  drop table public.comptes_fonds_mandants;
end;
$$;
