-- RETOUR de 20261130130000_quittancement_mois_baux_termines.sql (loyers du mois : baux clôturés et termes repris au
-- décompte, 30/11/2026).
--
-- À jouer APRÈS avoir remis le code précédent. Rend à `quittancement_mois` sa définition d'avant, à l'identique (celle de
-- 20260927186000_quittancement_mois_portefeuille_et_nom.sql, relue par `pg_get_functiondef` sur une base reconstruite) :
-- les baux clôturés ne sont plus lus, le statut « repris au décompte » n'est plus rendu, et le filtre posé en amont du
-- calcul (seuls les baux qui ont un appel sur le mois demandé) disparaît avec eux — sans les baux clôturés, il ne
-- changeait que le coût de la lecture, jamais son résultat. RÉINTRODUIT le défaut corrigé : dès la clôture d'un bail, ses
-- loyers disparaissent des vues mensuelles et des exports, y compris pour les mois passés.
-- Aucune donnée n'est touchée ; les droits d'exécution en place sont conservés.
-- Une seule instruction : le fichier passe ou s'arrête d'un bloc. Rejouable.

do $retour_quittancement_mois_baux_termines$
begin
  -- Registre des migrations (constat RET-01 du 25/11/2026) : la version est retirée dans ce bloc unique, sans quoi le
  -- chantier « Migrations Supabase » refuserait de rejouer la migration.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261130130000';
  end if;
  execute $definition$
create or replace function public.quittancement_mois(p_org uuid, p_mois date)
 returns table(bail_id uuid, appel_id uuid, lot_id uuid, lot_nom text, locataire text, montant_du numeric, montant_couvert numeric, statut text, quittance_id uuid, est_quittance boolean, email_envoye_at timestamp with time zone, dette_anterieure_periode date, dette_anterieure_reste numeric)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select
    b.id, e.appel_id, l.id, l.nom,
    -- « Nom Prénom », comme `nomComplet` partout ailleurs (audit 27/09).
    nullif(trim(coalesce(p.nom, '') || coalesce(' ' || p.prenom, '')), ''),
    e.montant_du, e.montant_couvert, e.statut,
    q.id, q.est_quittance, q.email_envoye_at,
    case when e.dette_anterieure > 0 then e.terme_impute end,
    case when e.dette_anterieure > 0 then e.dette_anterieure end
  from public.baux b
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
  where b.organization_id = p_org
    and b.etat in ('actif', 'preavis')
    and e.periode = date_trunc('month', p_mois)::date
    and b.organization_id in (select public.org_ids_avec_roles(
      array['admin_agence','agent','proprietaire_direct']::public.membership_role[]))
    -- RM-18.1.3 : l'agent ne lit que les baux de son portefeuille.
    and not public.bail_hors_portefeuille(p_org, b.id)
  order by 5 nulls last, 4;
$function$
  $definition$;
end $retour_quittancement_mois_baux_termines$;
