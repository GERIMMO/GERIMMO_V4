-- Un pointage mensuel conserve les décisions et les soldes, sans le relevé ni les libellés bancaires.
create table public.rapprochements_bancaires (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  mois date not null check (extract(day from mois) = 1),
  version integer not null check (version > 0),
  auteur uuid references public.accounts(id) on delete set null,
  solde_ouverture_cents bigint not null,
  solde_cloture_cents bigint not null,
  mouvements jsonb not null,
  ecritures_hors_releve uuid[] not null,
  empreinte_journal text not null,
  cree_le timestamptz not null default now(),
  unique (organization_id, mois, version)
);
create index rapprochements_bancaires_auteur_idx on public.rapprochements_bancaires(auteur);

alter table public.rapprochements_bancaires enable row level security;
revoke all on public.rapprochements_bancaires from public, anon, authenticated;
grant select on public.rapprochements_bancaires to authenticated;
create policy rapprochements_bancaires_lecture on public.rapprochements_bancaires for select to authenticated
  using (organization_id in (
    select m.organization_id from public.memberships m
    where m.account_id = (select auth.uid()) and m.role = 'proprietaire_direct' and m.status = 'active'
  ));

create trigger abonnement_rapprochements_bancaires before insert on public.rapprochements_bancaires
  for each row execute function public.refuser_ecriture_si_fermee();
create trigger traversee_lecture_seule before insert on public.rapprochements_bancaires
  for each row execute function support_interne.garder_ecriture_traversee();

-- Une empreinte nouvelle oblige à revoir le pointage après une écriture ou une correction.
create function support_interne.empreinte_journal_bancaire(p_org uuid, p_mois date)
returns text language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(jsonb_agg(
    jsonb_build_array(id, date_piece, sens, montant, categorie, lot_id, contre_ecriture_de) order by id
  ), '[]'::jsonb)::text, 'UTF8')), 'hex')
  from public.ecritures
  where organization_id = p_org and date_piece >= p_mois
    and date_piece < (p_mois + interval '1 month')::date;
$$;
revoke all on function support_interne.empreinte_journal_bancaire(uuid,date) from public, anon, authenticated;

create function public.etats_rapprochements_bancaires(p_org uuid, p_annee integer)
returns table (mois date, version integer, cree_le timestamptz, solde_ouverture_cents bigint,
               solde_cloture_cents bigint, a_revoir boolean, ecritures_hors_releve integer, mouvements_hors_journal integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.memberships m
    where m.account_id = auth.uid() and m.organization_id = p_org and m.role = 'proprietaire_direct' and m.status = 'active'
  ) then raise exception 'Accès refusé'; end if;
  if p_annee is null or p_annee not between 1990 and 2100 then raise exception 'Année invalide'; end if;

  return query
    select r.mois, r.version, r.cree_le, r.solde_ouverture_cents, r.solde_cloture_cents,
      r.empreinte_journal <> support_interne.empreinte_journal_bancaire(p_org, r.mois),
      cardinality(r.ecritures_hors_releve),
      jsonb_array_length(jsonb_path_query_array(r.mouvements, '$[*] ? (@.motif != null)'))
    from (
      select distinct on (b.mois) b.*
      from public.rapprochements_bancaires b
      where b.organization_id = p_org and b.mois >= make_date(p_annee, 1, 1)
        and b.mois < make_date(p_annee + 1, 1, 1)
      order by b.mois, b.version desc
    ) r order by r.mois;
end;
$$;

create function public.enregistrer_rapprochement_bancaire(
  p_org uuid, p_mois date, p_version integer, p_ouverture bigint, p_cloture bigint,
  p_mouvements jsonb, p_hors_releve uuid[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  precedent public.rapprochements_bancaires;
  enregistre uuid;
  ensemble uuid[];
  mouvements_valides jsonb;
  empreinte text;
  annee integer := extract(year from p_mois)::integer;
  mois_suivant date := (p_mois + interval '1 month')::date;
begin
  if auth.uid() is null or not exists (
    select 1 from public.memberships m join public.organizations o on o.id = m.organization_id
    where m.account_id = auth.uid() and m.organization_id = p_org and m.role = 'proprietaire_direct'
      and m.status = 'active' and o.type = 'proprietaire_direct'
  ) then raise exception 'Accès refusé'; end if;
  if p_mois is null or not isfinite(p_mois) or annee not between 1990 and 2100 or extract(day from p_mois) <> 1
      or mois_suivant > (now() at time zone 'Europe/Paris')::date then
    raise exception 'Choisissez un mois terminé';
  end if;
  if p_ouverture is null or p_cloture is null
    or p_ouverture not between -999999999 and 999999999 or p_cloture not between -999999999 and 999999999 then
    raise exception 'Vérifiez les deux soldes';
  end if;
  if jsonb_typeof(p_mouvements) is distinct from 'array' or p_hors_releve is null then
    raise exception 'Contrôle bancaire invalide';
  end if;
  if jsonb_array_length(p_mouvements) > 3000 or cardinality(p_hors_releve) > 6000 then
    raise exception 'Le relevé contient trop de lignes';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('rapprochement:' || p_org::text || ':' || p_mois::text, 0));
  select * into precedent from public.rapprochements_bancaires
    where organization_id = p_org and mois = p_mois order by version desc limit 1;
  empreinte := support_interne.empreinte_journal_bancaire(p_org, p_mois);

  if exists (
    select 1 from jsonb_to_recordset(p_mouvements) as m(jour date, centimes bigint, ecritures uuid[], motif text)
    where m.jour is null or m.jour < p_mois or m.jour >= mois_suivant or m.centimes is null or m.centimes = 0
      or m.centimes not between -999999999 and 999999999 or m.ecritures is null
      or cardinality(m.ecritures) > 60
      or case when m.motif is null then cardinality(m.ecritures) = 0
              else m.motif not in ('virement_interne', 'hors_location') or cardinality(m.ecritures) <> 0 end
  ) then
    raise exception 'Vérifiez toutes les lignes du relevé';
  end if;

  if p_ouverture + coalesce((select sum(m.centimes) from jsonb_to_recordset(p_mouvements) as m(centimes bigint)), 0) <> p_cloture then
    raise exception 'Les opérations ne justifient pas le solde de fin';
  end if;

  select coalesce(array_agg(t.id order by t.id), '{}'::uuid[]) into ensemble
  from (
    select unnest(m.ecritures) as id from jsonb_to_recordset(p_mouvements) as m(ecritures uuid[])
    union all
    select unnest(p_hors_releve)
  ) t;

  if ensemble <> coalesce((
    select array_agg(e.id order by e.id) from public.ecritures e
    where e.organization_id = p_org and e.date_piece >= p_mois and e.date_piece < mois_suivant
  ), '{}'::uuid[]) or array_position(ensemble, null) is not null then
    raise exception 'Le journal a changé ou des écritures restent à vérifier';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_mouvements) as m(centimes bigint, ecritures uuid[], motif text)
    cross join lateral (
      select sum(case e.sens when 'recette' then e.montant * 100 else -e.montant * 100 end) as montant
      from public.ecritures e where e.id = any(m.ecritures) and e.organization_id = p_org
    ) total
    where m.motif is null and m.centimes is distinct from total.montant
  ) then
    raise exception 'Un montant lié ne correspond pas au relevé';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'jour', m.jour, 'centimes', m.centimes, 'ecritures', m.ecritures, 'motif', m.motif
  ) order by m.jour, m.centimes, m.ecritures, m.motif), '[]'::jsonb)
  into mouvements_valides
  from jsonb_to_recordset(p_mouvements) as m(jour date, centimes bigint, ecritures uuid[], motif text);

  p_hors_releve := array(select h from unnest(p_hors_releve) h order by h);
  if precedent.id is not null and (precedent.solde_ouverture_cents, precedent.solde_cloture_cents, precedent.mouvements,
      precedent.ecritures_hors_releve, precedent.empreinte_journal)
      = (p_ouverture, p_cloture, mouvements_valides, p_hors_releve, empreinte) then
    return precedent.id;
  end if;
  if p_version is distinct from coalesce(precedent.version, 0) then
    raise exception 'Un autre pointage a été enregistré. Rechargez la page';
  end if;
  if empreinte <> support_interne.empreinte_journal_bancaire(p_org, p_mois) then
    raise exception 'Le journal a changé ou des écritures restent à vérifier';
  end if;

  insert into public.rapprochements_bancaires (
    organization_id, mois, version, auteur, solde_ouverture_cents, solde_cloture_cents,
    mouvements, ecritures_hors_releve, empreinte_journal
  ) values (p_org, p_mois, p_version + 1, auth.uid(), p_ouverture, p_cloture, mouvements_valides, p_hors_releve, empreinte)
  returning id into enregistre;
  return enregistre;
end;
$$;

revoke all on function public.etats_rapprochements_bancaires(uuid,integer) from public, anon, authenticated;
revoke all on function public.enregistrer_rapprochement_bancaire(uuid,date,integer,bigint,bigint,jsonb,uuid[]) from public, anon, authenticated;
grant execute on function public.etats_rapprochements_bancaires(uuid,integer) to authenticated;
grant execute on function public.enregistrer_rapprochement_bancaire(uuid,date,integer,bigint,bigint,jsonb,uuid[]) to authenticated;
