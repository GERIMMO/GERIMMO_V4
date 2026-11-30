-- Un ancien logement et un bail en préparation chez le même bailleur peuvent coexister.
-- Les gestes de préparation portent sur le dossier locataire ; le congé garde son filtre par bail actif.
create or replace function public.mon_depart_individuel_locataire(p_org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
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
$$;
revoke all on function public.mon_depart_individuel_locataire(uuid) from public, anon;
grant execute on function public.mon_depart_individuel_locataire(uuid) to authenticated;

-- Le statut est calculé côté base avant les totaux du locataire.
-- L’ordre des archives privilégie un bail déjà entré en vigueur sur un brouillon.
do $lectures$
declare
  lecture record;
  definition text;
begin
  for lecture in select * from (values
    ('public.mon_echeancier_locataire(uuid)', $avant$e.montant_couvert, case when e.montant_du>e.montant_couvert and exists (select from public.restitutions r where r.bail_id=b.id and r.statut='finalise') then 'au_decompte' else e.statut end,$avant$, $apres$e.montant_couvert, case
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
    end,$apres$),
    ('public.mon_dernier_bail_locataire(uuid)', $avant$order by b.created_at desc limit 1$avant$, $apres$order by (b.etat = 'brouillon'), b.created_at desc, b.id desc limit 1$apres$),
    ('public.mon_lot_locataire(uuid)', $avant$and b.etat in ('actif','preavis')
    and (b.locataire_principal$avant$, $apres$and b.etat in ('actif','preavis')
    and public.occupant_bail_incident(p_org, b.id)
    and (b.locataire_principal$apres$),
    ('public.mon_bail_locataire(uuid)', $avant$order by b.created_at desc;$avant$, $apres$order by b.created_at desc, b.id desc;$apres$),
    ('public.mon_lot_locataire(uuid)', $avant$order by b.created_at desc
  limit 1;$avant$, $apres$order by b.created_at desc, b.id desc
  limit 1;$apres$),
    ('public.demander_plan_apurement(uuid,text)', $avant$  select b.id into v_bail from public.baux b where b.organization_id = p_org and b.etat in ('actif','preavis')
    and (b.locataire_principal = v_person or exists (select 1 from public.bail_personnes bp where bp.bail_id = b.id and bp.person_id = v_person and bp.role = 'colocataire'))
    order by b.created_at desc limit 1;$avant$, $apres$  select b.bail_id into v_bail from public.mon_bail_locataire(p_org) b limit 1;$apres$),
    ('public.mon_plan_apurement(uuid)', $avant$  where p.organization_id = p_org and public.verifier_locataire_du_bail(p_org, p.bail_id)
  order by$avant$, $apres$  where p.organization_id = p_org and public.verifier_locataire_du_bail(p_org, p.bail_id)
    and p.bail_id = (select b.bail_id from public.mon_bail_locataire(p_org) b limit 1)
  order by$apres$),
    ('public.ma_demande_plan_apurement(uuid)', $avant$    where a.organization_id = p_org and a.type = 'plan_apurement_demande' and a.statut = 'ouverte' and public.verifier_locataire_du_bail(p_org, b.id));$avant$, $apres$    where a.organization_id = p_org and a.type = 'plan_apurement_demande' and a.statut = 'ouverte' and public.verifier_locataire_du_bail(p_org, b.id)
      and b.id = (select c.bail_id from public.mon_bail_locataire(p_org) c limit 1));$apres$)
  ) as lectures(signature, de, vers)
  loop
    if to_regprocedure(lecture.signature) is null then
      raise exception 'Lecture locataire absente : %', lecture.signature;
    end if;
    definition := pg_get_functiondef(to_regprocedure(lecture.signature));
    if position(lecture.vers in definition) > 0 then continue; end if;
    if length(definition)-length(replace(definition,lecture.de,'')) <> length(lecture.de) then
      raise exception 'Lecture locataire inattendue : %', lecture.signature;
    end if;
    execute replace(definition,lecture.de,lecture.vers);
  end loop;

  -- Les lecteurs ont besoin de l’échéance effective et du bail de chaque terme.
  -- Les huit colonnes historiques et leurs contrôles sont conservés.
  if position('charges numeric, prorata boolean, bail_id uuid, date_echeance date)' in pg_get_functiondef('public.mon_echeancier_locataire(uuid)'::regprocedure)) = 0 then
    definition := pg_get_functiondef('public.mon_echeancier_locataire(uuid)'::regprocedure);
    for lecture in select * from (values
      ($de$charges numeric, prorata boolean)$de$, $vers$charges numeric, prorata boolean, bail_id uuid, date_echeance date)$vers$),
      ($de$a.loyer_hc, a.charges, coalesce(a.prorata, false)
  from public.baux b$de$, $vers$a.loyer_hc, a.charges, coalesce(a.prorata, false), b.id, e.date_echeance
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
  end if;
end $lectures$;

create or replace function public.mon_reste_du_historique_locataire(p_org uuid)
returns numeric
language sql stable security invoker
set search_path = ''
as $$
  select coalesce(sum(greatest(0, round(e.montant_du, 2) - round(e.montant_couvert, 2))), 0)
  from public.mon_echeancier_locataire(p_org) e
  where e.statut in ('impaye', 'partiel');
$$;
revoke all on function public.mon_reste_du_historique_locataire(uuid) from public, anon;
grant execute on function public.mon_reste_du_historique_locataire(uuid) to authenticated;

select public.fermer_fonctions_a_anon();
