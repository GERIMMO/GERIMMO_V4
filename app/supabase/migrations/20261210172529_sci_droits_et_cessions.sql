create table public.sci_droits_exercices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  person_id uuid not null references public.persons(id) on delete cascade,
  annee integer not null check (annee between 1990 and 2100),
  version integer not null check (version > 0),
  total_parts bigint not null check (total_parts between 1 and 9999999999),
  associes jsonb not null,
  demembrements jsonb not null,
  cessions jsonb not null,
  justification text not null,
  auteur uuid references public.accounts(id) on delete set null,
  cree_le timestamptz not null default now(),
  unique(person_id,annee,version)
);
create index sci_droits_exercices_org_idx on public.sci_droits_exercices(organization_id);
create index sci_droits_exercices_auteur_idx on public.sci_droits_exercices(auteur);
alter table public.sci_droits_exercices enable row level security;
revoke all on public.sci_droits_exercices from public, anon, authenticated;
grant select on public.sci_droits_exercices to authenticated;
create policy sci_droits_exercices_lecture on public.sci_droits_exercices for select to authenticated using (organization_id in (
  select m.organization_id from public.memberships m where m.account_id = (select auth.uid())
    and m.status = 'active' and m.role = 'proprietaire_direct'
));
create trigger abonnement_sci_droits_exercices before insert on public.sci_droits_exercices
  for each row execute function public.refuser_ecriture_si_fermee();
create trigger traversee_lecture_seule before insert on public.sci_droits_exercices
  for each row execute function support_interne.garder_ecriture_traversee();

create function public.enregistrer_droits_sci(
  p_org uuid, p_personne uuid, p_annee integer, p_version integer, p_parts bigint, p_justification text,
  p_associes jsonb, p_demembrements jsonb, p_cessions jsonb, p_confirme boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  precedent public.sci_droits_exercices;
  canon_associes jsonb;
  canon_demembrements jsonb;
  canon_cessions jsonb;
  ids integer[];
  resultat uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.memberships m where m.account_id = auth.uid() and m.organization_id = p_org
      and m.role = 'proprietaire_direct' and m.status = 'active'
  ) then raise exception 'Accès refusé'; end if;
  if p_annee is null or p_annee not between 1990 and extract(year from now() at time zone 'Europe/Paris') - 1
    or p_confirme is distinct from true then raise exception 'Confirmez les droits d’une année civile terminée'; end if;
  if not exists (
    select 1 from public.persons s where s.id = p_personne and s.organization_id = p_org
      and public.qualite_bailleur_normalisee(s.qualite) in ('SCI','SCI familiale')
      and (select f.imposition from public.fiscal_profils_detenteurs f
        where f.person_id = s.id and f.organization_id = p_org and f.annee = p_annee order by f.version desc limit 1) = 'ir'
  ) then raise exception 'Vérifiez la SCI et son régime pour cette année'; end if;

  if jsonb_typeof(p_associes) is distinct from 'array' or jsonb_typeof(p_demembrements) is distinct from 'array'
    or jsonb_typeof(p_cessions) is distinct from 'array' or p_parts is null or p_parts not between 1 and 9999999999
    or length(btrim(coalesce(p_justification,''))) not between 6 and 1800 then
    raise exception 'Indiquez les titulaires de droits, le capital et les références des actes';
  end if;
  if jsonb_array_length(p_associes) not between 2 and 40 or jsonb_array_length(p_demembrements) > 80 or jsonb_array_length(p_cessions) > 100 then
    raise exception 'Vérifiez le nombre de personnes et d’opérations';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_associes) as a(code integer,nom text,pleine numeric)
    where a.code is null or a.code not between 1 and 40 or length(btrim(coalesce(a.nom,''))) not between 2 and 120
      or a.nom ~ '[[:cntrl:]]' or a.pleine is null or a.pleine not between 0 and 999999999 or trunc(a.pleine) <> a.pleine
  ) then raise exception 'Vérifiez l’identité et les parts des personnes'; end if;
  select array_agg(distinct a.code),jsonb_agg(jsonb_build_object('code',a.code,'nom',btrim(a.nom),'pleine',a.pleine::bigint) order by a.code)
    into ids,canon_associes
  from jsonb_to_recordset(p_associes) as a(code integer,nom text,pleine numeric);
  if cardinality(ids) <> jsonb_array_length(p_associes) then raise exception 'Un numéro de personne est utilisé plusieurs fois'; end if;

  if exists (
    select 1 from jsonb_to_recordset(p_demembrements) as d(nu integer,usufruitier integer,parts numeric)
    where coalesce(d.nu = any(ids),false) = false or coalesce(d.usufruitier = any(ids),false) = false or d.nu = d.usufruitier
      or d.parts is null or d.parts not between 1 and 999999999 or trunc(d.parts) <> d.parts
  ) then raise exception 'Vérifiez les nus-propriétaires, usufruitiers et parts démembrées'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('nu',d.nu,'usufruitier',d.usufruitier,'parts',d.parts::bigint)
    order by d.nu,d.usufruitier,d.parts),'[]'::jsonb) into canon_demembrements
  from jsonb_to_recordset(p_demembrements) as d(nu integer,usufruitier integer,parts numeric);
  if p_parts <> (
    (select coalesce(sum(a.pleine),0) from jsonb_to_recordset(canon_associes) a(pleine bigint))
    + (select coalesce(sum(d.parts),0) from jsonb_to_recordset(canon_demembrements) d(parts bigint))
  ) then raise exception 'La pleine propriété et les parts démembrées doivent correspondre au capital'; end if;

  if exists (
    select 1 from jsonb_to_recordset(p_cessions) as c(jour text,cedant integer,acheteur integer,droit text,parts numeric,acte text)
    where coalesce(c.jour,'') !~ ('^' || p_annee::text || '-[0-9]{2}-[0-9]{2}$')
      or not pg_input_is_valid(c.jour,'date') or coalesce(c.cedant = any(ids),false) = false
      or coalesce(c.acheteur = any(ids),false) = false or c.cedant = c.acheteur
      or c.droit is null or c.droit not in ('pleine','nue','usufruit')
      or c.parts is null or c.parts not between 1 and 999999999 or trunc(c.parts) <> c.parts
      or length(btrim(coalesce(c.acte,''))) not between 3 and 120 or c.acte ~ '[[:cntrl:]]'
  ) then raise exception 'Vérifiez les dates, les droits et les actes des cessions'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('jour',c.valeur->>'jour','cedant',(c.valeur->>'cedant')::integer,
    'acheteur',(c.valeur->>'acheteur')::integer,'droit',c.valeur->>'droit','parts',(c.valeur->>'parts')::numeric::bigint,
    'acte',btrim(c.valeur->>'acte')) order by c.valeur->>'jour',c.rang),'[]'::jsonb) into canon_cessions
  from jsonb_array_elements(p_cessions) with ordinality as c(valeur,rang);

  -- En remontant les actes depuis le 31 décembre, aucun détenteur ne peut
  -- posséder un nombre négatif de parts de l'un des trois droits.
  if exists (
    with cloture as (
      select a.code,'pleine' droit,a.pleine parts from jsonb_to_recordset(canon_associes) a(code integer,pleine bigint)
      union all select d.nu,'nue',d.parts from jsonb_to_recordset(canon_demembrements) d(nu integer,parts bigint)
      union all select d.usufruitier,'usufruit',d.parts from jsonb_to_recordset(canon_demembrements) d(usufruitier integer,parts bigint)
    ), ventes as (
      select (valeur->>'cedant')::integer cedant,(valeur->>'acheteur')::integer acheteur,valeur->>'droit' droit,
             (valeur->>'parts')::bigint parts,rang
      from jsonb_array_elements(canon_cessions) with ordinality as c(valeur,rang)
    ), inverses as (
      select cedant code,droit,parts,rang from ventes
      union all select acheteur,droit,-parts,rang from ventes
    ), soldes as (
      select code,droit,sum(parts) over (partition by code,droit order by rang desc) cumul
      from inverses
    )
    select 1 from soldes s
    where s.cumul + coalesce((select sum(c.parts) from cloture c where c.code=s.code and c.droit=s.droit),0) < 0
  ) then raise exception 'Une cession ne correspond pas aux droits détenus à la clôture et aux autres actes'; end if;

  perform pg_advisory_xact_lock(hashtextextended('associes-sci:' || p_personne::text || ':' || p_annee::text,0));
  select * into precedent from public.sci_droits_exercices v
    where v.organization_id = p_org and v.person_id = p_personne and v.annee = p_annee order by version desc limit 1;
  if precedent.id is not null and (precedent.total_parts,precedent.associes,precedent.demembrements,precedent.cessions,precedent.justification)
    = (p_parts,canon_associes,canon_demembrements,canon_cessions,btrim(p_justification)) then return precedent.id; end if;
  if p_version is distinct from coalesce(precedent.version,0) then raise exception 'Un autre dossier a été enregistré. Rechargez la page'; end if;
  insert into public.sci_droits_exercices(organization_id,person_id,annee,version,total_parts,associes,demembrements,cessions,justification,auteur)
    values(p_org,p_personne,p_annee,p_version+1,p_parts,canon_associes,canon_demembrements,canon_cessions,btrim(p_justification),auth.uid())
    returning id into resultat;
  return resultat;
end;
$$;
revoke all on function public.enregistrer_droits_sci(uuid,uuid,integer,integer,bigint,text,jsonb,jsonb,jsonb,boolean)
  from public, anon, authenticated;
grant execute on function public.enregistrer_droits_sci(uuid,uuid,integer,integer,bigint,text,jsonb,jsonb,jsonb,boolean)
  to authenticated;
