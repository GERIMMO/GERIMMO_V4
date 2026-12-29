set local lock_timeout = '10s';

-- Rétablir l'entrée précédente et retirer la voie serveur. Les choix déjà confirmés restent dans les dossiers.
do $retour$
declare
  interne regprocedure := to_regprocedure('gerimmo_session_interne.retenir_devis(uuid,uuid,boolean)');
  definition text;
  entete constant text := 'FUNCTION gerimmo_session_interne.retenir_devis(p_org uuid, p_devis uuid, p_prestataire_indisponible boolean)';
  publique constant text := 'FUNCTION public.retenir_devis(p_org uuid, p_devis uuid)';
  regle constant text := '(not p_prestataire_indisponible and public.signature_devis_ouverte())';
begin
  if interne is null then return; end if;
  definition := pg_get_functiondef(interne);
  if strpos(definition, entete) = 0
    or (length(definition) - length(replace(definition, regle, ''))) / length(regle) <> 1 then
    raise exception 'La transaction interne ne correspond pas à la version attendue.';
  end if;
  execute replace(replace(definition, entete, publique), regle, 'public.signature_devis_ouverte()');
end $retour$;

drop function if exists public.retenir_devis_prestataire_indisponible(uuid, uuid, uuid);
drop function if exists gerimmo_session_interne.retenir_devis(uuid, uuid, boolean);
notify pgrst, 'reload schema';
