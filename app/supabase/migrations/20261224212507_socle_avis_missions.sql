-- Le dossier de 07 ne devient pas une intervention historique fictive.
-- Un avis porte sur exactement une intervention, ancienne ou validée par 08.
alter table public.artisan_evaluations add column if not exists mission_id uuid;
create unique index if not exists missions_artisan_pour_avis
  on socle.missions_artisans(organization_id,id,artisan_id);

alter table public.artisan_evaluations
  drop constraint if exists avis_une_origine,
  drop constraint if exists avis_mission_validee,
  drop constraint if exists avis_artisan_choisi;
alter table public.artisan_evaluations
  alter column intervention_id drop not null,
  add constraint avis_une_origine check (
    (intervention_id is not null and mission_id is null) or
    (intervention_id is null and mission_id is not null and evaluateur_account_id is not null)
  ),
  add constraint avis_mission_validee foreign key (organization_id,mission_id)
    references socle.validations_missions(organization_id,intervention_id),
  add constraint avis_artisan_choisi foreign key (organization_id,mission_id,artisan_id)
    references socle.missions_artisans(organization_id,id,artisan_id);

create index if not exists missions_avis_par_organisation
  on public.artisan_evaluations(organization_id,mission_id,artisan_id);

-- Projection privée modifiable, sans motif ni accès aux notes historiques.
-- Les permissions et politiques de la table restent celles de l'appelant.
create or replace view socle.avis_missions with (security_invoker = true) as
  select organization_id,mission_id,artisan_id,source,evaluateur_account_id,
         note_globale,note_qualite,note_delai,note_prix,retiree_le
  from public.artisan_evaluations where mission_id is not null
  with local check option;
revoke all on socle.avis_missions from public,anon,authenticated,service_role;

-- Le retrait ne rouvre jamais le droit de noter. Même règle que sur l'ancien parcours.
create unique index if not exists un_avis_par_mission_et_source
  on public.artisan_evaluations(organization_id,mission_id,source) where mission_id is not null;
create unique index if not exists un_avis_par_mission_et_compte
  on public.artisan_evaluations(organization_id,mission_id,evaluateur_account_id) where mission_id is not null;
revoke all (mission_id) on public.artisan_evaluations from public,anon,authenticated;

-- Conserver la contestation existante, son contrôle et sa trace. Pour une
-- mission, la supervision ne reçoit ni le nom des occupants ni le motif saisi.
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
         e.commentaire, o.name, coalesce(inc.numero, 'Intervention'), e.retiree_le,
         case when e.mission_id is null then e.retrait_motif end
  from public.artisan_evaluations e
  join public.organizations o on o.id = e.organization_id
  left join public.incident_interventions i on i.id = e.intervention_id and i.organization_id = e.organization_id
  left join public.incidents inc on inc.id = i.incident_id and inc.organization_id = e.organization_id
  where e.artisan_id = v_artisan and (inc.id is not null or e.mission_id is not null)
  order by e.created_at desc, e.id;
end;
$$;

-- Q20. Pour les missions, l'auteur est toujours identifié, même côté bailleur.
create or replace function public.retraits_de_mes_notes(p_org uuid)
returns table (intervention_id uuid, source public.evaluation_source, note_globale smallint,
               retiree_le timestamptz, retrait_motif text)
language sql stable security definer set search_path = '' as $$
  select coalesce(e.intervention_id,e.mission_id), e.source, e.note_globale, e.retiree_le, e.retrait_motif
  from public.artisan_evaluations e
  where e.organization_id = p_org
    and e.retiree_le is not null
    and (select auth.uid()) is not null
    and (
      (e.mission_id is not null and e.evaluateur_account_id = (select auth.uid()))
      or (e.mission_id is null and (
      -- La note de l'organisation : lue par ses gestionnaires (adhésion réelle, jamais la traversée de la supervision).
      (e.source = 'gerant'
        and exists (select 1 from public.memberships m
                    where m.account_id = (select auth.uid()) and m.organization_id = e.organization_id
                      and m.status = 'active' and m.role in ('admin_agence', 'agent', 'proprietaire_direct'))
        and not public.intervention_hors_portefeuille(e.organization_id, e.intervention_id))
      -- La note du locataire : lue par le compte qui l'a déposée, et par lui seul.
      or (e.source = 'locataire' and e.evaluateur_account_id = (select auth.uid()))
    )));
$$;

revoke all on function public.evaluations_contestation(uuid), public.retraits_de_mes_notes(uuid) from public,anon;
grant execute on function public.evaluations_contestation(uuid), public.retraits_de_mes_notes(uuid) to authenticated;
notify pgrst, 'reload schema';
