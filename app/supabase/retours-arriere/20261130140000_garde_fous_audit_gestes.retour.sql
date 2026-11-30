-- RETOUR de 20261130140000_garde_fous_audit_gestes.sql (garde-fous de l'audit des gestes, 30/11/2026).
--
-- À jouer APRÈS avoir remis le code précédent. Le code de ce lot fonctionne aussi sur la base revenue en arrière (il ne
-- lit aucun objet nouveau) ; ce sont les refus et la trace de la base qui disparaissent. Le retour RÉINTRODUIT cinq défauts :
--  · P-1 : la clé étrangère (bien, espace) et son index sont retirés, et la lecture du locataire relit par bien seul :
--    une écriture directe peut de nouveau ranger la fiche d'informations pratiques d'un bien sous un autre espace, et le
--    locataire de ce bien la lit ;
--  · D1 : un encaissement du dépôt de garantie se retire de nouveau après un décompte de restitution finalisé (le bouton
--    de l'écran n'est plus proposé par le code de ce lot, mais la base ne refuse plus) ;
--  · P-2 : « Rouvrir » une détention déjà ouverte écrit de nouveau une trace « detention_rouverte » au journal d'audit ;
--  · C-1 : « Enregistrer le nouveau bilan » d'une fermeture de compte ne laisse plus de ligne au journal d'audit ;
--  · C-2 : le refus « Bilan changé… » reste affiché sur la fermeture après l'enregistrement du nouveau bilan.
-- Les quatre fonctions reprennent leur définition d'avant (lue par `pg_get_functiondef` sur une base reconstruite depuis
-- le manifeste, sans cette migration). Aucune donnée n'est touchée : fiches, encaissements, écritures, bilans et traces
-- restent, y compris les lignes « fermeture_bilan_enregistre » déjà écrites (gardées 36 mois comme les autres preuves).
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

CREATE OR REPLACE FUNCTION public.simuler_fermeture_compte(p_account uuid, p_fermeture uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_orgs uuid[];
  v_org uuid;
  v_par_org jsonb := '[]'::jsonb;
  v_artisan uuid;
  v_bilan jsonb;
  v_archive jsonb := '[]'::jsonb;
  v_refs jsonb;
  v_inactif boolean := false;
begin
  if (select auth.role()) is not null and (select auth.role()) <> 'service_role'
     and not public.is_permanent_super_admin() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if not exists (select 1 from public.accounts where id = p_account) then
    raise exception 'Compte inconnu' using errcode = 'P0002';
  end if;
  if p_fermeture is not null then
    select f.origine = 'inactivite' into v_inactif from public.fermetures_comptes f where f.id = p_fermeture;
    v_inactif := coalesce(v_inactif, false);
  end if;
  select coalesce(array_agg(o), '{}') into v_orgs from public.organisations_effacees_par(p_account, v_inactif) o;
  foreach v_org in array v_orgs loop
    v_par_org := v_par_org || jsonb_build_array(jsonb_build_object(
      'organisation', v_org,
      'nom', (select name from public.organizations where id = v_org),
      'biens', (select count(*) from public.biens where organization_id = v_org),
      'lots', (select count(*) from public.lots where organization_id = v_org),
      'baux', (select count(*) from public.baux where organization_id = v_org),
      'personnes', (select count(*) from public.persons where organization_id = v_org),
      'documents', (select count(*) from public.documents where organization_id = v_org),
      'fichiers', (select count(*) from storage.objects o where o.bucket_id = 'documents' and o.name like v_org::text || '/%'),
      'membres_invites', (select count(*) from public.memberships m where m.organization_id = v_org and m.account_id <> p_account),
      'demandes_zoho', (select count(*) from public.bail_signature_circuits c where c.organization_id = v_org and c.external_request_id is not null),
      -- Ce qui reste aux autres comptes, détaché de l'espace (relecture du 24/10, B1 et I8).
      'demandes_tiers_detachees', (select count(*) from public.retours_utilisateurs r where r.organization_id = v_org and r.auteur_id <> p_account),
      'reglements_artisans_detaches', (select count(*) from public.artisan_reglements g
                                         join public.intervention_factures f on f.id = g.facture_gerimmo_id
                                        where f.organization_id = v_org),
      'parrainages_detaches', (select count(*) from public.parrainages p
                                where p.parrain_organization_id = v_org or p.filleul_organization_id = v_org),
      -- Finitions du 24/10 (consigne A, relecture transverse B1) : les déclarations de rétractation restent, détachées
      -- de l'espace (preuve de dix ans) ; une rétractation pas encore terminée retient l'exécution.
      'retractations_conservees', (select count(*) from public.retractations_abonnement r where r.organization_id = v_org),
      'retractations_en_cours', (select count(*) from public.retractations_abonnement r
                                  where r.organization_id = v_org and (r.executee_le is null or r.accuse_envoye_le is null))));
    if public.organisation_a_paye(v_org) then
      v_archive := v_archive || to_jsonb(v_org);
    end if;
  end loop;
  select id into v_artisan from public.artisans where account_id = p_account;
  -- Une fois l'effacement fait, il ne reste que ces références (les acceptations partent avec le compte).
  v_refs := public.references_hors_perimetre(p_account, v_orgs);
  v_bilan := jsonb_build_object(
    'simule_le', now(),
    'organisations_effacees', v_par_org,
    'adhesions_retirees', (select count(*) from public.memberships m
                            where m.account_id = p_account and m.organization_id is not null
                              and not (m.organization_id = any(v_orgs))),
    'dossiers_tiers', (select count(*) from public.persons p
                        where p.account_id = p_account and not (p.organization_id = any(v_orgs))),
    'proprietaires_prevenus', (select count(distinct p.organization_id) from public.persons p
                                where p.account_id = p_account and not (p.organization_id = any(v_orgs))),
    'artisan', v_artisan,
    'archive_requise', v_archive,
    'acceptations', (select count(*) from public.acceptations_cgu where account_id = p_account),
    'abonnement', public.abonnement_de_fermeture(p_account, v_inactif),
    'souscriptions_laissees', to_jsonb(public.souscriptions_laissees(p_account, v_inactif)),
    'references_restantes', v_refs,
    'mode_prevu', case when v_refs = '{}'::jsonb then 'suppression' else 'neutralisation' end,
    'super_admin', exists (select 1 from public.memberships where account_id = p_account and role = 'super_admin'));
  if p_fermeture is not null then
    update public.fermetures_comptes set bilan_simulation = v_bilan, simulee_le = now()
     where id = p_fermeture and account_id = p_account and statut = 'programmee';
  end if;
  return v_bilan;
end $function$;

select public.fermer_fonctions_a_anon();
$instruction$;
  -- Registre des migrations (constat RET-01 du 25/11/2026) : la version est retirée dans ce bloc unique, sans quoi le
  -- chantier « Migrations Supabase » refuserait de rejouer la migration.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261130140000';
  end if;
end $retour_garde_fous_audit_gestes$;
