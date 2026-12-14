-- RETOUR ARRIÈRE de 20261206200000_services_payants_reglage.sql (Thira, phase 2 : services payants fermés par défaut).
--
-- À JOUER APRÈS le retour du code de l'application à la version précédente. Si le code de la phase 2 reste en place, il
-- lit les interrupteurs par une fonction qui n'existe plus : il tient chaque service pour fermé (rien ne part), mais la
-- console du superviseur ne peut plus les ouvrir.
--
-- Retire les quatre fonctions. La table n'est supprimée que si elle est dans son état d'origine (tout fermé, jamais
-- réglé) ; sinon elle est CONSERVÉE (le réglage choisi par le superviseur : décision du dirigeant requise) et le script
-- le dit (notice). Les lignes « service_payant » du journal du superviseur (supervision_operations) restent.
-- Une seule instruction atomique ; rejouable : sur un schéma déjà revenu, aucune action.
do $retour$
begin
  set local lock_timeout = '10s';
  drop function if exists public.regler_service_payant(text, boolean);
  drop function if exists public.lire_services_payants();
  drop function if exists public.services_payants_ouverts();
  drop function if exists public.service_payant_ouvert(text);
  if to_regclass('public.services_payants_reglage') is null then
    return;
  end if;
  if exists (select 1 from public.services_payants_reglage
              where modifie_le is not null or signature_electronique or ia_utilisateurs or recommande_electronique) then
    raise notice 'services_payants_reglage conservée : le superviseur a déjà réglé un service (décision du dirigeant requise).';
  else
    drop table public.services_payants_reglage;
  end if;
end
$retour$;
