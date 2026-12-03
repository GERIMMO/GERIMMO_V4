-- La lecture du gérant conserve les politiques RLS sur la GED, les restitutions
-- et les alertes. Le titre repère la famille de documents, pas leur finalisation.
create or replace function public.pdf_decomptes_depart_finalises(p_org uuid, p_baux uuid[], p_locataire boolean)
returns table (bail_id uuid, document_id uuid)
language sql stable security invoker set search_path = ''
as $$
  with baux_autorises as materialized (
    select distinct e.bail_id
    from public.mon_echeancier_locataire(p_org) e
    where p_locataire and e.statut = 'au_decompte' and e.bail_id = any(p_baux)
  )
  select distinct on (l.entite_id) l.entite_id, d.id
  from public.restitutions r
  join public.document_liens l
    on l.organization_id = r.organization_id and l.entite = 'bail' and l.entite_id = r.bail_id
  join public.documents d on d.id = l.document_id and d.organization_id = l.organization_id
  cross join lateral (
    select min(a.created_at) as finalise_le
    from public.alerts a
    where a.organization_id = r.organization_id and a.type in ('decompte', 'decompte_lrar')
      and a.details->>'restitution_id' = r.id::text and a.details->>'bail_id' = r.bail_id::text
  ) f
  where r.organization_id = p_org and r.bail_id = any(p_baux) and r.statut = 'finalise'
    and d.type = 'courrier' and d.mime_type = 'application/pdf'
    and d.titre like 'Décompte de restitution — %'
    and d.purged_at is null and d.storage_path is not null
    -- Pour les dossiers anciens sans horodatage, le lendemain est le premier jour sûr.
    and (d.created_at > f.finalise_le or (
      f.finalise_le is null and (d.created_at at time zone 'Europe/Paris')::date > r.date_emission
    ))
    and (not p_locataire or (
      d.partage_le is not null and exists (select 1 from baux_autorises b where b.bail_id = r.bail_id)
      and exists (select 1 from public.mon_document_locataire(p_org, d.id) v
                  where v.purged_at is null and v.storage_path is not null)
    ))
  order by l.entite_id, d.created_at desc, d.id desc;
$$;

-- Le locataire ne reçoit un identifiant que si la lecture habituelle de ses
-- échéances et de ses documents autorise déjà ce bail et ce fichier partagé.
create or replace function public.mes_decomptes_depart_locataire(p_org uuid, p_baux uuid[])
returns table (bail_id uuid, document_id uuid)
language sql stable security definer set search_path = ''
as $$
  select d.bail_id, d.document_id
  from public.pdf_decomptes_depart_finalises(p_org, p_baux, true) d
  where exists (
    select 1 from public.memberships m
    where m.account_id = (select auth.uid()) and m.organization_id = p_org
      and m.role = 'locataire' and m.status in ('active', 'inactive')
  );
$$;

revoke all on function public.pdf_decomptes_depart_finalises(uuid, uuid[], boolean) from public, anon;
grant execute on function public.pdf_decomptes_depart_finalises(uuid, uuid[], boolean) to authenticated;
revoke all on function public.mes_decomptes_depart_locataire(uuid, uuid[]) from public, anon;
grant execute on function public.mes_decomptes_depart_locataire(uuid, uuid[]) to authenticated;
select public.fermer_fonctions_a_anon();
