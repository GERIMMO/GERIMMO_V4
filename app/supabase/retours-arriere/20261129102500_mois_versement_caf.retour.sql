-- Jouer après retour du code. La colonne reste dormante pour préserver les mois déjà confirmés et permettre le rejeu.
-- Aucun encaissement ni justificatif existant n’est effacé.
do $retour$
begin
  if not exists (
    select 1 from pg_catalog.pg_attribute
    where attrelid = 'public.encaissements'::regclass and attname = 'mois_caf' and not attisdropped
  ) then
    return;
  end if;
  lock table public.encaissements in share row exclusive mode;
  if exists (select 1 from public.encaissements where mois_caf is not null) then
    raise exception 'Retour refusé : des versements CAF sont déjà rattachés à leur mois. Corriger en avant pour conserver les quittances et les preuves.';
  end if;
  execute $instruction$
drop trigger if exists aide_quittances_deja_envoyees on public.encaissements;
drop function if exists public.tracer_repartition_aide_quittances();
drop function if exists public.rattacher_versement_caf(uuid,uuid,uuid,date);
drop trigger if exists encaissements_mois_caf on public.encaissements;
drop function if exists public.verifier_mois_versement_caf();

create or replace function public.etat_loyers_bail_brut(p_bail uuid)
 returns table(appel_id uuid, periode date, date_echeance date, montant_du numeric, cumul_du numeric, montant_couvert numeric, statut text)
 language sql
 stable security definer
 set search_path to ''
as $function$
  with b as (
    select id, organization_id, date_trunc('month', date_fin)::date as mois_fin from public.baux where id = p_bail
  ), a0 as (
    select al.id, al.periode, al.date_echeance,
      (b.mois_fin is not null and al.periode > b.mois_fin) as non_du,
      case when b.mois_fin is not null and al.periode > b.mois_fin then 0 else al.montant_du end as montant_du
    from public.appels_loyer al join b on b.id = al.bail_id
    where al.organization_id = b.organization_id
  ), a as (
    select a0.*,
      sum(a0.montant_du) over (order by a0.periode rows between unbounded preceding and current row) as cumul_du
    from a0
  ), tot as (
    select coalesce(sum(e.montant), 0) as encaisse
    from public.encaissements e join b on b.id = e.bail_id
    where e.organization_id = b.organization_id
  )
  select
    a.id, a.periode, a.date_echeance, a.montant_du, a.cumul_du,
    round(least(a.montant_du, greatest(0, tot.encaisse - (a.cumul_du - a.montant_du))), 2) as montant_couvert,
    case
      when a.non_du then 'non_du'
      when tot.encaisse >= a.cumul_du then 'paye'
      when tot.encaisse > (a.cumul_du - a.montant_du) then 'partiel'
      when a.date_echeance < public.aujourdhui_paris() then 'impaye'
      else 'attendu'
    end as statut
  from a, tot
  order by a.periode;
$function$;
comment on function public.etat_loyers_bail_brut(uuid) is
  'Imputation des encaissements du plus ancien terme au plus récent ; un terme d''un mois postérieur à la fin du bail n''est pas dû (montant_du 0, statut non_du, aucun règlement imputé).';
revoke execute on function public.etat_loyers_bail_brut(uuid) from public, anon, authenticated;

-- Rétablir la lecture JSON précédente, sans toucher aux protections du document.
do $migration$
declare
  definition text := pg_get_functiondef('public.quittance_document(uuid)'::regprocedure);
  avant text := $sql$'montant', e.montant, 'created_at', e.created_at)$sql$;
  apres text := $sql$'montant', e.montant, 'created_at', e.created_at)
                       || case when e.mois_caf is null then '{}'::jsonb else jsonb_build_object('mois_caf', e.mois_caf) end$sql$;
begin
  if position(apres in definition) = 0 and position(avant in definition) > 0 then return; end if;
  if (length(definition) - length(replace(definition, apres, ''))) <> length(apres) then
    raise exception 'quittance_document : ventilation des encaissements inattendue.';
  end if;
  execute replace(definition, apres, avant);
end $migration$;

create or replace function public.capturer_composantes_fiscales()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare origine public.fiscal_encaissements_composantes; enc public.encaissements;
 a record; avant numeric; cumul numeric:=0; gauche numeric; droite numeric;
 hc numeric:=0; ch numeric:=0; affecte numeric:=0; part numeric; partch numeric;
 details jsonb:='[]';
 v_fin date; m record; du numeric; du_hc numeric; du_ch numeric;
begin
 if new.contre_ecriture_de is not null then
  select * into origine from public.fiscal_encaissements_composantes where ecriture_id=new.contre_ecriture_de;
  if found then
   insert into public.fiscal_encaissements_composantes(ecriture_id,organization_id,loyer_hc,charges,non_ventile,appels,version_regle)
   values(new.id,new.organization_id,origine.loyer_hc,origine.charges,origine.non_ventile,origine.appels,origine.version_regle);
  end if;
  return new;
 end if;
 -- Sixième relecture du 28/10 : la restitution d'un trop-perçu porte la part de loyer et de charges ventilée en trop.
 if new.categorie='trop_percu_restitue' and new.sens='depense' and new.bail_id is not null then
  perform public.capturer_correction_trop_percu(new.id);
  return new;
 end if;
 if new.encaissement_id is null or new.categorie<>'loyer' or new.sens<>'recette' then return new; end if;
 select * into enc from public.encaissements where id=new.encaissement_id and organization_id=new.organization_id;
 if not found then return new; end if;
 perform 1 from public.baux where id=enc.bail_id for update;
 select date_trunc('month', b.date_fin)::date into v_fin from public.baux b where b.id=enc.bail_id;
 -- X11 (FIN-09) v2 : « avant » ignore les encaissements qui attendent leur tour, c'est-à-dire ceux de la
 -- MÊME instruction (xmin et cmin identiques) pas encore captés ; aucun horodatage n'est lu. Migration 20261014420000.
 select coalesce(sum(o.montant),0) into avant
   from public.encaissements o
   cross join (select e.xmin as x, e.cmin as c from public.encaissements e where e.id=enc.id) me
   cross join (select n.xmin as x, n.cmin as c from public.ecritures n where n.id=new.id) mn
  where o.bail_id=enc.bail_id and o.organization_id=enc.organization_id and o.id<>enc.id
    and (exists(select 1 from public.ecritures x
                join public.fiscal_encaissements_composantes c on c.ecriture_id=x.id
                where x.encaissement_id=o.id and x.contre_ecriture_de is null)
         or not ((o.xmin=me.x and o.cmin=me.c)
                 or exists(select 1 from public.ecritures y
                           where y.encaissement_id=o.id and y.categorie='loyer' and y.sens='recette'
                             and y.xmin=mn.x and y.cmin=mn.c)));
 for a in select * from public.appels_loyer where bail_id=enc.bail_id and organization_id=enc.organization_id order by periode,id loop
  -- Un terme d'un mois postérieur à la fin du bail n'est pas dû : rien ne s'y impute (section 8).
  if v_fin is not null and a.periode > v_fin then continue; end if;
  if a.montant_du<=0 or a.loyer_hc<0 or a.charges<0 or a.montant_du<>a.loyer_hc+a.charges then
   -- Un appel incohérent n'autorise jamais une ventilation inventée.
   cumul:=cumul+greatest(a.montant_du,0); continue;
  end if;
  -- Le terme du mois de fin compte pour son montant dû, recalculé sur sa base (section 7).
  if v_fin is not null and a.periode = v_fin and a.base_loyer_hc is not null and a.base_charges is not null then
   select * into m from public.montants_appel_loyer(enc.bail_id, a.periode, a.base_loyer_hc, a.base_charges);
   du_hc:=m.loyer_hc; du_ch:=m.charges;
  else
   du_hc:=a.loyer_hc; du_ch:=a.charges;
  end if;
  du:=du_hc+du_ch;
  if du<=0 then continue; end if;
  gauche:=least(du,greatest(0,avant-cumul));
  droite:=least(du,greatest(0,avant+new.montant-cumul));
  part:=droite-gauche;
  if part>0 then
   partch:=round(droite*du_ch/du,2)-round(gauche*du_ch/du,2);
   hc:=hc+part-partch; ch:=ch+partch; affecte:=affecte+part;
   details:=details||jsonb_build_array(jsonb_build_object('appel_id',a.id,'periode',a.periode,'loyer_hc_appel',a.loyer_hc,'charges_appel',a.charges,'montant_du',du,'montant_appele',a.montant_du,'couvert_avant',gauche,'couvert_apres',droite,'loyer_hc',part-partch,'charges',partch));
  end if;
  cumul:=cumul+du;
 end loop;
 insert into public.fiscal_encaissements_composantes(ecriture_id,organization_id,loyer_hc,charges,non_ventile,appels)
 values(new.id,new.organization_id,hc,ch,round(new.montant-affecte,2),details);
 return new;
end $function$;
revoke execute on function public.capturer_composantes_fiscales() from public, anon, authenticated;

select public.fermer_fonctions_a_anon();
$instruction$;
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version='20261129102500';
  end if;
  perform pg_notify('pgrst', 'reload schema');
end $retour$;
