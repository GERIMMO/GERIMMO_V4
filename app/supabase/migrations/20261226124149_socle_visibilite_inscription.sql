-- 08-05, Q145. Une réponse explicite peut attendre les contrôles humains.
-- Aucune valeur par défaut, aucune reprise des fiches inscrites auparavant.
alter table public.artisans add column if not exists publication_demandee_le timestamptz;
revoke all (publication_demandee_le) on public.artisans from public, anon, authenticated;

-- L'accord accompagne la création dans la même transaction. La procédure
-- historique vérifie l'identité, y compris pour réclamer une fiche invitée.
create or replace function public.inscrire_entreprise_reseau_essai(
  p_raison_sociale text, p_siret text, p_telephone text, p_email text,
  p_metiers public.artisan_metier[], p_codes_postaux text[],
  p_diffusion text, p_accord boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  auteur uuid := auth.uid();
  fiche uuid;
begin
  if current_database() <> 'gerimmo_ci_socle' then
    raise exception 'Inscription réservée aux essais locaux.';
  end if;
  if auteur is null or public.session_artisan_diagnostic_active() then
    raise exception 'Accès refusé.';
  end if;
  if p_diffusion is null or p_diffusion not in ('privee','publique')
     or p_accord is distinct from (p_diffusion = 'publique') then
    raise exception 'Confirmez votre choix de visibilité.';
  end if;
  -- Deux clics ou une réponse perdue ne redonnent jamais un accord retiré.
  perform 1 from public.accounts where id = auteur and efface_le is null for update;
  if not found then raise exception 'Accès refusé.'; end if;
  select id into fiche from public.artisans where account_id = auteur and siret = btrim(p_siret);
  if found then return fiche; end if;

  fiche := public.inscrire_mon_entreprise_artisan(
    p_raison_sociale,p_siret,p_telephone,p_email,p_metiers,p_codes_postaux);
  update public.artisans set visibilite = 'privee',
    publication_demandee_le = case when p_accord and statut_plateforme = 'en_attente' then clock_timestamp() end
    where id = fiche and account_id = auteur;
  if not found then raise exception 'Accès refusé.'; end if;
  return fiche;
end;
$$;
revoke all on function public.inscrire_entreprise_reseau_essai(text,text,text,text,public.artisan_metier[],text[],text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.inscrire_entreprise_reseau_essai(text,text,text,text,public.artisan_metier[],text[],text,boolean) to authenticated;

-- Le réglage habituel « privé » retire aussi une demande en attente.
-- Ne jamais transmettre un accord à un autre compte.
create or replace function socle.retirer_accord_publication()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.visibilite = 'publique' and old.statut_plateforme <> 'valide' then
    raise exception 'La publication attend la validation de votre inscription.';
  end if;
  new.publication_demandee_le := null;
  return new;
end;
$$;
revoke all on function socle.retirer_accord_publication() from public,anon,authenticated,service_role;
create or replace trigger retirer_accord_publication
  before update of visibilite, account_id on public.artisans for each row
  when (old.publication_demandee_le is not null)
  execute function socle.retirer_accord_publication();

-- Le SIRET seul ne suffit pas. La décision et sa trace de supervision
-- sont enregistrées par la procédure de validation existante.
create or replace function socle.appliquer_accord_publication()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_database() <> 'gerimmo_ci_socle' then return new; end if;
  if new.account_id is distinct from old.account_id or new.statut_plateforme = 'refuse' then
    new.publication_demandee_le := null;
  elsif old.statut_plateforme = 'en_attente' and new.statut_plateforme = 'valide'
    and new.siret_etat = 'verifie' and new.statut_decide_par = auth.uid()
    and public.is_super_admin() and public.artisan_assurance_deposee(new.id)
    and new.publication_demandee_le is not null then
    new.visibilite := 'publique';
  end if;
  return new;
end;
$$;
revoke all on function socle.appliquer_accord_publication() from public,anon,authenticated,service_role;
create or replace trigger appliquer_accord_publication
  before update of statut_plateforme on public.artisans for each row
  when (old.publication_demandee_le is not null)
  execute function socle.appliquer_accord_publication();

create or replace function public.ma_publication_en_attente()
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if current_database() <> 'gerimmo_ci_socle' then
    raise exception 'Consultation réservée aux essais locaux.';
  end if;
  return exists(select 1 from public.artisans
    where id = public.exiger_artisan_reel() and account_id = auth.uid()
      and visibilite = 'privee' and publication_demandee_le is not null);
end;
$$;
revoke all on function public.ma_publication_en_attente() from public,anon,authenticated,service_role;
grant execute on function public.ma_publication_en_attente() to authenticated;
