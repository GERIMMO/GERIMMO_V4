-- Un compte bancaire identifié alimente un journal de fonds détenus séparé des comptes propres.
create table public.comptes_fonds_mandants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  libelle text not null,
  debut_suivi date not null,
  cree_par uuid references public.accounts(id) on delete set null,
  cree_le timestamptz not null default now(),
  unique(id,organization_id),
  unique(organization_id,libelle)
);
create index comptes_fonds_mandants_auteur_idx on public.comptes_fonds_mandants(cree_par);

alter table public.mouvements_mandants add column compte_fonds_id uuid,
  add column annule_mouvement uuid references public.mouvements_mandants(id),
  add column saisi_par uuid references public.accounts(id) on delete set null,
  add constraint mouvements_mandants_compte_meme_espace
    foreign key (compte_fonds_id,organization_id) references public.comptes_fonds_mandants(id,organization_id),
  add constraint mouvements_mandants_fonds_identifies
    check (compte_fonds_id is null or (organization_id is not null and mandat_id is not null and mandant_person_id is not null));
create index mouvements_mandants_compte_org_idx on public.mouvements_mandants(compte_fonds_id,organization_id,date_mouvement,id);
create unique index mouvements_mandants_annule_idx on public.mouvements_mandants(annule_mouvement);
create index mouvements_mandants_saisi_par_idx on public.mouvements_mandants(saisi_par);

create table public.rapprochements_fonds_mandants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  compte_fonds_id uuid not null,
  mois date not null,
  version integer not null check (version > 0),
  ouverture bigint not null check (ouverture >= 0),
  cloture bigint not null check (cloture >= 0),
  mouvements jsonb not null,
  empreinte text not null,
  cree_par uuid references public.accounts(id) on delete set null,
  cree_le timestamptz not null default now(),
  unique(compte_fonds_id,mois,version),
  foreign key (compte_fonds_id,organization_id) references public.comptes_fonds_mandants(id,organization_id) on delete cascade
);
create index rapprochements_fonds_mandants_compte_org_idx on public.rapprochements_fonds_mandants(compte_fonds_id,organization_id);
create index rapprochements_fonds_mandants_org_idx on public.rapprochements_fonds_mandants(organization_id);
create index rapprochements_fonds_mandants_auteur_idx on public.rapprochements_fonds_mandants(cree_par);

do $$
declare nom text;
begin
  foreach nom in array array['comptes_fonds_mandants','rapprochements_fonds_mandants'] loop
    execute format('alter table public.%I enable row level security', nom);
    execute format('revoke all on public.%I from public, anon, authenticated', nom);
    execute format('grant select on public.%I to authenticated', nom);
    execute format('create policy fonds_admin_lecture on public.%I for select to authenticated using (organization_id in (
      select m.organization_id from public.memberships m where m.account_id = (select auth.uid())
        and m.status = ''active'' and m.role = ''admin_agence''))', nom);
    execute format('create trigger abonnement_fonds before insert on public.%I
      for each row execute function public.refuser_ecriture_si_fermee()', nom);
    execute format('create trigger traversee_lecture_seule before insert on public.%I
      for each row execute function support_interne.garder_ecriture_traversee()', nom);
  end loop;
end;
$$;
create policy mouvements_fonds_admin_lecture on public.mouvements_mandants as restrictive for select to authenticated using (
  compte_fonds_id is null or organization_id in (
    select m.organization_id from public.memberships m where m.account_id = (select auth.uid()) and m.status = 'active' and m.role = 'admin_agence'
  )
);
create trigger abonnement_fonds_mouvement before insert on public.mouvements_mandants
  for each row when (new.compte_fonds_id is not null) execute function public.refuser_ecriture_si_fermee();

create function support_interne.exiger_admin_fonds(p_org uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.memberships m join public.organizations o on o.id = m.organization_id
    where m.account_id = auth.uid() and m.organization_id = p_org and m.status = 'active'
      and m.role = 'admin_agence' and o.type = 'agence'
  ) then raise exception 'Accès refusé'; end if;
end;
$$;
revoke all on function support_interne.exiger_admin_fonds(uuid) from public, anon, authenticated;

create function public.ouvrir_compte_fonds_mandants(p_org uuid,p_libelle text,p_debut date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare precedent public.comptes_fonds_mandants; resultat uuid;
begin
  perform support_interne.exiger_admin_fonds(p_org);
  if length(btrim(coalesce(p_libelle,''))) not between 2 and 80 or p_libelle ~ '[[:cntrl:]]'
    or p_debut is null or not isfinite(p_debut) or p_debut < date '1990-01-01'
    or p_debut > (now() at time zone 'Europe/Paris')::date or extract(day from p_debut) <> 1
  then raise exception 'Vérifiez le nom du compte et choisissez un premier jour de mois'; end if;
  perform pg_advisory_xact_lock(hashtextextended('compte-fonds:' || p_org::text,0));
  select * into precedent from public.comptes_fonds_mandants where organization_id = p_org and libelle = btrim(p_libelle);
  if found then
    if precedent.debut_suivi = p_debut then return precedent.id; end if;
    raise exception 'Ce nom de compte est déjà utilisé';
  end if;
  insert into public.comptes_fonds_mandants(organization_id,libelle,debut_suivi,cree_par)
    values(p_org,btrim(p_libelle),p_debut,auth.uid()) returning id into resultat;
  return resultat;
end;
$$;

create function public.enregistrer_mouvement_fonds(
  p_org uuid,p_compte uuid,p_id uuid,p_mandat uuid,p_jour date,p_type text,p_titulaire text,
  p_montant bigint,p_tva bigint,p_piece text,p_annule uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  compte public.comptes_fonds_mandants;
  mandat public.mandats;
  source public.mouvements_mandants;
  precedent public.mouvements_mandants;
  sens_mouvement text;
  categorie text := p_type;
  titulaire text := p_titulaire;
begin
  perform support_interne.exiger_admin_fonds(p_org);
  select * into compte from public.comptes_fonds_mandants where organization_id=p_org and id=p_compte for update;
  if not found then raise exception 'Ce compte est inaccessible'; end if;
  if p_id is null or length(btrim(coalesce(p_piece,''))) not between 2 and 180 or p_piece ~ '[[:cntrl:]]' then
    raise exception 'Conservez une référence de pièce ou un motif de correction';
  end if;
  if p_annule is not null then
    select * into source from public.mouvements_mandants where id=p_annule and compte_fonds_id=p_compte and organization_id=p_org;
    if source.id is null or source.annule_mouvement is not null or exists (
      select 1 from public.mouvements_mandants v where v.annule_mouvement=p_annule and v.id <> p_id
    ) then raise exception 'Ce mouvement ne peut plus être corrigé'; end if;
    p_mandat := source.mandat_id;
    p_jour := source.date_mouvement;
    categorie := source.type;
    titulaire := source.appartient_a;
    sens_mouvement := case source.sens when 'credit' then 'debit' else 'credit' end;
    p_montant := (source.montant * 100)::bigint;
    p_tva := (source.tva * 100)::bigint;
  else
    if categorie is null or categorie not in ('solde_ouverture','encaissement_loyer','versement_proprietaire','honoraires',
        'reglement_artisan','provision_travaux','depot_garantie','restitution_depot','transfert_entrant','transfert_sortant')
      or p_montant is null or p_montant not between 1 and 999999999999 or p_tva is null or p_tva not between 0 and p_montant
      or (categorie <> 'honoraires' and p_tva <> 0) then raise exception 'Vérifiez le type de mouvement et son montant'; end if;
    if categorie in ('depot_garantie','restitution_depot') then titulaire := 'locataire';
    elsif categorie not in ('solde_ouverture','transfert_entrant','transfert_sortant') then titulaire := 'proprietaire'; end if;
    if titulaire is null or titulaire not in ('locataire','proprietaire','etat','agence') then raise exception 'Indiquez à qui appartiennent les fonds'; end if;
    sens_mouvement := case when categorie in ('solde_ouverture','encaissement_loyer','provision_travaux','depot_garantie','transfert_entrant')
      then 'credit' else 'debit' end;
  end if;
  if p_jour is null or not isfinite(p_jour) or p_jour < compte.debut_suivi or p_jour > (now() at time zone 'Europe/Paris')::date
    or (categorie='solde_ouverture' and p_jour <> compte.debut_suivi)
    then raise exception 'Vérifiez la date du mouvement ou de la reprise'; end if;
  select * into mandat from public.mandats where id=p_mandat and organization_id=p_org;
  if mandat.id is null or (p_annule is null and (
    mandat.etat in ('brouillon','a_signer') or mandat.date_debut is null or p_jour < mandat.date_debut
    or (categorie in ('encaissement_loyer','depot_garantie','provision_travaux') and mandat.date_fin is not null and p_jour > mandat.date_fin)
  )) then raise exception 'Choisissez un mandat signé et vérifiez sa période'; end if;

  select * into precedent from public.mouvements_mandants where id=p_id;
  if found then
    if (precedent.organization_id,precedent.compte_fonds_id,precedent.mandat_id,precedent.date_mouvement,precedent.type,
        precedent.appartient_a,precedent.sens,precedent.montant,precedent.tva,precedent.piece,precedent.annule_mouvement)
      is not distinct from (p_org,p_compte,p_mandat,p_jour,categorie,titulaire,sens_mouvement,p_montant::numeric/100,p_tva::numeric/100,btrim(p_piece),p_annule)
      then return precedent.id; end if;
    raise exception 'Cet envoi a déjà été utilisé. Rechargez la page';
  end if;
  if p_annule is null and exists (
    select 1 from public.mouvements_mandants m where m.compte_fonds_id=p_compte and m.mandat_id=p_mandat
      and m.date_mouvement=p_jour and m.type=categorie and m.appartient_a=titulaire and m.montant=p_montant::numeric/100
      and m.piece=btrim(p_piece) and m.annule_mouvement is null
      and not exists (select 1 from public.mouvements_mandants inverse where inverse.annule_mouvement=m.id)
  ) then raise exception 'Ce mouvement existe déjà pour ce mandat et cette pièce'; end if;
  insert into public.mouvements_mandants(id,organization_id,compte_fonds_id,mandat_id,mandant_person_id,
    date_mouvement,type,appartient_a,sens,montant,tva,piece,annule_mouvement,saisi_par)
    values(p_id,p_org,p_compte,p_mandat,mandat.person_id,p_jour,categorie,titulaire,sens_mouvement,
      p_montant::numeric/100,p_tva::numeric/100,btrim(p_piece),p_annule,auth.uid());
  return p_id;
end;
$$;

create function support_interne.empreinte_fonds_mandants(p_compte uuid, p_avant date)
returns text language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(jsonb_agg(
    jsonb_build_array(id,date_mouvement,mandat_id,type,appartient_a,sens,montant,tva,piece,annule_mouvement) order by id
  ),'[]'::jsonb)::text,'UTF8')),'hex')
  from public.mouvements_mandants where compte_fonds_id=p_compte and date_mouvement<p_avant;
$$;
revoke all on function support_interne.empreinte_fonds_mandants(uuid,date) from public, anon, authenticated;

create function public.pointages_fonds_mandants(p_org uuid,p_compte uuid,p_annee integer)
returns table(mois date,version integer,ouverture bigint,cloture bigint,a_revoir boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform support_interne.exiger_admin_fonds(p_org);
  if p_annee is null or p_annee not between 1990 and 2100 then raise exception 'Année invalide'; end if;
  return query select q.mois,q.version,q.ouverture,q.cloture,
    q.empreinte <> support_interne.empreinte_fonds_mandants(p_compte,(q.mois + interval '1 month')::date)
  from (
    select distinct on (r.mois) r.* from public.rapprochements_fonds_mandants r
    where r.organization_id=p_org and r.compte_fonds_id=p_compte and extract(year from r.mois)=p_annee
    order by r.mois,r.version desc
  ) q order by q.mois;
end;
$$;

create function public.rapprocher_fonds_mandants(
  p_org uuid,p_compte uuid,p_mois date,p_version integer,p_ouverture bigint,p_cloture bigint,p_mouvements jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  compte public.comptes_fonds_mandants;
  precedent public.rapprochements_fonds_mandants;
  limite date := (p_mois + interval '1 month')::date;
  canon jsonb;
  empreinte text;
  resultat uuid;
  ouverture_attendue numeric;
  rapprochees uuid[];
  attendues uuid[];
begin
  perform support_interne.exiger_admin_fonds(p_org);
  select * into compte from public.comptes_fonds_mandants where organization_id=p_org and id=p_compte for update;
  if not found then raise exception 'Ce compte est inaccessible'; end if;
  if p_mois is null or not isfinite(p_mois) or extract(day from p_mois) <> 1 or p_mois < compte.debut_suivi
    or limite > (now() at time zone 'Europe/Paris')::date or p_ouverture is null or p_ouverture not between 0 and 999999999999
    or p_cloture is null or p_cloture not between 0 and 999999999999 or jsonb_typeof(p_mouvements) is distinct from 'array' then
    raise exception 'Choisissez un mois terminé et vérifiez les deux soldes bancaires'; end if;
  if jsonb_array_length(p_mouvements) > 4000 then raise exception 'Le relevé contient trop de lignes pour ce contrôle'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_mouvements) m(jour date,centimes bigint,ecritures uuid[])
    where m.jour is null or m.jour < p_mois or m.jour >= limite or m.centimes is null or m.centimes = 0
      or m.ecritures is null or cardinality(m.ecritures) not between 1 and 60
  ) then raise exception 'Chaque ligne du relevé doit correspondre à un mouvement du compte'; end if;

  select coalesce(sum(case when m.sens='credit' then m.montant else -m.montant end) * 100,0)
    into ouverture_attendue from public.mouvements_mandants m where m.compte_fonds_id=p_compte
    and (m.date_mouvement < p_mois or (m.date_mouvement=p_mois and m.type='solde_ouverture'));
  if ouverture_attendue <> p_ouverture then raise exception 'Le solde d’ouverture ne correspond pas au journal des fonds'; end if;
  if p_ouverture + (select coalesce(sum(m.centimes),0) from jsonb_to_recordset(p_mouvements) m(centimes bigint)) <> p_cloture
    then raise exception 'Le solde de fin ne correspond pas aux opérations du relevé'; end if;

  select coalesce(array_agg(m.id order by m.id),'{}'::uuid[]) into attendues
    from public.mouvements_mandants m
    where m.compte_fonds_id=p_compte and m.date_mouvement >= p_mois and m.date_mouvement < limite
      and m.type <> 'solde_ouverture' and m.annule_mouvement is null
      and not exists (select 1 from public.mouvements_mandants inverse where inverse.annule_mouvement=m.id);
  select coalesce(array_agg(ids.id order by ids.id),'{}'::uuid[]) into rapprochees
    from jsonb_to_recordset(p_mouvements) m(ecritures uuid[]), unnest(m.ecritures) ids(id);
  if attendues <> rapprochees then raise exception 'Rapprochez chaque mouvement actif une seule fois'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_mouvements) l(centimes bigint,ecritures uuid[])
    where l.centimes <> (
      select coalesce(sum(case when m.sens='credit' then m.montant else -m.montant end) * 100,0)
        from public.mouvements_mandants m where m.id = any(l.ecritures)
    )
  ) then raise exception 'Vérifiez les montants rapprochés ligne par ligne'; end if;

  select coalesce(jsonb_agg(jsonb_build_object('jour',m.jour,'centimes',m.centimes,'ecritures',to_jsonb(m.ecritures))
    order by m.jour,m.centimes,m.ecritures),'[]'::jsonb) into canon
    from jsonb_to_recordset(p_mouvements) m(jour date,centimes bigint,ecritures uuid[]);
  empreinte := support_interne.empreinte_fonds_mandants(p_compte,limite);
  select * into precedent from public.rapprochements_fonds_mandants r where r.compte_fonds_id=p_compte and r.mois=p_mois order by r.version desc limit 1;
  if precedent.id is not null and (precedent.ouverture,precedent.cloture,precedent.mouvements,precedent.empreinte)
    = (p_ouverture,p_cloture,canon,empreinte) then return precedent.id; end if;
  if p_version is distinct from coalesce(precedent.version,0) then raise exception 'Un autre pointage a été enregistré. Rechargez la page'; end if;
  insert into public.rapprochements_fonds_mandants(organization_id,compte_fonds_id,mois,version,ouverture,cloture,mouvements,empreinte,cree_par)
    values(p_org,p_compte,p_mois,p_version+1,p_ouverture,p_cloture,canon,empreinte,auth.uid()) returning id into resultat;
  return resultat;
end;
$$;

revoke all on function public.ouvrir_compte_fonds_mandants(uuid,text,date),
  public.enregistrer_mouvement_fonds(uuid,uuid,uuid,uuid,date,text,text,bigint,bigint,text,uuid),
  public.pointages_fonds_mandants(uuid,uuid,integer),public.rapprocher_fonds_mandants(uuid,uuid,date,integer,bigint,bigint,jsonb)
  from public, anon, authenticated;
grant execute on function public.ouvrir_compte_fonds_mandants(uuid,text,date),
  public.enregistrer_mouvement_fonds(uuid,uuid,uuid,uuid,date,text,text,bigint,bigint,text,uuid),
  public.pointages_fonds_mandants(uuid,uuid,integer),public.rapprocher_fonds_mandants(uuid,uuid,date,integer,bigint,bigint,jsonb)
  to authenticated;
