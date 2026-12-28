-- 09 · Même verrou que la réservation du socle et le carnet historique de l’artisan.
-- Un motif de maintien sur un chantier externe ne permet jamais de doubler une
-- intervention confirmée. L’erreur ne dit rien sur le dossier qui occupe la place.
create or replace function socle.proteger_planning_externe()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.artisan_id::text,0));
  if exists (
    select 1 from socle.creneaux_planning c
     where c.artisan_id=new.artisan_id and c.statut='confirme'
       and tstzrange(c.debut,c.fin,'[)') && tstzrange(new.debut,new.fin,'[)')
  ) then
    raise exception 'Un autre chantier occupe ce créneau. Choisissez un autre horaire.' using errcode='23P01';
  end if;
  return new;
end $$;
revoke all on function socle.proteger_planning_externe() from public,anon,authenticated,service_role;

create or replace trigger respecter_planning_interventions
  before insert or update of artisan_id,statut,debut,fin on public.artisan_rendez_vous
  for each row when (new.statut='retenu') execute function socle.proteger_planning_externe();

-- Le rejeu des événements ferme tous les appels du schéma socle. Le lecteur
-- est isolé dans son propre schéma privé, sans usage accordé au navigateur.
create schema if not exists agenda_prive;
revoke all on schema agenda_prive from public,anon,authenticated,service_role;

-- Lecture en direct, sans copie à synchroniser. La session identifie le lecteur.
-- La seule date du dossier est sa dernière confirmation, même après annulation.
-- Jamais de coordonnées, de motif, de plages proposées ou de chantier privé.
create or replace function agenda_prive.agenda_interventions(p_espace text, p_org uuid)
returns table (intervention uuid, debut timestamptz, fin timestamptz, etat text)
language sql stable security definer set search_path = '' as $$
  with lecteur as (
    select a.id from public.accounts a where a.id=(select auth.uid()) and a.efface_le is null
  ), autorisees as (
    select m.organization_id,m.intervention_id
      from socle.missions_planning m
      join socle.dossiers_planning d using (organization_id,incident_id)
      join public.artisans ar on ar.id=m.artisan_id and ar.account_id=m.compte_id
      join public.accounts artisan on artisan.id=m.compte_id and artisan.efface_le is null
      join public.lots l on l.organization_id=d.organization_id and l.id=d.lot_id
      join public.biens i on i.organization_id=l.organization_id and i.id=l.bien_id
      join public.organizations o on o.id=m.organization_id
      cross join lecteur u
     where m.reponse='acceptee' and i.archived_at is null and o.type='proprietaire_direct'
       and public.org_ecriture_ouverte(o.id)
       and ar.statut_plateforme='valide' and ar.siret_etat='verifie'
       and (
         (p_espace='artisan' and p_org is null and m.compte_id=u.id)
         or (o.id=p_org and exists (
           select 1 from public.memberships a
             join public.persons p on p.organization_id=a.organization_id and p.account_id=a.account_id
            where a.organization_id=o.id and a.account_id=u.id and a.status='active'
              and p.archived_at is null and a.role::text=p_espace and (
                (p_espace='proprietaire_direct' and exists (
                  select 1 from public.detentions t
                   where t.organization_id=o.id and t.lot_id=l.id and t.person_id=p.id
                     and t.date_debut<=public.aujourdhui_paris()
                     and (t.date_fin is null or t.date_fin>=public.aujourdhui_paris())
                ))
                or (p_espace='locataire' and u.id<>m.compte_id and exists (
                  select 1 from public.baux b
                   where b.organization_id=o.id and b.lot_id=l.id and b.id=d.bail_id
                     and b.etat in ('actif','preavis') and b.date_debut<=public.aujourdhui_paris()
                     and (p.id=b.locataire_principal or exists (
                       select 1 from public.bail_personnes bp
                        where bp.organization_id=o.id and bp.bail_id=b.id and bp.person_id=p.id
                          and bp.role='colocataire' and bp.date_depart is null))
                ))
              )
         ))
       )
  )
  select c.intervention_id,c.debut,c.fin,
         case when c.statut='libere' then 'annule'
              when exists (select 1 from socle.reports_planning r
                            where r.organization_id=m.organization_id and r.intervention_id=m.intervention_id
                              and r.statut='accepte' and r.retenu_id=c.id) then 'reporte'
              else 'confirme' end
    from autorisees m
    cross join lateral (
      select h.* from socle.creneaux_planning h
       where h.organization_id=m.organization_id and h.intervention_id=m.intervention_id
         and h.statut in ('confirme','libere')
       order by (h.statut='confirme') desc,h.confirme_le desc,h.id
       limit 1
    ) c
   where c.fin>now()
   order by c.debut,c.intervention_id;
$$;
revoke all on function agenda_prive.agenda_interventions(text,uuid) from public,anon,authenticated,service_role;
grant execute on function agenda_prive.agenda_interventions(text,uuid) to authenticated;

-- Le corps SQL lié à la création permet d’appeler la seule fonction autorisée
-- sans donner au navigateur l’accès au schéma privé ni à ses tables.
create or replace function public.mes_dates_intervention(p_espace text, p_org uuid)
returns table (intervention uuid, debut timestamptz, fin timestamptz, etat text)
language sql stable security invoker set search_path = ''
begin atomic
  select * from agenda_prive.agenda_interventions(p_espace,p_org);
end;
revoke all on function public.mes_dates_intervention(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.mes_dates_intervention(text,uuid) to authenticated;
