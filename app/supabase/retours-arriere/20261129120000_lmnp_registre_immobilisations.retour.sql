-- RETOUR de 20261129120000_lmnp_registre_immobilisations.sql (registre des immobilisations LMNP, 29/11/2026).
--
-- Ferme l'écriture : les six fonctions (registre, retrait, classement des dépenses, reports, charges d'activité) ne sont plus
-- exécutables par les comptes. Les lignes déjà saisies et leur trace
-- (audit_log) sont conservées ; la table reste lisible par le propriétaire direct, comme le veut la règle d'archivage.
-- Pour retirer aussi les tables, à la main et seulement si elles sont vides : drop table public.lmnp_classements_ecritures,
-- public.lmnp_reports_initiaux, public.lmnp_charges_activite ;
-- drop table public.lmnp_immobilisations.
-- Une seule instruction : le fichier passe ou s'arrête d'un bloc. Rejouable.

do $retour_lmnp_registre$
begin
  -- Registre des migrations (constat RET-01 du 25/11/2026) : la version est retirée dans ce bloc unique, sans quoi le
  -- chantier « Migrations Supabase » refuserait de rejouer la migration.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261129120000';
  end if;
  if to_regprocedure('public.enregistrer_immobilisation_lmnp(uuid,uuid,uuid,text,text,bigint,date,date,numeric,date)') is not null then
    revoke execute on function public.enregistrer_immobilisation_lmnp(uuid, uuid, uuid, text, text, bigint, date, date, numeric, date) from authenticated;
  end if;
  if to_regprocedure('public.retirer_immobilisation_lmnp(uuid)') is not null then
    revoke execute on function public.retirer_immobilisation_lmnp(uuid) from authenticated;
  end if;
  if to_regprocedure('public.classer_ecriture_lmnp(uuid,text)') is not null then
    revoke execute on function public.classer_ecriture_lmnp(uuid, text) from authenticated;
  end if;
  if to_regprocedure('public.enregistrer_reports_lmnp(uuid,integer,bigint,jsonb,text)') is not null then
    revoke execute on function public.enregistrer_reports_lmnp(uuid, integer, bigint, jsonb, text) from authenticated;
  end if;
  if to_regprocedure('public.enregistrer_charge_activite_lmnp(uuid,uuid,integer,text,bigint)') is not null then
    revoke execute on function public.enregistrer_charge_activite_lmnp(uuid, uuid, integer, text, bigint) from authenticated;
  end if;
  if to_regprocedure('public.retirer_charge_activite_lmnp(uuid)') is not null then
    revoke execute on function public.retirer_charge_activite_lmnp(uuid) from authenticated;
  end if;
end $retour_lmnp_registre$;
