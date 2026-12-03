-- RETOUR de 20261203100000_edl_compteurs_cles_meme_espace.sql (relevés et clés d'un état des lieux rangés sous son
-- espace, 03/12/2026).
--
-- Le code de l'application fonctionne avec ou sans ces contraintes : il refuse déjà, de son côté, un état des lieux qui
-- n'est pas celui du bail et de l'espace de l'adresse. Le retour RÉINTRODUIT le défaut en base : une écriture directe
-- par l'API peut de nouveau poser, sous un espace V, un relevé de compteur ou une clé sur l'état des lieux d'un espace A,
-- que `generer_grille_edl` recopie ensuite dans la sortie de A. Retire les deux clés étrangères composées et leurs index ;
-- les clés simples (`edl_compteurs_edl_id_fkey`, `edl_cles_edl_id_fkey`, ON DELETE CASCADE) restent. Aucune donnée
-- touchée, aucune fonction ni aucun droit modifié. Une seule instruction : le fichier passe ou s'arrête d'un bloc,
-- retrait de la version du registre compris. Rejouable.

do $retour_edl_compteurs_cles_meme_espace$
begin
  alter table if exists public.edl_compteurs drop constraint if exists edl_compteurs_edl_meme_org_fk;
  alter table if exists public.edl_cles drop constraint if exists edl_cles_edl_meme_org_fk;
  drop index if exists public.edl_compteurs_edl_org_idx;
  drop index if exists public.edl_cles_edl_org_idx;
  -- Registre des migrations (constat RET-01 du 25/11/2026) : la version est retirée dans ce bloc unique, sans quoi le
  -- chantier « Migrations Supabase » refuserait de rejouer la migration.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261203100000';
  end if;
end $retour_edl_compteurs_cles_meme_espace$;
