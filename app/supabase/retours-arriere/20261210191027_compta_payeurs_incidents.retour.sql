-- Le retour SQL est limité aux bases sans part confirmée ni règlement du locataire.
create or replace function pg_temp.restaurer_facture(p_code regprocedure, variadic p_changements text[])
returns void language plpgsql set search_path = '' as $$
declare definition text := pg_get_functiondef(p_code); i integer;
begin
  for i in 1 .. cardinality(p_changements) by 2 loop
    if strpos(definition, p_changements[i]) = 0 then raise exception 'Définition inattendue de %, changement %', p_code, i; end if;
    definition := replace(definition, p_changements[i], p_changements[i + 1]);
  end loop;
  execute definition;
end $$;

do $retour$
begin
  if to_regclass('public.intervention_facture_parts_locataires') is null then
    return;
  end if;
  perform set_config('lock_timeout', '5s', true);
  lock table public.intervention_facture_reglements, public.intervention_facture_parts_locataires in access exclusive mode;
  if exists (select 1 from public.intervention_facture_parts_locataires)
    or exists (select 1 from public.intervention_facture_reglements where nature <> 'bailleur') then
    raise exception 'Le suivi du locataire contient des données : conservez la migration et l’historique.';
  end if;

  perform pg_temp.restaurer_facture('public.retirer_reglement_facture(uuid,uuid,text)',
  'return coalesce(v_contre, r.id);',
  'return v_contre;',
  $$  if r.nature <> 'remboursement' then
    insert into public.incident_evenements (organization_id, incident_id, type, acteur_account_id, details)
    values (p_org, i.id, 'reglement_retire', (select auth.uid()),
            jsonb_build_object('facture_id', f.id, 'reglement_id', r.id, 'numero', f.numero,
                               'montant_cents', r.montant_cents, 'date_reglement', r.date_reglement, 'moyen', r.moyen,
                               'motif', v_motif, 'total_regle_cents', v_regle, 'montant_ttc_cents', f.montant_ttc_cents));
  end if;$$,
  $$  insert into public.incident_evenements (organization_id, incident_id, type, acteur_account_id, details)
  values (p_org, i.id, 'reglement_retire', (select auth.uid()),
          jsonb_build_object('facture_id', f.id, 'reglement_id', r.id, 'numero', f.numero,
                             'montant_cents', r.montant_cents, 'date_reglement', r.date_reglement, 'moyen', r.moyen,
                             'motif', v_motif, 'total_regle_cents', v_regle, 'montant_ttc_cents', f.montant_ttc_cents));$$,
  $$    returning id into v_contre;
  end if;$$,
  $$  returning id into v_contre;$$,
  $$  -- Contre-écriture uniquement pour un flux passé au journal du bailleur.
  if r.ecriture_id is not null then
    insert into public.ecritures$$,
  $$  -- La contre-écriture : sens inversé, même montant, même lot, datée du jour de Paris, motif obligatoire.
  insert into public.ecritures$$,
  $$    if not found then
      raise exception 'L''écriture de ce règlement est introuvable : le retrait est impossible.';
    end if;
  end if;$$,
  $$  if not found then
    raise exception 'L''écriture de ce règlement est introuvable : le retrait est impossible.';
  end if;$$,
  $$  if r.nature = 'bailleur' and
    (select coalesce(sum(g.montant_cents) filter (where g.nature = 'remboursement'), 0)
          > coalesce(sum(g.montant_cents) filter (where g.nature = 'bailleur' and g.id <> r.id), 0)
     from public.intervention_facture_reglements g where g.facture_id = f.id and g.retire_le is null)
  then
    raise exception 'Retirez d''abord les remboursements qui dépasseraient les avances du bailleur.';
  end if;
  if r.ecriture_id is not null then
    select * into e from public.ecritures where id = r.ecriture_id;$$,
  '  select * into e from public.ecritures where id = r.ecriture_id;',
  'where g.facture_id = f.id and g.retire_le is null and g.nature <> ''remboursement''',
  'where g.facture_id = f.id and g.retire_le is null');
  perform pg_temp.restaurer_facture('public.enregistrer_reglement_facture(uuid,uuid,bigint,date,text,text,uuid)',
  'where r.facture_id = f.id and r.retire_le is null and r.nature <> ''remboursement''',
  'where r.facture_id = f.id and r.retire_le is null');
  perform pg_temp.restaurer_facture('public.mes_reglements_factures_artisan()',
  'where r.facture_id = f.id and r.retire_le is null and r.nature <> ''remboursement''',
  'where r.facture_id = f.id and r.retire_le is null');
  perform pg_temp.restaurer_facture('public.relance_etat_facture(uuid)',
  'where g.retire_le is null and g.nature <> ''remboursement''',
  'where g.retire_le is null');
  perform pg_temp.restaurer_facture('public.etat_facture_intervention(uuid)',
  'where g.retire_le is null and g.nature <> ''remboursement''',
  'where g.retire_le is null');

  drop function public.suivre_part_locataire_facture(uuid,uuid,text,bigint,text,date,text,uuid,integer);
  drop table public.intervention_facture_parts_locataires;
  alter table public.intervention_facture_reglements
    drop constraint intervention_facture_reglements_retrait,
    drop constraint intervention_facture_reglements_nature,
    drop column nature,
    alter column ecriture_id set not null;
  alter table public.intervention_facture_reglements add constraint intervention_facture_reglements_retrait check (
    (retire_le is null and retire_par is null and retrait_motif is null and contre_ecriture_id is null)
    or (retire_le is not null and retire_par is not null and length(btrim(retrait_motif)) between 1 and 4000 and contre_ecriture_id is not null)
  );
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261210191027';
  end if;
end $retour$;

drop function pg_temp.restaurer_facture(regprocedure,text[]);
