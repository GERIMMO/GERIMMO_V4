-- RETOUR ARRIÈRE de 20261207100000_garde_fous_courriels_fichiers.sql (Thira, phase 3 : plafond d'e-mails par espace et
-- par jour, taille maximale d'un fichier).
--
-- À JOUER APRÈS le retour du code de l'application à la version précédente. Si le code de la phase 3 reste en place, il
-- ne peut plus compter un envoi : il retient alors chaque e-mail d'un espace sans pouvoir le garder, et rien ne part.
--
-- Retire les sept fonctions. Les tables ne sont supprimées que si rien n'est perdu :
--   · `courriels_plafond_attente` est CONSERVÉE tant qu'elle garde un e-mail qui n'a pas été remis au journal des e-mails
--     (états en_attente, a_renvoyer, expire) : décision du dirigeant requise ;
--   · `garde_fous_reglage` est CONSERVÉE si le superviseur l'a déjà réglée ;
--   · le compteur (`courriels_plafond_envois`) et les jours d'alerte (`courriels_plafond_alertes`) ne contiennent ni
--     adresse ni contenu : ils sont supprimés avec la file quand celle-ci peut l'être.
-- Le script dit ce qu'il conserve (notice). Les lignes « garde_fous » du journal du superviseur restent.
-- Une seule instruction atomique ; rejouable : sur un schéma déjà revenu, aucune action.
do $retour$
begin
  set local lock_timeout = '10s';
  drop function if exists public.regler_garde_fous(integer, integer);
  drop function if exists public.lire_garde_fous();
  drop function if exists public.taille_max_fichier_octets();
  drop function if exists public.finir_courriel_plafond(text, text, text);
  drop function if exists public.courriels_plafond_a_reprendre();
  drop function if exists public.garder_courriel_plafond(text, uuid, text, text);
  drop function if exists public.reserver_envoi_courriel(text, uuid);
  if to_regclass('public.courriels_plafond_attente') is not null then
    if exists (select 1 from public.courriels_plafond_attente where etat <> 'transmis') then
      raise notice 'courriels_plafond_attente, courriels_plafond_envois et courriels_plafond_alertes conservées : des e-mails retenus n''ont pas été remis (décision du dirigeant requise).';
    else
      drop table public.courriels_plafond_attente;
      drop table if exists public.courriels_plafond_alertes;
      drop table if exists public.courriels_plafond_envois;
    end if;
  end if;
  if to_regclass('public.garde_fous_reglage') is not null then
    if exists (select 1 from public.garde_fous_reglage
                where modifie_le is not null or plafond_courriels_jour <> 50 or taille_max_fichier_mo <> 10) then
      raise notice 'garde_fous_reglage conservée : le superviseur a déjà réglé les garde-fous (décision du dirigeant requise).';
    else
      drop table public.garde_fous_reglage;
    end if;
  end if;
end
$retour$;
