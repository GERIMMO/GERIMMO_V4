-- Retour arrière de 20261205170000_ma_colocation_locataire.sql : retirer la fonction de lecture. Aucune donnée n'est
-- touchée par la migration ; l'espace locataire retombe sur son affichage d'avant (pas de bloc « Votre colocation »).
drop function if exists public.ma_colocation_locataire(uuid);
