-- Interrompre les nouvelles demandes avant ce retour. Conserver les devis.
drop trigger if exists verifier_absence_consultation on socle.devis_artisans;
drop function if exists socle.refuser_consultation_absence();
