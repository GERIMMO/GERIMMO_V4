-- LOYERS DU MOIS — l'état des loyers d'un bail est calculé une fois, quel que soit le plan choisi (09/12/2026).
--
-- Constat du 08/12/2026, contrôle automatique de la PR #427 (tentative 1, PostgreSQL 18) : le test « l'état des loyers
-- n'est calculé que pour les baux qui ont un appel sur le mois demandé » a lu 14 calculs de `etat_loyers_bail` au lieu
-- d'un seul pour la lecture de novembre (une ligne rendue, juste). La même révision, rejouée, est passée ; sur environ
-- 300 contrôles depuis le 01/12, c'est le seul échec de ce genre.
--
-- Cause. Depuis 20261130130000, les baux à lire sont choisis dans une étape `materialized` (`baux_du_mois`) ; mais le
-- calcul de l'état des loyers restait une jointure `lateral` de la requête principale, au milieu des logements, des
-- personnes et des quittances. Le nombre de calculs dépendait donc de l'ordre des jointures que choisit le planificateur,
-- d'après les statistiques des tables : si une autre table passe en boucle extérieure autour du calcul, celui-ci est
-- refait pour chacune de ses lignes, avec le même bail. Rien ne l'interdisait, et le plan d'une fonction SQL est gardé
-- pour la session (plan « générique » de PostgreSQL 18) : il peut avoir été choisi quand les tables étaient presque
-- vides, puis servir quand elles ne le sont plus. Le résultat restait juste ; seul le coût variait. L'ordre exact du
-- 08/12 n'a pas été reproduit sur le banc local (PostgreSQL 18.7, 640 états de statistiques et 1 024 combinaisons de
-- réglages du planificateur essayés) : la correction ne dépend pas de cet ordre.
--
-- Correction, sans effet sur le résultat (signature, colonnes, contrôles de rôle et de portefeuille, statuts, dette
-- antérieure : inchangés) : le calcul est isolé dans une seconde étape `materialized` (`termes_du_mois`) dont la
-- source est la seule liste des baux retenus. Cette étape est calculée une fois ; le calcul y est fait une fois par bail
-- retenu ; les logements, les personnes et les quittances sont joints ensuite, sur des lignes déjà calculées. Aucun
-- plan ne peut plus refaire le calcul pour les lignes d'une autre table.
-- Aucune donnée n'est réécrite ; aucun index n'est créé. Rejouable : `create or replace`, les droits d'exécution en place
-- sont conservés.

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
  ),
  -- L'état des loyers, une fois par bail retenu (09/12) : cette étape ne lit que la liste des baux retenus, rien d'autre.
  -- Les logements, les personnes et les quittances sont joints APRÈS, sur ses lignes déjà calculées : aucun ordre de
  -- jointure ne peut plus refaire le calcul pour chaque ligne d'une autre table.
  termes_du_mois as materialized (
    select
      b.id as bail_id, b.lot_id, b.locataire_principal,
      e.appel_id, e.montant_du, e.montant_couvert, e.statut, e.terme_impute, e.dette_anterieure
    from baux_du_mois b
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
    where e.periode = date_trunc('month', p_mois)::date
  )
  select
    t.bail_id, t.appel_id, l.id, l.nom,
    -- « Nom Prénom », comme `nomComplet` partout ailleurs (audit 27/09).
    nullif(trim(coalesce(p.nom, '') || coalesce(' ' || p.prenom, '')), ''),
    t.montant_du, t.montant_couvert,
    -- Décompte de départ finalisé : le terme resté dû est repris au décompte, il n'est plus réclamé comme loyer (30/11).
    case when t.montant_du > t.montant_couvert and exists (
      select from public.restitutions r where r.bail_id = t.bail_id and r.statut = 'finalise'
    ) then 'au_decompte' else t.statut end,
    q.id, q.est_quittance, q.email_envoye_at,
    case when t.dette_anterieure > 0 then t.terme_impute end,
    case when t.dette_anterieure > 0 then t.dette_anterieure end
  from termes_du_mois t
  join public.lots l on l.id = t.lot_id
  left join public.persons p on p.id = t.locataire_principal
  left join public.quittances q on q.appel_id = t.appel_id
  order by 5 nulls last, 4;
$function$;

select public.fermer_fonctions_a_anon();
