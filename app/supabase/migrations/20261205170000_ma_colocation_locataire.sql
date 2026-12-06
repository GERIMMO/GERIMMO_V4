-- Colocation : le locataire voit avec qui il partage le bail, et la part de chacun.
--
-- Audit des écrans du 05/12/2026 (L-01, point 9 du plan ; accord du dirigeant « Ok pour le plan », puis « Oui, commence
-- pendant que je transmets à Codex », 05/12) : en colocation (bail unique), l'espace locataire ne disait ni qui étaient
-- les colocataires, ni la part de chacun, ni que le loyer est appelé une seule fois pour tout le logement. Le
-- propriétaire voit tout cela sur la fiche du bail ; le locataire lisait un « reste à régler » sans savoir qu'il est
-- commun.
--
-- Le locataire ne lit pas bail_personnes (aucune règle d'accès pour lui) : une fonction en lecture seule rend, pour ses
-- baux en cours (ceux de mon_bail_locataire, mêmes conditions d'adhésion et d'occupation), le locataire principal et
-- les colocataires — nom, part au bail, date de départ. Rien d'autre : ni garant, ni coordonnées, ni pièce.
-- Seulement le bail unique de colocation : pas un contrat individuel par chambre (chacun son bail), pas un bail consenti
-- à deux époux ou partenaires de PACS (ce n'est pas une colocation, art. 8-1 de la loi du 6 juillet 1989).

create or replace function public.ma_colocation_locataire(p_org uuid)
returns table(bail_id uuid, person_id uuid, nom text, moi boolean, principal boolean, quote_part numeric, date_depart date)
language sql stable security definer set search_path = ''
as $$
  with baux as (
    select b.id, b.locataire_principal
    from public.mon_bail_locataire(p_org) m
    join public.baux b on b.id = m.bail_id
    where b.type = 'colocation' and b.chambre_id is null and not coalesce(b.locataires_epoux_pacses, false)
      and exists (select 1 from public.bail_personnes bp where bp.bail_id = b.id and bp.role = 'colocataire')
  ), membres as (
    select b.id as bail_id, p.id as person_id, true as principal, null::numeric as quote_part, null::date as date_depart
    from baux b join public.persons p on p.id = b.locataire_principal
    union all
    select bp.bail_id, bp.person_id, false, bp.quote_part, bp.date_depart
    from baux b join public.bail_personnes bp on bp.bail_id = b.id and bp.role = 'colocataire'
    where bp.person_id is distinct from b.locataire_principal
  )
  select m.bail_id, m.person_id,
         nullif(concat_ws(' ', nullif(btrim(p.prenom), ''), nullif(btrim(p.nom), '')), ''),
         p.account_id is not distinct from (select auth.uid()) and p.account_id is not null,
         m.principal, m.quote_part, m.date_depart
  from membres m
  join public.persons p on p.id = m.person_id and p.organization_id = p_org
  order by m.bail_id, m.principal desc, m.date_depart nulls first, p.nom, p.prenom, m.person_id;
$$;

revoke all on function public.ma_colocation_locataire(uuid) from public, anon;
grant execute on function public.ma_colocation_locataire(uuid) to authenticated;

select public.fermer_fonctions_a_anon();
