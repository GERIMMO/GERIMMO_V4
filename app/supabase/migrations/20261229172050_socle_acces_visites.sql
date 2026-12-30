-- Q127. Le droit d'organiser une visite ne donne pas accès à un dossier.
-- Seul le socle établit le lien avec le compte. Aucun contact dans les faits.
create table if not exists socle.acces_visites (
  organization_id uuid not null,
  offre_id uuid not null,
  candidat_id uuid not null default gen_random_uuid(),
  compte_id uuid not null references public.accounts(id),
  revoque_le timestamptz,
  primary key (organization_id,offre_id,candidat_id),
  unique (organization_id,offre_id,compte_id),
  foreign key (organization_id,offre_id) references socle.offres_location(organization_id,id)
);

-- Le fait v1 reste inchangé. La demande rejouée vise toujours la même
-- ancienne visite, jamais celle qui occuperait sa place entre-temps.
create table if not exists socle.intentions_visite (
  organization_id uuid not null,
  evenement_id uuid not null,
  offre_id uuid not null,
  candidat_id uuid not null,
  visite_precedente_id uuid,
  primary key (organization_id,evenement_id),
  foreign key (organization_id,evenement_id) references socle.evenements(organization_id,id),
  foreign key (organization_id,offre_id,candidat_id)
    references socle.acces_visites(organization_id,offre_id,candidat_id),
  foreign key (organization_id,visite_precedente_id)
    references socle.demandes_visites(organization_id,visite_id)
);
create index if not exists intentions_visite_par_acces
  on socle.intentions_visite(organization_id,offre_id,candidat_id);
create index if not exists intentions_visite_par_visite
  on socle.intentions_visite(organization_id,visite_precedente_id) where visite_precedente_id is not null;
create index if not exists acces_visites_par_compte on socle.acces_visites(compte_id);

alter table socle.acces_visites enable row level security;
alter table socle.intentions_visite enable row level security;
revoke all on socle.acces_visites, socle.intentions_visite from public, anon, authenticated, service_role;
