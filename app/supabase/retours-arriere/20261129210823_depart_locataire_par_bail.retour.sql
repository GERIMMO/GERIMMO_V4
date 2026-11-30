-- À jouer après le retour du code sur la révision précédente.
do $lectures$
declare
  lecture record;
  definition text;
begin
  if to_regprocedure('public.mon_reste_du_historique_locataire(uuid)') is not null then
    for lecture in select * from (values
    ('public.mon_echeancier_locataire(uuid)', $avant$e.montant_couvert, case
      when e.montant_du <= e.montant_couvert then e.statut
      when exists (select from public.restitutions r where r.bail_id=b.id and r.statut='finalise') then 'au_decompte'
      else coalesce((
        select case
          when greatest(e.periode, b.date_debut) > bp.date_solidarite_fin then 'hors_engagement'
          when least((e.periode + interval '1 month - 1 day')::date, b.date_fin) > bp.date_solidarite_fin then 'solidarite_a_verifier'
        end
        from public.bail_personnes bp
        join public.persons p on p.id=bp.person_id and p.organization_id=bp.organization_id
        where bp.bail_id=b.id and bp.organization_id=b.organization_id and p.account_id=(select auth.uid())
          and bp.role='colocataire' and bp.date_depart < public.aujourdhui_paris()
          and bp.date_solidarite_fin is not null
        order by bp.date_depart desc, bp.id
        limit 1
      ), e.statut)
    end,$avant$, $apres$e.montant_couvert, case when e.montant_du>e.montant_couvert and exists (select from public.restitutions r where r.bail_id=b.id and r.statut='finalise') then 'au_decompte' else e.statut end,$apres$),
    ('public.mon_dernier_bail_locataire(uuid)', $avant$order by (b.etat = 'brouillon'), b.created_at desc, b.id desc limit 1$avant$, $apres$order by b.created_at desc limit 1$apres$),
    ('public.mon_lot_locataire(uuid)', $avant$and b.etat in ('actif','preavis')
    and public.occupant_bail_incident(p_org, b.id)
    and (b.locataire_principal$avant$, $apres$and b.etat in ('actif','preavis')
    and (b.locataire_principal$apres$)
    ) as lectures(signature, de, vers)
    loop
    if to_regprocedure(lecture.signature) is null then
      raise exception 'Lecture locataire absente : %', lecture.signature;
    end if;
    definition := pg_get_functiondef(to_regprocedure(lecture.signature));
    if length(definition)-length(replace(definition,lecture.de,'')) <> length(lecture.de) then
      raise exception 'Lecture locataire inattendue : %', lecture.signature;
    end if;
    execute replace(definition,lecture.de,lecture.vers);
    end loop;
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
end $lectures$;
