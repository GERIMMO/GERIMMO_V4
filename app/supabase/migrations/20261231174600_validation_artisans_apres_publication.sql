-- À appliquer APRÈS la publication de la version qui consigne la consultation de l'Annuaire des Entreprises, jamais avant.
-- Rétablit le contrôle posé par 20261229090437, avec la même fonction et la même condition.
create or replace trigger controler_validation_inscription_artisan
  before insert on public.artisan_validations
  for each row when (new.decision = 'validation')
  execute function socle.controler_validation_inscription_artisan();
