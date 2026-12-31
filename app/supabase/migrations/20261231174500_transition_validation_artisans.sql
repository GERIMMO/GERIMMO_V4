-- À appliquer AVANT la publication, dans le même lot que 20261229090437.
-- La version encore en ligne ne sait pas consigner la consultation de l'Annuaire des Entreprises : avec le contrôle en
-- base, elle ne pourrait plus valider une inscription d'artisan (constat du 31/12/2026). Le contrôle est donc suspendu
-- le temps de publier. La colonne, la consignation et l'invalidation du constat restent en place.
-- La nouvelle version vérifie elle-même le registre et les pièces ; 20261231174600 rétablit ensuite le contrôle en base.
drop trigger if exists controler_validation_inscription_artisan on public.artisan_validations;
