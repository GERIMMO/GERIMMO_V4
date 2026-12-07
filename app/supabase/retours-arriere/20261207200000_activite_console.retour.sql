-- RETOUR ARRIÈRE de 20261207200000_activite_console.sql (Thira, phase 4 : bloc « Activité » de la console, comptes de
-- test, pages vues).
--
-- À JOUER APRÈS le retour du code de l'application à la version précédente. Si le code de la phase 4 reste en place, le
-- bloc « Activité » affiche « indisponible » et le compteur de pages vues ne compte plus (sans rien casser d'autre).
--
-- Retire les trois fonctions. Les tables ne sont supprimées que si rien n'est perdu :
--   · `comptes_test` est CONSERVÉE si un compte y est marqué « test » : c'est une décision du superviseur ;
--   · `visites_pages` est CONSERVÉE si elle a déjà compté des pages vues (l'historique ne se reconstitue pas).
-- Le script dit ce qu'il conserve (notice). Les lignes « compte_test » du journal du superviseur restent.
-- Une seule instruction atomique ; rejouable : sur un schéma déjà revenu, aucune action.
do $retour$
begin
  set local lock_timeout = '10s';
  drop function if exists public.lire_activite();
  drop function if exists public.marquer_compte_test(uuid, boolean);
  drop function if exists public.noter_visite(text);
  if to_regclass('public.comptes_test') is not null then
    if exists (select 1 from public.comptes_test where test) then
      raise notice 'comptes_test conservée : des comptes y sont marqués « test » (décision du dirigeant requise).';
    else
      drop table public.comptes_test;
    end if;
  end if;
  if to_regclass('public.visites_pages') is not null then
    if exists (select 1 from public.visites_pages) then
      raise notice 'visites_pages conservée : elle a déjà compté des pages vues (décision du dirigeant requise).';
    else
      drop table public.visites_pages;
    end if;
  end if;
end
$retour$;
