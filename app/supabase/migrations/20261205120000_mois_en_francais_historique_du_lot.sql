-- Historique du lot : les mois s'écrivent en français, quelle que soit la langue du serveur.
--
-- Audit des écrans du 05/12/2026 (constat de Codex, n° 35 de la synthèse ; accord du dirigeant « Ok pour le plan »,
-- 05/12) : la fenêtre du logement, chez le propriétaire comme chez le locataire, affichait « December 2026 ».
-- Cause : `to_char(a.periode, 'TMMonth YYYY')` suit le réglage lc_time du serveur, qui vaut en_US.UTF-8 en
-- production (lu le 05/12 par une requête en lecture seule). Les noms de mois viennent désormais d'une liste écrite
-- ici, comme public.mois_de_periode, sans dépendre d'aucun réglage.
--
-- Remplacement à compte exact dans la définition en vigueur (20260912200000, retouchée par 20261112120300) :
-- expression absente ou répétée, arrêt sans rien modifier ; rejoué, il ne fait rien. `create or replace` (via la
-- définition relue) garde le propriétaire et les droits de la fonction.
do $historique$
declare v_def text; v_ancre text;
begin
  select pg_get_functiondef('public.historique_du_lot'::regproc) into v_def;
  if position('TMMonth' in v_def) = 0 then return; end if;
  v_ancre := $ancre$to_char(a.periode, 'TMMonth YYYY')$ancre$;
  if (length(v_def) - length(replace(v_def, v_ancre, ''))) <> length(v_ancre) then
    raise exception 'Historique du lot : définition inattendue (expression du mois absente ou répétée)';
  end if;
  execute replace(v_def, v_ancre, $nouveau$((array['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'])[extract(month from a.periode)::int] || ' ' || extract(year from a.periode)::int::text)$nouveau$);
end $historique$;

select public.fermer_fonctions_a_anon();
