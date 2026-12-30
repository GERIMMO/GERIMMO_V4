-- Arrêter la planification et la purge avant le retour. Ne jamais
-- perdre une échéance ni la trace d'un effacement déjà effectué.
do $$
begin
  if to_regclass('socle.projections_candidatures') is null then return; end if;
  lock table socle.projections_candidatures in access exclusive mode;
  if exists (select from pg_attribute where attrelid='socle.projections_candidatures'::regclass
       and attname='purger_le' and not attisdropped) then
    if exists (select from socle.projections_candidatures where purger_le is not null or purgee_le is not null) then
      raise exception 'Échéances déjà enregistrées. Corriger en avant.';
    end if;
    drop index if exists socle.projections_a_purger;
    alter table socle.projections_candidatures
      drop constraint if exists projection_purgee_sans_agregats,
      drop column if exists purgee_le, drop column if exists purger_le;
  end if;
end $$;
