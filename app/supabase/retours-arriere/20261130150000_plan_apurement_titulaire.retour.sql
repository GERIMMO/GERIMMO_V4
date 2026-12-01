-- RETOUR de 20261130150000_plan_apurement_titulaire.sql (plan de paiement d'un ancien bail lu par son titulaire,
-- 30/11/2026).
--
-- À jouer APRÈS avoir remis le code précédent, et AVANT le retour de 20261129210823_depart_locataire_par_bail, qui attend
-- le filtre rétabli ici et s'arrête sinon sur « Lecture locataire inattendue : public.mon_plan_apurement(uuid) ».
-- Rend à `mon_plan_apurement` sa définition d'avant, à l'identique (celle laissée par 20261129210823, relue par
-- `pg_get_functiondef` sur une base reconstruite depuis le manifeste) : seul le plan du bail occupé est de nouveau lu.
-- RÉINTRODUIT le défaut corrigé : le titulaire d'un bail terminé (ou de deux baux en cours) ne voit plus le plan de
-- paiement de l'autre bail, ni ses tranches en retard.
-- Aucune donnée n'est touchée ; les droits d'exécution en place sont conservés.
-- Une seule instruction : le fichier passe ou s'arrête d'un bloc. Rejouable.

do $retour_plan_apurement_titulaire$
begin
  -- Registre des migrations (constat RET-01 du 25/11/2026) : la version est retirée dans ce bloc unique, sans quoi le
  -- chantier « Migrations Supabase » refuserait de rejouer la migration.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261130150000';
  end if;
  execute $definition$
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
    and p.bail_id = (select b.bail_id from public.mon_bail_locataire(p_org) b limit 1)
  order by (p.etat in ('propose','actif','en_defaut')) desc, p.created_at desc;
$function$
  $definition$;
end $retour_plan_apurement_titulaire$;
