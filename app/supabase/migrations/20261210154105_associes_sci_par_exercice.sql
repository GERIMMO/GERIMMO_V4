-- Un historique annuel est distinct des détentions immobilières de la SCI.
create table public.sci_associes_exercices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  person_id uuid not null references public.persons(id) on delete cascade,
  annee integer not null check (annee between 1990 and 2100),
  version integer not null check (version > 0),
  total_parts bigint not null check (total_parts between 1 and 9999999999),
  associes jsonb not null,
  auteur uuid references public.accounts(id) on delete set null,
  cree_le timestamptz not null default now(),
  unique(person_id, annee, version)
);
create index sci_associes_exercices_org_idx on public.sci_associes_exercices(organization_id);
create index sci_associes_exercices_auteur_idx on public.sci_associes_exercices(auteur);
alter table public.sci_associes_exercices enable row level security;
revoke all on public.sci_associes_exercices from public, anon, authenticated;
grant select on public.sci_associes_exercices to authenticated;
create policy sci_associes_exercices_lecture on public.sci_associes_exercices for select to authenticated
  using (organization_id in (
    select m.organization_id from public.memberships m
    where m.account_id = (select auth.uid()) and m.role = 'proprietaire_direct' and m.status = 'active'
  ));
create trigger abonnement_sci_associes_exercices before insert on public.sci_associes_exercices
  for each row execute function public.refuser_ecriture_si_fermee();
create trigger traversee_lecture_seule before insert on public.sci_associes_exercices
  for each row execute function support_interne.garder_ecriture_traversee();

create function public.enregistrer_associes_sci(
  p_org uuid, p_personne uuid, p_annee integer, p_version integer, p_parts bigint, p_associes jsonb,
  p_pleine_propriete boolean, p_sans_changement boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  precedent public.sci_associes_exercices;
  canon jsonb;
  resultat uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.memberships m
    where m.account_id = auth.uid() and m.organization_id = p_org and m.role = 'proprietaire_direct' and m.status = 'active'
  ) then raise exception 'Accès refusé'; end if;
  if p_annee is null or p_annee not between 1990 and extract(year from now() at time zone 'Europe/Paris')
    or p_pleine_propriete is distinct from true or p_sans_changement is distinct from true then
    raise exception 'Confirmez cette répartition annuelle simple';
  end if;
  if not exists (
    select 1 from public.persons s where s.id = p_personne and s.organization_id = p_org
      and public.qualite_bailleur_normalisee(s.qualite) in ('SCI','SCI familiale')
      and (select f.imposition from public.fiscal_profils_detenteurs f
        where f.person_id = s.id and f.organization_id = p_org and f.annee = p_annee order by f.version desc limit 1) = 'ir'
  ) then raise exception 'Vérifiez la SCI et son régime pour cette année'; end if;

  if jsonb_typeof(p_associes) is distinct from 'array' or p_parts is null or p_parts not between 1 and 9999999999 then
    raise exception 'Vérifiez le nombre de parts et les associés';
  end if;
  if jsonb_array_length(p_associes) not between 1 and 40 or exists (
    select 1 from jsonb_to_recordset(p_associes) as a(nom text, parts numeric)
    where length(btrim(coalesce(a.nom,''))) not between 2 and 120 or coalesce(a.parts, 0) not between 1 and 999999999
      or trunc(a.parts) <> a.parts or a.nom ~ '[[:cntrl:]]'
  ) then raise exception 'Vérifiez le nombre de parts et les associés'; end if;
  if (select sum(a.parts) from jsonb_to_recordset(p_associes) as a(parts numeric)) <> p_parts then
    raise exception 'La somme des parts des associés doit correspondre au capital de la SCI';
  end if;
  select jsonb_agg(jsonb_build_object('nom', btrim(x.value->>'nom'), 'parts', (x.value->>'parts')::numeric::bigint) order by x.ordre)
    into canon from jsonb_array_elements(p_associes) with ordinality as x(value, ordre);

  perform pg_advisory_xact_lock(hashtextextended('associes-sci:' || p_personne::text || ':' || p_annee::text, 0));
  select * into precedent from public.sci_associes_exercices a
    where a.organization_id = p_org and a.person_id = p_personne and a.annee = p_annee order by a.version desc limit 1;
  if precedent.id is not null and precedent.total_parts = p_parts and precedent.associes = canon then return precedent.id; end if;
  if p_version is distinct from coalesce(precedent.version, 0) then
    raise exception 'Une autre répartition a été enregistrée. Rechargez la page';
  end if;
  insert into public.sci_associes_exercices(organization_id, person_id, annee, version, total_parts, associes, auteur)
    values(p_org, p_personne, p_annee, p_version + 1, p_parts, canon, auth.uid()) returning id into resultat;
  return resultat;
end;
$$;
revoke all on function public.enregistrer_associes_sci(uuid,uuid,integer,integer,bigint,jsonb,boolean,boolean) from public, anon, authenticated;
grant execute on function public.enregistrer_associes_sci(uuid,uuid,integer,integer,bigint,jsonb,boolean,boolean) to authenticated;
