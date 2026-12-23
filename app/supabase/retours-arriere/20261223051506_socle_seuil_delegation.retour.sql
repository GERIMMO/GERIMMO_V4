-- Après arrêt des choix et des réglages. Ne jamais effacer de décision.
do $retour$
begin
  if to_regclass('socle.seuils_delegation') is null then return; end if;
  lock table socle.missions_artisans, socle.seuils_delegation in access exclusive mode;
  if exists (select 1 from socle.seuils_delegation)
     or exists (select 1 from socle.missions_artisans where version_seuil is not null or accord_depassement) then
    raise exception 'Retour refusé : conserver les seuils et les décisions déjà enregistrés.';
  end if;
  alter table socle.missions_artisans
    drop constraint mission_accord_seuil,
    drop constraint mission_version_seuil,
    drop column accord_depassement,
    drop column version_seuil;
  drop table socle.seuils_delegation;
end
$retour$;
