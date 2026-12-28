-- 07 · Repères renseignés par le bailleur, jamais déduits d’une validation.
create table if not exists socle.reperes_garanties (
  organization_id uuid not null,
  compte_rendu_id uuid not null,
  famille text not null check (famille in ('achevement','biennale','decennale','aucune')),
  reception date,
  echeance date,
  justificatif bytea check (octet_length(justificatif) between 1 and 4194304),
  auteur_id uuid not null references public.accounts(id),
  cree_le timestamptz not null default clock_timestamp(),
  primary key (organization_id,compte_rendu_id,famille),
  foreign key (organization_id,compte_rendu_id) references socle.receptions_incidents(organization_id,evenement_id),
  check (echeance > reception),
  check ((famille='aucune') = (reception is null)),
  check ((famille='aucune') = (echeance is null)),
  check ((famille='aucune') = (justificatif is null))
);
create index if not exists reperes_garanties_auteur on socle.reperes_garanties(auteur_id);
alter table socle.reperes_garanties enable row level security;
revoke all on socle.reperes_garanties from public,anon,authenticated,service_role;
