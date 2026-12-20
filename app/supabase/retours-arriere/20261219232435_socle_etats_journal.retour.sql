-- Retire uniquement la contrainte ajoutée, sans toucher aux traces ni aux droits.
alter table socle.journal drop constraint if exists journal_etat_connu;
