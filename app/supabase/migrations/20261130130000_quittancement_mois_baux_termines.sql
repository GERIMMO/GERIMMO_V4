-- LOYERS DU MOIS — l'historique d'un mois ne change plus à la clôture d'un bail (30/11/2026).
--
-- Audit de cohérence du 30/11/2026, reproduit en base le même jour. `quittancement_mois` ne lisait que les baux actifs ou
-- en préavis, alors qu'elle sert à la fois aux gestes du mois en cours ET à l'historique mensuel et aux exports. Dès la
-- clôture d'un bail (`terminer_bail`), tous ses loyers disparaissaient des vues mensuelles, y compris pour les mois PASSÉS :
-- un bail de 900 + 60 €, entré le 15/09, congé pour le 20/11, septembre et octobre payés, novembre (640 € au prorata)
-- impayé. Avant la clôture : octobre « Attendu 960,00 € · Reçu 960,00 € », novembre « Reste dû 640,00 € ». Après : les
-- deux mois à 0,00 € (« Aucun loyer demandé sur cette période »), exports `Total;;0,00;0,00;0,00`, alors que la fiche du
-- bail disait toujours « Reste dû 640,00 € » et que l'alerte « Loyer impayé » restait ouverte.
--
-- Trois changements, et eux seuls (signature, colonnes rendues, contrôles de rôle et de portefeuille : inchangés) :
-- 1. les baux clôturés (`termine`) sont lus comme les baux actifs et en préavis : un terme appelé reste dans son mois ;
--    un bail en brouillon reste exclu ;
-- 2. après un décompte de départ FINALISÉ (`restitutions.statut = 'finalise'`), un terme resté dû est « repris au
--    décompte » : le statut rendu est `au_decompte` au lieu de « impayé », « partiel » ou « à échoir » — la même règle que
--    l'échéancier du locataire (`mon_echeancier_locataire`, 20261112195752). Un terme soldé garde son statut.
-- 3. PERFORMANCE, sans effet sur le résultat. Les baux clôturés s'accumulent au fil des années, et l'état des loyers
--    (`etat_loyers_bail`) était calculé pour chaque bail lu avant de ne garder que le mois demandé. Seuls les baux qui ont
--    un appel de loyer sur ce mois sont désormais calculés. Un bail sans appel ce mois-là ne rendait déjà aucune ligne
--    (les lignes de `etat_loyers_bail` sont ses appels) : le résultat est identique. La lecture est couverte par les
--    index existants sur `appels_loyer (bail_id, periode)` — la contrainte d'unicité `appels_loyer_bail_id_periode_key`
--    et `appels_loyer_bail_idx`, tous deux de 20260801_s5_appels_loyer.sql ; aucun index n'est créé.
--    Essai du 30/11/2026 sur le banc local (PostgreSQL 16) : 120 baux clôturés sans terme sur le mois demandé et un bail
--    avec terme — l'état des loyers est calculé 1 fois au lieu de 121, avec ou sans statistiques de table (environ 20 ms
--    au lieu de 200) ; sur 25 mois, les lignes rendues avec et sans ce filtre sont identiques. Le contrôle automatique
--    (PostgreSQL 18) a montré que l'ordre n'était pas garanti par une simple condition : les baux à lire sont donc choisis
--    dans une étape `materialized`, calculée avant l'état des loyers quelle que soit la version.
-- Aucune donnée n'est réécrite. Rejouable : `create or replace`, les droits d'exécution en place sont conservés.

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
$function$;

select public.fermer_fonctions_a_anon();
