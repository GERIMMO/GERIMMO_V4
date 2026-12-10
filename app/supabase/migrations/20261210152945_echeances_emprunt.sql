-- Un prélèvement ventilé s'enregistre dans le même journal et la même transaction fiscale.
create table public.echeances_emprunt (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lot_id uuid references public.lots(id) on delete set null,
  document_id uuid references public.documents(id) on delete set null,
  auteur uuid references public.accounts(id) on delete set null,
  jour date not null,
  capital_cents bigint not null check (capital_cents >= 0),
  interets_cents bigint not null check (interets_cents >= 0),
  assurance_cents bigint not null check (assurance_cents >= 0),
  assurance_deductible boolean not null,
  reference_piece text not null,
  cree_le timestamptz not null default now(),
  unique (id, organization_id)
);
create index echeances_emprunt_org_idx on public.echeances_emprunt(organization_id, jour);
create index echeances_emprunt_doc_idx on public.echeances_emprunt(document_id);
create index echeances_emprunt_lot_idx on public.echeances_emprunt(lot_id);
create index echeances_emprunt_auteur_idx on public.echeances_emprunt(auteur);

alter table public.echeances_emprunt enable row level security;
revoke all on public.echeances_emprunt from public, anon, authenticated;
grant select on public.echeances_emprunt to authenticated;
create policy echeances_emprunt_lecture on public.echeances_emprunt for select to authenticated
  using (organization_id in (
    select m.organization_id from public.memberships m
    where m.account_id = (select auth.uid()) and m.role = 'proprietaire_direct' and m.status = 'active'
  ));
create trigger abonnement_echeances_emprunt before insert on public.echeances_emprunt
  for each row execute function public.refuser_ecriture_si_fermee();
create trigger traversee_lecture_seule before insert on public.echeances_emprunt
  for each row execute function support_interne.garder_ecriture_traversee();

alter table public.ecritures add column echeance_emprunt_id uuid;
alter table public.ecritures add constraint ecritures_echeance_meme_espace
  foreign key (echeance_emprunt_id, organization_id) references public.echeances_emprunt(id, organization_id);
create index ecritures_echeance_emprunt_idx on public.ecritures(echeance_emprunt_id) where echeance_emprunt_id is not null;

-- Les seules valeurs signifiant « déductible » viennent de la confirmation et de la pièce du propriétaire.
create function public.enregistrer_echeance_emprunt(
  p_org uuid, p_id uuid, p_lot uuid, p_document uuid, p_jour date, p_total bigint, p_capital bigint,
  p_interets bigint, p_assurance bigint, p_assurance_deductible boolean, p_reference text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  deja public.echeances_emprunt;
  ligne record;
  ecriture uuid;
  reference_piece text := btrim(coalesce(p_reference, ''));
begin
  if auth.uid() is null or not exists (
    select 1 from public.memberships m join public.organizations o on o.id = m.organization_id
    where m.account_id = auth.uid() and m.organization_id = p_org and m.role = 'proprietaire_direct'
      and m.status = 'active' and o.type = 'proprietaire_direct'
  ) then raise exception 'Accès refusé'; end if;
  if p_id is null or p_jour is null or not isfinite(p_jour) or p_jour < date '1990-01-01'
    or p_jour > (now() at time zone 'Europe/Paris')::date then raise exception 'Vérifiez la date du prélèvement'; end if;
  if p_total is null or p_total not between 1 and 999999999
    or p_capital is null or p_capital not between 0 and p_total or p_interets is null or p_interets not between 0 and p_total
    or p_assurance is null or p_assurance not between 0 and p_total or p_total <> p_capital + p_interets + p_assurance
    or p_assurance_deductible is null then raise exception 'Les trois parts doivent donner le montant prélevé au centime près'; end if;
  if length(reference_piece) not between 3 and 250 then raise exception 'Indiquez la référence de l’amortissement ou du relevé de prêt'; end if;

  perform pg_advisory_xact_lock(hashtextextended('echeance-emprunt:' || p_id::text, 0));
  select * into deja from public.echeances_emprunt where id = p_id;
  if found then
    if (deja.organization_id, deja.lot_id, deja.document_id, deja.jour, deja.capital_cents, deja.interets_cents,
      deja.assurance_cents, deja.assurance_deductible, deja.reference_piece)
      is not distinct from (p_org,p_lot,p_document,p_jour,p_capital,p_interets,p_assurance,p_assurance_deductible,reference_piece) then
      return p_id;
    end if;
    raise exception 'Cette saisie a déjà été enregistrée. Rechargez la page';
  end if;

  if not exists (
    select 1 from public.lots l where l.id = p_lot and l.organization_id = p_org
  ) then raise exception 'Choisissez un logement de cet espace'; end if;
  if not exists (
    select 1 from public.documents d join public.document_liens l on l.document_id = d.id and l.organization_id = d.organization_id
    where d.id = p_document and d.organization_id = p_org and d.storage_path is not null and d.purged_at is null
      and d.type = 'autre' and d.partage_le is null and l.entite = 'lot' and l.entite_id = p_lot
  ) then raise exception 'Choisissez un justificatif privé rattaché à ce logement'; end if;
  if not exists (
    select 1 from public.fiscal_exercices_lots f, jsonb_to_recordset(f.periodes) as p(debut date, fin date, regime text)
    where f.organization_id = p_org and f.lot_id = p_lot and f.annee = extract(year from p_jour)
      and f.version = (select max(x.version) from public.fiscal_exercices_lots x where x.lot_id = f.lot_id and x.annee = f.annee)
      and p_jour between p.debut and p.fin and p.regime = 'nu'
  ) then raise exception 'Confirmez d’abord la période fiscale de location nue du logement'; end if;

  insert into public.echeances_emprunt(id, organization_id, lot_id, document_id, auteur, jour,
    capital_cents, interets_cents, assurance_cents, assurance_deductible, reference_piece)
    values(p_id,p_org,p_lot,p_document,auth.uid(),p_jour,p_capital,p_interets,p_assurance,p_assurance_deductible,reference_piece);
  for ligne in select * from (values
    ('Capital remboursé', p_capital, false), ('Intérêts d’emprunt', p_interets, true),
    ('Assurance de prêt', p_assurance, p_assurance_deductible)
  ) parts(categorie, centimes, deductible) where centimes > 0
  loop
    insert into public.ecritures(organization_id,lot_id,categorie,sens,montant,date_piece,date_imputation,libelle,echeance_emprunt_id)
      values(p_org,p_lot,ligne.categorie,'depense',ligne.centimes::numeric/100,p_jour,p_jour,'Échéance d’emprunt',p_id)
      returning id into ecriture;
    perform public.qualifier_ecriture_fiscale(ecriture, case when ligne.deductible then 'deductible' else 'non_deductible' end,
      case when ligne.deductible then '250' else null end, reference_piece, null, null, p_lot);
  end loop;
  return p_id;
end;
$$;
revoke all on function public.enregistrer_echeance_emprunt(uuid,uuid,uuid,uuid,date,bigint,bigint,bigint,bigint,boolean,text) from public, anon, authenticated;
grant execute on function public.enregistrer_echeance_emprunt(uuid,uuid,uuid,uuid,date,bigint,bigint,bigint,bigint,boolean,text) to authenticated;
