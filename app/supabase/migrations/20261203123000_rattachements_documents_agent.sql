-- Le premier lien d’un document déposé par l’agent ne passe pas encore sa
-- politique SELECT sur document_liens. Un ON CONFLICT avec cible impose aussi
-- cette politique à la ligne proposée, avant que le lien puisse exister.
-- Cette insertion groupée suit les mêmes règles INSERT et déclencheurs que
-- l’insertion directe, sans exiger la lecture préalable du lien ni le renvoyer.
create or replace function public.rattacher_liens_ged(p_org uuid, p_document uuid, p_liens jsonb)
returns void language sql volatile security invoker set search_path = '' as $$
  insert into public.document_liens (organization_id, document_id, entite, entite_id)
  select p_org, p_document, l.entite, l.entite_id
  from pg_catalog.jsonb_to_recordset(p_liens) as l(entite public.entite_liee, entite_id uuid)
  on conflict do nothing;
$$;

revoke all on function public.rattacher_liens_ged(uuid, uuid, jsonb) from public, anon, service_role;
grant execute on function public.rattacher_liens_ged(uuid, uuid, jsonb) to authenticated;
select public.fermer_fonctions_a_anon();
