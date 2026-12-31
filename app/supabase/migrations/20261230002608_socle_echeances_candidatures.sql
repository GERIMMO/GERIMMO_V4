-- Q127. Aucune durée par défaut. Une projection peut déjà exister
-- alors que sa première livraison à 03 attend encore une reprise.
alter table socle.projections_candidatures
  add column if not exists purger_le timestamptz,
  add column if not exists purgee_le timestamptz;

do $$
begin
  if not exists (select from pg_constraint
      where conrelid='socle.projections_candidatures'::regclass
        and conname='projection_purgee_sans_agregats') then
    alter table socle.projections_candidatures
      add constraint projection_purgee_sans_agregats check (
        purgee_le is null or (purger_le is not null and purgee_le>=purger_le
          and etat<>'active' and mode is null and partage_id is null
          and ressources_mensuelles_centimes is null and rubriques_applicables is null
          and rubriques_satisfaites is null));
  end if;
end $$;

create index if not exists projections_a_purger
  on socle.projections_candidatures(organization_id,purger_le,offre_id)
  where purger_le is not null and purgee_le is null;

alter table socle.projections_candidatures enable row level security;
revoke all on socle.projections_candidatures from public,anon,authenticated,service_role;
