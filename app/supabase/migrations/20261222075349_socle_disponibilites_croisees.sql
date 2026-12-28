-- 09 · Chaque personne ne dépose que ses propres disponibilités. La dernière
-- saisie de chaque rôle participe au calcul, les clés précédentes restent inertes.
create table if not exists socle.disponibilites_planning (
  organization_id uuid not null,
  intervention_id uuid not null,
  cle uuid not null,
  role_planning text not null check (role_planning in ('artisan','locataire')),
  compte_id uuid not null references public.accounts(id),
  plages jsonb not null check (jsonb_typeof(plages) = 'array' and jsonb_array_length(plages) between 1 and 64),
  depose_le timestamptz not null default clock_timestamp(),
  active boolean not null default true,
  creneau_id uuid,
  primary key (organization_id,intervention_id,cle),
  foreign key (organization_id,intervention_id)
    references socle.missions_planning(organization_id,intervention_id),
  foreign key (organization_id,intervention_id,creneau_id)
    references socle.creneaux_planning(organization_id,intervention_id,id),
  check (not active or creneau_id is null)
);

create unique index if not exists disponibilite_active_par_role
  on socle.disponibilites_planning(organization_id,intervention_id,role_planning) where active;

create index if not exists disponibilites_par_compte
  on socle.disponibilites_planning(compte_id);
create index if not exists disponibilites_par_creneau
  on socle.disponibilites_planning(organization_id,intervention_id,creneau_id);

alter table socle.disponibilites_planning enable row level security;
revoke all on socle.disponibilites_planning from public, anon, authenticated, service_role;
