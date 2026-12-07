-- THIRA, PHASE 2 — LES SERVICES PAYANTS À L'ACTE, FERMÉS PAR DÉFAUT (mission du dirigeant du 06/12/2026).
--
-- POURQUOI. Pour le lancement gratuit, aucune fonction qui coûte à chaque usage ne doit partir sans l'accord du
-- superviseur, et il doit pouvoir les ouvrir ou les fermer sans nouvelle mise en ligne. Trois services sont concernés
-- (les e-mails ne le sont pas, par décision du dirigeant) :
--   · `signature_electronique`  : l'envoi d'un document en signature électronique (Zoho Sign, Yousign) ;
--   · `ia_utilisateurs`         : les aides par IA des espaces propriétaire, locataire et artisan (assistant, lecture
--                                 d'une facture ou d'un compteur, proposition de devis). Les fonctions de la console du
--                                 superviseur (brief, articles, veille, visuels) n'en dépendent pas ;
--   · `recommande_electronique` : l'envoi d'une lettre recommandée électronique (AR24).
--
-- CE QUE POSE CETTE MIGRATION (ADDITIVE : une table, quatre fonctions nouvelles ; aucune fonction existante n'est
-- remplacée, aucune donnée n'est modifiée).
--   1. `services_payants_reglage` : trois interrupteurs, tous FAUX par défaut. Aucune lecture ni écriture directe.
--   2. `service_payant_ouvert(service)` et `services_payants_ouverts()` : la lecture, pour le serveur de l'application
--      (refus d'un geste) et pour les écrans (badge « Disponible prochainement »). Trois oui/non, rien de confidentiel.
--      `lire_services_payants()` : l'état avec sa date, pour la console du superviseur.
--      `regler_service_payant(service, ouvert)` : le geste du superviseur permanent en double vérification, journalisé
--      (supervision_operations, action « service_payant »).
--
-- OÙ LE REFUS EST APPLIQUÉ. Dans le serveur de l'application, avant tout appel au prestataire : envoi en signature
-- (lib/signature-envoi.ts, `controlerEnvoi`), aides par IA (actions de l'assistant, de la lecture de document et de la
-- proposition de devis), recommandé (actions/recommandes.ts). Réglage absent ou illisible : fermé.
--
-- CE QUI NE CHANGE PAS. Un circuit de signature déjà envoyé continue d'être suivi (actualisation, annulation, rappels) ;
-- une lettre déjà envoyée aussi. La signature sur papier, le PDF du recommandé et la saisie manuelle restent offerts.
-- Rejouable. Retour arrière : supabase/retours-arriere/20261206200000_services_payants_reglage.retour.sql

-- ── 1. Le réglage : trois interrupteurs, fermés ──────────────────────────────────────────────────────────────────
create table if not exists public.services_payants_reglage (
  singleton boolean primary key default true,
  signature_electronique boolean not null default false,
  ia_utilisateurs boolean not null default false,
  recommande_electronique boolean not null default false,
  modifie_le timestamptz,
  modifie_par uuid references public.accounts(id),
  constraint services_payants_reglage_unique check (singleton)
);
create index if not exists services_payants_reglage_modifie_par on public.services_payants_reglage(modifie_par);
comment on table public.services_payants_reglage is
  'Interrupteurs des services payants à l''acte (Thira, phase 2) : signature électronique, aides par IA des espaces, recommandé électronique. Tous fermés par défaut. Écrit par regler_service_payant seulement.';
insert into public.services_payants_reglage (singleton) values (true) on conflict (singleton) do nothing;

alter table public.services_payants_reglage enable row level security;
revoke all on public.services_payants_reglage from public, anon, authenticated, service_role;

-- ── 2. Lire ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- Réglage absent ou service inconnu = fermé : sans réglage lisible, rien ne part.
create or replace function public.service_payant_ouvert(p_service text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case p_service
             when 'signature_electronique' then r.signature_electronique
             when 'ia_utilisateurs' then r.ia_utilisateurs
             when 'recommande_electronique' then r.recommande_electronique
             else false
           end
      from public.services_payants_reglage r where r.singleton), false);
$$;
comment on function public.service_payant_ouvert(text) is
  'Vrai si le superviseur a ouvert ce service payant à l''acte (Thira, phase 2). Service inconnu ou réglage absent : faux.';
revoke all on function public.service_payant_ouvert(text) from public, anon;
grant execute on function public.service_payant_ouvert(text) to authenticated, service_role;

create or replace function public.services_payants_ouverts()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'signature_electronique', public.service_payant_ouvert('signature_electronique'),
    'ia_utilisateurs', public.service_payant_ouvert('ia_utilisateurs'),
    'recommande_electronique', public.service_payant_ouvert('recommande_electronique'));
$$;
comment on function public.services_payants_ouverts() is
  'Les services payants que le superviseur a ouverts (Thira, phase 2), pour que les écrans sachent quoi proposer. Trois booléens, aucun autre contenu.';
revoke all on function public.services_payants_ouverts() from public, anon;
grant execute on function public.services_payants_ouverts() to authenticated, service_role;

create or replace function public.lire_services_payants()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r public.services_payants_reglage;
begin
  if public.is_super_admin() is not true then
    raise exception 'Accès réservé à la supervision' using errcode = '42501';
  end if;
  select * into r from public.services_payants_reglage where singleton;
  return jsonb_build_object(
    'signature_electronique', coalesce(r.signature_electronique, false),
    'ia_utilisateurs', coalesce(r.ia_utilisateurs, false),
    'recommande_electronique', coalesce(r.recommande_electronique, false),
    'modifie_le', r.modifie_le);
end;
$$;
comment on function public.lire_services_payants() is
  'État des trois interrupteurs des services payants, avec la date du dernier changement, pour la console du superviseur (Thira, phase 2).';
revoke all on function public.lire_services_payants() from public, anon, service_role;
grant execute on function public.lire_services_payants() to authenticated;

-- ── 3. Régler ────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.regler_service_payant(p_service text, p_ouvert boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.services_payants_reglage;
  v_precedent boolean;
begin
  if public.is_permanent_super_admin() is not true then
    raise exception 'Supervision permanente et double vérification requises';
  end if;
  if p_service is null or p_service not in ('signature_electronique', 'ia_utilisateurs', 'recommande_electronique') then
    raise exception 'Service payant inconnu';
  end if;
  if p_ouvert is null then
    raise exception 'Indiquez si ce service est ouvert ou fermé';
  end if;
  insert into public.services_payants_reglage (singleton) values (true) on conflict (singleton) do nothing;
  select * into r from public.services_payants_reglage where singleton for update;
  v_precedent := case p_service
    when 'signature_electronique' then r.signature_electronique
    when 'ia_utilisateurs' then r.ia_utilisateurs
    else r.recommande_electronique end;
  update public.services_payants_reglage
     set signature_electronique = case when p_service = 'signature_electronique' then p_ouvert else signature_electronique end,
         ia_utilisateurs = case when p_service = 'ia_utilisateurs' then p_ouvert else ia_utilisateurs end,
         recommande_electronique = case when p_service = 'recommande_electronique' then p_ouvert else recommande_electronique end,
         modifie_le = now(), modifie_par = auth.uid()
   where singleton;
  insert into public.supervision_operations (objet, action, auteur, details)
  values (null, 'service_payant', auth.uid(),
          jsonb_build_object('service', p_service, 'ouvert', p_ouvert, 'precedent', v_precedent));
end;
$$;
comment on function public.regler_service_payant(text, boolean) is
  'Le superviseur permanent ouvre ou ferme un service payant à l''acte (Thira, phase 2) ; geste journalisé (supervision_operations, action « service_payant »).';
revoke all on function public.regler_service_payant(text, boolean) from public, anon, service_role;
grant execute on function public.regler_service_payant(text, boolean) to authenticated;

select public.fermer_fonctions_a_anon();
