-- Rétablit la sélection des pièces du bail antérieure à la mission 9.
do $retour_edl$
declare
  cible regprocedure;
  definition text;
  garde constant text := $bloc$  -- départ individuel mission 9
  if public.mon_depart_individuel_locataire(p_org) then
    raise exception 'Accès refusé : vous avez quitté ce logement.' using errcode = '42501';
  end if;
  -- fin départ individuel mission 9
$bloc$;
  filtre_conge constant text := chr(10) || '    and public.occupant_bail_incident(p_org, b.id) -- congé mission 9';
begin
  foreach cible in array array[
    'public.mon_conge_locataire(uuid,text)'::regprocedure,
    'public.deposer_ma_piece(uuid,uuid,text,text,bigint,text)'::regprocedure,
    'public.deposer_mon_attestation(uuid,text,text,bigint,text,text,date)'::regprocedure,
    'public.envoyer_message_locataire(uuid,text)'::regprocedure
  ] loop
    definition := pg_get_functiondef(cible);
    if strpos(definition, '  -- départ individuel mission 9') > 0 then
      if strpos(definition, garde) = 0 then raise exception 'Garde de départ réécrite : %', cible; end if;
      execute replace(replace(definition, garde, ''), filtre_conge, '');
    end if;
  end loop;
  drop function if exists public.mes_pdf_edl_locataire(uuid);
  drop function if exists public.mon_depart_individuel_locataire(uuid);
  create or replace function public.pieces_bail_locataire()
  returns table (document_id uuid, organization_id uuid)
  language sql
  stable
  security definer
  set search_path = ''
  as $$
    select x.document_id, b.organization_id
    from public.baux b
    join public.persons p on p.organization_id = b.organization_id
                         and p.account_id = (select auth.uid())
    cross join lateral (values (b.document_signe), (b.reglement_copropriete)) as x(document_id)
    where x.document_id is not null
      and b.etat in ('actif', 'preavis')
      and exists (select 1 from public.memberships m
                  where m.account_id = p.account_id
                    and m.organization_id = b.organization_id
                    and m.role = 'locataire' and m.status = 'active')
      and (p.id = b.locataire_principal
           or exists (select 1 from public.bail_personnes bp
                      where bp.bail_id = b.id and bp.person_id = p.id
                        and bp.role = 'colocataire'));
  $$;
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261128053102';
  end if;
end $retour_edl$;
