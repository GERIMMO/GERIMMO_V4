-- Locataire parti : une invitation acceptée après la fin du bail ouvre l'espace en consultation.
--
-- Audit des écrans du 05/12/2026 (L-06 et L-13, point 4 du plan ; accord du dirigeant « Ok pour le plan », puis
-- « Oui, commence pendant que je transmets à Codex », 05/12) : un locataire dont le bail est terminé lisait
-- « Votre bail n'est pas encore actif » à l'accueil, se voyait demander son assurance habitation dans « Mes
-- documents » et lisait « Votre logement apparaîtra ici après l'activation du bail » dans « Mon logement ».
--
-- Cause : la clôture du bail (terminer_bail) passe l'adhésion du locataire en « inactive » — l'espace reste lisible,
-- sans les gestes (décision D2) —, mais seulement pour les adhésions qui existent à ce moment-là. Une invitation
-- envoyée pendant le préavis et acceptée après la clôture, ou envoyée à un ancien locataire, créait une adhésion
-- « active » sans bail vivant : tous les écrans la lisaient comme un dossier en préparation.
--
-- 1. repondre_invitation_locataire crée l'adhésion « inactive » quand la fiche invitée n'a plus que des baux terminés
--    (aucun bail actif, en préavis ou en préparation). Sans bail du tout, ou avec un bail en préparation, rien ne
--    change : l'adhésion reste « active » et l'accueil dit que le bail n'est pas encore actif.
--    Seuls comptent les baux où la fiche est locataire (principal ou colocataire) : être garant d'un autre bail, vivant
--    ou terminé, n'en fait ni un locataire en place ni un ancien locataire (contre-vérification de Codex du 05/12).
--    Remplacement à compte exact dans la définition en vigueur (20261013104000) : ligne absente ou répétée, arrêt
--    sans rien modifier ; rejoué, il ne fait rien. `create or replace` (via la définition relue) garde le
--    propriétaire et les droits de la fonction.
-- 2. Rattrapage des adhésions déjà dans cet état, avec la même règle. Lu en production le 05/12 (lecture seule) :
--    aucune adhésion concernée ; la mise à jour sert aux bases de recette, et ne fait rien une fois passée.

create or replace function public.statut_adhesion_invitation_locataire(p_org uuid, p_person uuid)
returns public.membership_status
language sql stable security definer set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.baux b
      where b.organization_id = p_org and b.etat = 'termine'
        and (b.locataire_principal = p_person
             or exists (select 1 from public.bail_personnes bp where bp.bail_id = b.id and bp.person_id = p_person and bp.role = 'colocataire')))
     and not exists (
      select 1 from public.baux b
      where b.organization_id = p_org and b.etat in ('actif', 'preavis', 'brouillon')
        and (b.locataire_principal = p_person
             or exists (select 1 from public.bail_personnes bp where bp.bail_id = b.id and bp.person_id = p_person and bp.role = 'colocataire')))
    then 'inactive'::public.membership_status
    else 'active'::public.membership_status
  end;
$$;

-- Lue seulement par repondre_invitation_locataire (et le rattrapage ci-dessous) : personne ne l'appelle en direct,
-- elle dirait sinon à un compte quelconque l'état des baux d'une fiche.
revoke all on function public.statut_adhesion_invitation_locataire(uuid, uuid) from public, anon, authenticated;

do $invitation$
declare
  v_def text;
  v_ancre text := $ancre$insert into public.memberships(account_id,organization_id,role) values(auth.uid(),i.organization_id,'locataire');$ancre$;
  v_nouveau text := $nouveau$insert into public.memberships(account_id,organization_id,role,status) values(auth.uid(),i.organization_id,'locataire',public.statut_adhesion_invitation_locataire(i.organization_id,i.person_id));$nouveau$;
begin
  select pg_get_functiondef('public.repondre_invitation_locataire(uuid,boolean)'::regprocedure) into v_def;
  if position(v_nouveau in v_def) > 0 then return; end if;
  if (length(v_def) - length(replace(v_def, v_ancre, ''))) <> length(v_ancre) then
    raise exception 'Réponse à l''invitation locataire : définition inattendue (création de l''adhésion absente ou répétée)';
  end if;
  execute replace(v_def, v_ancre, v_nouveau);
end $invitation$;

update public.memberships m
   set status = 'inactive'
 where m.role = 'locataire' and m.status = 'active'
   and exists (
     select 1 from public.persons p
     where p.organization_id = m.organization_id and p.account_id = m.account_id
       and public.statut_adhesion_invitation_locataire(m.organization_id, p.id) = 'inactive')
   and not exists (
     select 1 from public.persons p
     join public.baux b on b.organization_id = p.organization_id
     where p.organization_id = m.organization_id and p.account_id = m.account_id
       and b.etat in ('actif', 'preavis', 'brouillon')
       and (b.locataire_principal = p.id
            or exists (select 1 from public.bail_personnes bp where bp.bail_id = b.id and bp.person_id = p.id and bp.role = 'colocataire')));

select public.fermer_fonctions_a_anon();
