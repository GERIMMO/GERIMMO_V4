-- Revenir avant le premier avis de mission uniquement. Garder les évaluations historiques.
do $$
begin
  lock table public.artisan_evaluations in access exclusive mode;
  if exists (select 1 from public.artisan_evaluations where intervention_id is null) then
    raise exception 'Retour refusé : conserver les avis de mission et corriger en avant.';
  end if;
end;
$$;

create or replace function public.evaluations_contestation(p_retour uuid)
returns table (
  evaluation_id uuid, deposee_le timestamptz, source public.evaluation_source,
  note_globale smallint, note_qualite smallint, note_delai smallint, note_prix smallint,
  commentaire text, organisation text, incident_numero text,
  retiree_le timestamptz, retrait_motif text)
language plpgsql security definer set search_path = '' as $$
declare v_artisan uuid;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Lecture réservée à la supervision';
  end if;
  select r.artisan_id into v_artisan from public.retours_utilisateurs r
  where r.id = p_retour and r.nature = 'contestation';
  if v_artisan is null then raise exception 'Contestation introuvable'; end if;
  -- RM-11.4.6 : l'accès déroge à la confidentialité de RM-11.2.2, il est donc tracé. `log_sa_access` ne répète
  -- pas une même consultation dans la minute (rechargement de page).
  perform public.log_sa_access(null, 'consultation_evaluations_contestation',
    jsonb_build_object('retour_id', p_retour, 'artisan_id', v_artisan));
  return query
  select e.id, e.created_at, e.source, e.note_globale, e.note_qualite, e.note_delai, e.note_prix,
         e.commentaire, o.name, inc.numero, e.retiree_le, e.retrait_motif
  from public.artisan_evaluations e
  join public.organizations o on o.id = e.organization_id
  join public.incident_interventions i on i.id = e.intervention_id
  join public.incidents inc on inc.id = i.incident_id
  where e.artisan_id = v_artisan
  order by e.created_at desc, e.id;
end;
$$;

create or replace function public.retraits_de_mes_notes(p_org uuid)
returns table (intervention_id uuid, source public.evaluation_source, note_globale smallint,
               retiree_le timestamptz, retrait_motif text)
language sql stable security definer set search_path = '' as $$
  select e.intervention_id, e.source, e.note_globale, e.retiree_le, e.retrait_motif
  from public.artisan_evaluations e
  where e.organization_id = p_org
    and e.retiree_le is not null
    and (select auth.uid()) is not null
    and (
      -- La note de l'organisation : lue par ses gestionnaires (adhésion réelle, jamais la traversée de la supervision).
      (e.source = 'gerant'
        and exists (select 1 from public.memberships m
                    where m.account_id = (select auth.uid()) and m.organization_id = e.organization_id
                      and m.status = 'active' and m.role in ('admin_agence', 'agent', 'proprietaire_direct'))
        and not public.intervention_hors_portefeuille(e.organization_id, e.intervention_id))
      -- La note du locataire : lue par le compte qui l'a déposée, et par lui seul.
      or (e.source = 'locataire' and e.evaluateur_account_id = (select auth.uid()))
    );
$$;

drop view if exists socle.avis_missions;
alter table public.artisan_evaluations
  alter column intervention_id set not null,
  drop constraint if exists avis_une_origine,
  drop constraint if exists avis_mission_validee,
  drop constraint if exists avis_artisan_choisi,
  drop column if exists mission_id;
drop index if exists socle.missions_artisan_pour_avis;
notify pgrst, 'reload schema';
