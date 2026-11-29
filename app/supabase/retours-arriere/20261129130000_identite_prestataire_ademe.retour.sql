-- RETOUR ARRIÈRE de 20261129130000_identite_prestataire_ademe.sql (lecture d'un DPE auprès de l'ADEME, 29/11/2026).
--
-- REVENIR D'ABORD AU CODE PRÉCÉDENT : le formulaire de ce lot écrit les clés `localisationAdeme` et `coordonneesAdeme`
-- (son premier enregistrement de l'identité serait refusé).
--  · Si l'une des deux clés porte une valeur saisie, le retour REFUSE sans rien modifier : la retirer est une décision
--    du dirigeant, pas celle d'un script (même règle que le retour de 20261019123000).
--  · Sinon il retire les deux clés vides et repose la contrainte identite_champs_connus des vingt-six clés de
--    20261125106000. Le retrait ne passe pas par le déclencheur de traçage (une session de maintenance n'a pas
--    d'auteur) : la révision avance d'un cran pour que l'écran recharge.
-- À jouer AVANT le retour de 20261125106000. Rejouable.
do $retour$
declare
  nouvelles constant text[] := array['localisationAdeme','coordonneesAdeme'];
  def text;
begin
  perform set_config('lock_timeout','10s',true);

  if exists (
    select 1 from public.supervision_identite i, jsonb_each(i.valeurs) e
    where e.key = any(nouvelles) and jsonb_typeof(e.value) <> 'null'
  ) then
    raise exception 'Retour refusé : la localisation ou les coordonnées de l''ADEME sont enregistrées dans supervision_identite ; décision du dirigeant requise avant de les retirer';
  end if;

  if exists (select 1 from public.supervision_identite where singleton and valeurs ?| nouvelles) then
    alter table public.supervision_identite disable trigger supervision_identite_trace;
    update public.supervision_identite
      set valeurs = valeurs - nouvelles, revision = revision + 1, modifie_le = now()
      where singleton and valeurs ?| nouvelles;
    alter table public.supervision_identite enable trigger supervision_identite_trace;
  end if;

  select pg_get_constraintdef(oid) into def from pg_constraint
    where conrelid = 'public.supervision_identite'::regclass and conname = 'identite_champs_connus';
  if def like '%''coordonneesAdeme''%' then
    alter table public.supervision_identite drop constraint identite_champs_connus;
    alter table public.supervision_identite add constraint identite_champs_connus check (
      valeurs - array['denomination','forme','capital','siege','rcs','siret','tvaIntracommunautaire','directeurPublication','email','telephone','mediateurNom','mediateurAdresse','mediateurSite','coordonneesSupabase','coordonneesVercel','coordonneesResend','coordonneesStripe','coordonneesZohoSign','coordonneesYousign','coordonneesOpenai','coordonneesScaleway','coordonneesGithub','localisationBan','coordonneesBan','coordonneesMeta','typeVendeur']::text[] = '{}'::jsonb
    );
  end if;
end $retour$;

select public.fermer_fonctions_a_anon();

-- Registre des migrations : la version est retirée en DERNIER, une fois tout le reste joué (constat RET-01 du 25/11).
do $registre$
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261129130000';
  end if;
end $registre$;
