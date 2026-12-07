-- RETOUR ARRIÈRE de 20261207400000_journal_thira.sql (Thira : le journal parle de Thira, sans prix ni essai).
--
-- À JOUER seulement sur décision écrite du dirigeant, et après avoir remis le code précédent du site : les articles
-- reprendront le nom « Gerimmo », l'adresse gerimmo.app et, pour l'article du lancement, « essai gratuit » et
-- « carte bancaire ».
--
-- Remet, pour chaque article copié par la migration, son titre, son chapô, son corps, sa description et son texte
-- Facebook d'origine ; remet de même le plan de chaque sujet du journal. Attention : une retouche faite à la main
-- après la migration sur ces mêmes champs serait remplacée par le texte d'origine.
-- Les deux tables de copie restent (aucune table supprimée) : rejouer ensuite la migration repart des mêmes originaux.
-- Effets des automatismes existants : un texte remis perd sa validation et son intention de diffusion Facebook ; rien
-- n'est diffusé de nouveau.
-- Une seule instruction atomique ; rejouable : sur des textes déjà remis, il ne change plus rien.
do $retour$
begin
  set local lock_timeout = '10s';

  update public.publications p set
    titre = coalesce(c.titre, p.titre),
    chapo = c.chapo,
    corps = c.corps,
    seo_description = c.seo_description,
    facebook_texte = c.facebook_texte
  from public.publications_textes_avant_thira c
  where c.publication_id = p.id
    and row(p.titre, p.chapo, p.corps, p.seo_description, p.facebook_texte)
        is distinct from row(coalesce(c.titre, p.titre), c.chapo, c.corps, c.seo_description, c.facebook_texte);

  update public.publication_veines v set plan_gabarit = c.plan_gabarit
  from public.publication_veines_avant_thira c
  where c.cle = v.cle
    and v.plan_gabarit is distinct from c.plan_gabarit;
end
$retour$;
