set local lock_timeout = '10s';

-- Les réglages de déploiement restent sur le serveur Next. Il peut attester l'indisponibilité du prestataire.
-- Les deux entrées partagent les mêmes verrous, vérifications et écritures de la transaction déjà en service.
do $migration$
declare
  definition text := pg_get_functiondef('public.retenir_devis(uuid,uuid)'::regprocedure);
  entete constant text := 'FUNCTION public.retenir_devis(p_org uuid, p_devis uuid)';
  interne constant text := 'FUNCTION gerimmo_session_interne.retenir_devis(p_org uuid, p_devis uuid, p_prestataire_indisponible boolean)';
  regle constant text := 'public.signature_devis_ouverte()';
  regle_interne constant text := '(not p_prestataire_indisponible and public.signature_devis_ouverte())';
begin
  if to_regprocedure('gerimmo_session_interne.retenir_devis(uuid,uuid,boolean)') is not null then
    if strpos(definition, 'gerimmo_session_interne.retenir_devis(p_org, p_devis, false)') = 0 then
      raise exception 'La transaction interne de sélection existe sans son entrée publique attendue.';
    end if;
    return;
  end if;
  if strpos(definition, entete) = 0
    or (length(definition) - length(replace(definition, regle, ''))) / length(regle) <> 1 then
    raise exception 'La définition stricte de retenir_devis ne correspond pas à la version attendue.';
  end if;
  execute replace(replace(definition, entete, interne), regle, regle_interne);
end $migration$;

revoke all on function gerimmo_session_interne.retenir_devis(uuid, uuid, boolean)
  from public, anon, authenticated, service_role;

create or replace function public.retenir_devis(p_org uuid, p_devis uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  return gerimmo_session_interne.retenir_devis(p_org, p_devis, false);
end;
$$;
revoke all on function public.retenir_devis(uuid, uuid) from public, anon;
grant execute on function public.retenir_devis(uuid, uuid) to authenticated;

create or replace function public.retenir_devis_prestataire_indisponible(p_org uuid, p_devis uuid, p_acteur uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  ancien text := current_setting('request.jwt.claims', true);
  ancien_sub text := current_setting('request.jwt.claim.sub', true);
  ancien_role text := current_setting('request.jwt.claim.role', true);
  intervention uuid;
begin
  if auth.role() is distinct from 'service_role' or not exists (
    select 1 from public.memberships
    where organization_id = p_org and account_id = p_acteur
      and role = 'proprietaire_direct' and status = 'active'
  ) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  -- Comme pour le planificateur des factures : droits existants et journal au nom du compte qui a agi.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_acteur, 'role', 'authenticated')::text, true);
  if ancien_sub is not null then perform set_config('request.jwt.claim.sub', p_acteur::text, true); end if;
  if ancien_role is not null then perform set_config('request.jwt.claim.role', 'authenticated', true); end if;
  begin
    intervention := gerimmo_session_interne.retenir_devis(p_org, p_devis, true);
  exception when others then
    perform set_config('request.jwt.claims', coalesce(ancien, ''), true);
    if ancien_sub is not null then perform set_config('request.jwt.claim.sub', ancien_sub, true); end if;
    if ancien_role is not null then perform set_config('request.jwt.claim.role', ancien_role, true); end if;
    raise;
  end;
  perform set_config('request.jwt.claims', coalesce(ancien, ''), true);
  if ancien_sub is not null then perform set_config('request.jwt.claim.sub', ancien_sub, true); end if;
  if ancien_role is not null then perform set_config('request.jwt.claim.role', ancien_role, true); end if;
  return intervention;
end $$;
revoke all on function public.retenir_devis_prestataire_indisponible(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.retenir_devis_prestataire_indisponible(uuid, uuid, uuid) to service_role;

notify pgrst, 'reload schema';
