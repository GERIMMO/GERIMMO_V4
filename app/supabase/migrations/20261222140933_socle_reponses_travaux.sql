-- 07 · Sur le banc, une invitation par occupant présent à la livraison.
-- L’heure de départ est celle du compte rendu reçu par 07.
create table if not exists socle.reponses_travaux (
  organization_id uuid not null,
  compte_rendu_id uuid not null,
  occupant_id uuid not null references public.accounts(id),
  echeance timestamptz not null,
  reponse text check (reponse in ('accord','reserves','tacite')),
  motif text check (length(btrim(motif)) between 1 and 1000),
  repondu_le timestamptz,
  primary key (organization_id,compte_rendu_id,occupant_id),
  foreign key (organization_id,compte_rendu_id) references socle.receptions_incidents(organization_id,evenement_id),
  check ((reponse is null) = (repondu_le is null)),
  check ((reponse is not distinct from 'reserves') = (motif is not null)),
  check (reponse is null or (reponse='tacite') = (repondu_le>=echeance))
);
create index if not exists reponses_travaux_occupant on socle.reponses_travaux(occupant_id);
create index if not exists reponses_travaux_attendues on socle.reponses_travaux(echeance,organization_id,compte_rendu_id)
  where reponse is null;
alter table socle.reponses_travaux enable row level security;
revoke all on socle.reponses_travaux from public,anon,authenticated,service_role;
