-- Suspend de nouveau le contrôle en base. À jouer AVANT de remettre en ligne une version qui ne consigne pas le registre.
drop trigger if exists controler_validation_inscription_artisan on public.artisan_validations;
