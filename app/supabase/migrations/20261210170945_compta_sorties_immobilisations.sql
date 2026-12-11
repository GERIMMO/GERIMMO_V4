-- Sortie d'une immobilisation corporelle ou incorporelle, plan de comptes 2025 et suivants.
-- Les montants comptables restent distincts des plus-values et amortissements fiscaux.
create table public.compta_sorties_immobilisations (
  ecriture_id uuid primary key references public.compta_ecritures_validees(id) on delete cascade,
  exercice_id uuid not null,
  organization_id uuid not null,
  reference_actif text not null,
  nature text not null check (nature in ('cession','rebut')),
  compte text not null,
  valeur_brute bigint not null check (valeur_brute > 0),
  amortissements bigint not null check (amortissements between 0 and valeur_brute),
  depreciation bigint not null check (depreciation between 0 and valeur_brute - amortissements),
  prix_ht bigint not null check (prix_ht >= 0),
  tva bigint not null check (tva >= 0),
  foreign key (exercice_id,organization_id) references public.compta_exercices(id,organization_id) on delete cascade
);
create index compta_sorties_exercice_org_idx on public.compta_sorties_immobilisations(exercice_id,organization_id);
create index compta_sorties_reference_org_idx on public.compta_sorties_immobilisations(organization_id,reference_actif);
alter table public.compta_sorties_immobilisations enable row level security;
revoke all on public.compta_sorties_immobilisations from public, anon, authenticated;
grant select on public.compta_sorties_immobilisations to authenticated;
create policy compta_sorties_lecture on public.compta_sorties_immobilisations for select to authenticated using (organization_id in (
  select m.organization_id from public.memberships m where m.account_id = (select auth.uid())
    and m.status = 'active' and m.role in ('proprietaire_direct','admin_agence')
));
create trigger abonnement_compta_sorties before insert on public.compta_sorties_immobilisations
  for each row execute function public.refuser_ecriture_si_fermee();
create trigger traversee_lecture_seule before insert on public.compta_sorties_immobilisations
  for each row execute function support_interne.garder_ecriture_traversee();

create function public.comptabiliser_sortie_immobilisation(
  p_org uuid, p_exercice uuid, p_id uuid, p_jour date, p_jour_piece date, p_piece text, p_document uuid,
  p_actif text, p_libelle text, p_nature text, p_compte text, p_compte_amort text, p_compte_depreciation text,
  p_valeur_brute bigint, p_amortissements bigint, p_depreciation bigint, p_prix_ht bigint, p_tva bigint, p_confirme boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  e public.compta_exercices;
  precedent public.compta_sorties_immobilisations;
  code_actif text := upper(btrim(coalesce(p_actif,'')));
  lignes jsonb;
  brut_disponible numeric;
  amorti_disponible numeric;
  depreciation_disponible numeric;
begin
  perform support_interne.exiger_responsable_compta(p_org);
  perform pg_advisory_xact_lock(hashtextextended('exercice-comptable:' || p_org::text,0));
  select * into e from public.compta_exercices where organization_id = p_org and id = p_exercice for update;
  if not found or e.debut < date '2025-01-01' then raise exception 'Ouvrez un exercice relevant du plan comptable 2025 ou ultérieur'; end if;
  if p_confirme is distinct from true or length(btrim(coalesce(p_libelle,''))) not between 2 and 150
    or code_actif !~ '^[A-Z0-9][A-Z0-9._/-]{0,59}$' or p_nature is null or p_nature not in ('cession','rebut')
    or coalesce(p_compte,'') !~ '^2[01][0-9][A-Z0-9]{0,12}$'
    or p_valeur_brute is null or p_valeur_brute not between 1 and 999999999999
    or p_amortissements is null or p_amortissements not between 0 and p_valeur_brute
    or p_depreciation is null or p_depreciation not between 0 and p_valeur_brute - p_amortissements
    or p_prix_ht is null or p_prix_ht not between 0 and 999999999999
    or p_tva is null or p_tva not between 0 and 999999999999 - p_prix_ht
    or (p_nature = 'cession' and p_prix_ht = 0)
    or (p_nature = 'rebut' and (p_prix_ht <> 0 or p_tva <> 0))
    or (p_amortissements > 0 and (p_compte ~ '^211' or coalesce(p_compte_amort,'') !~ '^28[01][0-9][A-Z0-9]{0,11}$'))
    or (p_depreciation > 0 and coalesce(p_compte_depreciation,'') !~ '^29[01][0-9][A-Z0-9]{0,11}$')
  then raise exception 'Vérifiez les comptes, les montants et la référence d’inventaire'; end if;

  select * into precedent from public.compta_sorties_immobilisations where ecriture_id = p_id;
  if found then
    if (precedent.organization_id,precedent.exercice_id,precedent.reference_actif,precedent.nature,precedent.compte,
        precedent.valeur_brute,precedent.amortissements,precedent.depreciation,precedent.prix_ht,precedent.tva)
      is distinct from (p_org,p_exercice,code_actif,p_nature,p_compte,p_valeur_brute,p_amortissements,p_depreciation,p_prix_ht,p_tva) then
      raise exception 'Cet envoi a déjà été utilisé. Rechargez la page';
    end if;
  else
    if exists (select 1 from public.compta_ecritures_validees where id = p_id) then
      raise exception 'Cet envoi a déjà été utilisé. Rechargez la page';
    end if;
    if exists (
      select 1 from public.compta_sorties_immobilisations s
      join public.compta_exercices x on x.id = s.exercice_id and x.organization_id = s.organization_id
      where s.organization_id = p_org and s.reference_actif = code_actif and x.person_id is not distinct from e.person_id
        and not exists (select 1 from public.compta_ecritures_validees v where v.contre_ecriture_de = s.ecriture_id)
    ) then raise exception 'Une sortie existe déjà pour cette référence d’inventaire'; end if;
    select coalesce(sum(l.debit-l.credit) filter (where l.compte=p_compte),0),
           coalesce(sum(l.credit-l.debit) filter (where l.compte=p_compte_amort),0),
           coalesce(sum(l.credit-l.debit) filter (where l.compte=p_compte_depreciation),0)
      into brut_disponible,amorti_disponible,depreciation_disponible
    from public.compta_ecritures_validees v, jsonb_to_recordset(v.lignes) l(compte text,debit bigint,credit bigint)
    where v.exercice_id = p_exercice and v.jour <= p_jour;
    if brut_disponible < p_valeur_brute or (p_amortissements > 0 and amorti_disponible < p_amortissements)
      or (p_depreciation > 0 and depreciation_disponible < p_depreciation)
      then raise exception 'Les soldes à la date de sortie ne couvrent pas les montants saisis'; end if;
  end if;

  -- La valeur brute est sortie après reprise des amortissements. La dépréciation est reprise
  -- à part pour conserver un résultat net égal au prix HT moins la valeur nette comptable.
  with mouvement(ordre,compte,intitule,debit,credit) as (values
    (1,p_compte,'Immobilisation',0::bigint,p_valeur_brute),
    (2,p_compte_amort,'Amortissements de l’immobilisation',p_amortissements,0),
    (3,'657','Valeurs comptables des immobilisations incorporelles et corporelles cédées',p_valeur_brute-p_amortissements,0),
    (4,p_compte_depreciation,'Dépréciations de l’immobilisation',p_depreciation,0),
    (5,'7816','Reprises sur dépréciations des immobilisations',0,p_depreciation),
    (6,'462','Créances sur cessions d’immobilisations',p_prix_ht+p_tva,0),
    (7,'757','Produits des cessions d’immobilisations incorporelles et corporelles',0,p_prix_ht),
    (8,'44571','TVA collectée',0,p_tva)
  ), intitules as (
    select l.compte,max(l.intitule) intitule
    from public.compta_ecritures_validees v, jsonb_to_recordset(v.lignes) l(compte text,intitule text)
    where v.exercice_id = p_exercice and l.compte in (select m.compte from mouvement m)
    group by l.compte
  )
  select jsonb_agg(jsonb_build_object('compte',m.compte,'intitule',coalesce(i.intitule,m.intitule),
    'debit',m.debit,'credit',m.credit) order by m.ordre) into lignes
  from mouvement m left join intitules i on i.compte=m.compte
  where m.debit > 0 or m.credit > 0;

  perform support_interne.valider_compta(e,p_id,'OD',p_jour,p_jour_piece,p_piece,p_document,btrim(p_libelle),lignes,null);
  if precedent.ecriture_id is null then
    insert into public.compta_sorties_immobilisations(ecriture_id,exercice_id,organization_id,reference_actif,nature,
      compte,valeur_brute,amortissements,depreciation,prix_ht,tva)
    values(p_id,p_exercice,p_org,code_actif,p_nature,p_compte,p_valeur_brute,p_amortissements,p_depreciation,p_prix_ht,p_tva);
  end if;
  return p_id;
end;
$$;
revoke all on function public.comptabiliser_sortie_immobilisation(uuid,uuid,uuid,date,date,text,uuid,text,text,text,text,text,text,bigint,bigint,bigint,bigint,bigint,boolean)
  from public, anon, authenticated;
grant execute on function public.comptabiliser_sortie_immobilisation(uuid,uuid,uuid,date,date,text,uuid,text,text,text,text,text,text,bigint,bigint,bigint,bigint,bigint,boolean)
  to authenticated;
