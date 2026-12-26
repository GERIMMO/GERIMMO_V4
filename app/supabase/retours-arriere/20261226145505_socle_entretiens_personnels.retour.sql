-- Retirer les appels de l'essai avant le retour. Aucune commande ne peut être perdue.
do $$
begin
  if to_regclass('socle.entretiens_personnels') is not null then
    if exists (select 1 from socle.entretiens_personnels) then
      raise exception 'Un entretien est enregistré. Corriger en avant.';
    end if;
    drop table socle.entretiens_personnels;
  end if;
end;
$$;
