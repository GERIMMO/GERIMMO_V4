-- 08 · Garder les contrôles du profil lors de l’exécution du contrat.
-- Extraire à l’identique les conditions communes de 20261002100000.
create or replace function socle.profil_affectable(
  p_artisan uuid, p_org uuid, p_metier public.artisan_metier,
  p_code_postal text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.artisans a
    where a.id = p_artisan
      and a.statut_plateforme = 'valide'
      and a.blacklist_globale_le is null
      and a.siret_etat = 'verifie'
      and (
        exists (select 1 from public.artisan_agences aa
                where aa.artisan_id = a.id and aa.organization_id = p_org
                  and aa.statut = 'actif' and aa.blacklist_le is null)
        or (a.visibilite = 'publique'
            and not exists (select 1 from public.artisan_agences aa
                            where aa.artisan_id = a.id and aa.organization_id = p_org
                              and (aa.blacklist_le is not null or aa.statut = 'desactive')))
      )
      and exists (select 1 from public.artisan_metiers am
                  where am.artisan_id = a.id and am.metier = p_metier)
      -- 4. Sa zone, quand on la contrôle : code postal ou département.
      and (p_code_postal is null
           or exists (select 1 from public.artisan_zones az
                      where az.artisan_id = a.id
                        and public.zone_artisan_couvre(az.code_postal, p_code_postal)))
  );
$$;
revoke all on function socle.profil_affectable(uuid,uuid,public.artisan_metier,text) from public,anon,authenticated,service_role;

-- Les consultations et nouvelles attributions vérifient toujours la décennale.
create or replace function public.artisan_affectable(
  p_artisan uuid, p_org uuid, p_metier public.artisan_metier,
  p_nature public.nature_travaux, p_code_postal text default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select socle.profil_affectable(p_artisan,p_org,p_metier,p_code_postal)
     and (not public.decennale_requise(p_nature)
          or public.artisan_decennale_valide(p_artisan));
$$;
