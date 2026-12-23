-- Arrêter la mission « rappels » avant le retour. Les preuves d’un envoi
-- déjà effectué doivent être conservées pour éviter tout double envoi.
do $$
begin
  lock table socle.rappels_planning,socle.traces_rappels in access exclusive mode;
  if exists (select 1 from socle.rappels_planning where etat='envoye')
    or exists (select 1 from socle.traces_rappels where etat='envoye') then
    raise exception 'Retour refusé, des rappels ont été envoyés';
  end if;
  if to_regprocedure('socle.rendez_vous_a_rappeler(integer)') is not null then
    drop function public.rendez_vous_a_rappeler(integer);
    drop function public.marquer_rappel_envoye(uuid,text,text,text);
    alter function socle.rendez_vous_a_rappeler(integer) set schema public;
    alter function socle.marquer_rappel_envoye(uuid,text,text,text) set schema public;
    grant execute on function public.rendez_vous_a_rappeler(integer),public.marquer_rappel_envoye(uuid,text,text,text)
      to service_role;
  end if;
end $$;
drop function if exists socle.rappels_admissibles();
alter table socle.rappels_planning drop constraint if exists rappels_planning_etat_check,
  add constraint rappels_planning_etat_check check (etat in ('attente','suspendu','echec','simule','obsolete'));
alter table socle.traces_rappels drop constraint if exists traces_rappels_etat_check,
  add constraint traces_rappels_etat_check check (etat in ('attente','suspendu','echec','simule','obsolete'));
notify pgrst, 'reload schema';
