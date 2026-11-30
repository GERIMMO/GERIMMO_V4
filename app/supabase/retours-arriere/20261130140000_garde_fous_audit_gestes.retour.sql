-- RETOUR de 20261130140000_garde_fous_audit_gestes.sql (garde-fous de l'audit des gestes, 30/11/2026).
--
-- À jouer APRÈS avoir remis le code précédent. Le code de ce lot fonctionne aussi sur la base revenue en arrière (il ne
-- lit aucun objet nouveau) ; ce sont ses refus en base qui disparaissent. Le retour RÉINTRODUIT les trois défauts :
--  · P-1 : la clé étrangère (bien, espace) et son index sont retirés, et la lecture du locataire relit par bien seul :
--    une écriture directe peut de nouveau ranger la fiche d'informations pratiques d'un bien sous un autre espace, et le
--    locataire de ce bien la lit ;
--  · D1 : un encaissement du dépôt de garantie se retire de nouveau après un décompte de restitution finalisé (le bouton
--    de l'écran n'est plus proposé par le code de ce lot, mais la base ne refuse plus) ;
--  · P-2 : « Rouvrir » une détention déjà ouverte écrit de nouveau une trace « detention_rouverte » au journal d'audit.
-- Les trois fonctions reprennent leur définition d'avant (lue par `pg_get_functiondef` sur une base reconstruite depuis
-- le manifeste, sans cette migration). Aucune donnée n'est touchée : fiches, encaissements, écritures et traces restent.
-- Une seule instruction : le fichier passe ou s'arrête d'un bloc. Rejouable.

do $retour_garde_fous_audit_gestes$
begin
  alter table if exists public.bien_infos_pratiques drop constraint if exists bien_infos_pratiques_bien_meme_org_fk;
  drop index if exists public.bien_infos_pratiques_bien_org_idx;
  execute $instruction$
CREATE OR REPLACE FUNCTION public.mes_infos_pratiques_locataire(p_org uuid)
 RETURNS TABLE(sortie_poubelles text, local_poubelles text, gardien text, travaux text, stationnement text, autres text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select i.sortie_poubelles, i.local_poubelles, i.gardien, i.travaux,
         i.stationnement, i.autres
  from public.bien_infos_pratiques i
  where i.bien_id in (
    select l.bien_id from public.baux b
    join public.lots l on l.id = b.lot_id
    where b.organization_id = p_org and b.etat in ('actif', 'preavis')
      and exists (
        select 1 from public.persons p
        where p.organization_id = p_org and p.account_id = (select auth.uid())
          and (p.id = b.locataire_principal
               or exists (select 1 from public.bail_personnes bp
                          where bp.bail_id = b.id and bp.person_id = p.id
                            and bp.role = 'colocataire'))))
    and exists (select 1 from public.memberships m
                where m.account_id = (select auth.uid())
                  and m.organization_id = p_org
                  and m.role = 'locataire' and m.status = 'active')
  limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.supprimer_encaissement_depot(p_encaissement uuid, p_motif text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_lignes integer;
begin
  perform set_config('gerimmo.motif_contre_ecriture',
                     coalesce(nullif(btrim(p_motif), ''), ''), true);
  delete from public.depot_encaissements where id = p_encaissement;
  get diagnostics v_lignes = row_count;
  perform set_config('gerimmo.motif_contre_ecriture', '', true);
  if v_lignes = 0 then
    raise exception 'Encaissement de dépôt introuvable';
  end if;
end; $function$;

CREATE OR REPLACE FUNCTION public.rouvrir_detention(p_detention uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_org uuid;
  v_lot uuid;
  v_qp numeric;
  v_somme numeric;
begin
  select organization_id, lot_id, quote_part into v_org, v_lot, v_qp
  from public.detentions where id = p_detention;
  if v_org is null then raise exception 'Détention introuvable'; end if;
  if not (v_org in (select public.org_ids_avec_roles(
      array['admin_agence','agent','proprietaire_direct']::public.membership_role[]))) then
    raise exception 'Accès refusé';
  end if;

  select coalesce(sum(quote_part), 0) into v_somme
  from public.detentions
  where lot_id = v_lot and date_fin is null and id <> p_detention;
  if v_somme + v_qp > 100 then
    raise exception 'Réouverture impossible : la somme des quote-parts dépasserait 100 pourcents (RM-0.2.1)';
  end if;

  update public.detentions set date_fin = null
  where id = p_detention and date_fin is not null;

  insert into public.audit_log (account_id, organization_id, action, details)
  values ((select auth.uid()), v_org, 'detention_rouverte',
          jsonb_build_object('detention_id', p_detention, 'lot_id', v_lot));
end;
$function$;

select public.fermer_fonctions_a_anon();
$instruction$;
  -- Registre des migrations (constat RET-01 du 25/11/2026) : la version est retirée dans ce bloc unique, sans quoi le
  -- chantier « Migrations Supabase » refuserait de rejouer la migration.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261130140000';
  end if;
end $retour_garde_fous_audit_gestes$;
