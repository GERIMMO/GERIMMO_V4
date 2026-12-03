-- Le PDF est déposé en GED et rattaché au bail. Ne renvoyer que son UUID,
-- et uniquement si le lecteur actuel de fichiers du locataire l'autorise déjà.
create or replace function public.mes_decomptes_depart_locataire(p_org uuid, p_baux uuid[])
returns table (bail_id uuid, document_id uuid)
language sql stable security definer set search_path = ''
as $$
  with baux_autorises as materialized (
    select distinct e.bail_id
    from public.mon_echeancier_locataire(p_org) e
    where e.statut = 'au_decompte' and e.bail_id = any(p_baux)
  )
  select distinct on (l.entite_id) l.entite_id, v.document_id
  from baux_autorises b
  join public.document_liens l
    on l.organization_id = p_org and l.entite = 'bail' and l.entite_id = b.bail_id
  join public.documents d on d.id = l.document_id and d.organization_id = l.organization_id
  cross join lateral public.mon_document_locataire(p_org, d.id) v
  where d.type = 'courrier' and d.mime_type = 'application/pdf'
    and d.titre like 'Décompte de restitution — %' and d.partage_le is not null
    and v.purged_at is null and v.storage_path is not null
  order by l.entite_id, d.created_at desc, d.id desc;
$$;

revoke all on function public.mes_decomptes_depart_locataire(uuid, uuid[]) from public, anon;
grant execute on function public.mes_decomptes_depart_locataire(uuid, uuid[]) to authenticated;
select public.fermer_fonctions_a_anon();
