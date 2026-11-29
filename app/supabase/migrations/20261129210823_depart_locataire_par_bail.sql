-- Un ancien logement et un bail en préparation chez le même bailleur peuvent coexister.
-- Les gestes de préparation portent sur le dossier locataire ; le congé garde son filtre par bail actif.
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
  ) and not exists (
    select 1 from public.baux b
    join public.persons p on p.id = public.ma_personne_locataire(p_org)
                        and p.organization_id = b.organization_id
    left join public.bail_personnes bp on bp.organization_id = b.organization_id
        and bp.bail_id = b.id and bp.person_id = p.id and bp.role = 'colocataire'
    where b.organization_id = p_org and b.etat = 'brouillon'
      and (b.locataire_principal = p.id or bp.id is not null)
      and (bp.date_depart is null or bp.date_depart >= public.aujourdhui_paris())
  );
$$;
revoke all on function public.mon_depart_individuel_locataire(uuid) from public, anon;
grant execute on function public.mon_depart_individuel_locataire(uuid) to authenticated;

-- Montant indicatif de l'accueil historique. Les écritures et l'échéancier restent intacts.
-- La limite est propre au bail et à la personne. Réutiliser l'imputation de l'échéancier.
create or replace function public.mon_reste_du_historique_locataire(p_org uuid)
returns numeric
language sql stable security definer
set search_path = ''
as $$
  with mes_baux as (
    select b.id, max(case
      when bp.date_depart < public.aujourdhui_paris() then coalesce(bp.date_solidarite_fin, bp.date_depart)
      else public.aujourdhui_paris()
    end) dernier_jour
    from public.baux b
    join public.persons p on p.organization_id = b.organization_id and p.account_id = (select auth.uid())
    left join public.bail_personnes bp on bp.organization_id = b.organization_id
        and bp.bail_id = b.id and bp.person_id = p.id and bp.role = 'colocataire'
    where b.organization_id = p_org and b.etat in ('actif', 'preavis', 'termine')
      and (b.locataire_principal = p.id or bp.id is not null)
      and exists (
        select 1 from public.memberships m where m.account_id = p.account_id
          and m.organization_id = b.organization_id and m.role = 'locataire'
          and m.status in ('active', 'inactive')
      )
    group by b.id
  )
  select coalesce(sum(greatest(0, round(e.montant_du, 2) - round(e.montant_couvert, 2))), 0)
  from mes_baux b cross join lateral public.etat_loyers_bail_brut(b.id) e
  where e.date_echeance <= least(b.dernier_jour, public.aujourdhui_paris())
    and e.statut in ('impaye', 'partiel');
$$;
revoke all on function public.mon_reste_du_historique_locataire(uuid) from public, anon;
grant execute on function public.mon_reste_du_historique_locataire(uuid) to authenticated;

select public.fermer_fonctions_a_anon();
