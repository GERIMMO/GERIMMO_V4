-- Trois flux s'enregistrent sur la facture : bailleur vers artisan, locataire vers artisan,
-- et locataire vers bailleur. Seuls les deux premiers soldent la facture de l'artisan.
create table if not exists public.intervention_facture_parts_locataires (
  facture_id uuid not null,
  organization_id uuid not null,
  bail_id uuid not null references public.baux(id),
  montant_cents bigint not null check (montant_cents >= 0),
  justification text not null check (length(btrim(justification)) between 6 and 200),
  version integer not null check (version > 0),
  primary key (facture_id, organization_id),
  foreign key (facture_id, organization_id) references public.intervention_factures(id, organization_id)
);
create index if not exists intervention_facture_parts_locataires_org_idx on public.intervention_facture_parts_locataires(organization_id);
create index if not exists intervention_facture_parts_locataires_bail_idx on public.intervention_facture_parts_locataires(bail_id);
alter table public.intervention_facture_parts_locataires enable row level security;
revoke all on public.intervention_facture_parts_locataires from public, anon, authenticated;
grant select on public.intervention_facture_parts_locataires to authenticated;
drop policy if exists intervention_facture_parts_locataires_lecture on public.intervention_facture_parts_locataires;
create policy intervention_facture_parts_locataires_lecture on public.intervention_facture_parts_locataires for select to authenticated
  using (organization_id in (select public.org_ids_avec_roles(
    array['admin_agence', 'agent', 'proprietaire_direct']::public.membership_role[]))
    and exists (select 1 from public.intervention_factures f
      where f.id = facture_id and not public.intervention_hors_portefeuille(f.organization_id, f.intervention_id)));
drop trigger if exists abonnement_intervention_facture_parts_locataires on public.intervention_facture_parts_locataires;
create trigger abonnement_intervention_facture_parts_locataires before insert or update or delete
  on public.intervention_facture_parts_locataires for each row execute function public.refuser_ecriture_si_fermee();
drop trigger if exists diagnostic_artisan_lecture on public.intervention_facture_parts_locataires;
create trigger diagnostic_artisan_lecture before insert or update or delete
  on public.intervention_facture_parts_locataires for each row execute function public.refuser_mutation_diagnostic_artisan();
drop trigger if exists traversee_lecture_seule on public.intervention_facture_parts_locataires;
create trigger traversee_lecture_seule before insert or update or delete
  on public.intervention_facture_parts_locataires for each row execute function support_interne.garder_ecriture_traversee();

alter table public.intervention_facture_reglements
  add column if not exists nature text not null default 'bailleur',
  alter column ecriture_id drop not null;

alter table public.intervention_facture_reglements
  drop constraint if exists intervention_facture_reglements_retrait,
  drop constraint if exists intervention_facture_reglements_nature;
alter table public.intervention_facture_reglements
  add constraint intervention_facture_reglements_nature check (
    (nature = 'locataire' and ecriture_id is null) or
    (nature in ('bailleur', 'remboursement') and ecriture_id is not null)
  ),
  add constraint intervention_facture_reglements_retrait check (
    (retire_le is null and retire_par is null and retrait_motif is null and contre_ecriture_id is null)
    or (retire_le is not null and retire_par is not null and retrait_motif is not null
      and length(btrim(retrait_motif)) between 1 and 4000
      and ((nature = 'locataire' and contre_ecriture_id is null) or (nature <> 'locataire' and contre_ecriture_id is not null)))
  );

-- Préserver les preuves, garde-fous et droits des fonctions existantes.
create or replace function pg_temp.adapter_facture(p_code regprocedure, variadic p_changements text[])
returns void language plpgsql set search_path = '' as $$
declare definition text := pg_get_functiondef(p_code); i integer;
begin
  for i in 1 .. cardinality(p_changements) by 2 loop
    if strpos(definition, p_changements[i + 1]) > 0 then continue; end if;
    if strpos(definition, p_changements[i]) = 0 then raise exception 'Définition inattendue de %, changement %', p_code, i; end if;
    definition := replace(definition, p_changements[i], p_changements[i + 1]);
  end loop;
  execute definition;
end $$;

select pg_temp.adapter_facture('public.etat_facture_intervention(uuid)',
  'where g.retire_le is null', 'where g.retire_le is null and g.nature <> ''remboursement''');
select pg_temp.adapter_facture('public.relance_etat_facture(uuid)',
  'where g.retire_le is null', 'where g.retire_le is null and g.nature <> ''remboursement''');
select pg_temp.adapter_facture('public.mes_reglements_factures_artisan()',
  'where r.facture_id = f.id and r.retire_le is null', 'where r.facture_id = f.id and r.retire_le is null and r.nature <> ''remboursement''');
select pg_temp.adapter_facture('public.enregistrer_reglement_facture(uuid,uuid,bigint,date,text,text,uuid)',
  'where r.facture_id = f.id and r.retire_le is null', 'where r.facture_id = f.id and r.retire_le is null and r.nature <> ''remboursement''');
select pg_temp.adapter_facture('public.retirer_reglement_facture(uuid,uuid,text)',
  'where g.facture_id = f.id and g.retire_le is null', 'where g.facture_id = f.id and g.retire_le is null and g.nature <> ''remboursement''',
  '  select * into e from public.ecritures where id = r.ecriture_id;',
  $$  if r.nature = 'bailleur' and
    (select coalesce(sum(g.montant_cents) filter (where g.nature = 'remboursement'), 0)
          > coalesce(sum(g.montant_cents) filter (where g.nature = 'bailleur' and g.id <> r.id), 0)
     from public.intervention_facture_reglements g where g.facture_id = f.id and g.retire_le is null)
  then
    raise exception 'Retirez d''abord les remboursements qui dépasseraient les avances du bailleur.';
  end if;
  if r.ecriture_id is not null then
    select * into e from public.ecritures where id = r.ecriture_id;$$,
  $$  if not found then
    raise exception 'L''écriture de ce règlement est introuvable : le retrait est impossible.';
  end if;$$,
  $$    if not found then
      raise exception 'L''écriture de ce règlement est introuvable : le retrait est impossible.';
    end if;
  end if;$$,
  $$  -- La contre-écriture : sens inversé, même montant, même lot, datée du jour de Paris, motif obligatoire.
  insert into public.ecritures$$,
  $$  -- Contre-écriture uniquement pour un flux passé au journal du bailleur.
  if r.ecriture_id is not null then
    insert into public.ecritures$$,
  $$  returning id into v_contre;$$, $$    returning id into v_contre;
  end if;$$,
  $$  insert into public.incident_evenements (organization_id, incident_id, type, acteur_account_id, details)
  values (p_org, i.id, 'reglement_retire', (select auth.uid()),
          jsonb_build_object('facture_id', f.id, 'reglement_id', r.id, 'numero', f.numero,
                             'montant_cents', r.montant_cents, 'date_reglement', r.date_reglement, 'moyen', r.moyen,
                             'motif', v_motif, 'total_regle_cents', v_regle, 'montant_ttc_cents', f.montant_ttc_cents));$$,
  $$  if r.nature <> 'remboursement' then
    insert into public.incident_evenements (organization_id, incident_id, type, acteur_account_id, details)
    values (p_org, i.id, 'reglement_retire', (select auth.uid()),
            jsonb_build_object('facture_id', f.id, 'reglement_id', r.id, 'numero', f.numero,
                               'montant_cents', r.montant_cents, 'date_reglement', r.date_reglement, 'moyen', r.moyen,
                               'motif', v_motif, 'total_regle_cents', v_regle, 'montant_ttc_cents', f.montant_ttc_cents));
  end if;$$,
  'return v_contre;', 'return coalesce(v_contre, r.id);');

create or replace function public.suivre_part_locataire_facture(
  p_org uuid, p_facture uuid, p_operation text, p_montant_cents bigint, p_justification text,
  p_date date, p_moyen text, p_cle_envoi uuid, p_version integer
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  f public.intervention_factures%rowtype;
  i public.incidents%rowtype;
  s public.intervention_facture_parts_locataires%rowtype;
  v_direct bigint; v_bailleur bigint; v_rembourse bigint;
  v_ecriture uuid; v_reglement uuid;
  v_justification text := nullif(btrim(coalesce(p_justification, '')), '');
begin
  if (select auth.uid()) is null or not (p_org in (select public.org_ids_avec_roles(
      array['admin_agence', 'agent', 'proprietaire_direct']::public.membership_role[]))) then
    raise exception 'Accès refusé';
  end if;
  -- Même verrou que les règlements existants. L'avance, la part et le remboursement sont contrôlés ensemble.
  select * into f from public.intervention_factures where id = p_facture and organization_id = p_org for update;
  if not found or public.intervention_hors_portefeuille(p_org, f.intervention_id) then raise exception 'Accès refusé'; end if;
  select inc.* into i from public.incidents inc join public.incident_interventions iv on iv.incident_id = inc.id
    where iv.id = f.intervention_id and inc.organization_id = p_org for share of inc;
  if not found then raise exception 'Accès refusé'; end if;
  if f.validee_le is null or f.refusee_le is not null or i.bail_id is null
    or i.imputation is null or i.imputation::text not in ('locataire', 'degradation_fautive')
    or i.imputation_contestee_le is not null then
    raise exception 'Ce suivi demande une facture validée, un bail rattaché et une imputation au locataire confirmée sans contestation en cours.';
  end if;
  if p_montant_cents is null or p_montant_cents < 0 or p_montant_cents > f.montant_ttc_cents
    or v_justification is null or length(v_justification) not between 6 and 200 then
    raise exception 'Vérifiez le montant et indiquez la référence du justificatif (6 à 200 caractères).';
  end if;
  select * into s from public.intervention_facture_parts_locataires where facture_id = f.id;
  if found and s.bail_id <> i.bail_id then
    raise exception 'Le bail a changé depuis la confirmation de cette part. Vérifiez le dossier de l''incident.';
  end if;
  select coalesce(sum(r.montant_cents) filter (where r.nature = 'locataire'), 0),
         coalesce(sum(r.montant_cents) filter (where r.nature = 'bailleur'), 0),
         coalesce(sum(r.montant_cents) filter (where r.nature = 'remboursement'), 0)
    into v_direct, v_bailleur, v_rembourse
    from public.intervention_facture_reglements r where r.facture_id = f.id and r.retire_le is null;
  if p_operation = 'part' then
    if p_version is distinct from coalesce(s.version, 0) then
      raise exception 'Le montant à la charge du locataire a changé. Rechargez la facture avant de le modifier.';
    end if;
    if p_montant_cents < v_direct + v_rembourse then
      raise exception 'La part du locataire ne peut pas être inférieure à ses règlements déjà déclarés.';
    end if;
    insert into public.intervention_facture_parts_locataires
      (facture_id, organization_id, bail_id, montant_cents, justification, version)
      values (f.id, p_org, i.bail_id, p_montant_cents, v_justification, 1)
      on conflict (facture_id, organization_id) do update set montant_cents = excluded.montant_cents, justification = excluded.justification,
        version = public.intervention_facture_parts_locataires.version + 1;
    insert into public.audit_log(account_id, organization_id, action, details)
      values ((select auth.uid()), p_org, 'facture_part_locataire_confirmee',
        jsonb_build_object('facture_id', f.id, 'bail_id', i.bail_id, 'ancienne_part', s.montant_cents,
                           'nouvelle_part', p_montant_cents, 'justification', v_justification));
    return f.id;
  end if;
  if p_operation is null or p_operation not in ('locataire', 'remboursement') or p_montant_cents <= 0
    or p_date is null or p_date > public.aujourdhui_paris()
    or p_moyen is null or p_moyen not in ('virement','cheque','especes','carte','autre') or p_cle_envoi is null then
    raise exception 'Vérifiez le montant, la date et le moyen de règlement.';
  end if;
  if exists (select 1 from public.intervention_facture_reglements r where r.facture_id = f.id and r.cle_envoi = p_cle_envoi) then
    raise exception 'Ce règlement est déjà enregistré (cle_envoi).' using errcode = 'unique_violation';
  end if;
  if s.montant_cents is null then raise exception 'Confirmez d''abord le montant à la charge du locataire.'; end if;
  if p_montant_cents > s.montant_cents - v_direct - v_rembourse then
    raise exception 'Le montant dépasse le reste à charge du locataire.';
  end if;
  if p_operation = 'locataire' then
    if p_montant_cents > f.montant_ttc_cents - v_bailleur - v_direct then
      raise exception 'Le montant dépasse le reste dû à l''artisan.';
    end if;
  else
    if p_montant_cents > v_bailleur - v_rembourse then raise exception 'Le montant dépasse l''avance restant à rembourser.'; end if;
    -- Recette distincte d'un loyer. Le justificatif et la qualification fiscale restent au dossier.
    insert into public.ecritures (organization_id, lot_id, categorie, sens, montant, date_piece, date_imputation, libelle)
      values (p_org, i.lot_id, 'remboursement_incident', 'recette', p_montant_cents::numeric / 100, p_date,
              public.aujourdhui_paris(), 'Remboursement facture n° ' || f.numero || ' — incident ' || i.numero)
      returning id into v_ecriture;
  end if;
  insert into public.intervention_facture_reglements
    (organization_id, facture_id, nature, montant_cents, date_reglement, moyen, reference, ecriture_id, cle_envoi, cree_par)
    values (p_org, f.id, p_operation, p_montant_cents, p_date, p_moyen, v_justification, v_ecriture, p_cle_envoi, (select auth.uid()))
    returning id into v_reglement;
  if p_operation = 'locataire' and v_bailleur + v_direct + p_montant_cents = f.montant_ttc_cents then
    update public.intervention_factures set reglee_le =
      (select max(r.date_reglement) from public.intervention_facture_reglements r
       where r.facture_id = f.id and r.retire_le is null and r.nature <> 'remboursement')
      where id = f.id;
  end if;
  insert into public.audit_log(account_id, organization_id, action, details)
    values ((select auth.uid()), p_org, 'facture_reglement_locataire_enregistre',
      jsonb_build_object('facture_id', f.id, 'bail_id', i.bail_id, 'reglement_id', v_reglement, 'nature', p_operation,
                         'ecriture_id', v_ecriture, 'montant_cents', p_montant_cents, 'date_reglement', p_date));
  return v_reglement;
end $$;
revoke all on function public.suivre_part_locataire_facture(uuid,uuid,text,bigint,text,date,text,uuid,integer) from public, anon;
grant execute on function public.suivre_part_locataire_facture(uuid,uuid,text,bigint,text,date,text,uuid,integer) to authenticated;

drop function pg_temp.adapter_facture(regprocedure,text[]);
