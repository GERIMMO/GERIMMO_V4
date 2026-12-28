-- Q116. Retirer uniquement le refus supplémentaire. Aucun dossier n’est réécrit.
drop trigger if exists bail_personnes_couple on public.bail_personnes;
drop function if exists socle.refuser_tiers_bail_couple();
