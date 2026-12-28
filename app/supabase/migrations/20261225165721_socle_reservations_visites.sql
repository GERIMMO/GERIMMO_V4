-- Créneaux libres proposés par un bailleur. La référence d'offre est
-- opaque pour 09. Aucun lien direct vers une table d'annonce ou de dossier.
create table if not exists socle.plages_visites (
  organization_id uuid not null references public.organizations(id),
  offre_id uuid not null,
  lot_id uuid not null,
  id uuid not null,
  bailleur_id uuid not null references public.accounts(id),
  debut timestamptz not null,
  fin timestamptz not null,
  primary key (organization_id,id),
  unique (organization_id,offre_id,id),
  foreign key (lot_id,organization_id) references public.lots(id,organization_id),
  check (isfinite(debut) and isfinite(fin) and fin > debut),
  constraint visites_sans_chevauchement exclude using gist
    (bailleur_id with =, tstzrange(debut,fin,'[)') with &&)
);

-- Le refus d'une place prise est aussi une réponse définitive à la demande.
-- Une autre tentative après annulation portera sa propre clé.
create table if not exists socle.demandes_visites (
  organization_id uuid not null,
  demande_id uuid not null,
  offre_id uuid not null,
  creneau_id uuid not null,
  candidat_id uuid not null,
  evenement_id uuid not null,
  visite_id uuid,
  annulee_le timestamptz,
  annulee_par uuid references public.accounts(id),
  primary key (organization_id,demande_id),
  unique (organization_id,evenement_id),
  unique (organization_id,visite_id),
  foreign key (organization_id,offre_id,creneau_id)
    references socle.plages_visites(organization_id,offre_id,id),
  foreign key (organization_id,evenement_id) references socle.evenements(organization_id,id),
  check ((annulee_le is null) = (annulee_par is null)),
  check (visite_id is not null or annulee_le is null)
);
create unique index if not exists une_visite_par_place
  on socle.demandes_visites(organization_id,creneau_id)
  where visite_id is not null and annulee_le is null;

alter table socle.plages_visites enable row level security;
alter table socle.demandes_visites enable row level security;
revoke all on socle.plages_visites,socle.demandes_visites from public,anon,authenticated,service_role;
