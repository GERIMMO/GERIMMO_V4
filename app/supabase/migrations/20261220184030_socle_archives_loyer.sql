-- Copie privée imprimable sur le banc. L’identifiant de la pièce est stable
-- pendant toutes les tentatives de remise au fournisseur fictif.
create table if not exists socle.archives_loyer (
  organization_id uuid not null,
  document_id uuid not null,
  quittance_id uuid,
  destinataire_id uuid not null,
  contenu text not null check (length(btrim(contenu)) > 0),
  cree_le timestamptz not null default clock_timestamp(),
  accord_le timestamptz,
  canal text not null check (canal in ('papier','numerique')),
  etat text not null check (etat in ('papier','attente','en_cours','echec','remis')),
  tentative uuid,
  tentative_le timestamptz,
  primary key (organization_id, document_id),
  foreign key (organization_id, document_id) references socle.imputations_loyer(organization_id,id),
  unique (organization_id, quittance_id),
  check (canal <> 'numerique' or accord_le is not null),
  check ((canal = 'papier') = (etat = 'papier')),
  check ((etat = 'en_cours') = (tentative is not null and tentative_le is not null))
);

create table if not exists socle.journal_archives_loyer (
  numero bigint generated always as identity primary key,
  organization_id uuid not null,
  document_id uuid not null,
  etat text not null check (etat in ('papier','attente','en_cours','echec','reprise','remis')),
  ticket text check (ticket ~ '^[A-Z][A-Z0-9]{0,15}-[0-9]{1,12}$'),
  operateur text not null default session_user,
  cree_le timestamptz not null default clock_timestamp(),
  foreign key (organization_id, document_id) references socle.archives_loyer(organization_id, document_id),
  check ((etat = 'reprise') = (ticket is not null))
);
create index if not exists journal_archives_loyer_par_piece
  on socle.journal_archives_loyer(organization_id, document_id, numero);

alter table socle.archives_loyer enable row level security;
alter table socle.journal_archives_loyer enable row level security;
revoke all on socle.archives_loyer, socle.journal_archives_loyer from public, anon, authenticated, service_role;
