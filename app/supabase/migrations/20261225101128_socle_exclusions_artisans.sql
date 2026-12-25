-- L'exclusion reste celle du profil historique global ou du carnet local.
-- Les contrôles historiques connaissent incident_interventions. Ajouter les
-- missions acceptées du nouveau parcours, sans en révéler les dossiers.
create index if not exists missions_acceptees_par_artisan
  on socle.missions_artisans(artisan_id,organization_id,id) where reponse='acceptee';

create or replace function socle.proteger_missions_exclusion()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  entreprise uuid;
  espace uuid;
begin
  if tg_table_name = 'artisans' then
    entreprise := new.id;
  else
    entreprise := new.artisan_id;
    espace := new.organization_id;
    -- Même verrou que pour la décision globale et l'accord de l'artisan.
    perform 1 from public.artisans where id=entreprise for update;
  end if;
  -- Tant qu'une facture peut être à déposer ou à corriger, le prestataire
  -- doit conserver l'accès à la mission. Ne jamais valider à sa place.
  if exists (
    select 1 from socle.missions_artisans m
    where m.artisan_id=entreprise and (espace is null or m.organization_id=espace)
      and m.reponse='acceptee' and not exists (
        select 1 from socle.factures_missions f
        where f.organization_id=m.organization_id and f.intervention_id=m.id and f.statut='validee'
      )
  ) then
    raise exception 'Une intervention est en cours. Terminez son suivi avant cette décision.';
  end if;
  return new;
end;
$$;
revoke all on function socle.proteger_missions_exclusion() from public,anon,authenticated,service_role;

create or replace trigger garder_missions_exclusion_globale
  before update of blacklist_globale_le on public.artisans
  for each row when (new.blacklist_globale_le is not null and old.blacklist_globale_le is null)
  execute function socle.proteger_missions_exclusion();
create or replace trigger garder_missions_exclusion_locale
  before insert or update of blacklist_le on public.artisan_agences
  for each row when (new.blacklist_le is not null)
  execute function socle.proteger_missions_exclusion();

-- Une décision concurrente a pu s'intercaler depuis l'affichage du devis.
-- En reprenant la fiche avant l'accord, les deux opérations se sérialisent.
create or replace function socle.verifier_exclusion_avant_accord()
returns trigger language plpgsql security definer set search_path = '' as $$
declare debut timestamptz;
begin
  select a.blacklist_globale_le into debut from public.artisans a where a.id=new.artisan_id for share;
  if debut is not null or exists (
    select 1 from public.artisan_agences aa
    where aa.organization_id=new.organization_id and aa.artisan_id=new.artisan_id and aa.blacklist_le is not null
  ) then
    raise exception 'Cette mission ne peut plus être acceptée.';
  end if;
  return new;
end;
$$;
revoke all on function socle.verifier_exclusion_avant_accord() from public,anon,authenticated,service_role;
create or replace trigger verifier_exclusion_avant_accord
  before insert or update of reponse on socle.missions_artisans
  for each row when (new.reponse='acceptee')
  execute function socle.verifier_exclusion_avant_accord();

-- L'ancienne commande de supervision reste utilisable. Contrôler aussi les
-- décisions qui arrivent par ce chemin. Toute erreur annule la transaction.
create or replace function socle.tracer_exclusion_artisan()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_super_admin() is not true or new.decide_par is distinct from auth.uid() then
    raise exception 'Accès réservé à la supervision.';
  end if;
  if length(btrim(coalesce(new.motif,''), E' \t\r\n' || chr(160))) not between 1 and 1000 then
    raise exception 'Précisez le motif de cette décision.';
  end if;
  -- Après l'attente du verrou de la fiche, dater la décision au moment
  -- de son inscription et non à l'ouverture de la transaction.
  new.created_at := clock_timestamp();
  -- Comme la suspension, l'exclusion concerne la fiche de la plateforme.
  -- Reprendre la catégorie et le format du journal de la supervision.
  perform public.log_sa_access(null,'examen_inscription_artisan',
    jsonb_build_object('artisan_id',new.artisan_id,'operation_demandee',new.decision));
  return new;
end;
$$;
revoke all on function socle.tracer_exclusion_artisan() from public,anon,authenticated,service_role;
create or replace trigger tracer_exclusion_artisan
  before insert on public.artisan_validations
  for each row when (new.decision in ('blacklist_globale','levee_blacklist'))
  execute function socle.tracer_exclusion_artisan();

-- La fiche affiche les décisions par date puis identifiant décroissants.
-- Le serveur compare la dernière décision affichée sous verrou et conserve
-- l'historique déjà utilisé par la supervision et par l'artisan concerné.
create or replace function public.decider_exclusion_artisan(
  p_artisan uuid, p_exclure boolean, p_motif text, p_precedente uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare
  auteur uuid := auth.uid();
  motif_saisi text := btrim(coalesce(p_motif,''), E' \t\r\n' || chr(160));
  choix public.artisan_decision_plateforme;
  exclu boolean;
  derniere public.artisan_validations;
  avant uuid;
begin
  -- Le circuit de notification de l'article A10 ne couvre pas encore
  -- l'exclusion. En attendant, réserver la nouvelle commande au banc.
  if current_database() <> 'gerimmo_ci_socle' then
    raise exception 'Commande réservée au banc local.';
  end if;
  if auteur is null or public.is_super_admin() is not true then
    raise exception 'Accès réservé à la supervision.';
  end if;
  if p_exclure is null or length(motif_saisi) not between 1 and 1000 then
    raise exception 'Précisez le motif de cette décision.';
  end if;
  choix := case when p_exclure then 'blacklist_globale' else 'levee_blacklist' end;
  select a.blacklist_globale_le is not null into exclu from public.artisans a
    where a.id=p_artisan for update;
  if not found then raise exception 'Fiche indisponible.'; end if;
  select * into derniere from public.artisan_validations v where v.artisan_id=p_artisan
    order by v.created_at desc,v.id desc limit 1;
  if derniere.id is distinct from p_precedente then
    -- Un second clic identique ou une réponse perdue ne recrée aucune ligne.
    select v.id into avant from public.artisan_validations v where v.artisan_id=p_artisan
      order by v.created_at desc,v.id desc offset 1 limit 1;
    if avant is not distinct from p_precedente and exclu=p_exclure
       and derniere.decision=choix and derniere.decide_par=auteur and derniere.motif=motif_saisi then
      return;
    end if;
    raise exception 'La décision a changé. Rechargez la fiche.';
  end if;
  if exclu=p_exclure then raise exception 'Rechargez la fiche avant cette décision.'; end if;

  -- Un seul circuit pour le profil, les consultations historiques et la trace.
  -- Le motif reste dans la décision et ne passe jamais dans le journal.
  perform public.artisan_decider_plateforme(p_artisan,choix,motif_saisi);
end;
$$;
revoke all on function public.decider_exclusion_artisan(uuid,boolean,text,uuid) from public,anon,service_role;
grant execute on function public.decider_exclusion_artisan(uuid,boolean,text,uuid) to authenticated;
notify pgrst,'reload schema';
