-- À jouer après le retour du code sur la révision précédente.
do $retour$
begin
  -- Le plan complet peut aussi être joué sur une base antérieure à ce correctif.
  if to_regprocedure('public.mon_reste_du_historique_locataire(uuid)') is not null then
    drop function public.mon_reste_du_historique_locataire(uuid);

    create or replace function public.mon_depart_individuel_locataire(p_org uuid)
    returns boolean
    language sql stable security definer
    set search_path = ''
    as $$
      select exists (
        select 1 from public.bail_personnes bp
        join public.persons p on p.id = bp.person_id and p.organization_id = bp.organization_id
        join public.memberships m on m.account_id = p.account_id and m.organization_id = p.organization_id
        where bp.organization_id = p_org and p.account_id = (select auth.uid())
          and m.role = 'locataire' and m.status in ('active', 'inactive')
          and bp.role = 'colocataire' and bp.date_depart < public.aujourdhui_paris()
      ) and not exists (
        select 1 from public.baux b
        where b.organization_id = p_org and b.etat in ('actif', 'preavis')
          and public.occupant_bail_incident(p_org, b.id)
      );
    $$;
    revoke all on function public.mon_depart_individuel_locataire(uuid) from public, anon;
    grant execute on function public.mon_depart_individuel_locataire(uuid) to authenticated;
  end if;

  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261129210823';
  end if;
end $retour$;
