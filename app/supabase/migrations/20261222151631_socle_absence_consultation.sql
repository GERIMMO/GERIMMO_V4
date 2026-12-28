-- Q30 · Ne consulter personne pendant une absence en cours.
-- Le même verrou que declarer_mon_absence sérialise la déclaration et l’envoi.
-- Une mise à jour de la réponse, du devis ou du chantier ne passe jamais ici.
create or replace function socle.refuser_consultation_absence()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('artisan_absence:' || new.artisan_id::text,0));
  if exists (
    select 1 from public.artisan_absences ab
    where ab.artisan_id=new.artisan_id and public.aujourdhui_paris() between ab.du and ab.au
  ) then
    raise exception 'Artisan absent. Actualisez la recherche.' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function socle.refuser_consultation_absence() from public,anon,authenticated,service_role;

create or replace trigger verifier_absence_consultation before insert on socle.devis_artisans
  for each row execute function socle.refuser_consultation_absence();
