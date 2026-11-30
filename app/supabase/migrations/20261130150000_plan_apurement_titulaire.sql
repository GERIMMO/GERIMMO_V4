-- ESPACE LOCATAIRE — le plan de paiement d'un ancien bail reste lu par son titulaire (30/11/2026).
--
-- Réserve de la septième relecture de la PR #378 (« suites locataire »), constatée en base le même jour. La migration
-- 20261129210823_depart_locataire_par_bail a restreint `mon_plan_apurement` au seul bail occupé (« le bail le plus récent
-- de `mon_bail_locataire` »). Le but était d'écarter un cas : l'ancien colocataire ne doit pas lire le plan du bail qu'il
-- a quitté, car ce plan peut reprendre des dettes nées après la fin de son engagement. Le filtre écartait bien plus :
-- un locataire SEUL titulaire d'un bail A terminé le 30/09, août et septembre impayés (1 280 €) sous un plan actif, et
-- d'un bail B en cours et soldé, ne voyait plus ni les tranches ni l'alerte « Tranche en retard » de A, alors que cette
-- dette est entièrement la sienne. Même effet avec deux baux en cours, plan sur le plus ancien. Avant la PR, ce plan
-- était lu.
--
-- Un seul changement : la condition « bail occupé » est remplacée par « bail que la personne connectée n'a pas quitté
-- comme colocataire » (ligne `bail_personnes` de rôle `colocataire` dont la date de départ est passée, au jour de Paris
-- — la même règle que l'échéancier du locataire). Le titulaire et un colocataire encore présent lisent les plans de tous
-- leurs baux de l'espace ; l'ancien colocataire ne lit plus celui du bail quitté. Le contrôle d'accès
-- (`verifier_locataire_du_bail`), les colonnes rendues et l'ordre sont inchangés. La demande d'un nouveau plan
-- (`demander_plan_apurement`, `ma_demande_plan_apurement`) reste limitée au bail occupé et à sa seule dette échue :
-- elle n'est pas touchée ici.
--
-- Définition de départ : celle laissée par 20261129210823, relue par `pg_get_functiondef` sur une base reconstruite
-- depuis le manifeste ; seul le filtre change.
-- Aucune donnée n'est réécrite. Rejouable : `create or replace`, les droits d'exécution en place sont conservés.
-- Retour arrière : supabase/retours-arriere/20261130150000_plan_apurement_titulaire.retour.sql (à jouer avant celui de
-- 20261129210823).

create or replace function public.mon_plan_apurement(p_org uuid)
 returns table(plan_id uuid, bail_id uuid, etat text, date_arrete date, dette_initiale numeric, acompte numeric, mensualite numeric, nombre_tranches smallint, premiere_echeance date, date_acceptation date, conditions text, document_id uuid, document_signe_id uuid, dette_restante numeric, tranches jsonb, demande_en_cours boolean)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select p.id, p.bail_id, p.etat, p.date_arrete, p.dette_initiale, p.acompte, p.mensualite, p.nombre_tranches, p.premiere_echeance,
    p.date_acceptation, p.conditions, p.document_id, p.document_signe_id,
    case when p.etat in ('actif','en_defaut') then public.dette_echue_bail(p.bail_id) else null end,
    (select coalesce(jsonb_agg(jsonb_build_object('rang', t.rang, 'echeance', t.echeance, 'montant', t.montant, 'statut', t.statut, 'constatee_le', t.constatee_le, 'en_retard', t.en_retard) order by t.rang), '[]'::jsonb)
       from public.plan_apurement_tranches t where t.plan_id = p.id),
    exists (select 1 from public.alerts a where a.organization_id = p_org and a.type = 'plan_apurement_demande' and a.statut = 'ouverte' and (a.details ->> 'bail_id')::uuid = p.bail_id)
  from public.plans_apurement p
  where p.organization_id = p_org and public.verifier_locataire_du_bail(p_org, p.bail_id)
    and not exists (
      select 1 from public.bail_personnes bp
      join public.persons pe on pe.id = bp.person_id and pe.organization_id = bp.organization_id
      where bp.bail_id = p.bail_id and bp.organization_id = p.organization_id
        and pe.account_id = (select auth.uid())
        and bp.role = 'colocataire' and bp.date_depart < public.aujourdhui_paris())
  order by (p.etat in ('propose','actif','en_defaut')) desc, p.created_at desc;
$function$;

select public.fermer_fonctions_a_anon();
