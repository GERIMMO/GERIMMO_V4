-- Retirer l’écran avant la base. Ne jamais effacer l’historique des seuils.
do $raccord$
declare
  definition text := pg_get_functiondef('public.maintenance_artisans_interne()'::regprocedure);
  positionnement text := 'perform public.expirer_revisions_devis(v_jour);';
  ajout text := E'\n  perform socle.signaler_echeances_pieces(v_jour);';
begin
  if to_regclass('socle.alertes_attestations') is null then return; end if;
  lock table socle.alertes_attestations in access exclusive mode;
  if exists (select from socle.alertes_attestations) then
    raise exception 'Retour refusé, des alertes existent';
  end if;
  if position(ajout in definition) = 0 then raise exception 'Raccordement introuvable'; end if;
  if length(definition)-length(replace(definition,positionnement,'')) <> length(positionnement)
     or position('tache_planifiee_autorisee' in definition) = 0 then
    raise exception 'Maintenance modifiée, vérifier le raccordement des attestations';
  end if;
  execute replace(definition,ajout,'');
  drop function if exists public.alertes_attestations();
  drop function if exists reseau_prive.alertes_attestations();
  drop schema if exists reseau_prive;
  drop function if exists socle.signaler_echeances_pieces(date);
  drop table if exists socle.alertes_attestations;
  alter function public.artisan_decennale_valide(uuid) reset timezone;
  alter function public.artisan_assurance_deposee(uuid) reset timezone;
  alter function public.artisans_a_valider() reset timezone;
  alter function public.traiter_inscription_artisan_atomique(uuid,text,text,boolean,boolean) reset timezone;
end $raccord$;
