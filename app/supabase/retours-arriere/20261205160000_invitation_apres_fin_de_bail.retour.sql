-- Retour arrière de 20261205160000_invitation_apres_fin_de_bail.sql : remettre la création d'adhésion d'avant, puis
-- retirer la fonction d'aide. Les adhésions passées en « inactive » par le rattrapage ne sont pas réactivées : aucune
-- en production (lu le 05/12), et une adhésion sans bail vivant n'a pas à redevenir active.
do $retour$
declare
  v_def text;
  v_ancien text := $ancien$insert into public.memberships(account_id,organization_id,role) values(auth.uid(),i.organization_id,'locataire');$ancien$;
  v_nouveau text := $nouveau$insert into public.memberships(account_id,organization_id,role,status) values(auth.uid(),i.organization_id,'locataire',public.statut_adhesion_invitation_locataire(i.organization_id,i.person_id));$nouveau$;
begin
  select pg_get_functiondef('public.repondre_invitation_locataire(uuid,boolean)'::regprocedure) into v_def;
  if position(v_nouveau in v_def) = 0 then return; end if;
  if (length(v_def) - length(replace(v_def, v_nouveau, ''))) <> length(v_nouveau) then
    raise exception 'Retour arrière : création de l''adhésion répétée dans la définition';
  end if;
  execute replace(v_def, v_nouveau, v_ancien);
end $retour$;

drop function if exists public.statut_adhesion_invitation_locataire(uuid, uuid);
