-- Couper au préalable les commandes de supervision et les nouvelles
-- acceptations. Le profil, les décisions et les missions ne sont pas effacés.
drop function if exists public.decider_exclusion_artisan(uuid,boolean,text,uuid);
drop trigger if exists tracer_exclusion_artisan on public.artisan_validations;
drop function if exists socle.tracer_exclusion_artisan();
drop trigger if exists verifier_exclusion_avant_accord on socle.missions_artisans;
drop function if exists socle.verifier_exclusion_avant_accord();
drop trigger if exists garder_missions_exclusion_locale on public.artisan_agences;
drop trigger if exists garder_missions_exclusion_globale on public.artisans;
drop function if exists socle.proteger_missions_exclusion();
drop index if exists socle.missions_acceptees_par_artisan;
notify pgrst,'reload schema';
