-- À jouer après le retour du code sur la révision précédente.
do $lectures$
declare
  lecture record;
  definition text;
  corps_depart text;
begin
  if to_regprocedure('public.mon_reste_du_historique_locataire(uuid)') is not null then
    select prosrc into strict corps_depart from pg_proc
    where oid='public.mon_depart_individuel_locataire(uuid)'::regprocedure;
    if corps_depart is distinct from $depart_attendu$
  with dernier_depart as (
    select max(bp.date_depart) as jour from public.bail_personnes bp
    join public.persons p on p.id = bp.person_id and p.organization_id = bp.organization_id
    join public.memberships m on m.account_id = p.account_id and m.organization_id = p.organization_id
    where bp.organization_id = p_org and p.account_id = (select auth.uid())
      and m.role = 'locataire' and m.status in ('active', 'inactive')
      and bp.role = 'colocataire' and bp.date_depart < public.aujourdhui_paris()
  )
  select d.jour is not null and not exists (
    select 1 from public.baux b
    where b.organization_id = p_org and b.etat in ('actif', 'preavis')
      and public.occupant_bail_incident(p_org, b.id)
  ) and not exists (
    select 1 from public.baux b
    join public.persons p on p.id = public.ma_personne_locataire(p_org)
                        and p.organization_id = b.organization_id
    left join public.bail_personnes bp on bp.organization_id = b.organization_id
        and bp.bail_id = b.id and bp.person_id = p.id and bp.role = 'colocataire'
    where b.organization_id = p_org and b.etat = 'brouillon'
      -- Un dossier récent peut être préparé avant le départ. Un brouillon
      -- ancien ne reprend pas de droits si sa date de début a été changée.
      and (b.date_debut is null or b.date_debut >= d.jour)
      and (b.created_at at time zone 'Europe/Paris')::date >= d.jour - 30
      and (b.locataire_principal = p.id or bp.id is not null)
      and (bp.date_depart is null or bp.date_depart >= public.aujourdhui_paris())
  ) from dernier_depart d;
$depart_attendu$ then
      raise exception 'Lecture locataire inattendue : public.mon_depart_individuel_locataire(uuid)';
    end if;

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
    and (b.locataire_principal$apres$),
    ('public.mon_bail_locataire(uuid)', $avant$order by b.created_at desc, b.id desc;$avant$, $apres$order by b.created_at desc;$apres$),
    ('public.mon_lot_locataire(uuid)', $avant$order by b.created_at desc, b.id desc
  limit 1;$avant$, $apres$order by b.created_at desc
  limit 1;$apres$),
    ('public.demander_plan_apurement(uuid,text)', $avant$  select b.bail_id into v_bail from public.mon_bail_locataire(p_org) b limit 1;$avant$, $apres$  select b.id into v_bail from public.baux b where b.organization_id = p_org and b.etat in ('actif','preavis')
    and (b.locataire_principal = v_person or exists (select 1 from public.bail_personnes bp where bp.bail_id = b.id and bp.person_id = v_person and bp.role = 'colocataire'))
    order by b.created_at desc limit 1;$apres$),
    ('public.mon_plan_apurement(uuid)', $avant$  where p.organization_id = p_org and public.verifier_locataire_du_bail(p_org, p.bail_id)
    and p.bail_id = (select b.bail_id from public.mon_bail_locataire(p_org) b limit 1)
  order by$avant$, $apres$  where p.organization_id = p_org and public.verifier_locataire_du_bail(p_org, p.bail_id)
  order by$apres$),
    ('public.ma_demande_plan_apurement(uuid)', $avant$    where a.organization_id = p_org and a.type = 'plan_apurement_demande' and a.statut = 'ouverte' and public.verifier_locataire_du_bail(p_org, b.id)
      and b.id = (select c.bail_id from public.mon_bail_locataire(p_org) c limit 1));$avant$, $apres$    where a.organization_id = p_org and a.type = 'plan_apurement_demande' and a.statut = 'ouverte' and public.verifier_locataire_du_bail(p_org, b.id));$apres$)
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

    definition := pg_get_functiondef('public.mon_echeancier_locataire(uuid)'::regprocedure);
    for lecture in select * from (values
      ($de$charges numeric, prorata boolean, bail_id uuid, date_echeance date)$de$, $vers$charges numeric, prorata boolean)$vers$),
      ($de$a.loyer_hc, a.charges, coalesce(a.prorata, false), b.id, e.date_echeance
  from public.baux b$de$, $vers$a.loyer_hc, a.charges, coalesce(a.prorata, false)
  from public.baux b$vers$)
    ) as colonnes(de, vers)
    loop
      if length(definition)-length(replace(definition,lecture.de,'')) <> length(lecture.de) then
        raise exception 'Colonnes de l’échéancier locataire inattendues';
      end if;
      definition := replace(definition,lecture.de,lecture.vers);
    end loop;
    drop function public.mon_echeancier_locataire(uuid);
    execute definition;
    revoke all on function public.mon_echeancier_locataire(uuid) from public, anon;
    grant execute on function public.mon_echeancier_locataire(uuid) to authenticated, service_role;

    create or replace function public.mon_depart_individuel_locataire(p_org uuid)
    returns boolean
    language sql stable security definer
    set search_path = ''
    as $depart_anterieur$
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
$depart_anterieur$;
    revoke all on function public.mon_depart_individuel_locataire(uuid) from public, anon;
    grant execute on function public.mon_depart_individuel_locataire(uuid) to authenticated;
  end if;

  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261129210823';
  end if;
end $lectures$;
