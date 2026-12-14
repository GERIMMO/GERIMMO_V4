create table public.compta_dossiers_fiscaux (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  exercice_id uuid not null,
  version integer not null check (version > 0),
  reintegrations bigint not null check (reintegrations >= 0),
  deductions bigint not null check (deductions >= 0),
  deficits_imputes bigint not null check (deficits_imputes >= 0),
  justification text not null,
  cree_par uuid references public.accounts(id) on delete set null,
  cree_le timestamptz not null default now(),
  unique(exercice_id,version),
  foreign key (exercice_id,organization_id) references public.compta_exercices(id,organization_id) on delete cascade
);
create index compta_dossiers_org_idx on public.compta_dossiers_fiscaux(organization_id);
create index compta_dossiers_exercice_org_idx on public.compta_dossiers_fiscaux(exercice_id,organization_id);
create index compta_dossiers_auteur_idx on public.compta_dossiers_fiscaux(cree_par);
alter table public.compta_dossiers_fiscaux enable row level security;
revoke all on public.compta_dossiers_fiscaux from public, anon, authenticated;
grant select on public.compta_dossiers_fiscaux to authenticated;
create policy compta_dossiers_lecture on public.compta_dossiers_fiscaux for select to authenticated using (organization_id in (
  select m.organization_id from public.memberships m where m.account_id = (select auth.uid())
    and m.status = 'active' and m.role in ('proprietaire_direct','admin_agence')
));
create trigger abonnement_compta_dossiers before insert on public.compta_dossiers_fiscaux
  for each row execute function public.refuser_ecriture_si_fermee();
create trigger traversee_lecture_seule before insert on public.compta_dossiers_fiscaux
  for each row execute function support_interne.garder_ecriture_traversee();

create function public.preparer_resultat_fiscal_comptable(
  p_org uuid, p_exercice uuid, p_version integer, p_reintegrations bigint, p_deductions bigint, p_deficits bigint,
  p_justification text, p_confirme boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  exercice public.compta_exercices;
  precedent public.compta_dossiers_fiscaux;
  comptable numeric;
  avant_deficits numeric;
  id_dossier uuid;
begin
  perform support_interne.exiger_responsable_compta(p_org);
  select * into exercice from public.compta_exercices where organization_id = p_org and id = p_exercice for update;
  if not found or exercice.clos_le is null then raise exception 'Clôturez l’exercice avant de figer ses retraitements'; end if;
  -- Les cases du dossier sont celles du millésime DGFiP 2026, exercice clos en 2025.
  if exercice.regime not in ('bic_reel','is') or extract(year from exercice.fin) <> 2025
    or p_confirme is distinct from true then raise exception 'Confirmez le régime simplifié et le millésime de cet exercice'; end if;
  if p_reintegrations is null or p_reintegrations not between 0 and 999999999999
    or p_deductions is null or p_deductions not between 0 and 999999999999
    or p_deficits is null or p_deficits not between 0 and 999999999999
    or length(btrim(coalesce(p_justification,''))) not between 6 and 2000 then
    raise exception 'Indiquez les montants vérifiés et les références du dossier';
  end if;
  if exercice.regime = 'bic_reel' and p_deficits <> 0 then
    raise exception 'À l’impôt sur le revenu, reportez les déficits antérieurs dans la déclaration personnelle';
  end if;
  select coalesce(sum(l.credit - l.debit),0) into comptable
    from public.compta_ecritures_validees v, jsonb_to_recordset(v.lignes) l(compte text,debit bigint,credit bigint)
    where v.exercice_id = p_exercice and l.compte ~ '^[67]';
  avant_deficits := comptable + p_reintegrations - p_deductions;
  if p_deficits > greatest(0, avant_deficits) then
    raise exception 'Les déficits imputés dépassent le bénéfice disponible';
  end if;
  -- Millésime DGFiP 2026, notice 2033-B ligne 360. Montants exprimés en centimes.
  if exercice.regime = 'is' and p_deficits > 100000000 + floor(greatest(0, avant_deficits - 100000000) / 2) then
    raise exception 'Les déficits imputés dépassent le plafond de la ligne 360';
  end if;
  select * into precedent from public.compta_dossiers_fiscaux where exercice_id = p_exercice order by version desc limit 1;
  if precedent.id is not null and (precedent.reintegrations,precedent.deductions,precedent.deficits_imputes,precedent.justification)
    = (p_reintegrations,p_deductions,p_deficits,btrim(p_justification)) then return precedent.id; end if;
  if p_version is distinct from coalesce(precedent.version,0) then raise exception 'Un autre dossier a été enregistré. Rechargez la page'; end if;
  insert into public.compta_dossiers_fiscaux(organization_id,exercice_id,version,reintegrations,deductions,deficits_imputes,justification,cree_par)
    values(p_org,p_exercice,p_version+1,p_reintegrations,p_deductions,p_deficits,btrim(p_justification),auth.uid()) returning id into id_dossier;
  return id_dossier;
end;
$$;
revoke all on function public.preparer_resultat_fiscal_comptable(uuid,uuid,integer,bigint,bigint,bigint,text,boolean)
  from public, anon, authenticated;
grant execute on function public.preparer_resultat_fiscal_comptable(uuid,uuid,integer,bigint,bigint,bigint,text,boolean) to authenticated;
