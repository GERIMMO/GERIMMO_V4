-- Q116. Après signature, garder le couple d'origine en attendant Q121.
-- Ne modifier ni les entrées historiques, ni les départs, ni les garanties.
create or replace function socle.refuser_tiers_bail_couple()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  signe boolean;
  couple boolean;
begin
  if tg_op = 'UPDATE' and old.role = new.role and old.bail_id = new.bail_id
     and old.person_id = new.person_id and old.organization_id = new.organization_id then
    return new;
  end if;

  -- Verrou avant le comptage du brouillon par bail_personnes_epoux_pacses.
  -- Un ajout concurrent attend également la fin d'une signature en cours.
  select b.etat <> 'brouillon', b.locataires_epoux_pacses into signe, couple
    from public.baux b
    where b.id = new.bail_id and b.organization_id = new.organization_id
    for no key update;
  if not found then
    raise exception 'Bail inaccessible.';
  end if;
  if signe and couple then
    raise exception 'Ce bail est signé par deux personnes mariées ou pacsées. Vous ne pouvez pas ajouter de troisième locataire. Pour un remplacement, consultez un professionnel du droit.';
  end if;
  return new;
end;
$$;
revoke all on function socle.refuser_tiers_bail_couple() from public, anon, authenticated, service_role;

create or replace trigger bail_personnes_couple
  before insert or update of bail_id, organization_id, person_id, role on public.bail_personnes
  for each row when (new.role = 'colocataire')
  execute function socle.refuser_tiers_bail_couple();
