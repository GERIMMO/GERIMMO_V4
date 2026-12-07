-- THIRA — LE JOURNAL PARLE DE THIRA, SANS PRIX NI ESSAI (décisions du dirigeant du 07/12/2026).
--
-- POURQUOI. Mots du dirigeant, le 07/12 : « fais la modif de l'article sur le journal, enlève ces conditions et tout ce
-- qui parle de tarif pour l'instant, il faut travailler pour changer tout les mot gerimmo par thirahome » ; puis, à la
-- question « par quoi remplacer « Gerimmo » ? », le choix « Thira (Recommandé) » : le nom du site et du logo, avec des
-- liens en www.thirahome.fr. Pendant le lancement, le site public ne montre ni prix ni essai (lib/lancement.ts) ; le
-- journal, écrit en base, disait encore « essai gratuit, sans carte bancaire », et « Gerimmo ».
--
-- CE QUE FAIT CETTE MIGRATION.
--   1. Copie les textes d'origine dans deux tables nouvelles (`publications_textes_avant_thira`,
--      `publication_veines_avant_thira`), fermées à tous : rien n'est perdu, le retour arrière les remet.
--   2. Réécrit l'article « Gerimmo est lancé : gérez votre premier logement » (paru le 14/11/2026) sans l'essai, la carte
--      bancaire ni aucun prix. Seulement s'il en parle encore : un article déjà corrigé à la main est laissé tel quel.
--   3. Fait de même pour l'article programmé « Vous suivez encore vos loyers dans un tableur ? » (jamais paru) : il
--      reprend mot pour mot le texte que l'outil propose désormais pour ce sujet (lib/phases-marketing.ts, angle
--      « essayer » pendant le lancement), avec la première phrase du texte de lancement du dirigeant.
--   4. Dans les articles visibles ou à paraître (ni refusés ni archivés), remplace « Gerimmo » par « Thira » et l'adresse
--      gerimmo.app par thirahome.fr, dans le titre, le chapô, le corps, la description et le texte Facebook.
--   5. Dans les plans des sujets du journal (`publication_veines`), « Dans Gerimmo » devient « Dans Thira » : les
--      prochains articles naîtront avec le bon nom.
--
-- CE QUI NE CHANGE PAS. L'adresse de chaque article (`slug`) : les liens déjà partagés continuent de marcher. Les codes
-- de source (« contenu-editorial-gerimmo ») : ce sont des identifiants, l'écran affiche « Conseils pratiques de Thira ».
-- Les messages déjà parus sur Facebook : la base ne les modifie pas. Les articles refusés et archivés, la veille, les
-- propositions internes, les journaux et les conditions générales signées : historique, inchangé.
-- Effets des automatismes existants : un texte modifié perd sa validation et son intention de diffusion Facebook
-- (`reverifier_affiche_modifiee`) et prend la date du jour comme mise à jour (`publications_touche`). Rien n'est
-- diffusé de nouveau ; l'article programmé devra être revalidé avant sa diffusion.
-- Rejouable : une copie déjà faite n'est pas écrasée ; un texte déjà corrigé n'a plus rien à remplacer.
-- Retour arrière : supabase/retours-arriere/20261207400000_journal_thira.retour.sql

-- ── 1. Les textes d'origine, gardés ──────────────────────────────────────────────────────────────────────────────
create table if not exists public.publications_textes_avant_thira (
  publication_id uuid primary key,
  titre text,
  chapo text,
  corps text,
  seo_description text,
  facebook_texte text,
  copie_le timestamptz not null default now()
);
comment on table public.publications_textes_avant_thira is
  'Textes des articles du journal avant le passage à Thira (migration 20261207400000, 07/12/2026). Sert au retour arrière ; personne ne la lit ni ne l''écrit.';
alter table public.publications_textes_avant_thira enable row level security;
revoke all on public.publications_textes_avant_thira from public, anon, authenticated, service_role;

create table if not exists public.publication_veines_avant_thira (
  cle text primary key,
  plan_gabarit text not null,
  copie_le timestamptz not null default now()
);
comment on table public.publication_veines_avant_thira is
  'Plans des sujets du journal avant le passage à Thira (migration 20261207400000, 07/12/2026). Sert au retour arrière ; personne ne la lit ni ne l''écrit.';
alter table public.publication_veines_avant_thira enable row level security;
revoke all on public.publication_veines_avant_thira from public, anon, authenticated, service_role;

insert into public.publications_textes_avant_thira (publication_id, titre, chapo, corps, seo_description, facebook_texte)
select p.id, p.titre, p.chapo, p.corps, p.seo_description, p.facebook_texte
from public.publications p
where p.statut in ('proposition', 'brouillon', 'planifiee', 'programmee', 'publiee', 'reportee')
  and concat_ws(' ', p.titre, p.chapo, p.corps, p.seo_description, p.facebook_texte) ~* '(gerimmo|essai gratuit|essayer gratuitement|carte bancaire)'
on conflict (publication_id) do nothing;

insert into public.publication_veines_avant_thira (cle, plan_gabarit)
select v.cle, v.plan_gabarit from public.publication_veines v where strpos(v.plan_gabarit, 'Gerimmo') > 0
on conflict (cle) do nothing;

-- ── 2. L'article du lancement, sans essai ni prix ────────────────────────────────────────────────────────────────
update public.publications p set
  titre = 'Thira est lancé : gérez votre premier logement',
  chapo = 'Thira rassemble les baux, les quittances et les incidents par logement. Les propriétaires bailleurs particuliers peuvent y ouvrir un espace pour leur premier logement.',
  corps = E'## Un espace dédié à chaque logement\n\nThira rassemble les baux, les quittances et les incidents par logement. Les propriétaires bailleurs particuliers disposent ainsi d’un espace regroupant ces éléments de gestion locative.\n\n## Commencer avec un premier logement\n\nPour découvrir Thira, les propriétaires peuvent ouvrir un espace et y ajouter un premier logement.\n\nL’inscription est accessible sur [thirahome.fr/inscription](https://www.thirahome.fr/inscription).',
  seo_description = 'Thira rassemble les baux, quittances et incidents par logement. Ouvrez un espace pour votre premier logement.',
  facebook_texte = 'Thira est lancé pour accompagner les propriétaires bailleurs particuliers dans la gestion de leur premier logement. Le logiciel rassemble les baux, les quittances et les incidents par logement.'
where p.slug = 'gerimmo-est-lance-gerez-votre-premier-logement'
  and concat_ws(' ', p.chapo, p.corps, p.seo_description, p.facebook_texte) ~* '(essai gratuit|essayer gratuitement|carte bancaire)';

-- ── 3. L'article programmé, sans essai ───────────────────────────────────────────────────────────────────────────
update public.publications p set
  chapo = 'Pour essayer Thira, commencez avec un seul logement. Vous pourrez y rassembler les documents du bail et suivre les loyers attendus et reçus.',
  corps = E'Pour essayer Thira, commencez avec un seul logement. Vous pourrez y rassembler les documents du bail et suivre les loyers attendus et reçus.\n\nThira est gratuit pendant toute sa période de lancement, sans limite de logements. Inscription sur www.thirahome.fr/inscription.',
  seo_description = 'Pour essayer Thira, commencez avec un seul logement. Vous pourrez y rassembler les documents du bail et suivre les loyers attendus et reçus.',
  facebook_texte = E'Pour essayer Thira, commencez avec un seul logement. Vous pourrez y rassembler les documents du bail et suivre les loyers attendus et reçus.\n\nThira est gratuit pendant toute sa période de lancement, sans limite de logements. Inscription sur www.thirahome.fr/inscription.'
where p.slug = '2026-11-20-essayer-gerimmo'
  and p.statut <> 'publiee'
  and concat_ws(' ', p.chapo, p.corps, p.seo_description, p.facebook_texte) ~* '(essai gratuit|carte bancaire)';

-- ── 4. « Gerimmo » devient « Thira », gerimmo.app devient thirahome.fr ───────────────────────────────────────────
update public.publications p set
  titre = replace(replace(replace(p.titre, 'www.gerimmo.app', 'www.thirahome.fr'), 'gerimmo.app', 'thirahome.fr'), 'Gerimmo', 'Thira'),
  chapo = replace(replace(replace(p.chapo, 'www.gerimmo.app', 'www.thirahome.fr'), 'gerimmo.app', 'thirahome.fr'), 'Gerimmo', 'Thira'),
  corps = replace(replace(replace(p.corps, 'www.gerimmo.app', 'www.thirahome.fr'), 'gerimmo.app', 'thirahome.fr'), 'Gerimmo', 'Thira'),
  seo_description = replace(replace(replace(p.seo_description, 'www.gerimmo.app', 'www.thirahome.fr'), 'gerimmo.app', 'thirahome.fr'), 'Gerimmo', 'Thira'),
  facebook_texte = replace(replace(replace(p.facebook_texte, 'www.gerimmo.app', 'www.thirahome.fr'), 'gerimmo.app', 'thirahome.fr'), 'Gerimmo', 'Thira')
where p.statut in ('proposition', 'brouillon', 'planifiee', 'programmee', 'publiee', 'reportee')
  and concat_ws(' ', p.titre, p.chapo, p.corps, p.seo_description, p.facebook_texte) ~ '(Gerimmo|gerimmo\.app)';

-- ── 5. Les plans des prochains articles ──────────────────────────────────────────────────────────────────────────
update public.publication_veines v set plan_gabarit = replace(v.plan_gabarit, 'Gerimmo', 'Thira')
where strpos(v.plan_gabarit, 'Gerimmo') > 0;

select public.fermer_fonctions_a_anon();
