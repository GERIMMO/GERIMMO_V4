-- Un constat ancien de supervision ne prouve pas une réponse de l’Annuaire.
alter table public.artisans add column if not exists siret_registre_verifie_le timestamptz;
grant select (siret_registre_verifie_le) on public.artisans to authenticated;

-- Le serveur n’appelle cette fonction qu’après avoir obtenu l’établissement
-- actif exact. La fiche doit toujours correspondre à la lecture initiale.
create or replace function public.consigner_siret_registre_artisan(
  p_artisan uuid, p_siret text, p_statut public.artisan_statut_plateforme
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.artisans
     set siret_registre_verifie_le = clock_timestamp()
   where id = p_artisan and siret = p_siret and statut_plateforme = p_statut
     and p_statut = 'en_attente';
  if not found then
    raise exception 'Le SIRET ou le statut a changé. Rechargez la fiche.';
  end if;
end;
$$;
revoke all on function public.consigner_siret_registre_artisan(uuid, text, public.artisan_statut_plateforme)
  from public, anon, authenticated;
grant execute on function public.consigner_siret_registre_artisan(uuid, text, public.artisan_statut_plateforme)
  to service_role;

create or replace function socle.invalider_constat_siret_artisan()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.siret_registre_verifie_le := null;
  return new;
end;
$$;
revoke all on function socle.invalider_constat_siret_artisan() from public, anon, authenticated, service_role;
create or replace trigger invalider_constat_siret_artisan
  before update of siret on public.artisans
  for each row when (new.siret is distinct from old.siret)
  execute function socle.invalider_constat_siret_artisan();

-- Les anciens et nouveaux écrans empruntent la même décision de supervision.
-- Ses écritures sont annulées ensemble si le constat ou une pièce manque.
create or replace function socle.controler_validation_inscription_artisan()
returns trigger language plpgsql set search_path = '' as $$
declare
  jour date := public.aujourdhui_paris();
  justificatif public.artisan_piece_type;
begin
  if not exists (
    select 1 from public.artisans
     where id = new.artisan_id and siret_registre_verifie_le is not null
  ) then
    raise exception 'Vérifiez d’abord le SIRET dans l’Annuaire des Entreprises.';
  end if;

  foreach justificatif in array array['kbis', 'urssaf']::public.artisan_piece_type[] loop
    perform 1 from public.artisan_pieces p
     where p.artisan_id = new.artisan_id and p.type = justificatif and p.retiree_le is null
       and p.expire_le >= jour
     limit 1 for share;
    if not found then
      raise exception 'Ajoutez % avant de valider l’inscription.',
        case justificatif when 'kbis' then 'un extrait Kbis en cours de validité'
          else 'une attestation de vigilance URSSAF en cours de validité' end;
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function socle.controler_validation_inscription_artisan() from public, anon, authenticated, service_role;
create or replace trigger controler_validation_inscription_artisan
  before insert on public.artisan_validations
  for each row when (new.decision = 'validation')
  execute function socle.controler_validation_inscription_artisan();

notify pgrst, 'reload schema';
