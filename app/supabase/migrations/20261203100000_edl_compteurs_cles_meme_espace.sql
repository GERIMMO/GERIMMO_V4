-- RELEVÉS DE COMPTEURS ET CLÉS D'UN ÉTAT DES LIEUX : RANGÉS SOUS L'ESPACE DE CET ÉTAT DES LIEUX (03/12/2026).
--
-- Constat (lot « sécurité et intégrité » de l'audit Codex du 02/12/2026, en marge de PA-EDL-02) : `edl_compteurs` et
-- `edl_cles` portent un état des lieux et un espace, liés seulement par deux clés étrangères simples (`edl_id` vers
-- `etats_des_lieux(id)`, `organization_id` vers `organizations(id)`). Rien n'obligeait l'espace de la ligne à être celui
-- de son état des lieux, contrairement à `edl_lignes` (`edl_lignes_edl_meme_org_fk`). Reproduit sur base locale avant le
-- correctif de l'application : le gérant d'un espace V insérait un relevé rangé sous V sur l'état des lieux d'un espace A
-- (« Relevé de compteur ajouté »). L'application refuse désormais ce geste (actions/edl.ts, garde `edlDuBail`), mais une
-- écriture directe par l'API, avec le jeton de V et l'identifiant de l'état des lieux, passait encore. Effets :
--  · `generer_grille_edl` (security definer) recopie dans l'état des lieux de SORTIE de A les compteurs et les clés de son
--    entrée, lus par `edl_id` seul : la ligne déposée par V entrait, rangée sous A, dans le dossier et le PDF de A ;
--  · une ligne de V posée sur la sortie de A empêchait cette recopie (« s'il n'existe aucun compteur »).
--
-- Correctif : clé étrangère composée (état des lieux, espace) vers `etats_des_lieux(id, organization_id)` pour les deux
-- tables, sur l'unicité `edl_id_org_unique` déjà en place, ON DELETE CASCADE comme la clé simple. Même forme que
-- `edl_lignes_edl_meme_org_fk` et que `bien_infos_pratiques_bien_meme_org_fk` (20261130140000). La clé simple est gardée
-- (même choix que 20261130140000) : le retour ne retire que ce que ce fichier pose. Index couvrant (état des lieux,
-- espace), non partiel : règle du schéma pour toute clé étrangère (tests/schema-performance-securite.test.ts).
--
-- Données : relevé de production en lecture seule du 03/12/2026 — 3 lignes dans `edl_compteurs`, 4 dans `edl_cles`,
-- aucune rangée sous un autre espace que celui de son état des lieux. Si une ligne mal rangée existait malgré tout, la
-- migration s'arrête en le disant, sans rien réécrire : la décision revient au dirigeant. Aucune fonction ni aucun droit
-- ne change. Rejouable : contraintes et index posés une fois.

do $edl_compteurs_cles_meme_espace$
declare
  v_table text;
  v_contrainte text;
  v_mal_rangees bigint;
begin
  foreach v_table in array array['edl_compteurs', 'edl_cles'] loop
    v_contrainte := v_table || '_edl_meme_org_fk';
    if not exists (select 1 from pg_catalog.pg_constraint
                    where conrelid = format('public.%I', v_table)::regclass
                      and conname = v_contrainte) then
      execute format(
        'select count(*) from public.%I x
          where not exists (select 1 from public.etats_des_lieux e
                             where e.id = x.edl_id and e.organization_id = x.organization_id)', v_table)
        into v_mal_rangees;
      if v_mal_rangees > 0 then
        raise exception 'Migration arrêtée : % ligne(s) de public.% sont rangées sous un autre espace que celui de leur état des lieux. Décision du dirigeant requise avant de poser la contrainte.', v_mal_rangees, v_table;
      end if;
      execute format(
        'alter table public.%I add constraint %I foreign key (edl_id, organization_id)
           references public.etats_des_lieux (id, organization_id) on delete cascade', v_table, v_contrainte);
    end if;
  end loop;
end $edl_compteurs_cles_meme_espace$;

create index if not exists edl_compteurs_edl_org_idx on public.edl_compteurs (edl_id, organization_id);
create index if not exists edl_cles_edl_org_idx on public.edl_cles (edl_id, organization_id);

select public.fermer_fonctions_a_anon();
