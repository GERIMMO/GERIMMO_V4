-- Rénovation et aides : lecture d'un DPE auprès de l'ADEME (décision du dirigeant du 29/11/2026).
--
-- L'écran « Rénovation et aides » retrouve un diagnostic de performance énergétique à partir de son numéro, en
-- interrogeant les données ouvertes de l'ADEME (data.ademe.fr). C'est un envoi de données à un service extérieur : il
-- est nommé dans les pages légales (src/lib/editeur.ts, PRESTATAIRES), comme la Base Adresse Nationale (audit du 25/09,
-- C2). Le formulaire de /admin/parametres gagne donc deux champs : la localisation et les coordonnées de l'ADEME.
--
-- La contrainte identite_champs_connus (liste FERMÉE de clés) s'ouvre à ces deux clés, `localisationAdeme` et
-- `coordonneesAdeme`, placées avant `typeVendeur` : l'ordre de la liste reste celui du formulaire. Aucune valeur
-- n'est écrite : le dirigeant les saisit dans /admin/parametres.
--
-- À appliquer AVANT le code : sans les clés, l'enregistrement de l'identité est refusé (le formulaire écrit toutes ses
-- clés, nulles quand le champ est vide).
-- Rejouable ; une contrainte d'une autre forme arrête la migration sans rien modifier.
-- Retour arrière : supabase/retours-arriere/20261129130000_identite_prestataire_ademe.retour.sql, à jouer AVANT le
-- retour de 20261125106000 (qui repose la contrainte des vingt-cinq clés).
do $ademe$
declare
  def text;
begin
  perform set_config('lock_timeout','10s',true);

  select pg_get_constraintdef(oid) into def from pg_constraint
    where conrelid = 'public.supervision_identite'::regclass and conname = 'identite_champs_connus';
  if def is null then
    raise exception 'Identité : contrainte identite_champs_connus absente, aucune réécriture';
  end if;
  if def like '%''coordonneesAdeme''%' then
    -- Déjà migrée : la liste doit alors être complète.
    if def not like '%''localisationAdeme''%' or def not like '%''typeVendeur''%' or def not like '%''denomination''%' then
      raise exception 'Identité : contrainte identite_champs_connus d''une forme inattendue, aucune réécriture';
    end if;
  elsif def like '%''typeVendeur''%' and def like '%''coordonneesMeta''%' and def like '%''localisationBan''%' then
    alter table public.supervision_identite drop constraint identite_champs_connus;
    alter table public.supervision_identite add constraint identite_champs_connus check (
      valeurs - array['denomination','forme','capital','siege','rcs','siret','tvaIntracommunautaire','directeurPublication','email','telephone','mediateurNom','mediateurAdresse','mediateurSite','coordonneesSupabase','coordonneesVercel','coordonneesResend','coordonneesStripe','coordonneesZohoSign','coordonneesYousign','coordonneesOpenai','coordonneesScaleway','coordonneesGithub','localisationBan','coordonneesBan','coordonneesMeta','localisationAdeme','coordonneesAdeme','typeVendeur']::text[] = '{}'::jsonb
    );
  else
    raise exception 'Identité : contrainte identite_champs_connus d''une forme inattendue, aucune réécriture';
  end if;
end $ademe$;

select public.fermer_fonctions_a_anon();
