-- Le PDF de l’état des lieux signé reste une pièce du bail après la clôture.
-- La liste, la lecture du fichier et le journal d’accès utilisent déjà cette
-- fonction. Seuls les locataires parties au bail ont accès à son PDF signé.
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
                      and bp.role = 'colocataire'))
  union
  select d.id, b.organization_id
  from public.baux b
  join public.etats_des_lieux e on e.bail_id = b.id and e.organization_id = b.organization_id
  join public.documents d on d.id = e.preuve_signature_document and d.organization_id = b.organization_id
  join public.persons p on p.organization_id = b.organization_id
                       and p.account_id = (select auth.uid())
  where b.etat in ('actif', 'preavis', 'termine')
    and e.etat = 'signe' and e.signature_mode = 'pdf_signe'
    and d.type = 'etat_des_lieux' and d.mime_type = 'application/pdf'
    and exists (select 1 from public.memberships m
                where m.account_id = p.account_id and m.organization_id = b.organization_id
                  and m.role = 'locataire' and m.status in ('active', 'inactive'))
    and (p.id = b.locataire_principal
         or exists (select 1 from public.bail_personnes bp
                    where bp.bail_id = b.id and bp.person_id = p.id
                      and bp.role = 'colocataire'));
$$;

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

-- Les fonctions existantes gardent leurs règles : seul le départ déjà passé
-- ferme ces quatre gestes, même si l’adhésion sert encore à lire l’historique.
do $gestes$
declare
  cible regprocedure;
  definition text;
  ancre constant text := chr(10) || 'begin' || chr(10);
  marque constant text := '  -- départ individuel mission 9';
  garde constant text := $bloc$  -- départ individuel mission 9
  if public.mon_depart_individuel_locataire(p_org) then
    raise exception 'Accès refusé : vous avez quitté ce logement.' using errcode = '42501';
  end if;
  -- fin départ individuel mission 9
$bloc$;
  conge constant regprocedure := 'public.mon_conge_locataire(uuid,text)'::regprocedure;
  critere_conge constant text := 'where b.organization_id = p_org and b.etat = ''actif''';
  filtre_conge constant text := chr(10) || '    and public.occupant_bail_incident(p_org, b.id) -- congé mission 9';
begin
  foreach cible in array array[
    conge, 'public.deposer_ma_piece(uuid,uuid,text,text,bigint,text)'::regprocedure,
    'public.deposer_mon_attestation(uuid,text,text,bigint,text,text,date)'::regprocedure,
    'public.envoyer_message_locataire(uuid,text)'::regprocedure
  ] loop
    definition := pg_get_functiondef(cible);
    if strpos(definition, marque) > 0 then continue; end if;
    if array_length(string_to_array(definition, ancre), 1) <> 2 then
      raise exception 'Début de fonction inattendu : %', cible;
    end if;
    definition := replace(definition, ancre, ancre || garde);
    if cible = conge then
      -- Un nouveau bail actif dans l’organisation ne redonne pas accès au congé de l’ancien.
      if array_length(string_to_array(definition, critere_conge), 1) <> 2 then
        raise exception 'Sélection du bail pour le congé inattendue';
      end if;
      definition := replace(definition, critere_conge, critere_conge || filtre_conge);
    end if;
    execute definition;
  end loop;
end $gestes$;

create or replace function public.mes_pdf_edl_locataire(p_org uuid)
returns table (edl_id uuid, document_id uuid)
language sql stable security definer
set search_path = ''
as $$
  select e.id, p.document_id from public.etats_des_lieux e
  join public.pieces_bail_locataire() p on p.document_id = e.preuve_signature_document
                                     and p.organization_id = e.organization_id
  where e.organization_id = p_org and e.bail_id = public.mon_dernier_bail_locataire(p_org)
    and e.etat = 'signe' and e.signature_mode = 'pdf_signe';
$$;
revoke all on function public.mes_pdf_edl_locataire(uuid) from public, anon;
grant execute on function public.mes_pdf_edl_locataire(uuid) to authenticated;

select public.fermer_fonctions_a_anon();
