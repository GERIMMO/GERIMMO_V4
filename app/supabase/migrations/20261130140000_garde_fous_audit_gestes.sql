-- GARDE-FOUS DE L'AUDIT DES GESTES — trois défauts fermés en base (30/11/2026).
--
-- L'audit du 30/11/2026 a joué pour de vrai les actions serveur du propriétaire et du gérant sur une base locale, et a
-- figé chaque défaut dans un essai (tests/audit-gestes-defauts-parc.test.ts et tests/audit-gestes-defauts-argent.test.ts).
-- Trois d'entre eux tiennent à la base elle-même : l'application est corrigée dans le même lot, mais la base doit refuser
-- seule, même pour une écriture qui ne passe pas par l'application.
--
-- 1. INFORMATIONS PRATIQUES D'UN BIEN, cloisonnement entre espaces (défaut P-1).
--    `bien_infos_pratiques` porte un bien et un espace, sans que rien ne les lie : le gérant de l'espace A pouvait créer
--    la fiche du bien d'un espace B, rangée sous A. Le locataire de B lisait ce texte dans « Mon logement » (la lecture
--    cherchait par bien, sans regarder l'espace), et le gérant de B ne pouvait plus enregistrer sa propre fiche (une
--    seule fiche par bien, et celle-ci ne lui appartenait pas).
--    - Clé étrangère composée (bien, espace) vers `biens(id, organization_id)` : la fiche est forcément rangée sous
--      l'espace de son bien (l'unicité `biens_id_org_unique` existe depuis 20260730). Même forme que
--      `lots_bien_meme_org_fk` ; elle suit le bien à sa suppression, comme la clé simple déjà en place.
--    - La lecture du locataire `mes_infos_pratiques_locataire` ne rend que la fiche rangée sous l'espace demandé.
--    La table est vide en production (relevé en lecture seule du 30/11/2026). Si une fiche mal rangée existait malgré
--    tout, la migration s'arrête en le disant, sans rien réécrire : la décision revient au dirigeant.
--
-- 2. DÉPÔT DE GARANTIE, retrait d'un encaissement après le décompte de départ (défaut D1).
--    `supprimer_encaissement_depot` acceptait de retirer un encaissement APRÈS la finalisation du décompte de
--    restitution : le journal passait le dépôt à -780 € (reçu, restitué, puis contre-passé) alors que le décompte figé,
--    remis au locataire, annonce un dépôt de 780 €. `encaisser_depot` refuse déjà d'encaisser après la finalisation
--    (RM-2.7.3) : le retrait reçoit la même garde, avec les mêmes mots. Avant la finalisation rien ne change : le
--    retrait reste permis, et la finalisation exige déjà des montants réarrêtés.
--
-- 3. DÉTENTION ROUVERTE, trace au journal (défaut P-2).
--    `rouvrir_detention` écrivait « detention_rouverte » au journal d'audit même quand la détention n'était pas close
--    (second clic) : une trace sans réouverture. La trace n'est plus écrite que si la détention a réellement été rouverte.
--
-- Chaque fonction part de sa définition en place (`pg_get_functiondef` sur une base reconstruite depuis le manifeste) ;
-- seules les lignes marquées « 30/11 » changent. Signatures, droits d'exécution et mode d'exécution inchangés
-- (`supprimer_encaissement_depot` reste une fonction de l'appelant : la politique de suppression de la table s'applique).
-- Aucune donnée n'est réécrite. Rejouable : contrainte et index posés une fois, fonctions en `create or replace`.

-- ── 1. Informations pratiques : la fiche est rangée sous l'espace de son bien ────────────────────────────────────────

do $contrainte$
declare
  v_mal_rangees bigint;
begin
  if not exists (select 1 from pg_catalog.pg_constraint
                  where conrelid = 'public.bien_infos_pratiques'::regclass
                    and conname = 'bien_infos_pratiques_bien_meme_org_fk') then
    select count(*) into v_mal_rangees
      from public.bien_infos_pratiques i
     where not exists (select 1 from public.biens b
                        where b.id = i.bien_id and b.organization_id = i.organization_id);
    if v_mal_rangees > 0 then
      raise exception 'Migration arrêtée : % fiche(s) d''informations pratiques sont rangées sous un autre espace que celui de leur bien. Décision du dirigeant requise avant de poser la contrainte.', v_mal_rangees;
    end if;
    alter table public.bien_infos_pratiques
      add constraint bien_infos_pratiques_bien_meme_org_fk
      foreign key (bien_id, organization_id) references public.biens (id, organization_id) on delete cascade;
  end if;
end $contrainte$;

-- Index couvrant de la clé étrangère (bien, espace), non partiel : c'est la règle du schéma pour toute clé étrangère
-- (tests/schema-performance-securite.test.ts).
create index if not exists bien_infos_pratiques_bien_org_idx on public.bien_infos_pratiques (bien_id, organization_id);

create or replace function public.mes_infos_pratiques_locataire(p_org uuid)
 returns table(sortie_poubelles text, local_poubelles text, gardien text, travaux text, stationnement text, autres text)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select i.sortie_poubelles, i.local_poubelles, i.gardien, i.travaux,
         i.stationnement, i.autres
  from public.bien_infos_pratiques i
  -- 30/11 (P-1) : seulement la fiche rangée sous l'espace du bail, donc du bien — jamais celle qu'un autre espace
  -- aurait posée sur ce bien.
  where i.organization_id = p_org
    and i.bien_id in (
    select l.bien_id from public.baux b
    join public.lots l on l.id = b.lot_id
    where b.organization_id = p_org and b.etat in ('actif', 'preavis')
      and exists (
        select 1 from public.persons p
        where p.organization_id = p_org and p.account_id = (select auth.uid())
          and (p.id = b.locataire_principal
               or exists (select 1 from public.bail_personnes bp
                          where bp.bail_id = b.id and bp.person_id = p.id
                            and bp.role = 'colocataire'))))
    and exists (select 1 from public.memberships m
                where m.account_id = (select auth.uid())
                  and m.organization_id = p_org
                  and m.role = 'locataire' and m.status = 'active')
  limit 1;
$function$;

-- ── 2. Dépôt de garantie : plus de retrait d'encaissement après le décompte finalisé ─────────────────────────────────

create or replace function public.supprimer_encaissement_depot(p_encaissement uuid, p_motif text default null::text)
 returns void
 language plpgsql
 set search_path to ''
as $function$
declare v_lignes integer;
begin
  -- 30/11 (D1) : décompte figé après envoi (RM-2.7.3). Plus rien n'entre après l'arrêté (`encaisser_depot`), plus rien
  -- n'en sort non plus : le décompte remis au locataire annonce ce dépôt. Lu sous les droits de l'appelant, comme la
  -- suppression ci-dessous : qui peut retirer l'encaissement d'un bail lit aussi la restitution de ce bail.
  if exists (select 1 from public.depot_encaissements d
               join public.restitutions r on r.bail_id = d.bail_id
              where d.id = p_encaissement and r.statut = 'finalise') then
    raise exception 'Décompte de restitution finalisé : l''encaissement du dépôt de ce bail ne se retire plus';
  end if;
  perform set_config('gerimmo.motif_contre_ecriture',
                     coalesce(nullif(btrim(p_motif), ''), ''), true);
  delete from public.depot_encaissements where id = p_encaissement;
  get diagnostics v_lignes = row_count;
  perform set_config('gerimmo.motif_contre_ecriture', '', true);
  if v_lignes = 0 then
    raise exception 'Encaissement de dépôt introuvable';
  end if;
end; $function$;

-- ── 3. Détention : la trace suit la réouverture réelle ───────────────────────────────────────────────────────────────

create or replace function public.rouvrir_detention(p_detention uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_org uuid;
  v_lot uuid;
  v_qp numeric;
  v_somme numeric;
begin
  select organization_id, lot_id, quote_part into v_org, v_lot, v_qp
  from public.detentions where id = p_detention;
  if v_org is null then raise exception 'Détention introuvable'; end if;
  if not (v_org in (select public.org_ids_avec_roles(
      array['admin_agence','agent','proprietaire_direct']::public.membership_role[]))) then
    raise exception 'Accès refusé';
  end if;

  select coalesce(sum(quote_part), 0) into v_somme
  from public.detentions
  where lot_id = v_lot and date_fin is null and id <> p_detention;
  if v_somme + v_qp > 100 then
    raise exception 'Réouverture impossible : la somme des quote-parts dépasserait 100 pourcents (RM-0.2.1)';
  end if;

  update public.detentions set date_fin = null
  where id = p_detention and date_fin is not null;

  -- 30/11 (P-2) : une trace par réouverture réelle. Une détention déjà ouverte (second clic, deux envois qui se
  -- croisent : le second attend le premier puis ne trouve plus rien à rouvrir) ne laisse rien au journal.
  if found then
    insert into public.audit_log (account_id, organization_id, action, details)
    values ((select auth.uid()), v_org, 'detention_rouverte',
            jsonb_build_object('detention_id', p_detention, 'lot_id', v_lot));
  end if;
end;
$function$;

select public.fermer_fonctions_a_anon();
