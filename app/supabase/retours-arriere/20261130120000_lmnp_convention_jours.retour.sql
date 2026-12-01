-- RETOUR de 20261130120000_lmnp_convention_jours.sql (convention de décompte des jours du meublé au réel, 30/11/2026).
--
-- À jouer APRÈS avoir remis le code précédent, qui ne lit pas cette table : il retrouve alors son choix d'affichage
-- (« jours exacts » par défaut) — un loueur qui avait enregistré 360 jours voit donc de nouveau ses dotations de première
-- et de dernière année en jours exacts, tant qu'il ne choisit pas 360 jours à l'écran. Ferme l'écriture : la fonction n'est plus exécutable par les comptes. Les conventions déjà
-- enregistrées et leur trace (audit_log) sont conservées ; la table reste lisible par le propriétaire direct, comme le veut
-- la règle d'archivage. Pour retirer aussi la table, à la main et seulement si elle est vide :
-- drop table public.lmnp_conventions_jours.
-- Une seule instruction : le fichier passe ou s'arrête d'un bloc. Rejouable.

do $retour_lmnp_convention_jours$
begin
  -- Registre des migrations (constat RET-01 du 25/11/2026) : la version est retirée dans ce bloc unique, sans quoi le
  -- chantier « Migrations Supabase » refuserait de rejouer la migration.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261130120000';
  end if;
  if to_regprocedure('public.enregistrer_convention_jours_lmnp(uuid,text)') is not null then
    revoke execute on function public.enregistrer_convention_jours_lmnp(uuid, text) from authenticated;
  end if;
end $retour_lmnp_convention_jours$;
