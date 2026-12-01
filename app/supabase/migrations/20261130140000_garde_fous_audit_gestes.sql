-- GARDE-FOUS DE L'AUDIT DES GESTES — cinq défauts fermés en base (30/11/2026).
--
-- L'audit du 30/11/2026 a joué pour de vrai les actions serveur du propriétaire, du gérant et de la console de supervision
-- sur une base locale, et a
-- figé chaque défaut dans un essai (tests/audit-gestes-defauts-parc.test.ts, tests/audit-gestes-defauts-argent.test.ts et
-- tests/audit-gestes-defauts-console.test.ts). Cinq d'entre eux tiennent à la base elle-même : l'application est corrigée
-- dans le même lot, mais la base doit refuser ou tracer seule, même pour un geste qui ne passe pas par l'application.
--
-- 1. INFORMATIONS PRATIQUES D'UN BIEN, cloisonnement entre espaces (défaut P-1).
--    `bien_infos_pratiques` porte un bien et un espace, sans que rien ne les lie : le gérant de l'espace A pouvait créer
--    la fiche du bien d'un espace B, rangée sous A. Le locataire de B lisait ce texte dans « Mon logement » (la lecture
--    cherchait par bien, sans regarder l'espace), et le gérant de B ne pouvait plus enregistrer sa propre fiche (une
--    seule fiche par bien, et celle-ci ne lui appartenait pas).
--    - Clé étrangère composée (bien, espace) vers `biens(id, organization_id)` : la fiche est forcément rangée sous
--      l'espace de son bien (l'unicité `biens_id_org_unique` existe depuis 20260730). Même forme que
--      `lots_bien_meme_org_fk` ; elle suit le bien à sa suppression, comme la clé simple déjà en place.
--    - La lecture du locataire `mes_infos_pratiques_locataire` ne rend que la fiche rangée sous l'espace demandé.
--    La table est vide en production (relevé en lecture seule du 30/11/2026). Si une fiche mal rangée existait malgré
--    tout, la migration s'arrête en le disant, sans rien réécrire : la décision revient au dirigeant.
--
-- 2. DÉPÔT DE GARANTIE, retrait d'un encaissement après le décompte de départ (défaut D1).
--    `supprimer_encaissement_depot` acceptait de retirer un encaissement APRÈS la finalisation du décompte de
--    restitution : le journal passait le dépôt à -780 € (reçu, restitué, puis contre-passé) alors que le décompte figé,
--    remis au locataire, annonce un dépôt de 780 €. `encaisser_depot` refuse déjà d'encaisser après la finalisation
--    (RM-2.7.3) : le retrait reçoit la même garde, avec les mêmes mots. Avant la finalisation rien ne change : le
--    retrait reste permis, et la finalisation exige déjà des montants réarrêtés.
--
-- 3. DÉTENTION ROUVERTE, trace au journal (défaut P-2).
--    `rouvrir_detention` écrivait « detention_rouverte » au journal d'audit même quand la détention n'était pas close
--    (second clic) : une trace sans réouverture. La trace n'est plus écrite que si la détention a réellement été rouverte.
--
-- 4. FERMETURE DE COMPTE, nouveau bilan enregistré par la supervision (défauts C-1 et C-2).
--    Après un refus de la tâche de nuit (« Bilan changé depuis la programmation »), le superviseur enregistre le nouveau
--    bilan par `simuler_fermeture_compte(compte, fermeture)` : ce qui sera effacé s'élargit (un espace devient deux),
--    et la nuit suivante l'effacement suit ce nouveau bilan. Rien ne restait au journal d'audit : ni qui a accepté le
--    périmètre élargi, ni quand, ni lequel. Geler, programmer et annuler une fermeture laissent chacun leur ligne.
--    - C-1 : une ligne « fermeture_bilan_enregistre » au nom de la personne connectée, avec les espaces et la fiche
--      d'artisan avant et après (identifiants seulement). Elle n'est pas écrite à la programmation (la ligne vient
--      d'être créée, sa trace est « fermeture_programmee ») ni par la relecture automatique d'un compte inactif.
--    - C-2 : le refus de la dernière tentative restait sur la ligne (`derniere_erreur`) et l'écran reproposait le bouton
--      sous le message de succès. Il est levé dans la même écriture que le nouveau bilan.
--
-- Chaque fonction part de sa définition en place (`pg_get_functiondef` sur une base reconstruite depuis le manifeste) ;
-- seules les lignes marquées « 30/11 » changent. Signatures, droits d'exécution et mode d'exécution inchangés
-- (`supprimer_encaissement_depot` reste une fonction de l'appelant : la politique de suppression de la table s'applique).
-- Aucune donnée n'est réécrite. Rejouable : contrainte et index posés une fois, fonctions en `create or replace`.

-- ── 1. Informations pratiques : la fiche est rangée sous l'espace de son bien ────────────────────────────────────────

do $contrainte$
declare
  v_mal_rangees bigint;
begin
  if not exists (select 1 from pg_catalog.pg_constraint
                  where conrelid = 'public.bien_infos_pratiques'::regclass
                    and conname = 'bien_infos_pratiques_bien_meme_org_fk') then
    select count(*) into v_mal_rangees
      from public.bien_infos_pratiques i
     where not exists (select 1 from public.biens b
                        where b.id = i.bien_id and b.organization_id = i.organization_id);
    if v_mal_rangees > 0 then
      raise exception 'Migration arrêtée : % fiche(s) d''informations pratiques sont rangées sous un autre espace que celui de leur bien. Décision du dirigeant requise avant de poser la contrainte.', v_mal_rangees;
    end if;
    alter table public.bien_infos_pratiques
      add constraint bien_infos_pratiques_bien_meme_org_fk
      foreign key (bien_id, organization_id) references public.biens (id, organization_id) on delete cascade;
  end if;
end $contrainte$;

-- Index couvrant de la clé étrangère (bien, espace), non partiel : c'est la règle du schéma pour toute clé étrangère
-- (tests/schema-performance-securite.test.ts).
create index if not exists bien_infos_pratiques_bien_org_idx on public.bien_infos_pratiques (bien_id, organization_id);

create or replace function public.mes_infos_pratiques_locataire(p_org uuid)
 returns table(sortie_poubelles text, local_poubelles text, gardien text, travaux text, stationnement text, autres text)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select i.sortie_poubelles, i.local_poubelles, i.gardien, i.travaux,
         i.stationnement, i.autres
  from public.bien_infos_pratiques i
  -- 30/11 (P-1) : seulement la fiche rangée sous l'espace du bail, donc du bien — jamais celle qu'un autre espace
  -- aurait posée sur ce bien.
  where i.organization_id = p_org
    and i.bien_id in (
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

-- ── 2. Dépôt de garantie : plus de retrait d'encaissement après le décompte finalisé ─────────────────────────────────

create or replace function public.supprimer_encaissement_depot(p_encaissement uuid, p_motif text default null::text)
 returns void
 language plpgsql
 set search_path to ''
as $function$
declare v_lignes integer;
begin
  -- 30/11 (D1) : décompte figé après envoi (RM-2.7.3). Plus rien n'entre après l'arrêté (`encaisser_depot`), plus rien
  -- n'en sort non plus : le décompte remis au locataire annonce ce dépôt. Lu sous les droits de l'appelant, comme la
  -- suppression ci-dessous : qui peut retirer l'encaissement d'un bail lit aussi la restitution de ce bail.
  if exists (select 1 from public.depot_encaissements d
               join public.restitutions r on r.bail_id = d.bail_id
              where d.id = p_encaissement and r.statut = 'finalise') then
    raise exception 'Décompte de restitution finalisé : l''encaissement du dépôt de ce bail ne se retire plus';
  end if;
  perform set_config('gerimmo.motif_contre_ecriture',
                     coalesce(nullif(btrim(p_motif), ''), ''), true);
  delete from public.depot_encaissements where id = p_encaissement;
  get diagnostics v_lignes = row_count;
  perform set_config('gerimmo.motif_contre_ecriture', '', true);
  if v_lignes = 0 then
    raise exception 'Encaissement de dépôt introuvable';
  end if;
end; $function$;

-- ── 3. Détention : la trace suit la réouverture réelle ───────────────────────────────────────────────────────────────

create or replace function public.rouvrir_detention(p_detention uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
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

  -- 30/11 (P-2) : une trace par réouverture réelle. Une détention déjà ouverte (second clic, deux envois qui se
  -- croisent : le second attend le premier puis ne trouve plus rien à rouvrir) ne laisse rien au journal.
  if found then
    insert into public.audit_log (account_id, organization_id, action, details)
    values ((select auth.uid()), v_org, 'detention_rouverte',
            jsonb_build_object('detention_id', p_detention, 'lot_id', v_lot));
  end if;
end;
$function$;

-- ── 4. Fermeture de compte : le nouveau bilan laisse sa ligne, et lève le refus de la veille ─────────────────────────

create or replace function public.simuler_fermeture_compte(p_account uuid, p_fermeture uuid default null::uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_orgs uuid[];
  v_org uuid;
  v_par_org jsonb := '[]'::jsonb;
  v_artisan uuid;
  v_bilan jsonb;
  v_archive jsonb := '[]'::jsonb;
  v_refs jsonb;
  v_inactif boolean := false;
  -- 30/11 (C-1) : le bilan enregistré avant cet appel, et si la fermeture était déjà suivie (bilan ou passage de nuit).
  v_avant jsonb;
  v_deja_suivie boolean := false;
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
    -- 30/11 (C-1) : ce que la ligne portait avant, lu sous verrou. À la programmation la ligne vient d'être créée : elle
    -- n'a ni bilan ni passage de nuit, et sa trace est « fermeture_programmee ».
    select f.bilan_simulation, (f.bilan_simulation is not null or f.derniere_tentative_le is not null)
      into v_avant, v_deja_suivie
      from public.fermetures_comptes f
     where f.id = p_fermeture and f.account_id = p_account and f.statut = 'programmee'
       for update;
    -- 30/11 (C-2) : le refus de la dernière tentative (« Bilan changé… ») ne décrit plus la ligne une fois le nouveau
    -- bilan enregistré ; il est levé dans la même écriture.
    update public.fermetures_comptes set bilan_simulation = v_bilan, simulee_le = now(), derniere_erreur = null
     where id = p_fermeture and account_id = p_account and statut = 'programmee';
    -- 30/11 (C-1) : une personne qui remplace le bilan d'une fermeture déjà suivie décide de ce qui sera effacé. Sa
    -- ligne au journal, à son nom, dit ce qui change (identifiants seulement : aucun nom d'espace). Même forme que
    -- « fermeture_gelee » et « fermeture_programmee » ; le préfixe la range parmi les preuves gardées 36 mois.
    -- La relecture automatique d'un compte inactif (tâche de nuit, sans personne connectée) n'écrit pas cette ligne :
    -- son exécution laisse déjà « compte_ferme ».
    if found and coalesce(v_deja_suivie, false) and (select auth.uid()) is not null then
      insert into public.audit_log (account_id, organization_id, action, details)
      values ((select auth.uid()), null, 'fermeture_bilan_enregistre',
              jsonb_build_object(
                'fermeture_id', p_fermeture, 'compte', p_account,
                'espaces_avant', coalesce((select jsonb_agg(e -> 'organisation')
                                             from jsonb_array_elements(
                                               case when jsonb_typeof(v_avant -> 'organisations_effacees') = 'array'
                                                    then v_avant -> 'organisations_effacees' else '[]'::jsonb end) e), '[]'::jsonb),
                'espaces_apres', coalesce((select jsonb_agg(e -> 'organisation')
                                             from jsonb_array_elements(v_par_org) e), '[]'::jsonb),
                'artisan_avant', v_avant -> 'artisan', 'artisan_apres', to_jsonb(v_artisan)));
    end if;
  end if;
  return v_bilan;
end $function$;

select public.fermer_fonctions_a_anon();
