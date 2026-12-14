-- RETOUR de 20261209100000_quittancement_mois_calcul_unique.sql (loyers du mois : l'état des loyers d'un bail est
-- calculé une fois, quel que soit le plan choisi, 09/12/2026).
--
-- À jouer APRÈS avoir remis le code précédent (le code de l'application n'a pas changé avec cette migration : rien à
-- remettre). Rend à `quittancement_mois` sa définition d'avant, à l'identique (celle de
-- 20261130130000_quittancement_mois_baux_termines.sql, recopiée du fichier) : le calcul de l'état des loyers redevient
-- une jointure de la requête principale. RÉINTRODUIT le défaut corrigé : selon l'ordre des jointures choisi par le
-- planificateur, ce calcul peut être refait pour chaque ligne d'une autre table (le résultat reste juste, le coût non).
-- Se joue AVANT le retour de 20261130130000, qui rend ensuite la définition de 20260927186000.
-- Aucune donnée n'est touchée ; les droits d'exécution en place sont conservés.
-- Une seule instruction : le fichier passe ou s'arrête d'un bloc. Rejouable.

do $retour_quittancement_mois_calcul_unique$
begin
  -- Registre des migrations (constat RET-01 du 25/11/2026) : la version est retirée dans ce bloc unique, sans quoi le
  -- chantier « Migrations Supabase » refuserait de rejouer la migration.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261209100000';
  end if;
  execute $definition$
create or replace function public.quittancement_mois(p_org uuid, p_mois date)
 returns table(bail_id uuid, appel_id uuid, lot_id uuid, lot_nom text, locataire text, montant_du numeric, montant_couvert numeric, statut text, quittance_id uuid, est_quittance boolean, email_envoye_at timestamp with time zone, dette_anterieure_periode date, dette_anterieure_reste numeric)
 language sql
 stable security definer
 set search_path to ''
as $function$
  -- Les baux à lire d'abord, et eux seuls : `materialized` force ce calcul AVANT l'état des loyers. Sans lui, le
  -- planificateur de PostgreSQL 18 (celui du contrôle automatique) calculait l'état de chaque bail de l'espace avant
  -- d'appliquer le filtre du mois ; PostgreSQL 16 le faisait dans l'ordre (constat du 30/11/2026).
  with baux_du_mois as materialized (
    select b.id, b.lot_id, b.locataire_principal
    from public.baux b
    where b.organization_id = p_org
      -- Un bail clôturé garde ses termes dans leur mois : l'historique ne change pas à la clôture (30/11).
      and b.etat in ('actif', 'preavis', 'termine')
      -- Avant tout calcul : seuls les baux qui ont un appel sur le mois demandé (index existant sur bail_id, periode).
      and exists (select from public.appels_loyer a
                  where a.bail_id = b.id and a.periode = date_trunc('month', p_mois)::date)
      and b.organization_id in (select public.org_ids_avec_roles(
        array['admin_agence','agent','proprietaire_direct']::public.membership_role[]))
      -- RM-18.1.3 : l'agent ne lit que les baux de son portefeuille.
      and not public.bail_hors_portefeuille(p_org, b.id)
  )
  select
    b.id, e.appel_id, l.id, l.nom,
    -- « Nom Prénom », comme `nomComplet` partout ailleurs (audit 27/09).
    nullif(trim(coalesce(p.nom, '') || coalesce(' ' || p.prenom, '')), ''),
    e.montant_du, e.montant_couvert,
    -- Décompte de départ finalisé : le terme resté dû est repris au décompte, il n'est plus réclamé comme loyer (30/11).
    case when e.montant_du > e.montant_couvert and exists (
      select from public.restitutions r where r.bail_id = b.id and r.statut = 'finalise'
    ) then 'au_decompte' else e.statut end,
    q.id, q.est_quittance, q.email_envoye_at,
    case when e.dette_anterieure > 0 then e.terme_impute end,
    case when e.dette_anterieure > 0 then e.dette_anterieure end
  from baux_du_mois b
  join public.lots l on l.id = b.lot_id
  left join public.persons p on p.id = b.locataire_principal
  cross join lateral (
    select
      x.appel_id, x.periode, x.montant_du, x.montant_couvert, x.statut,
      min(x.periode) filter (where x.montant_couvert < x.montant_du)
        over () as terme_impute,
      round(coalesce(sum(x.montant_du - x.montant_couvert) over (
        order by x.periode rows between unbounded preceding and 1 preceding
      ), 0), 2) as dette_anterieure
    from public.etat_loyers_bail(b.id) x
  ) e
  left join public.quittances q on q.appel_id = e.appel_id
  where e.periode = date_trunc('month', p_mois)::date
  order by 5 nulls last, 4;
$function$
  $definition$;
end $retour_quittancement_mois_calcul_unique$;
