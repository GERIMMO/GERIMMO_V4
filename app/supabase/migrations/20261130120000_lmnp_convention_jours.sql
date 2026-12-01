-- LMNP AU RÉEL — la convention de décompte des jours est enregistrée avec le registre (30/11/2026).
--
-- Décision du dirigeant du 30/11/2026 (« Concernant les décisions, fais ce que tu me conseils ») après la réponse de
-- l'expert-comptable du même jour (point 2 a) : les deux conventions de prorata sont admises — jours exacts sur 365 ou
-- 366 jours, ou année de 360 jours (douze mois de trente jours) ; l'année de 360 jours est recommandée par défaut pour un
-- nouveau plan, et la convention d'un plan doit être GARDÉE au lieu d'être recalculée en silence. Jusqu'ici la convention
-- n'était qu'un choix d'affichage (paramètre de l'adresse) : deux affichages ou deux exports du même registre pouvaient
-- donner deux séries d'annuités différentes.
--
-- - Une convention par détenteur (la personne qui exerce l'activité de location meublée), versionnée : un changement
--   ajoute une version, rien n'est effacé ; chaque geste est tracé dans audit_log, avec la convention d'avant.
-- - Le propriétaire direct seul lit et écrit ; aucune écriture directe : tout passe par la fonction ci-dessous.
-- - Aucune ligne : l'application retient l'année de 360 jours (défaut d'un nouveau plan) et le dit à l'écran.
-- Sources et règles : wiki/regles-metier/Location meublée au réel (LMNP).md.
-- Rejouable : chaque objet est créé ou remplacé sans erreur si la migration est jouée une seconde fois.

create table if not exists public.lmnp_conventions_jours (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  person_id uuid not null references public.persons(id),
  version integer not null check (version > 0),
  convention text not null check (convention in ('jours_exacts', 'annee_360')),
  auteur uuid not null references public.accounts(id),
  cree_le timestamptz not null default now(),
  unique (person_id, version)
);
-- Chaque clé étrangère a son index couvrant (tests/schema-performance-securite.test.ts) : la contrainte d'unicité
-- couvre la clé vers la personne.
create index if not exists lmnp_conventions_jours_org_idx on public.lmnp_conventions_jours(organization_id, person_id);
create index if not exists lmnp_conventions_jours_auteur_idx on public.lmnp_conventions_jours(auteur);

alter table public.lmnp_conventions_jours enable row level security;
revoke all on public.lmnp_conventions_jours from public, anon, authenticated;
grant select on public.lmnp_conventions_jours to authenticated;
grant all on public.lmnp_conventions_jours to service_role;
drop policy if exists lmnp_conventions_jours_lecture on public.lmnp_conventions_jours;
create policy lmnp_conventions_jours_lecture on public.lmnp_conventions_jours for select to authenticated
  using (organization_id in (select public.org_ids_avec_roles(array['proprietaire_direct']::public.membership_role[])));
drop trigger if exists abonnement_lmnp_conventions_jours on public.lmnp_conventions_jours;
create trigger abonnement_lmnp_conventions_jours before insert or update or delete on public.lmnp_conventions_jours
  for each row execute function public.refuser_ecriture_si_fermee();
drop trigger if exists traversee_lecture_seule on public.lmnp_conventions_jours;
create trigger traversee_lecture_seule before insert or update or delete on public.lmnp_conventions_jours
  for each row execute function support_interne.garder_ecriture_traversee();

-- Enregistre la convention du détenteur. Même convention que la dernière version : rien n'est écrit (double envoi sans
-- doublon). Sinon une nouvelle version, tracée avec la convention d'avant.
create or replace function public.enregistrer_convention_jours_lmnp(p_personne uuid, p_convention text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare personne public.persons; precedent public.lmnp_conventions_jours; resultat uuid;
begin
  if auth.uid() is null then raise exception 'Accès refusé'; end if;
  select * into personne from public.persons where id = p_personne;
  if personne.id is null or personne.organization_id not in
     (select public.org_ids_avec_roles(array['proprietaire_direct']::public.membership_role[])) then
    raise exception 'Accès refusé';
  end if;
  if p_convention is null or p_convention not in ('jours_exacts', 'annee_360') then
    raise exception 'Choisissez le décompte des jours : jours exacts ou année de 360 jours';
  end if;
  -- Deux enregistrements simultanés pour la même personne passent l'un après l'autre : le second relit la version du premier.
  perform pg_advisory_xact_lock(hashtextextended('lmnp_convention_jours:' || p_personne::text, 0));
  select * into precedent from public.lmnp_conventions_jours where person_id = p_personne order by version desc limit 1;
  if precedent.id is not null and precedent.convention = p_convention then return precedent.id; end if;
  insert into public.lmnp_conventions_jours(organization_id, person_id, version, convention, auteur)
  values (personne.organization_id, p_personne, coalesce(precedent.version, 0) + 1, p_convention, auth.uid())
  returning id into resultat;
  insert into public.audit_log(account_id, organization_id, action, details)
  values (auth.uid(), personne.organization_id, 'lmnp_convention_jours', jsonb_build_object(
    'person_id', p_personne, 'version', coalesce(precedent.version, 0) + 1,
    'convention', p_convention, 'avant', precedent.convention));
  return resultat;
end $$;
revoke all on function public.enregistrer_convention_jours_lmnp(uuid, text) from public, anon;
grant execute on function public.enregistrer_convention_jours_lmnp(uuid, text) to authenticated;

select public.fermer_fonctions_a_anon();
