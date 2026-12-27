-- Q116. Après signature, garder le couple d'origine en attendant Q121.
-- Ne modifier ni les entrées historiques, ni les départs, ni les garanties.
create or replace function socle.refuser_tiers_bail_couple()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  signe boolean;
  couple boolean;
  principal uuid;
begin
  if tg_op = 'UPDATE' and old.role = new.role and old.bail_id = new.bail_id
     and old.person_id = new.person_id and old.organization_id = new.organization_id then
    return new;
  end if;

  -- Verrou avant le comptage du brouillon par bail_personnes_epoux_pacses.
  -- Un ajout concurrent attend également la fin d'une signature en cours.
  select b.etat <> 'brouillon', b.locataires_epoux_pacses, b.locataire_principal into signe, couple, principal
    from public.baux b
    where b.id = new.bail_id and b.organization_id = new.organization_id
    for no key update;
  if not found then
    raise exception 'Bail inaccessible.';
  end if;
  -- Un ancien dossier incomplet peut recevoir son deuxième titulaire.
  -- Un départ conserve la ligne d'origine, il n'autorise pas un remplacement.
  if signe and couple and (
    select count(distinct personne) from (
      select principal as personne
      union all select p.person_id from public.bail_personnes p
        where p.organization_id = new.organization_id and p.bail_id = new.bail_id
          and p.role = 'colocataire' and p.id <> new.id
      union all select new.person_id
    ) personnes
  ) > 2 then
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
