-- Le portail peut conserver l’accès aux archives malgré un nouveau dossier en attente.
-- La sélection reprend le bail déjà autorisé pour les états des lieux et la restitution.
create or replace function public.mon_bail_historique_consultable(p_org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.baux b
    where b.organization_id = p_org
      and b.id = public.mon_dernier_bail_locataire(p_org)
      and b.etat <> 'brouillon'
  );
$$;

revoke all on function public.mon_bail_historique_consultable(uuid) from public, anon, service_role;
grant execute on function public.mon_bail_historique_consultable(uuid) to authenticated;

notify pgrst, 'reload schema';
