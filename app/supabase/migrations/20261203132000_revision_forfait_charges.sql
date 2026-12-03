-- Révision facultative du forfait en même temps que celle du loyer.
-- Texte et date de lecture dans livrables/mission-revision-forfait-20261203/VERIFICATION.md.
-- La clause du contrat signé est attestée par le gérant. La base contrôle le mode,
-- le type du bail, les droits et l'intégralité des règles de la révision du loyer.
alter table public.revisions_loyer
  add column if not exists ancien_forfait numeric,
  add column if not exists nouveau_forfait numeric;

create or replace function public.reviser_loyer_et_forfait(
  p_org uuid, p_bail uuid, p_irl_nouveau numeric, p_irl_trimestre text,
  p_date_demande date, p_clause_forfait_confirmee boolean, p_irl_precedent numeric default null
)
returns numeric language plpgsql security definer set search_path = '' as $fonction$
declare
  contrat public.baux%rowtype;
  revision public.revisions_loyer%rowtype;
  loyer_revise numeric;
  forfait_revise numeric;
begin
  if auth.uid() is null
     or not exists (select 1 from public.org_ids_avec_roles(
       array['admin_agence','agent','proprietaire_direct']::public.membership_role[]) o where o=p_org)
     or public.bail_hors_portefeuille(p_org,p_bail)
     or not coalesce(public.org_ecriture_ouverte(p_org),false) then
    raise exception 'Accès refusé.' using errcode = '42501';
  end if;

  select * into contrat from public.baux
    where id=p_bail and organization_id=p_org for update;
  if not found then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  if p_clause_forfait_confirmee is distinct from true then
    raise exception 'Confirmez que le bail signé prévoit la révision annuelle du forfait de charges.';
  end if;
  if contrat.charges_mode is distinct from 'forfait' or contrat.charges is null
     or contrat.type not in ('meuble','colocation')
     or contrat.etat not in ('actif','preavis') then
    raise exception 'Ce bail ne permet pas de réviser un forfait de charges.';
  end if;

  if p_irl_precedent is null then
    loyer_revise := public.reviser_loyer(p_bail,p_irl_nouveau,p_irl_trimestre,p_date_demande);
  else
    loyer_revise := public.reviser_loyer(p_bail,p_irl_nouveau,p_irl_trimestre,p_date_demande,p_irl_precedent);
  end if;
  select * into strict revision from public.revisions_loyer
    where bail_id=p_bail and organization_id=p_org and date_demande=p_date_demande;
  if revision.premier_terme is null or contrat.date_fin < revision.premier_terme then
    raise exception 'Le bail se termine avant le premier terme auquel le forfait révisé pourrait s’appliquer.';
  end if;
  forfait_revise := round(contrat.charges * revision.irl_nouveau / revision.irl_reference, 2);

  update public.revisions_loyer set ancien_forfait=contrat.charges, nouveau_forfait=forfait_revise where id=revision.id;
  update public.baux set charges=forfait_revise, updated_at=now() where id=p_bail and organization_id=p_org;
  insert into public.audit_log(account_id,organization_id,action,details)
    values(auth.uid(),p_org,'forfait_charges_revise',jsonb_build_object(
      'bail_id',p_bail,'revision_id',revision.id,'clause_confirmee',true,'premier_terme',revision.premier_terme,
      'ancien_forfait',contrat.charges,'nouveau_forfait',forfait_revise));
  return loyer_revise;
end;
$fonction$;

revoke all on function public.reviser_loyer_et_forfait(uuid,uuid,numeric,text,date,boolean,numeric) from public, anon, service_role;
grant execute on function public.reviser_loyer_et_forfait(uuid,uuid,numeric,text,date,boolean,numeric) to authenticated;

-- Le déclencheur calcule déjà les montants d’un terme à partir de la chronologie
-- des avenants et des révisions. Ajout du forfait à cette même chronologie.
do $migration$
declare
  definition text := pg_get_functiondef('public.appliquer_revision_a_l_appel()'::regprocedure);
  changements text[][] := array[
    ['null::numeric as anciennes_charges, null::numeric as nouvelles_charges', 'rv.ancien_forfait as anciennes_charges, rv.nouveau_forfait as nouvelles_charges'],
    ['order by a.effet desc limit 1),', 'order by a.effet desc, a.rang desc, a.ordre desc limit 1),'],
    ['order by p.effet limit 1)) end', 'order by p.effet, p.rang, p.ordre limit 1)) end']
  ];
  changement text[];
begin
  foreach changement slice 1 in array changements loop
    if (length(definition)-length(replace(definition,changement[2],'')))/length(changement[2]) = 1 then continue; end if;
    if (length(definition)-length(replace(definition,changement[1],'')))/length(changement[1]) <> 1 then
      raise exception 'Définition inattendue : appliquer_revision_a_l_appel.';
    end if;
    definition := replace(definition,changement[1],changement[2]);
  end loop;
  execute definition;
end;
$migration$;

notify pgrst, 'reload schema';
