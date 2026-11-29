-- LMNP AU RÉEL — registre des immobilisations du loueur en meublé (29/11/2026).
--
-- Le loueur en meublé au réel inscrit ses immobilisations (terrain, structure, composants, mobilier, travaux, frais
-- d'acquisition incorporés) pour que Gerimmo calcule son plan d'amortissement (app/src/lib/lmnp/amortissements.ts).
-- Règles et sources : wiki/regles-metier/Location meublée au réel (LMNP).md (textes lus le 29/11/2026).
--
-- - Une ligne appartient au détenteur (la personne qui exerce l'activité de location meublée) et à un lot qu'il détient.
-- - Le propriétaire direct seul lit et écrit ; aucune écriture directe : tout passe par les deux fonctions ci-dessous,
--   qui tracent chaque geste dans audit_log. Une saisie erronée est retirée (retiree_le), jamais effacée.
-- - L'identifiant est fourni par l'écran : un double envoi du même formulaire modifie la même ligne au lieu d'en créer
--   une seconde.
-- - Le terrain n'a pas de durée (non amortissable) ; tout autre élément en a une. Gerimmo ne fixe aucune durée d'office.
-- Rejouable : chaque objet est créé ou remplacé sans erreur si la migration est jouée une seconde fois.

create table if not exists public.lmnp_immobilisations (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id),
  person_id uuid not null references public.persons(id),
  lot_id uuid not null references public.lots(id),
  nature text not null check (nature in ('terrain','structure','composant','mobilier','travaux','frais_acquisition')),
  libelle text not null check (length(btrim(libelle)) between 2 and 200),
  valeur_cents bigint not null check (valeur_cents >= 0 and valeur_cents <= 100000000000),
  acquis_le date not null check (acquis_le between date '1900-01-01' and date '2200-12-31'),
  mise_en_service date not null check (mise_en_service <= date '2200-12-31'),
  duree_annees numeric(6,2) check (duree_annees is null or (duree_annees > 0 and duree_annees <= 200)),
  sortie_le date check (sortie_le is null or sortie_le <= date '2200-12-31'),
  retiree_le timestamptz,
  auteur uuid not null references public.accounts(id),
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  constraint lmnp_immobilisations_terrain_sans_duree check ((nature = 'terrain') = (duree_annees is null)),
  constraint lmnp_immobilisations_dates check (mise_en_service >= acquis_le and (sortie_le is null or sortie_le >= mise_en_service))
);
create index if not exists lmnp_immobilisations_org_personne_idx on public.lmnp_immobilisations(organization_id, person_id);
create index if not exists lmnp_immobilisations_lot_idx on public.lmnp_immobilisations(lot_id);
create index if not exists lmnp_immobilisations_auteur_idx on public.lmnp_immobilisations(auteur);

alter table public.lmnp_immobilisations enable row level security;
revoke all on public.lmnp_immobilisations from public, anon, authenticated;
grant select on public.lmnp_immobilisations to authenticated;
grant all on public.lmnp_immobilisations to service_role;
drop policy if exists lmnp_immobilisations_lecture on public.lmnp_immobilisations;
create policy lmnp_immobilisations_lecture on public.lmnp_immobilisations for select to authenticated
  using (organization_id in (select public.org_ids_avec_roles(array['proprietaire_direct']::public.membership_role[])));

-- Gardes posées sur CETTE table seulement (voir 20261122190000_avenants_bail.sql : ne pas appeler
-- poser_gardes_abonnement()). Un espace fermé n'écrit plus ; une traversée de supervision reste en lecture seule.
drop trigger if exists abonnement_lmnp_immobilisations on public.lmnp_immobilisations;
create trigger abonnement_lmnp_immobilisations before insert or update or delete on public.lmnp_immobilisations
  for each row execute function public.refuser_ecriture_si_fermee();
drop trigger if exists traversee_lecture_seule on public.lmnp_immobilisations;
create trigger traversee_lecture_seule before insert or update or delete on public.lmnp_immobilisations
  for each row execute function support_interne.garder_ecriture_traversee();

create or replace function public.enregistrer_immobilisation_lmnp(
  p_id uuid, p_personne uuid, p_lot uuid, p_nature text, p_libelle text, p_valeur_cents bigint,
  p_acquis_le date, p_mise_en_service date, p_duree_annees numeric, p_sortie_le date
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  personne public.persons;
  existante public.lmnp_immobilisations;
  operation text;
begin
  if auth.uid() is null or p_id is null then raise exception 'Accès refusé'; end if;
  select * into personne from public.persons where id = p_personne;
  if personne.id is null or personne.organization_id not in
     (select public.org_ids_avec_roles(array['proprietaire_direct']::public.membership_role[])) then
    raise exception 'Accès refusé';
  end if;
  if not exists (select 1 from public.lots l where l.id = p_lot and l.organization_id = personne.organization_id) then
    raise exception 'Accès refusé';
  end if;
  if not exists (select 1 from public.detentions d where d.person_id = p_personne and d.lot_id = p_lot
                 and d.organization_id = personne.organization_id) then
    raise exception 'Ce propriétaire ne détient pas ce logement';
  end if;
  if p_nature is null or p_nature not in ('terrain','structure','composant','mobilier','travaux','frais_acquisition') then
    raise exception 'Nature d''immobilisation invalide';
  end if;
  if length(btrim(coalesce(p_libelle, ''))) not between 2 and 200 then raise exception 'Indiquez une désignation'; end if;
  if p_valeur_cents is null or p_valeur_cents < 0 or p_valeur_cents > 100000000000 then raise exception 'Montant invalide'; end if;
  if p_acquis_le is null or p_mise_en_service is null or p_acquis_le < date '1900-01-01'
     or p_mise_en_service > date '2200-12-31' or (p_sortie_le is not null and p_sortie_le > date '2200-12-31') then
    raise exception 'Date invalide';
  end if;
  if p_mise_en_service < p_acquis_le then
    raise exception 'La mise en service ne peut pas précéder l''acquisition';
  end if;
  if p_sortie_le is not null and p_sortie_le < p_mise_en_service then
    raise exception 'La sortie ne peut pas précéder la mise en service';
  end if;
  if (p_nature = 'terrain') <> (p_duree_annees is null) then
    raise exception 'Le terrain ne s''amortit pas ; tout autre élément a une durée';
  end if;
  if p_duree_annees is not null and (p_duree_annees <= 0 or p_duree_annees > 200) then raise exception 'Durée invalide'; end if;

  select * into existante from public.lmnp_immobilisations where id = p_id for update;
  if existante.id is null then
    insert into public.lmnp_immobilisations(id, organization_id, person_id, lot_id, nature, libelle, valeur_cents,
      acquis_le, mise_en_service, duree_annees, sortie_le, auteur)
    values (p_id, personne.organization_id, p_personne, p_lot, p_nature, btrim(p_libelle), p_valeur_cents,
      p_acquis_le, p_mise_en_service, p_duree_annees, p_sortie_le, auth.uid());
    operation := 'creation';
  else
    if existante.organization_id <> personne.organization_id or existante.retiree_le is not null then
      raise exception 'Accès refusé';
    end if;
    if (existante.person_id, existante.lot_id, existante.nature, existante.libelle, existante.valeur_cents,
        existante.acquis_le, existante.mise_en_service, existante.duree_annees, existante.sortie_le)
       is not distinct from (p_personne, p_lot, p_nature, btrim(p_libelle), p_valeur_cents, p_acquis_le,
        p_mise_en_service, p_duree_annees, p_sortie_le) then
      return p_id;
    end if;
    update public.lmnp_immobilisations set person_id = p_personne, lot_id = p_lot, nature = p_nature,
      libelle = btrim(p_libelle), valeur_cents = p_valeur_cents, acquis_le = p_acquis_le,
      mise_en_service = p_mise_en_service, duree_annees = p_duree_annees, sortie_le = p_sortie_le, modifie_le = now()
    where id = p_id;
    operation := 'modification';
  end if;
  insert into public.audit_log(account_id, organization_id, action, details)
  values (auth.uid(), personne.organization_id, 'lmnp_immobilisation', jsonb_build_object(
    'id', p_id, 'operation', operation, 'nature', p_nature, 'valeur_cents', p_valeur_cents,
    'mise_en_service', p_mise_en_service, 'duree_annees', p_duree_annees, 'sortie_le', p_sortie_le,
    'libelle', btrim(p_libelle), 'lot_id', p_lot, 'person_id', p_personne, 'acquis_le', p_acquis_le,
    'avant', case when existante.id is null then null else jsonb_build_object(
      'nature', existante.nature, 'libelle', existante.libelle, 'lot_id', existante.lot_id, 'person_id', existante.person_id,
      'valeur_cents', existante.valeur_cents, 'acquis_le', existante.acquis_le, 'mise_en_service', existante.mise_en_service,
      'duree_annees', existante.duree_annees, 'sortie_le', existante.sortie_le) end));
  return p_id;
end $$;
revoke all on function public.enregistrer_immobilisation_lmnp(uuid, uuid, uuid, text, text, bigint, date, date, numeric, date) from public, anon;
grant execute on function public.enregistrer_immobilisation_lmnp(uuid, uuid, uuid, text, text, bigint, date, date, numeric, date) to authenticated;

create or replace function public.retirer_immobilisation_lmnp(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare existante public.lmnp_immobilisations;
begin
  if auth.uid() is null then raise exception 'Accès refusé'; end if;
  select * into existante from public.lmnp_immobilisations where id = p_id for update;
  if existante.id is null or existante.organization_id not in
     (select public.org_ids_avec_roles(array['proprietaire_direct']::public.membership_role[])) then
    raise exception 'Accès refusé';
  end if;
  if existante.retiree_le is not null then return; end if;
  update public.lmnp_immobilisations set retiree_le = now(), modifie_le = now() where id = p_id;
  insert into public.audit_log(account_id, organization_id, action, details)
  values (auth.uid(), existante.organization_id, 'lmnp_immobilisation', jsonb_build_object(
    'id', p_id, 'operation', 'retrait', 'nature', existante.nature, 'valeur_cents', existante.valeur_cents));
end $$;
revoke all on function public.retirer_immobilisation_lmnp(uuid) from public, anon;
grant execute on function public.retirer_immobilisation_lmnp(uuid) to authenticated;

-- Classement par le loueur d'une dépense du livre « à classer » (travaux, mobilier) : charge de l'année, ou élément
-- inscrit au registre (alors non compté en charge). Versionné : une correction ajoute une version, rien n'est réécrit.
create table if not exists public.lmnp_classements_ecritures (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  ecriture_id uuid not null references public.ecritures(id),
  classement text not null check (classement in ('charge','immobilisation')),
  version integer not null check (version > 0),
  auteur uuid not null references public.accounts(id),
  cree_le timestamptz not null default now(),
  unique (ecriture_id, version)
);
create index if not exists lmnp_classements_ecritures_org_idx on public.lmnp_classements_ecritures(organization_id);
create index if not exists lmnp_classements_ecritures_auteur_idx on public.lmnp_classements_ecritures(auteur);
alter table public.lmnp_classements_ecritures enable row level security;
revoke all on public.lmnp_classements_ecritures from public, anon, authenticated;
grant select on public.lmnp_classements_ecritures to authenticated;
grant all on public.lmnp_classements_ecritures to service_role;
drop policy if exists lmnp_classements_lecture on public.lmnp_classements_ecritures;
create policy lmnp_classements_lecture on public.lmnp_classements_ecritures for select to authenticated
  using (organization_id in (select public.org_ids_avec_roles(array['proprietaire_direct']::public.membership_role[])));
drop trigger if exists abonnement_lmnp_classements_ecritures on public.lmnp_classements_ecritures;
create trigger abonnement_lmnp_classements_ecritures before insert or update or delete on public.lmnp_classements_ecritures
  for each row execute function public.refuser_ecriture_si_fermee();
drop trigger if exists traversee_lecture_seule on public.lmnp_classements_ecritures;
create trigger traversee_lecture_seule before insert or update or delete on public.lmnp_classements_ecritures
  for each row execute function support_interne.garder_ecriture_traversee();

create or replace function public.classer_ecriture_lmnp(p_ecriture uuid, p_classement text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare piece public.ecritures; precedent public.lmnp_classements_ecritures; resultat uuid;
begin
  if auth.uid() is null then raise exception 'Accès refusé'; end if;
  select * into piece from public.ecritures where id = p_ecriture for update;
  if piece.id is null or piece.organization_id not in
     (select public.org_ids_avec_roles(array['proprietaire_direct']::public.membership_role[])) then
    raise exception 'Accès refusé';
  end if;
  if p_classement is null or p_classement not in ('charge','immobilisation') then raise exception 'Classement invalide'; end if;
  select * into precedent from public.lmnp_classements_ecritures where ecriture_id = p_ecriture order by version desc limit 1;
  if precedent.classement is not distinct from p_classement then return precedent.id; end if;
  insert into public.lmnp_classements_ecritures(organization_id, ecriture_id, classement, version, auteur)
  values (piece.organization_id, p_ecriture, p_classement, coalesce(precedent.version, 0) + 1, auth.uid()) returning id into resultat;
  insert into public.audit_log(account_id, organization_id, action, details)
  values (auth.uid(), piece.organization_id, 'lmnp_classement_ecriture', jsonb_build_object(
    'ecriture_id', p_ecriture, 'classement', p_classement, 'version', coalesce(precedent.version, 0) + 1, 'avant', precedent.classement));
  return resultat;
end $$;
revoke all on function public.classer_ecriture_lmnp(uuid, text) from public, anon;
grant execute on function public.classer_ecriture_lmnp(uuid, text) to authenticated;

select public.fermer_fonctions_a_anon();
