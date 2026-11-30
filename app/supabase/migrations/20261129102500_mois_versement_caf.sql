-- Un encaissement CAF historique conserve sa valeur nulle. Aucun mois n’est déduit de la date de paiement.
alter table public.encaissements add column if not exists mois_caf date;
comment on column public.encaissements.mois_caf is
  'Premier jour du mois couvert par le virement CAF. Null sur les versements historiques ou hors CAF.';

create or replace function public.verifier_mois_versement_caf()
returns trigger language plpgsql set search_path='' as $$
declare
  du_mois numeric;
  caf_deja_rattachee numeric;
begin
  if new.mode is distinct from 'caf' then
    if new.mois_caf is not null then raise exception 'Le mois concerné est réservé aux aides CAF ou MSA.'; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.mode = 'caf' and old.mois_caf is null and new.mois_caf is null
     and new.bail_id = old.bail_id and new.organization_id = old.organization_id then
    return new;
  end if;
  if new.mois_caf is null or not isfinite(new.mois_caf) or extract(day from new.mois_caf) <> 1 then
    raise exception 'Choisissez le mois couvert par le versement CAF ou MSA.';
  end if;
  select a.montant_du into du_mois
  from public.appels_loyer a join public.baux b on b.id=a.bail_id and b.organization_id=a.organization_id
  where a.organization_id=new.organization_id and a.bail_id=new.bail_id and a.periode=new.mois_caf
    and a.montant_du > 0 and (b.date_fin is null or a.periode <= date_trunc('month',b.date_fin)::date);
  if not found then
    raise exception 'Le mois concerné doit correspondre à une échéance due de ce bail.';
  end if;
  -- Laisser l’index unique signaler un rejeu déjà enregistré, même si le mois est soldé.
  if tg_op = 'INSERT' and new.cle_envoi is not null and exists (
    select 1 from public.encaissements e where e.organization_id=new.organization_id and e.cle_envoi=new.cle_envoi
  ) then
    return new;
  end if;
  -- a_verrou_echeancier tient déjà le verrou du bail, y compris lorsque deux versements arrivent ensemble.
  select coalesce(sum(e.montant),0) into caf_deja_rattachee
  from public.encaissements e
  where e.organization_id=new.organization_id and e.bail_id=new.bail_id
    and e.mode='caf' and e.mois_caf=new.mois_caf and e.id is distinct from new.id;
  if new.montant > greatest(0, du_mois-caf_deja_rattachee) then
    raise exception 'Ce versement CAF ou MSA dépasse le montant encore attribuable à ce mois. Saisissez un versement par mois couvert.';
  end if;
  return new;
end $$;
revoke all on function public.verifier_mois_versement_caf() from public, anon, authenticated;
drop trigger if exists encaissements_mois_caf on public.encaissements;
create trigger encaissements_mois_caf before insert or update of mois_caf, mode, bail_id, organization_id, montant
on public.encaissements for each row execute function public.verifier_mois_versement_caf();

-- Seul le mois d’un paiement historique peut être renseigné. L’écriture,
-- le montant et la date du paiement d’origine restent inchangés.
create or replace function public.rattacher_versement_caf(p_org uuid, p_bail uuid, p_encaissement uuid, p_mois date)
returns void language plpgsql security definer set search_path='' as $$
declare
  versement public.encaissements%rowtype;
begin
  if auth.uid() is null or p_mois is null
     or not exists(select 1 from public.org_ids_avec_roles(
       array['admin_agence','agent','proprietaire_direct']::public.membership_role[]) x where x=p_org)
     or public.bail_hors_portefeuille(p_org,p_bail)
     or not coalesce(public.org_ecriture_ouverte(p_org),false) then
    raise exception 'Accès refusé.' using errcode='42501';
  end if;
  perform 1 from public.baux where id=p_bail and organization_id=p_org;
  if not found then raise exception 'Accès refusé.' using errcode='42501'; end if;
  select * into versement from public.encaissements
    where id=p_encaissement and bail_id=p_bail and organization_id=p_org and mode='caf' for update;
  if not found then raise exception 'Versement d’aide au logement introuvable.'; end if;
  if versement.mois_caf = p_mois then return; end if;
  if versement.mois_caf is not null then
    raise exception 'Le mois de ce versement est déjà renseigné.';
  end if;
  -- Comme lors d’un retrait, verrouiller la ligne avant le verrou du bail
  -- que le déclencheur de l’échéancier prend pour contrôler le cumul.
  update public.encaissements set mois_caf=p_mois where id=versement.id;
  insert into public.audit_log(account_id,organization_id,action,details)
    values(auth.uid(),p_org,'mois_aide_logement_rattache',jsonb_build_object(
      'bail_id',p_bail,'encaissement_id',versement.id,'mois',p_mois,'date_paiement',versement.date_paiement));
end $$;
revoke all on function public.rattacher_versement_caf(uuid,uuid,uuid,date) from public, anon, service_role;
grant execute on function public.rattacher_versement_caf(uuid,uuid,uuid,date) to authenticated;

-- Tracer les documents déjà transmis dont la ventilation peut être modifiée
-- par un versement fléché. Ne pas effacer la date d'envoi ni renvoyer de document.
create or replace function public.tracer_repartition_aide_quittances()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  versement public.encaissements%rowtype;
  documents_envoyes jsonb;
begin
  if tg_op = 'UPDATE' and (old.mois_caf,old.montant,old.date_paiement)
    is not distinct from (new.mois_caf,new.montant,new.date_paiement) then return null; end if;
  versement := case when tg_op='DELETE' then old else new end;
  if versement.mois_caf is null then return null; end if;
  select jsonb_agg(jsonb_build_object('id',q.id,'envoye_le',q.email_envoye_at,
    'periode',a.periode,'montant',q.montant) order by a.periode)
  into documents_envoyes
  from public.quittances q join public.appels_loyer a on a.id=q.appel_id and a.organization_id=q.organization_id
  where q.bail_id=versement.bail_id and q.organization_id=versement.organization_id and q.email_envoye_at is not null;
  if documents_envoyes is not null then
    insert into public.audit_log(account_id,organization_id,action,details)
      values(auth.uid(),versement.organization_id,'repartition_aide_quittances_a_verifier',jsonb_build_object(
        'bail_id',versement.bail_id,'operation',tg_op,'encaissement_id',versement.id,'documents',documents_envoyes));
  end if;
  return null;
end $$;
revoke all on function public.tracer_repartition_aide_quittances() from public, anon, authenticated, service_role;
drop trigger if exists aide_quittances_deja_envoyees on public.encaissements;
create trigger aide_quittances_deja_envoyees after insert or update or delete on public.encaissements
for each row execute function public.tracer_repartition_aide_quittances();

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
  ), paiements as (
    select e.mois_caf, sum(e.montant) as montant
    from public.encaissements e join b on b.id = e.bail_id
    where e.organization_id = b.organization_id
    group by e.mois_caf
  ), a1 as (
    select a0.*, least(a0.montant_du, coalesce(p.montant, 0)) as aide
    from a0 left join paiements p on p.mois_caf = a0.periode
  ), libres as (
    select coalesce((select sum(p.montant) from paiements p), 0)
      - coalesce((select sum(a1.aide) from a1), 0) as montant
  ), a as (
    select a1.*,
      sum(a1.montant_du) over w as cumul_du,
      coalesce(sum(a1.montant_du - a1.aide) over (order by a1.periode rows between unbounded preceding and 1 preceding), 0)
        as libres_deja_requis
    from a1
    window w as (order by a1.periode rows between unbounded preceding and current row)
  ), couverture as (
    select a.*,
      round(a.aide + least(a.montant_du - a.aide, greatest(0,
        libres.montant - a.libres_deja_requis)), 2)
      as couvert
    from a cross join libres
  )
  select a.id, a.periode, a.date_echeance, a.montant_du, a.cumul_du, a.couvert,
    case
      when a.non_du then 'non_du'
      when a.couvert >= a.montant_du then 'paye'
      when a.couvert > 0 then 'partiel'
      when a.date_echeance < public.aujourdhui_paris() then 'impaye'
      else 'attendu'
    end
  from couverture a
  order by a.periode;
$function$;
comment on function public.etat_loyers_bail_brut(uuid) is
  'L’aide CAF fléchée couvre d’abord son mois, dans la limite du dû. Son reliquat et les autres règlements couvrent ensuite les échéances du plus ancien terme au plus récent.';
revoke execute on function public.etat_loyers_bail_brut(uuid) from public, anon, authenticated;

-- Ajouter le renseignement au contrat de lecture existant, après ses contrôles.
-- La forme JSON est inchangée sans mois explicite, y compris dans les preuves d’e-mails antérieures.
do $migration$
declare
  definition text := pg_get_functiondef('public.quittance_document(uuid)'::regprocedure);
  avant text := $sql$'montant', e.montant, 'created_at', e.created_at)$sql$;
  apres text := $sql$'montant', e.montant, 'created_at', e.created_at)
                       || case when e.mois_caf is null then '{}'::jsonb else jsonb_build_object('mois_caf', e.mois_caf) end$sql$;
begin
  if position(apres in definition) > 0 then return; end if;
  if (length(definition) - length(replace(definition, avant, ''))) <> length(avant) then
    raise exception 'quittance_document : ventilation des encaissements inattendue.';
  end if;
  execute replace(definition, avant, apres);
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
 v_caf_flechee boolean; v_captures jsonb;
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
 -- Sur un bail utilisant le mois CAF, les autres versements ne doivent pas
 -- ventiler une seconde fois les mêmes charges. Relire le reste fiscal par
 -- échéance depuis les preuves conservées, sans réécrire aucune preuve.
 select enc.mois_caf is not null or exists (
   select 1 from public.encaissements p
   where p.bail_id=enc.bail_id and p.organization_id=enc.organization_id and p.mois_caf is not null
 ) into v_caf_flechee;
 if v_caf_flechee then
   select coalesce(jsonb_object_agg(t.appel_id, t.couvert), '{}'::jsonb)
     into v_captures
   from (
     select d->>'appel_id' as appel_id, sum((d->>'loyer_hc')::numeric + (d->>'charges')::numeric) as couvert
     from public.ecritures x join public.encaissements o on o.id=x.encaissement_id
       and o.bail_id=enc.bail_id and o.organization_id=enc.organization_id
     join public.fiscal_encaissements_composantes c on c.ecriture_id=x.id and c.organization_id=enc.organization_id
     cross join lateral jsonb_array_elements(c.appels) as d
     where x.bail_id=enc.bail_id and x.organization_id=enc.organization_id and x.id<>new.id
       and x.categorie='loyer' and x.sens='recette' and x.contre_ecriture_de is null
       and d->>'appel_id' is not null
     group by d->>'appel_id'
   ) t;
 else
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
 end if;
 -- La CAF reste rattachée à son mois pour le loyer. Pour la preuve fiscale uniquement,
 -- une couverture déjà captée libère le versement pour les autres termes réellement couverts.
 for a in
  select al.*, e.montant_couvert as couvert_echeancier
  from public.appels_loyer al
  left join public.etat_loyers_bail_brut(enc.bail_id) e on v_caf_flechee and e.appel_id=al.id
  where al.bail_id=enc.bail_id and al.organization_id=enc.organization_id
  order by (al.periode is not distinct from enc.mois_caf) desc, al.periode, al.id
 loop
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
  if v_caf_flechee then
   gauche:=least(du,greatest(0,coalesce((v_captures->>(a.id::text))::numeric,0)));
   droite:=gauche+least(greatest(0,least(du,coalesce(a.couvert_echeancier,0))-gauche),
                        greatest(0,new.montant-affecte));
  else
   gauche:=least(du,greatest(0,avant-cumul));
   droite:=least(du,greatest(0,avant+new.montant-cumul));
  end if;
  part:=droite-gauche;
  if part>0 then
   partch:=round(droite*du_ch/du,2)-round(gauche*du_ch/du,2);
   hc:=hc+part-partch; ch:=ch+partch; affecte:=affecte+part;
   details:=details||jsonb_build_array(jsonb_build_object('appel_id',a.id,'periode',a.periode,'loyer_hc_appel',a.loyer_hc,'charges_appel',a.charges,'montant_du',du,'montant_appele',a.montant_du,'couvert_avant',gauche,'couvert_apres',droite,'loyer_hc',part-partch,'charges',partch));
  end if;
  cumul:=cumul+du;
  exit when v_caf_flechee and affecte >= new.montant;
 end loop;
 insert into public.fiscal_encaissements_composantes(ecriture_id,organization_id,loyer_hc,charges,non_ventile,appels,version_regle)
 values(new.id,new.organization_id,hc,ch,round(new.montant-affecte,2),details,case when v_caf_flechee then 2 else 1 end);
 return new;
end $function$;
revoke execute on function public.capturer_composantes_fiscales() from public, anon, authenticated;

select public.fermer_fonctions_a_anon();
notify pgrst, 'reload schema';
