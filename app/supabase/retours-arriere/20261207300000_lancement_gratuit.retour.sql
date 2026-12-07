-- RETOUR ARRIÈRE de 20261207300000_lancement_gratuit.sql (Thira, phase 5 : période de lancement gratuite).
--
-- À JOUER APRÈS le retour du code de l'application à la version précédente, et seulement sur décision écrite du
-- dirigeant : une fois ce script joué, un espace dont l'essai est échu repasse en LECTURE SEULE.
--
-- Remet `org_ecriture_ouverte(uuid)` dans sa définition de production du 07/12/2026 (sans la condition du lancement),
-- avec son commentaire d'avant, puis retire `lancement_gratuit_actif()` et la table `lancement_gratuit`. Le commentaire
-- de `accounts.created_at` revient à « aucun » : la colonne et ses dates restent, intactes.
-- Une seule instruction atomique ; rejouable : sur un schéma déjà revenu, il réécrit la même définition et ne fait rien
-- de plus.
do $retour$
begin
  set local lock_timeout = '10s';
  execute $def$
create or replace function public.org_ecriture_ouverte(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case o.status
           when 'essai' then o.essai_fin is null
                          or o.essai_fin >= public.aujourdhui_paris()
                          or (o.grille_tarifaire = 'historique'
                              and public.abonnement_quantite_cible(o.id) < 1)
           when 'active' then
             a.paiement_en_defaut_depuis is null
             or (public.aujourdhui_paris() - a.paiement_en_defaut_depuis) < public.delai_defaut_paiement_jours()
             -- Plan du 23/10 (R27) : jamais de lecture seule sans qu'un courrier de relance soit parti.
             or coalesce(a.relances_paiement, 0) < 1
           else false
         end
  from public.organizations o
  left join public.abonnements a on a.organization_id = o.id
  where o.id = p_org;
$$
$def$;
  comment on function public.org_ecriture_ouverte(uuid) is
    'L''écriture est-elle ouverte ? Essai non expiré, ou compte actif dont le prélèvement n''est pas en défaut depuis quinze jours, ou dont aucun courrier de relance n''est encore parti (plan du 23/10, R27). Grille historique seulement : essai expiré sans rien à payer reste ouvert (24/09). Fermée, les données restent lisibles et exportables.';
  drop function if exists public.lancement_gratuit_actif();
  drop table if exists public.lancement_gratuit;
  comment on column public.accounts.created_at is null;
end
$retour$;
