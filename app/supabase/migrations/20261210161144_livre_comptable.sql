-- La comptabilité générale appartient à l'entité qui déclare. Le journal de
-- gestion locative reste la source des loyers et des fonds de mandants.
create table public.compta_exercices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  person_id uuid references public.persons(id),
  siren text not null check (siren ~ '^[0-9]{9}$' and siren <> '000000000'),
  denomination text not null check (length(denomination) between 2 and 200),
  regime text not null check (regime in ('bic_reel','is','agence')),
  debut date not null,
  fin date not null check (fin >= debut and fin - debut <= 730),
  demarrage text not null check (demarrage in ('creation','reprise','suite')),
  cree_par uuid references public.accounts(id) on delete set null,
  cree_le timestamptz not null default now(),
  clos_par uuid references public.accounts(id) on delete set null,
  clos_le timestamptz,
  check ((person_id is null) = (regime = 'agence')),
  unique(id, organization_id),
  unique nulls not distinct (organization_id, person_id, debut)
);
create index compta_exercices_siren_idx on public.compta_exercices(organization_id, siren);
create index compta_exercices_personne_idx on public.compta_exercices(person_id);
create index compta_exercices_createur_idx on public.compta_exercices(cree_par);
create index compta_exercices_cloture_idx on public.compta_exercices(clos_par);

create table public.compta_ecritures_validees (
  id uuid primary key,
  organization_id uuid not null,
  exercice_id uuid not null,
  numero integer not null check (numero > 0),
  journal text not null check (journal in ('AN','AC','VE','BQ','OD')),
  jour date not null,
  jour_piece date not null,
  reference_piece text not null,
  document_id uuid references public.documents(id) on delete set null,
  libelle text not null,
  lignes jsonb not null check (jsonb_typeof(lignes) = 'array'),
  contre_ecriture_de uuid references public.compta_ecritures_validees(id),
  valide_par uuid references public.accounts(id) on delete set null,
  valide_le timestamptz not null default clock_timestamp(),
  unique (exercice_id, numero),
  foreign key (exercice_id, organization_id) references public.compta_exercices(id, organization_id) on delete cascade
);
create index compta_ecritures_org_idx on public.compta_ecritures_validees(organization_id);
create index compta_ecritures_exercice_org_idx on public.compta_ecritures_validees(exercice_id,organization_id);
create index compta_ecritures_document_idx on public.compta_ecritures_validees(document_id);
create index compta_ecritures_auteur_idx on public.compta_ecritures_validees(valide_par);
create unique index compta_ecritures_extourne_unique on public.compta_ecritures_validees(contre_ecriture_de);

do $$
declare nom text;
begin
  foreach nom in array array['compta_exercices','compta_ecritures_validees'] loop
    execute format('alter table public.%I enable row level security', nom);
    execute format('revoke all on public.%I from public, anon, authenticated', nom);
    execute format('grant select on public.%I to authenticated', nom);
    execute format('create policy compta_lecture on public.%I for select to authenticated using (organization_id in (
      select m.organization_id from public.memberships m where m.account_id = (select auth.uid())
        and m.status = ''active'' and m.role in (''proprietaire_direct'',''admin_agence'')))', nom);
    execute format('create trigger abonnement_compta before insert or update on public.%I
      for each row execute function public.refuser_ecriture_si_fermee()', nom);
    execute format('create trigger traversee_lecture_seule before insert or update on public.%I
      for each row execute function support_interne.garder_ecriture_traversee()', nom);
  end loop;
end;
$$;

create function support_interne.exiger_responsable_compta(p_org uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.memberships m where m.organization_id = p_org and m.account_id = auth.uid()
      and m.status = 'active' and m.role in ('proprietaire_direct','admin_agence')
  ) then raise exception 'Accès refusé'; end if;
end;
$$;
revoke all on function support_interne.exiger_responsable_compta(uuid) from public, anon, authenticated;

create function support_interne.valider_compta(
  e public.compta_exercices, p_id uuid, p_journal text, p_jour date, p_jour_piece date, p_reference text,
  p_document uuid, p_libelle text, p_lignes jsonb, p_inverse uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  precedent public.compta_ecritures_validees;
  canon jsonb;
  montant numeric;
  prochain integer;
begin
  if p_id is null or p_journal is null or p_journal not in ('AN','AC','VE','BQ','OD')
    or p_jour is null or not isfinite(p_jour) or p_jour not between e.debut and e.fin
    or p_jour > (now() at time zone 'Europe/Paris')::date
    or p_jour_piece is null or not isfinite(p_jour_piece) or p_jour_piece > (now() at time zone 'Europe/Paris')::date
    or p_jour_piece < date '1900-01-01' then raise exception 'Vérifiez les dates et le journal'; end if;
  if length(btrim(coalesce(p_reference,''))) not between 1 and 120 or length(btrim(coalesce(p_libelle,''))) not between 2 and 200
    or coalesce(p_reference,'') ~ '[[:cntrl:]|]' or coalesce(p_libelle,'') ~ '[[:cntrl:]|]' then
    raise exception 'Une référence de pièce et un libellé sont requis';
  end if;
  if jsonb_typeof(p_lignes) is distinct from 'array' then raise exception 'Saisissez les lignes de l’écriture'; end if;
  if jsonb_array_length(p_lignes) not between 2 and (case when p_journal = 'AN' then 1000 else 100 end) then
    raise exception 'Vérifiez le nombre de lignes de l’écriture';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_lignes) l(compte text, intitule text, debit numeric, credit numeric)
    where coalesce(l.compte,'') !~ '^[1-7][0-9]{2}[A-Z0-9]{0,12}$' or length(btrim(coalesce(l.intitule,''))) not between 2 and 100
      or l.intitule ~ '[[:cntrl:]|]' or (
        l.debit is null or l.credit is null or l.debit not between 0 and 999999999999 or l.credit not between 0 and 999999999999
        or trunc(l.debit) <> l.debit or trunc(l.credit) <> l.credit or ((l.debit = 0) = (l.credit = 0))
      ) or (p_journal = 'AN' and l.compte !~ '^[1-5]')
  ) then raise exception 'Indiquez un compte commençant par trois chiffres, son intitulé et un débit ou un crédit par ligne'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_lignes) l(compte text,intitule text)
    group by l.compte having count(distinct btrim(l.intitule)) > 1
  ) then raise exception 'Un compte doit garder le même intitulé'; end if;
  select sum(l.debit - l.credit) into montant
    from jsonb_to_recordset(p_lignes) l(debit numeric,credit numeric);
  if montant <> 0 then raise exception 'Le total des débits doit égaler le total des crédits'; end if;
  select jsonb_agg(jsonb_build_object('compte',v->>'compte','intitule',btrim(v->>'intitule'),
      'debit',(v->>'debit')::numeric::bigint,'credit',(v->>'credit')::numeric::bigint) order by rang)
    into canon from jsonb_array_elements(p_lignes) with ordinality as n(v,rang);

  select * into precedent from public.compta_ecritures_validees where id = p_id;
  if found then
    if (precedent.exercice_id,precedent.journal,precedent.jour,precedent.jour_piece,precedent.reference_piece,
        precedent.document_id,precedent.libelle,precedent.lignes,precedent.contre_ecriture_de)
      is not distinct from (e.id,p_journal,p_jour,p_jour_piece,btrim(p_reference),p_document,btrim(p_libelle),canon,p_inverse)
    then return p_id; end if;
    raise exception 'Cet envoi a déjà été utilisé. Rechargez la page';
  end if;
  if e.clos_le is not null then raise exception 'Cet exercice est clôturé'; end if;
  if e.regime = 'bic_reel' and p_inverse is null
    and btrim(p_reference) = ('AMORT-LMNP-' || extract(year from e.fin)::integer::text) and exists (
    select 1 from public.compta_ecritures_validees v where v.exercice_id = e.id and v.reference_piece = btrim(p_reference)
      and v.contre_ecriture_de is null and not exists (
        select 1 from public.compta_ecritures_validees inverse where inverse.contre_ecriture_de = v.id
      )
  ) then raise exception 'La dotation annuelle est déjà validée dans cet exercice'; end if;
  if p_document is not null and not exists (
    select 1 from public.documents d where d.id = p_document and d.organization_id = e.organization_id
      and d.purged_at is null and d.storage_path is not null
  ) then raise exception 'Le justificatif choisi est indisponible'; end if;
  select coalesce(max(v.numero),0)+1 into prochain from public.compta_ecritures_validees v where v.exercice_id = e.id;
  if p_journal = 'AN' and (prochain <> 1 or p_jour <> e.debut or e.demarrage = 'creation') then
    raise exception 'Les soldes d’ouverture doivent être la première écriture';
  end if;
  if prochain = 1 and e.demarrage = 'reprise' and p_journal <> 'AN' then
    raise exception 'Validez d’abord les soldes d’ouverture';
  end if;
  if p_journal <> 'AN' and exists (
    select 1 from public.compta_ecritures_validees existante
    cross join lateral jsonb_to_recordset(existante.lignes) a(compte text,intitule text)
    join jsonb_to_recordset(canon) b(compte text,intitule text) on a.compte = b.compte and a.intitule <> b.intitule
    where existante.exercice_id = e.id
  ) then raise exception 'Un compte doit garder le même intitulé'; end if;

  insert into public.compta_ecritures_validees(
    id, organization_id, exercice_id, numero, journal, jour, jour_piece, reference_piece,
    document_id, libelle, lignes, contre_ecriture_de, valide_par
  ) values (p_id,e.organization_id,e.id,prochain,p_journal,p_jour,p_jour_piece,btrim(p_reference),
    p_document,btrim(p_libelle),canon,p_inverse,auth.uid());
  return p_id;
end;
$$;
revoke all on function support_interne.valider_compta(public.compta_exercices,uuid,text,date,date,text,uuid,text,jsonb,uuid) from public, anon, authenticated;

create function public.ouvrir_exercice_comptable(
  p_org uuid, p_personne uuid, p_siren text, p_regime text, p_debut date, p_fin date, p_reprise boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  exercice public.compta_exercices;
  precedent public.compta_exercices;
  nature_org public.organization_type;
  nom text;
  profil public.fiscal_profils_detenteurs;
  entree jsonb;
  resultat numeric;
begin
  perform support_interne.exiger_responsable_compta(p_org);
  if coalesce(p_siren,'') !~ '^[0-9]{9}$' or p_siren = '000000000' then raise exception 'Indiquez le SIREN de l’entité'; end if;
  if p_debut is null or p_fin is null or not isfinite(p_debut) or not isfinite(p_fin) or p_debut < date '1970-01-01'
    or p_debut > (now() at time zone 'Europe/Paris')::date or p_fin < p_debut or p_fin - p_debut > 730
    or p_reprise is null then raise exception 'Vérifiez les dates de l’exercice'; end if;
  select o.type,o.name into nature_org,nom from public.organizations o where o.id = p_org;
  if nature_org = 'proprietaire_direct' then
    select btrim(concat_ws(' ',nullif(p.prenom,''),p.nom)) into nom from public.persons p
      where p.id = p_personne and p.organization_id = p_org;
    if nom is null then raise exception 'Choisissez une entité de cet espace'; end if;
    select * into profil from public.fiscal_profils_detenteurs f
      where f.organization_id = p_org and f.person_id = p_personne and f.annee = extract(year from p_fin)
      order by f.version desc limit 1;
    if profil.id is null or not coalesce(p_regime = 'is' and profil.imposition = 'is'
      or p_regime = 'bic_reel' and profil.imposition = 'ir' and profil.location_meublee = 'reel', false)
      then raise exception 'Confirmez le régime fiscal pour l’année de clôture'; end if;
  elsif nature_org is distinct from 'agence' or p_regime is distinct from 'agence' or p_personne is not null then
    raise exception 'Choisissez une entité de cet espace';
  end if;
  if length(coalesce(nom,'')) not between 2 and 200 then raise exception 'Vérifiez le nom de l’entité'; end if;

  perform pg_advisory_xact_lock(hashtextextended('exercice-comptable:' || p_org::text,0));
  select * into exercice from public.compta_exercices e where e.organization_id = p_org
    and e.person_id is not distinct from p_personne and e.debut = p_debut;
  if found and (exercice.fin,exercice.siren,exercice.regime) = (p_fin,p_siren,p_regime) then return exercice.id; end if;
  if exists (
    select 1 from public.compta_exercices e where e.organization_id = p_org and e.person_id is distinct from p_personne and e.siren = p_siren
  ) then raise exception 'Ce SIREN est déjà rattaché à une autre entité'; end if;

  select * into precedent from public.compta_exercices e where e.organization_id = p_org
    and e.person_id is not distinct from p_personne order by e.fin desc limit 1;
  if precedent.id is not null and (precedent.clos_le is null or p_debut <> precedent.fin + 1 or p_siren <> precedent.siren) then
    raise exception 'Ouvrez le nouvel exercice après la clôture du précédent pour la même entité';
  end if;
  insert into public.compta_exercices(organization_id,person_id,siren,denomination,regime,debut,fin,demarrage,cree_par)
    values(p_org,p_personne,p_siren,nom,p_regime,p_debut,p_fin,
      case when precedent.id is not null then 'suite' when p_reprise then 'reprise' else 'creation' end,auth.uid())
    returning * into exercice;

  if precedent.id is not null then
    with soldes as (
      select l.compte, min(l.intitule) intitule, sum(l.debit - l.credit) solde
      from public.compta_ecritures_validees v, jsonb_to_recordset(v.lignes) l(compte text,intitule text,debit bigint,credit bigint)
      where v.exercice_id = precedent.id group by l.compte
    ), report as (
      select compte,intitule,solde from soldes where compte ~ '^[1-5]'
      union all
      select case when s > 0 then '120' else '129' end,
        case when s > 0 then 'Résultat de l’exercice – bénéfice' else 'Résultat de l’exercice – perte' end, -s
      from (select coalesce(sum(solde),0) s from soldes where compte ~ '^[1-5]') comptes where s <> 0
    ), bilan as (
      select compte, min(intitule) intitule, sum(solde) solde from report group by compte having sum(solde) <> 0
    )
    select coalesce(jsonb_agg(jsonb_build_object('compte',b.compte,'intitule',b.intitule,
      'debit',greatest(b.solde,0),'credit',greatest(-b.solde,0)) order by b.compte),'[]'::jsonb), sum(b.solde)
      into entree, resultat from bilan b;
    if coalesce(resultat,0) <> 0 then raise exception 'La balance de clôture doit être vérifiée'; end if;
    if jsonb_array_length(entree) > 0 then
      perform support_interne.valider_compta(exercice,gen_random_uuid(),'AN',p_debut,p_debut,'Clôture du ' || precedent.fin::text,
        null,'Report des soldes d’ouverture',entree,null);
    end if;
  end if;
  return exercice.id;
end;
$$;

create function public.valider_ecriture_comptable(
  p_org uuid, p_exercice uuid, p_id uuid, p_journal text, p_jour date, p_jour_piece date,
  p_reference text, p_document uuid, p_libelle text, p_lignes jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare e public.compta_exercices;
begin
  perform support_interne.exiger_responsable_compta(p_org);
  select * into e from public.compta_exercices where id = p_exercice and organization_id = p_org for update;
  if not found then raise exception 'Exercice inaccessible'; end if;
  if p_journal = 'AN' and e.demarrage <> 'reprise' then raise exception 'Le report est calculé à l’ouverture de cet exercice'; end if;
  return support_interne.valider_compta(e,p_id,p_journal,p_jour,p_jour_piece,p_reference,p_document,p_libelle,p_lignes,null);
end;
$$;

create function public.extourner_ecriture_comptable(
  p_org uuid, p_exercice uuid, p_ecriture uuid, p_id uuid, p_jour date, p_motif text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  e public.compta_exercices;
  originale public.compta_ecritures_validees;
  lignes jsonb;
begin
  perform support_interne.exiger_responsable_compta(p_org);
  select * into e from public.compta_exercices where id = p_exercice and organization_id = p_org for update;
  if not found then raise exception 'Exercice inaccessible'; end if;
  select * into originale from public.compta_ecritures_validees where id = p_ecriture and exercice_id = e.id and organization_id = p_org;
  if not found or originale.contre_ecriture_de is not null or originale.journal = 'AN' then
    raise exception 'Cette écriture ne peut pas être annulée ici';
  end if;
  if p_jour is null or p_jour < originale.jour or length(btrim(coalesce(p_motif,''))) not between 3 and 160 then
    raise exception 'Indiquez une date et le motif de correction';
  end if;
  if exists (select 1 from public.compta_ecritures_validees v where v.contre_ecriture_de = p_ecriture and v.id <> p_id) then
    raise exception 'Une contre-écriture a déjà été validée';
  end if;
  select jsonb_agg(jsonb_build_object('compte',v->>'compte','intitule',v->>'intitule','debit',v->'credit','credit',v->'debit') order by rang)
    into lignes from jsonb_array_elements(originale.lignes) with ordinality as n(v,rang);
  return support_interne.valider_compta(e,p_id,'OD',p_jour,originale.jour_piece,originale.reference_piece,null,
    'Correction : ' || btrim(p_motif),lignes,p_ecriture);
end;
$$;

create function public.cloturer_exercice_comptable(p_org uuid,p_exercice uuid,p_confirme boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.compta_exercices;
begin
  perform support_interne.exiger_responsable_compta(p_org);
  if p_confirme is distinct from true then raise exception 'Confirmez la vérification de l’exercice et de l’inventaire'; end if;
  select * into e from public.compta_exercices where id = p_exercice and organization_id = p_org for update;
  if not found then raise exception 'Exercice inaccessible'; end if;
  if e.clos_le is not null then return; end if;
  if e.fin >= (now() at time zone 'Europe/Paris')::date then raise exception 'L’exercice doit être terminé'; end if;
  if not exists (select 1 from public.compta_ecritures_validees v where v.exercice_id = p_exercice) then
    raise exception 'L’exercice ne contient aucune écriture à clôturer';
  end if;
  update public.compta_exercices set clos_le = clock_timestamp(), clos_par = auth.uid() where id = p_exercice;
end;
$$;

revoke all on function public.ouvrir_exercice_comptable(uuid,uuid,text,text,date,date,boolean),
  public.valider_ecriture_comptable(uuid,uuid,uuid,text,date,date,text,uuid,text,jsonb),
  public.extourner_ecriture_comptable(uuid,uuid,uuid,uuid,date,text),
  public.cloturer_exercice_comptable(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.ouvrir_exercice_comptable(uuid,uuid,text,text,date,date,boolean),
  public.valider_ecriture_comptable(uuid,uuid,uuid,text,date,date,text,uuid,text,jsonb),
  public.extourner_ecriture_comptable(uuid,uuid,uuid,uuid,date,text),
  public.cloturer_exercice_comptable(uuid,uuid,boolean) to authenticated;
