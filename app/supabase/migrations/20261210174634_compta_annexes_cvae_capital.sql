create table public.compta_annexes_simplifiees (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  exercice_id uuid not null,
  version integer not null check (version > 0),
  donnees jsonb not null,
  cree_par uuid references public.accounts(id) on delete set null,
  cree_le timestamptz not null default now(),
  unique(exercice_id,version),
  foreign key (exercice_id,organization_id) references public.compta_exercices(id,organization_id) on delete cascade,
  check (jsonb_typeof(donnees) = 'object' and octet_length(donnees::text) <= 150000)
);
create index compta_annexes_simplifiees_org_idx on public.compta_annexes_simplifiees(organization_id);
create index compta_annexes_simplifiees_exercice_org_idx on public.compta_annexes_simplifiees(exercice_id,organization_id);
create index compta_annexes_simplifiees_auteur_idx on public.compta_annexes_simplifiees(cree_par);
alter table public.compta_annexes_simplifiees enable row level security;
revoke all on public.compta_annexes_simplifiees from public, anon, authenticated;
grant select on public.compta_annexes_simplifiees to authenticated;
create policy compta_annexes_lecture on public.compta_annexes_simplifiees for select to authenticated using (organization_id in (
  select m.organization_id from public.memberships m where m.account_id = (select auth.uid())
    and m.status = 'active' and m.role in ('proprietaire_direct','admin_agence')
));
create trigger abonnement_compta_annexes before insert on public.compta_annexes_simplifiees
  for each row execute function public.refuser_ecriture_si_fermee();
create trigger traversee_lecture_seule before insert on public.compta_annexes_simplifiees
  for each row execute function support_interne.garder_ecriture_traversee();

create function public.preparer_annexes_simplifiees(p_org uuid,p_exercice uuid,p_version integer,p_donnees jsonb,p_confirme boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  exercice public.compta_exercices;
  precedent public.compta_annexes_simplifiees;
  enregistrement uuid;
begin
  perform support_interne.exiger_responsable_compta(p_org);
  select * into exercice from public.compta_exercices where organization_id = p_org and id = p_exercice for update;
  if not found or exercice.clos_le is null then raise exception 'Clôturez l’exercice avant d’enregistrer ses annexes'; end if;
  if p_confirme is distinct from true or exercice.regime not in ('bic_reel','is') or extract(year from exercice.fin) <> 2025
    or not exists (select 1 from public.compta_dossiers_fiscaux where exercice_id = p_exercice and organization_id = p_org)
  then raise exception 'Confirmez le dossier fiscal simplifié de l’exercice avant ses annexes'; end if;
  if jsonb_typeof(p_donnees) is distinct from 'object' or octet_length(p_donnees::text) > 150000
    or jsonb_typeof(p_donnees->'cvae') is distinct from 'object'
    or jsonb_typeof(p_donnees->'societe') is distinct from 'boolean'
    or jsonb_typeof(p_donnees->'capital') is distinct from 'array'
    or jsonb_typeof(p_donnees->'filiales') is distinct from 'array'
    or coalesce(length(btrim(p_donnees->>'justification')),0) not between 6 and 1200
  then raise exception 'Vérifiez les données des annexes et leurs références'; end if;
  if jsonb_array_length(p_donnees->'capital') > 150 or jsonb_array_length(p_donnees->'filiales') > 150
    or (p_donnees->'societe' = 'true'::jsonb) is distinct from (jsonb_array_length(p_donnees->'capital') > 0)
    or (p_donnees->'societe' = 'false'::jsonb and jsonb_array_length(p_donnees->'filiales') <> 0)
  then raise exception 'Vérifiez le détail du capital et des participations'; end if;
  select * into precedent from public.compta_annexes_simplifiees where exercice_id = p_exercice and organization_id = p_org order by version desc limit 1;
  if precedent.id is not null and precedent.donnees = p_donnees then return precedent.id; end if;
  if p_version is distinct from coalesce(precedent.version,0) then raise exception 'Une autre version a été enregistrée. Rechargez la page'; end if;
  insert into public.compta_annexes_simplifiees(organization_id,exercice_id,version,donnees,cree_par)
    values(p_org,p_exercice,p_version+1,p_donnees,auth.uid()) returning id into enregistrement;
  return enregistrement;
end;
$$;
revoke all on function public.preparer_annexes_simplifiees(uuid,uuid,integer,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.preparer_annexes_simplifiees(uuid,uuid,integer,jsonb,boolean) to authenticated;
