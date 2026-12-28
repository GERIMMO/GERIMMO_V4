-- Après arrêt des deux plannings, restaurer les anciens écrans et le contrôle
-- historique. Aucune date, confirmation ou annulation n’est effacée.
drop function if exists public.mes_dates_intervention(text,uuid);
drop function if exists agenda_prive.agenda_interventions(text,uuid);
drop schema if exists agenda_prive;
drop trigger if exists respecter_planning_interventions on public.artisan_rendez_vous;
drop function if exists socle.proteger_planning_externe();
