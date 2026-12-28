-- Répartition du versement figée pendant son enregistrement par 00.
-- Le montant sans appel est un crédit. La livraison détermine les pièces
-- à préparer, sans dépendre de l'ordre de réception des messages.
create table if not exists socle.imputations_loyer (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  evenement_id uuid not null,
  encaissement_id uuid not null,
  bail_id uuid not null,
  appel_id uuid,
  date_paiement date not null,
  montant_centimes bigint not null check (montant_centimes > 0),
  reste_centimes bigint check (reste_centimes >= 0),
  nature text,
  foreign key (organization_id, evenement_id)
    references socle.evenements(organization_id, id),
  constraint imputation_solde check ((appel_id is null) = (reste_centimes is null)),
  constraint imputation_piece check (nature is null or nature = case
    when appel_id is null then 'credit'
    when reste_centimes = 0 then 'quittance'
    else 'recu' end),
  unique (organization_id, id),
  unique (organization_id, evenement_id, appel_id),
  unique (organization_id, encaissement_id, appel_id)
);

create unique index if not exists imputation_credit_unique
  on socle.imputations_loyer (organization_id, encaissement_id)
  where appel_id is null;
create unique index if not exists imputation_quittance_unique
  on socle.imputations_loyer (organization_id, appel_id)
  where nature = 'quittance';

-- Comme la file, cette table interne est fermée à tous les rôles API.
alter table socle.imputations_loyer enable row level security;
revoke all on socle.imputations_loyer from public, anon, authenticated, service_role;
