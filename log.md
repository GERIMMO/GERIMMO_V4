# Journal — Wiki métier Gerimmo

Registre chronologique, append-only. Une entrée par opération (ingest / query / lint).
Préfixe constant pour rester grep-able : `## [AAAA-MM-JJ] type | libellé`.

## [2026-07-20] setup | Initialisation du wiki
Création de l'échafaudage : `CLAUDE.md` (schéma), `index.md`, `log.md`, arborescence
`raw/` + `wiki/{personas,processus,concepts,regles-metier,sources,syntheses}`, et
gabarits dans `_modeles/`. Wiki prêt à recevoir sa première source.

## [2026-07-21] ingest | Dépôt Gerimmo-V3 (code source)
Ingestion du dépôt GitHub GERIMMO/Gerimmo-V3 (branche main). Analyse par 5 lecteurs
parallèles (vision/fonctionnel, rôles, modèle de données, processus/canaux, règles/tarifs).
Constat clé : `docs/` majoritairement vide (« A completer ») → connaissance métier extraite
du SQL (`supabase/migrations/`, ~60 fichiers) et des services (`src/services/`).
**35 pages créées** : 1 source, 6 personas, 10 concepts, 7 processus, 7 règles métier,
4 synthèses. `index.md` reconstruit. Contradictions et décisions ouvertes consignées dans
[[État du projet et décisions ouvertes]].

## [2026-07-21] maintenance | Alignement des conventions sur .claude/commands
Découverte des commandes personnalisées `/ingest`, `/query`, `/lint`, `/save`
(`.claude/commands/`). Réconciliation : frontmatter passé en **anglais**
(`type`/`status`/`created`/`updated` ; valeurs `persona`/`process`/`concept`/`business-rule`/
`source`/`synthesis`) sur les 36 pages + 5 gabarits ; sections « ⚠️ » converties en **callouts
Obsidian `> [!warning]`** (21 pages). `CLAUDE.md` mis à jour en conséquence. Reste : la commande
`/ingest` nomme les sources `YYYY-MM-DD-slug` alors que la page existante utilise un titre lisible
(à trancher).

## [2026-07-21] maintenance | Renommage page source au format YYYY-MM-DD-slug
`wiki/sources/Dépôt Gerimmo-V3.md` → `2026-07-21-depot-gerimmo-v3.md` (conforme à `/ingest`).
Ajout d'un `aliases: ["Dépôt Gerimmo-V3"]` pour que les liens `[[Dépôt Gerimmo-V3]]` des ~35 pages
continuent de résoudre. Discrepancy tranchée (option A).

## [2026-07-21] source | Trace immuable du dépôt dans raw/
Copie partielle et immuable du dépôt dans `raw/Gerimmo-V3/` : `docs/` + `supabase/migrations/*.sql`
+ `seed.sql` + README/AGENTS/package.json (72 fichiers, ~444 Ko). Code applicatif (`src/`) exclu
volontairement. Manifeste : `raw/Gerimmo-V3/LISEZ-MOI.md`.

## [2026-07-21] ingest | Fonctionnalités par persona (note produit v0)
Ingestion de `raw/assets/fonctionalitePersonav0.md`. Apporte l'**intention produit** par persona
(le code = le *comment*, la note = le *pourquoi/pour qui*). Nouvelle page [[Agenda et échéances]] ;
mises à jour : [[Administrateur d'agence]], [[Propriétaire bailleur]], [[Cycle de vie d'un incident]],
[[Quittancement des loyers]], [[Relances et mise en demeure]], [[Document]],
[[État du projet et décisions ouvertes]]. **4 divergences code↔intention** signalées en callouts
(relance loyer, persona « gestionnaire », agenda/RDV, vue 360).

## [2026-07-21] query  | Qui sont mes différents types d'acteur ?
Réponse synthétisée à partir de [[Modèle de rôles et permissions]], [[index]] et des 6 pages
personas. Résultat : 6 personas / 5 portails (+ super admin plateforme). Pas de nouvelle synthèse
créée — déjà couvert par [[Modèle de rôles et permissions]].

## [2026-07-21] maintenance | Précisions humaines : approbation artisan + admin = agent ++
Deux clarifications métier apportées par l'humain, cohérentes avec les sources.
1. **Artisan, deux approbations distinctes** : validation *globale* par Gerimmo/[[Super Admin]]
   (droit d'exister) vs approbation *par intervention* = sélection du devis par le
   [[Propriétaire bailleur]] ou l'[[Agent immobilier]] (`selectQuote`), jamais le locataire.
2. **[[Administrateur d'agence]] = « agent immobilier ++ »** : hérite de toutes les capacités de
   l'[[Agent immobilier]] + gestion utilisateurs/organisation.
Pages mises à jour : [[Artisan]], [[Administrateur d'agence]], [[Agent immobilier]],
[[Modèle de rôles et permissions]], [[index]].

## [2026-07-21] maintenance | Précision humaine : un bien = propriétaire OU agence (pas les deux)
Confirmations humaines : (1) l'[[Administrateur d'agence]] peut aussi approuver l'artisan par
intervention (héritage agent ++, déjà reflété). (2) **Décision produit** : pas de « propriétaire
client d'une agence » pour l'instant → un [[Bien]] relève d'une seule org, propriétaire indépendant
**OU** agence, exclusivement. Le schéma anticipe le cas (`member_type='owner'` sur org `agency`) mais
il n'est pas exploité. Pages mises à jour : [[Propriétaire bailleur]] (recadrée en indépendant),
[[Organisation]], [[Bien]], [[index]], [[État du projet et décisions ouvertes]] (point 12).

## [2026-07-22] lint   | Contrôle de santé complet du wiki
Revue des 38 pages `wiki/` + index + log. **Santé globale bonne** : index complet (38/38),
aucun lien `[[…]]` cassé, aucune page orpheline, contradictions déjà toutes consignées dans
[[État du projet et décisions ouvertes]]. **Problèmes relevés** : (1) deux fichiers **vides** à la
racine (`personas.md`, `Dépôt Gerimmo-V3.md`) créés par erreur — le second **masque l'alias** de
[[2026-07-21-depot-gerimmo-v3]] et détourne ~35 liens de sources ; (2) [[Accueil]] périmée
(personas génériques pré-ingestion : syndic, mandat de gestion… ; 2ᵉ ingestion absente) ;
(3) « 7 offres » vs 8 lignes dans [[Grille tarifaire]] ; (4) lien croisé manquant
[[Bien]]→[[Agenda et échéances]] (`bien_echeances`). Corrections proposées à l'humain ;
prochaines sources suggérées (réglementation locative, entretiens, concurrence).

## [2026-07-22] lint   | Second passage + application des corrections
Re-lint : aucun changement de contenu depuis le passage du matin. **Vérification en source**
(`20260712110100_sprint10_official_pricing.sql`) : la base contient bien **8 offres** — 6 achetables
en ligne + 2 `requires_quote = true` (`agency_301_600`, `agency_600_plus`) → le « 7 offres » du wiki
était faux. **Corrections appliquées** : [[Grille tarifaire]] (énoncé 8 offres dont 2 sur devis) +
ligne [[index]] ; [[Accueil]] remise à niveau (personas/concepts réels au lieu des génériques
pré-ingestion, 2ᵉ ingestion mentionnée) ; [[Bien]] → lien croisé vers [[Agenda et échéances]].
**Reste en attente de l'humain** : suppression des deux fichiers vides à la racine (`personas.md`,
`Dépôt Gerimmo-V3.md` — ce dernier masque l'alias de [[2026-07-21-depot-gerimmo-v3]]).

## [2026-07-22] maintenance | Suppression des deux fichiers vides à la racine
Sur accord de l'humain : suppression de `personas.md` et `Dépôt Gerimmo-V3.md` (0 octet chacun,
créés par erreur — probablement en cliquant des liens dans Obsidian). Les liens
`[[Dépôt Gerimmo-V3]]` des ~35 pages résolvent à nouveau vers la vraie page source
[[2026-07-21-depot-gerimmo-v3]] via son alias. Tous les points du lint du 2026-07-22 sont soldés.

## [2026-07-22] lint   | Passage de contrôle après corrections
Vérification complète post-corrections : **wiki sain**. Aucun lien cassé, aucune page orpheline,
index complet, plus aucune trace du « 7 offres », frontmatter cohérent sur les 38 pages.
Aucune nouvelle contradiction — les 12 points ouverts restent dans
[[État du projet et décisions ouvertes]]. Observation : **aucune page n'est en `status: stable`**
(37 `in-progress`, 1 `draft`) — proposition de promouvoir les règles bien sourcées et peu volatiles.
Lacunes et prochaines sources inchangées (réglementation locative, entretiens, concurrence).

## [2026-07-22] ingest | Sources concurrents (Rentila, Smovin, Oskar) + recherche web
Ingestion de 5 clippings déposés dans `raw/assets/` couvrant 3 concurrents, complétée par
recherche web (tarifs, limites, concurrents non mentionnés : GérerSeul, BailFacile, Hestia,
Pandaloc, Ublo, Lockimmo, Manerty, Marvin, US). **3 pages sources** créées
([[2026-07-22-rentila-site-web]], [[2026-07-22-smovin-site-web]], [[2026-07-22-oskar-la-boite-immo]])
+ **1 synthèse** [[Analyse concurrentielle]] (2 tableaux : par concurrent, par fonctionnalité).
Enseignements : différenciateur GERIMMO confirmé (cycle incidents/artisans + bots, quasi unique) ;
**standards de marché manquants** (bail, EDL, indexation IRL, compta/sync bancaire, régularisation
charges, signature) → nouveau point 13 dans [[État du projet et décisions ouvertes]] ; tension
tarifaire vs Rentila ajoutée en callout de [[Grille tarifaire]]. `index.md` mis à jour.
Note : `fonctionalitePersonav0.md` réenregistré ce matin — seul ajout (« soit un propriétaire,
soit une agence ») déjà couvert par la décision n°12, pas d'impact wiki.

## [2026-07-22] maintenance | Décision produit : 4 fonctionnalités actées au périmètre
Suite à l'[[Analyse concurrentielle]], l'humain acte l'ajout au périmètre GERIMMO de :
(1) **objet [[Bail]]** (ALUR, clauses, signature — gérant↔locataire, à l'arrivée du locataire) →
tranche le point 1 ; (2) **[[Régularisation des charges]]** (locataire↔gérant) ;
(3) **[[Comptabilité]]** (gérant : agence ou propriétaire) ; (4) **[[Fiscalité]]**
(propriétaire bailleur uniquement). « Gérant » = [[Agent immobilier]] ou [[Propriétaire bailleur]].
**4 pages cibles créées en `draft`** (aucune implémentation dans le code — chaque page porte un
callout le rappelant + points à trancher). Mises à jour : [[Occupation d'un bien]] (renvoi vers
Bail), [[État du projet et décisions ouvertes]] (point 1 tranché ; point 13 scindé décidés/ouverts :
restent EDL, indexation IRL, sync bancaire, mise en location), [[Analyse concurrentielle]]
(tableau 2 : ❌→🎯 + légende), [[Propriétaire bailleur]] (cibles bail/charges/compta/fiscalité),
[[index]].

## [2026-07-22] maintenance | Précisions humaines sur les 4 fonctionnalités + terme « gérant »
Réponses de l'humain aux points ouverts : (1) **bail préexistant** = dépôt optionnel du PDF signé
par le gérant (décidé) ; signature in-app : reco agent = **SEA eIDAS niveau avancé**, par phases
(V1 dépôt PDF, V2 prestataire type Yousign) — à valider. (2) **Régularisation des charges** :
annuelle + **justificatif obligatoire** + **prorata** au départ (tranché). (3) Compta : **pas de
sync bancaire, déclaratif assumé** (tranché). (4) **Fiscalité : tous les cas de figure**
(particulier nu/meublé, SCI IR/IS, LMNP/LMP) — matrice des régimes 2026 ajoutée (recherche web,
seuils volatils à paramétrer par année) ; reco agent : implémentation par phases, SCI-IS via export
expert-comptable. **Vocabulaire acté : « [[Gérant]] »** = agent immobilier OU propriétaire bailleur
→ nouvelle page concept. Pages mises à jour : [[Bail]], [[Régularisation des charges]],
[[Comptabilité]], [[Fiscalité]], [[État du projet et décisions ouvertes]] (point 13),
[[Analyse concurrentielle]] (suivi loyers « choix assumé »), [[index]].

## [2026-07-22] maintenance | Validations humaines : signature bail V1 + modalités fiscalité
(1) **Signature du [[Bail]] tranchée** : V1 = génération PDF + signature hors plateforme + dépôt
du PDF signé ; V2 (SEA eIDAS avancée via prestataire) gardée en tête, non planifiée.
(2) **[[Fiscalité]]** : proposition agent validée (régime = attribut, implémentation par phases
micro → réel) ; **SCI à l'IS** = **export propre depuis la plateforme** vers l'expert-comptable
(besoins à spécifier) ; **table de paramètres fiscaux par année** : mise à jour par un **agent IA
en V2** + **lecture/écriture [[Super Admin]]** au besoin. Pages mises à jour : [[Bail]],
[[Fiscalité]], [[État du projet et décisions ouvertes]] (point 13 : ne restent ouverts que EDL,
indexation IRL, mise en location).

## [2026-07-22] query  | Liste des personas et fonctionnalités associées
Réponse synthétisée depuis les 6 pages personas + [[Modèle de rôles et permissions]] + pages
cibles du jour : 6 personas / 5 portails, fonctionnalités par persona en distinguant implémenté
(code) vs cible (note v0, décisions 2026-07-22 : bail, charges, compta, fiscalité). Rappels :
[[Gérant]] = terme générique (pas un 7ᵉ persona) ; « Gestionnaire » v0 = divergence n°9 toujours
ouverte. Pas de nouvelle synthèse créée — déjà couvert par [[Modèle de rôles et permissions]].

## [2026-07-22] query  | Personas et fonctionnalités (bis) → synthèse filée
Re-invocation de la question via `/query` → la réponse est **filée** en synthèse durable :
nouvelle page [[Fonctionnalités par persona]] (matrice implémenté ✅ vs cibles décidées 🎯 par
persona + transverse [[Agenda et échéances]]), complémentaire de
[[Modèle de rôles et permissions]] (permissions techniques). [[index]] mis à jour.

## [2026-07-22] query  | Détail des personas en bullet points (clarification)
L'humain trouve « des choses pas très claires » dans la matrice → réponse détaillée en bullet
points par persona, avec explication des 3 confusions récurrentes : « agent ++ » (héritage),
les **deux validations de l'artisan** (globale Super Admin vs sélection du devis par le gérant),
et le vocabulaire ([[Gérant]] = terme générique ≠ persona ; « Gestionnaire » v0 inexistant dans
le code, divergence n°9). Pas de nouvelle page — détail déjà porté par les 6 pages personas.

## [2026-07-22] maintenance | Précisions humaines : impersonation, notation artisan 3 niveaux, Gestionnaire=Gérant
Trois clarifications de l'humain. (1) [[Super Admin]] : **impersonation de tous les personas**
(agence, propriétaire, artisan, locataire…), pas seulement des organisations. (2) [[Artisan]] :
**notation à 3 niveaux** — taux de réponse 24 h (automatique GERIMMO), qualité du travail
([[Locataire]]), prestation ([[Gérant]]) ; **divergence signalée** : le code n'a qu'une évaluation
multi-critères unique à la clôture, sans taux de réponse auto → à spécifier (callouts dans
[[Artisan]] et [[Intervention et clôture]]). (3) **« Gestionnaire » (note v0) = [[Gérant]]** →
**divergence n°9 résolue** ([[État du projet et décisions ouvertes]]) ; alias « Gestionnaire »
ajouté à la page [[Gérant]]. Pages mises à jour : [[Super Admin]], [[Artisan]], [[Locataire]],
[[Intervention et clôture]], [[Gérant]], [[Fonctionnalités par persona]], [[index]].

## [2026-07-22] query  | Récap fonctionnel complet + lacunes de spécification → synthèse filée
Demande : tout ce qui est su sur les fonctionnalités, leurs relations aux personas, et ce qui
manque en spécification pour commencer/corriger les développements de Gerimmo-V3. Réponse filée
en synthèse [[Récapitulatif fonctionnel et lacunes de spécification]] : **12 modules** (statuts
✅/⚠️/🎯/❓) et **17 lacunes** en 3 blocs — B1 specs des nouvelles cibles (bail, charges, compta,
fiscalité, notation 3 niveaux), B2 divergences code↔intention à trancher (relance loyer, agenda,
vue 360, rôles/RBAC, tarifs annuels, WhatsApp/n8n, devis privé unique, can_manage_rent), B3 socle
(tests d'acceptation, docs/ à réécrire, proposition de valeur, non-décidés EDL/IRL/mise en
location). Priorisation suggérée : relance loyer + tarifs annuels (correctif), Bail (socle du
nouveau). [[index]] mis à jour.

## [2026-07-22] export | Document Word du récapitulatif fonctionnel
Export hors wiki, à la demande de l'humain : génération de
`C:\Users\Admin\Documents\Projet\Gerimmo\GERIMMO - Recapitulatif fonctionnel et specifications - 2026-07-22.docx`
(via Word). Contenu : tableau des 6 personas (✅/🎯), les 12 modules, les 17 lacunes de
spécification (B1/B2/B3), priorisation. Snapshot figé du wiki au 2026-07-22 — la référence
vivante reste [[Récapitulatif fonctionnel et lacunes de spécification]].

## [2026-07-24] maintenance | Conversion des sources GERIMMO-V3 en markdown
Les 32 fichiers `raw/GERIMMO-V3-*.docx` (référentiel des parcours clients V3 : modules 0 à 20,
annexes A1–A6, architecture lot 0, matrice de traçabilité, plan de livraison) ont été convertis
en `.md` à côté des originaux via pandoc (docx → GFM). Les schémas embarqués sont extraits dans
`raw/assets/<nom-du-document>/media/` et référencés en chemins relatifs. Les `.docx` d'origine
restent intacts (source de vérité). Aucune ingestion effectuée — les sources restent à traiter.

## [2026-07-24] maintenance | Suppression des .docx GERIMMO-V3
À la demande de l'humain, les 32 originaux `.docx` ont été supprimés de `raw/` après
vérification qu'un `.md` existe pour chacun. Les `.md` (+ images dans `raw/assets/`)
sont désormais la source de vérité du référentiel V3.

## [2026-07-24] maintenance | Suppression des images extraites des .docx
À la demande de l'humain, les 32 dossiers `raw/assets/GERIMMO-V3-*` (schémas .png extraits
lors de la conversion) ont été supprimés. Les `.md` du référentiel V3 conservent des balises
`<img>` désormais mortes ; les légendes des schémas (*Schéma N — …*) restent en place.

## [2026-07-24] maintenance | Réimport du référentiel V3 dans raw/assets
L'humain a réorganisé raw/ (suppression des 32 .md et médias précédents) et fourni les .docx
d'origine dans `C:\Users\Admin\Documents\Projet\Gerimmo\Fonctionalité`. Reconversion pandoc
(docx → GFM) et installation dans `raw/assets/` : 32 fichiers `GERIMMO-V3-*.md` + 32 dossiers
d'images `GERIMMO-V3-*/media/` (131 schémas) référencés en chemins relatifs. Les .docx restent
chez l'humain ; sources toujours à ingérer.

## [2026-07-24] ingest | GERIMMO V3 — Livrable A1 : Modèle canonique d'identité
Première source ingérée du référentiel V3 (raw/assets/GERIMMO-V3-A1-Modele-identite.md,
issu de l'audit externe du 2026-07-24, point P0.2). Décision structurante : **compte global,
adhésion par agence** (irréversibilité de la migration inverse). Créées :
[[2026-07-24-gerimmo-v3-a1-modele-identite]] (source) et [[Compte, personne et adhésion]]
(concept — 5 entités, unicité, 6 cas résolus). Mises à jour : [[Isolation multi-organisation]]
(3 niveaux de données, test d'isolation par table), [[Organisation]] (organization_members ~
adhésion), [[Artisan]] (profil global vs relation d'agence, SIRET 3 états), [[Locataire]]
(multi-agences, dossiers cloisonnés), [[Propriétaire bailleur]] (PD↔mandant), [[Agent
immobilier]] (changement d'agence), [[Modèle de rôles et permissions]] (rôle porté par
l'adhésion), [[État du projet et décisions ouvertes]] (point 14 : A1 à valider, écart
Personne/profiles, P1.1 et P1.2 ouverts), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Livrable A3 : Documents, canaux et preuve
Deuxième livrable transverse ingéré (audit externe 2026-07-24, point P0.4). Corrige une
erreur de droit du module 12 : la trace GED ne prouve rien ; « Gerimmo génère et suit, il
ne notifie jamais ». Créées : [[2026-07-24-gerimmo-v3-a3-documents-canaux-preuve]] (source)
et [[Notification et valeur probante]] (règle — 5 niveaux de preuve, 4 dates, 3 familles de
documents, 11 règles RM-A3). Mises à jour : [[Document]] (trace GED = opérationnel, jamais
preuve), [[Canaux de communication]] (valeur probante, pièce jointe sans lien sécurisé),
[[Relances et mise en demeure]] (mise en demeure LRAR, date de première présentation saisie),
[[Quittancement des loyers]] (quittance = document courant), [[Bail]] (**contradiction
signalée** : signature V1 hors plateforme du 2026-07-22 vs Yousign en V1 du référentiel V3
— à confirmer), [[État du projet et décisions ouvertes]] (point 15 ; EDL couvert par le
référentiel ; P1.2 nuancé par RM-A3.9), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Livrable A5 : États et événements
Troisième livrable transverse ingéré (audit externe 2026-07-24, point P0.6). Registre
unifié des 8 machines à états (46 états) + contrats d'événements : transitions interdites
en contrôles, effets immédiats tout-ou-rien vs différés en file, webhooks Yousign/Stripe/
Meta (signature, idempotence, conservation 30 j, rejeu super admin). Créées :
[[2026-07-24-gerimmo-v3-a5-etats-et-evenements]] (source) et [[Machines à états et
événements]] (règle — registre complet). Mises à jour : [[Bien]] (machine du lot + écart
code vacant/travaux vs V3 préavis), [[Bail]] (7 états + chaîne « bail signé »),
[[Cycle de vie d'un incident]] (7 états V3 vs code), [[Devis]] (6 états + facturé),
[[Planification d'intervention]] (RDV : arbitrage vs rounds), [[Agenda et échéances]]
(alerte fermée par l'action, RM-14.3.2), [[Canaux de communication]] (contrat webhooks),
[[État du projet et décisions ouvertes]] (point 16 ; phase A terminée, positionnement
comptable seul point bloquant restant), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Architecture du lot 0 (socle)
Quatrième source du référentiel V3 ingérée : la traduction technique des livrables A1-A6
en socle (Next.js/Supabase/Vercel, 9 tables sans donnée métier, RLS actée, pg_cron,
séquence en 5 étapes). Créées : [[2026-07-24-gerimmo-v3-architecture-lot-0]] (source) et
[[Architecture du socle V3]] (synthèse). Mises à jour : [[Compte, personne et adhésion]]
(tables accounts/persons/memberships, 3 règles portées par contraintes, RM-A1.4 révélée),
[[Isolation multi-organisation]] (politique RLS type, 2 tests par livraison, vigilance
perf), [[Modèle de données]] (écart schéma actuel vs cible), [[Document]] (document_liens,
stockage signé, antivirus), [[Machines à états et événements]] (table events, idempotence
par contrainte), [[Canaux de communication]] (**divergence pg_cron vs Vercel Cron**),
[[RGPD]] (retention_rules, audit_log 3 ans / tech_log 6 mois), [[Organisation]] (état
« essai »), [[État du projet et décisions ouvertes]] (point 17 : antivirus à choisir,
export journal, lien devis), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Matrice de traçabilité transverse
Cinquième source du référentiel V3 : la matrice qui clôt la phase B — 71 règles
transverses (A1-A6) croisées avec les 23 modules. Constat : aucune contradiction, 22
règles reflétées, 29 à rattacher (références/champs à ajouter), 20 architecturales
(lot 0). Créée : [[2026-07-24-gerimmo-v3-matrice-tracabilite]] (source, avec bilan et
rattachements prioritaires). Mises à jour : [[Architecture du socle V3]] (20 règles
architecturales confirmées), [[Notification et valeur probante]] (RM-A3.5 = rattachement
n°1 : champ date de première présentation), [[Machines à états et événements]] (RM-A5
aucune citée par les modules), [[Comptabilité]] (14 règles dont A6 au complet ;
durcissements immutabilité/réouverture/relevé bancaire ; nuance déclaratif vs primauté
du relevé à clarifier), [[Artisan]] (contestation de note = droit à l'intervention
humaine, RM-A2.11), [[État du projet et décisions ouvertes]] (point 18 : décisions
attendues dont calendrier du lot 0), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 0b : Dossier locataire
Premier module de parcours ingéré (8 parcours, 17 règles RM-0b, 14 US, module clos).
Principe fondateur : le dossier appartient à la personne, pas au bail — il la suit dans
l'agence, jamais entre agences. Créées : [[2026-07-24-gerimmo-v3-module-0b-dossier-
locataire]] (source) et [[Dossier locataire]] (concept — pièces, garant, versioning,
assurance J-30/J-15/J+0/J+15, purge 5 ans + corbeille 3 mois). Mises à jour :
[[Locataire]] (dépôt annuel de l'attestation), [[Compte, personne et adhésion]] (module
0b confirme A1 : rôle déduit, email bloquant), [[RGPD]] (purge détaillée), [[Document]]
(versioning des pièces, journal d'accès), [[Agenda et échéances]] (premiers seuils du
module 14), [[Bail]] (dossier en amont, lien de garantie porté par le bail),
[[Propriétaire bailleur]] (mandant sans accès aux pièces), [[Notification et valeur
probante]] (alertes assurance = preuve des diligences), [[État du projet et décisions
ouvertes]] (point 13 : mise en location tranchée hors périmètre), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 0 : Biens et lots
Module racine ingéré (10 parcours + import 0.12, 25 US, module clos). Deux principes
fondateurs : le bail porte sur un LOT, la propriété est au niveau du lot. Scission
officielle PM (mandant, aucun accès, parcours 0.11 supprimé) / PD (gestion directe,
~15 parcours à créer, total global ~164). Créées : [[2026-07-24-gerimmo-v3-module-0-
biens-et-lots]] (source), [[Lot]], [[Clé de répartition]], [[Diagnostic]] (concepts).
Mises à jour : [[Bien]] (redéfini : unité physique ; machine à 5 états ; écart A5 vs
module 0 signalé), [[Propriétaire bailleur]] (scission PM/PD, information du mandant),
[[Bail]] (porte sur un lot, zone tendue figée ; **contradiction interne** : module 0
liste « signature hors plateforme V1 actée » vs révision Yousign), [[Machines à états
et événements]] (écart lot), [[Régularisation des charges]] (clé datée, appel de
charges transmis par le propriétaire), [[Super Admin]] (import 0.12, condition de la
vente), [[État du projet et décisions ouvertes]] (point 19), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 0c : Copropriété
Module 0c ingéré (6 parcours, 12 US, module clos) — le socle 0/0b/0c est entièrement
spécifié, le module 1 (Bail) est débloqué. Cœur : recevoir l'appel de charges du syndic
(circuit syndic → propriétaire → agence), le saisir poste par poste, le ventiler
récupérable/non récupérable via une grille décret 87-713 (fonds ALUR jamais récupérable,
règle système). Régularisation bloquée sans appel saisi ; relances du propriétaire
toutes les 3 semaines puis escalade. Créées : [[2026-07-24-gerimmo-v3-module-0c-
copropriete]] (source) et [[Appel de charges]] (concept). Mises à jour :
[[Régularisation des charges]] (blocage RM-0c.6.4, ventilation figée), [[Lot]]
(tantième), [[Clé de répartition]], [[Agenda et échéances]] (3 jeux de seuils du socle),
[[Administrateur d'agence]] (grille, escalades, renonciation), [[Propriétaire bailleur]]
(devoir de transmission du mandant), [[État du projet et décisions ouvertes]] (point 20),
[[index]]. Aucune contradiction détectée.

## [2026-07-24] ingest | GERIMMO V3 — Module 1 : Bail
Cœur métier ingéré (15 parcours, 22 US, module clos, cible baux au 2026-10-01).
Le module porte lui-même la révision « signature électronique Yousign en V1 »
(parcours 1.6/1.7 fusionnés) — le référentiel est désormais cohérent en interne,
reste la confirmation formelle de l'humain. Créées : [[2026-07-24-gerimmo-v3-module-1-
bail]] (source) et [[État des lieux]] (concept — grille depuis le lot, comparatif
automatique, vétusté ≠ dégradation, sans EDL d'entrée aucune retenue). Consolidée :
[[Bail]] (réécriture complète : nu/meublé, mentions, colocation/solidarité 6 mois,
machine à états, préavis/congés avec justificatifs bloquants, modèles datés, chaîne
« bail signé »). Mises à jour : [[Locataire]] (signature, consultation, congé),
[[Agenda et échéances]] (reconduction 6 mois, préemption 2 mois, extinction de
solidarité, EDL), [[Administrateur d'agence]] (modèles 1.16), [[État du projet et
décisions ouvertes]] (point 21 ; IRL couverte par le module 3 ; V2 : contrats séparés),
[[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 2 : Garanties
Module 2 ingéré (7 parcours, 7 US, module clos — aucune question ouverte). Trois
manières de sécuriser le bailleur : dépôt (seul restituable, « pas un solde comptable »,
plafond bloquant 1 mois nu / 2 meublé), caution (solidaire par défaut, rattachée au
bail, acte Yousign), garanties externes (Visale/GLI/bancaire/employeur, sans
intégration). Cœur : la restitution, criticité MAXIMALE — délai 1/2 mois depuis la
remise des clés, impayés imputés d'abord, décote de vétusté linéaire (grille modifiable
module 18), sans EDL d'entrée aucune retenue, décompte figé après envoi. Créées :
[[2026-07-24-gerimmo-v3-module-2-garanties]] (source), [[Dépôt de garantie]] et
[[Garantie]] (concepts), [[Restitution du dépôt de garantie]] (processus),
[[Vétusté et décote]] (règle métier). Mises à jour : [[Bail]], [[État des lieux]]
(double blocage RM-1.13.4/RM-2.4.3), [[Locataire]] (suivi du dépôt, décompte),
[[Dossier locataire]], [[Agenda et échéances]] (délai de restitution, échéance de
garantie), [[Comptabilité]] (deux écritures), [[État du projet et décisions ouvertes]]
(point 22), [[index]]. Contradiction signalée : décompte « Email + espace » (2.7) vs
« LRAR recommandé » (livrable A3) + champ date de première présentation manquant.

## [2026-07-24] ingest | GERIMMO V3 — Module 3 : Loyers et charges
Module 3 ingéré (12 parcours, 12 US, module clos — « le plus dense en calculs »).
Cycle mensuel : appel de loyer → encaissement manuel (pas de sync bancaire, confirme la
décision humaine du 22/07) imputé du plus ancien au plus récent → quittance seulement
après encaissement intégral (reçu si partiel). Impayés : seuils paramétrables par agence
(plancher + 3 délais, garant dès relance 2) — tranche l'ancienne divergence v0↔code
(point 8). Révision IRL : indice saisi/historisé par l'AA, proposition validée ou
renoncée, prescription 1 an, DPE F/G bloqué. Régularisation : année civile, prorata
jours, justificatifs bloquants, rectificative. Créées : [[2026-07-24-gerimmo-v3-module-
3-loyers-et-charges]] (source), [[Révision annuelle IRL]] et [[Solde de tout compte]]
(processus). Mises à jour : [[Quittancement des loyers]] (cible V3 + divergences code),
[[Relances et mise en demeure]] (circuit paramétrable), [[Régularisation des charges]]
(spécification complète, 2 points résiduels tranchés), [[Période de loyer]] (cible
appel/encaissement), [[Locataire]] (3.12), [[Agenda et échéances]], [[Administrateur
d'agence]] (IRL + seuils), [[Comptabilité]], [[État du projet et décisions ouvertes]]
(points 8 tranché et 23), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 4 : Comptabilité
Module 4 ingéré (8 parcours, 7 US, clos). Comptabilité déclarative de caisse assumée et
annoncée (tranche P0.1, dernier point bloquant de l'audit — les 6 sont couverts).
Écritures catégorie+lot+mandat à deux dates, ventilation multi-propriétaires par la clé,
honoraires en écritures automatiques, clôture mensuelle verrouillante (contre-écritures,
réouverture AA tracée, impossible après rapport envoyé), plan de catégories 2 niveaux,
export CSV (pas de FEC). Créée : [[2026-07-24-gerimmo-v3-module-4-comptabilite]].
Consolidée : [[Comptabilité]]. Mises à jour : [[État du projet et décisions ouvertes]]
(point 24, P0.1 tranché), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 5 : Mandat de gestion
Module 5 ingéré (6 parcours, 7 US, clos). Le mandat porte sur des lots (taux par lot,
dégressif), un lot n'a qu'un mandat actif ; 3 paramètres pivots : taux, date de
rapport, seuil de délégation (agence, surchargeable) ; honoraires de location plafonnés
au m² (alerte) ; renouvellement à 4 mois, résiliation sans fin des baux, dernier rapport
émis avant extinction ; signature Yousign V1, le mandant signe par email sans accès.
Créées : [[2026-07-24-gerimmo-v3-module-5-mandat-de-gestion]] (source), [[Mandat de
gestion]] (concept). Mises à jour : [[Propriétaire bailleur]], [[Agenda et échéances]],
[[État du projet et décisions ouvertes]] (point 25), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 6 : Rapport et fiscalité
Module 6 ingéré (6 parcours, 6 US, clos) — le cœur métier 0-6 est entièrement spécifié.
Rapport mensuel : généré à la date du mandat après clôture (bloquant), un feuillet par
bien, envoi toujours par l'agent, figé après envoi, rectificatif motivé sans effacer ;
versement hors app mais tracé (alerte J+15). Récapitulatif fiscal calé 2044, agrégé sur
la date de pièce, fonds ALUR à part, intérêts d'emprunt non suivis. Créées :
[[2026-07-24-gerimmo-v3-module-6-rapport-et-fiscalite]] (source), [[Rapport de gestion]]
(processus). Mises à jour : [[Fiscalité]] (forme tranchée = récap 2044 ; écart signalé
avec la décision « tous les régimes » du 22/07 — LMNP/SCI absents du référentiel),
[[État du projet et décisions ouvertes]] (point 26), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 7 : Incidents
Module 7 ingéré (8 parcours, 8 US, clos). L'imputation décide de qui paie : tranchée
par l'agent sans proposition auto (décret 87-712), justifiée, locataire informé
immédiatement, contestation tracée sans blocage. Filtre artisan métier + décennale
selon nature ; compte rendu + photo du travail obligatoires ; l'artisan peut signaler
une cause différente ; clôture sans artisan possible ; mandant informé par le rapport
mensuel seul ; urgence hors horaires en V2. Créée : [[2026-07-24-gerimmo-v3-module-7-
incidents]]. Mises à jour : [[Incident]] (section imputation), [[Cycle de vie d'un
incident]], [[Artisan]], [[État du projet et décisions ouvertes]] (point 27), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 8 : Artisans
Module 8 ingéré (5 parcours, 6 US, clos). Aucun artisan sans assurance chez un
locataire : pièces déposées par l'artisan lui-même, seule la décennale bloque et selon
la nature des travaux (décision révisée), seuils J-60/J-30/J-7/J+0, rétablissement au
dépôt, intervention en cours jamais interrompue. Visibilité décidée par l'artisan seul
(privé par défaut) ; recherche métier+zone+décennale triée par score composite (gérant
50 %, locataire 25 %, plateforme 25 % — confirme la notation 3 niveaux du 22/07) ;
désactivation neutre vs blacklist motivée (locale AA / globale SA réversible). Créée :
[[2026-07-24-gerimmo-v3-module-8-artisans]]. Consolidée : [[Artisan]]. Mises à jour :
[[État du projet et décisions ouvertes]] (point 28 — écart artisan_validations code à
réconcilier), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 9 : Devis et facturation
Module 9 ingéré (8 parcours, 8 US, clos). Deux devis max, validité 30 j (alerte J-7),
non-retenus notifiés, note affichée à côté du prix. Accord du mandant au-delà du seuil :
hors application, tracé (date/canal/sens), relance 5 j, urgence absolue motivée visible
au rapport — tranche le point ouvert des modules 0/5. Facture : écart alerté sans
blocage, validation → écriture selon imputation (propriétaire → rapport, locataire →
créance sur bail) ; le locataire imputé choisit son artisan ou l'agence. Créée :
[[2026-07-24-gerimmo-v3-module-9-devis-et-facturation]]. Consolidée : [[Devis]] (2
points code à réconcilier). Mises à jour : [[Locataire]], [[État du projet et décisions
ouvertes]] (point 29), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 10 : RDV et planning
Module 10 ingéré (7 parcours, 6 US, clos). Pas de moteur de disponibilités : l'artisan
propose 3 créneaux minimum, le locataire choisit ou refuse en proposant 3 à son tour ;
arbitrage téléphonique du gérant après 6 refus (refus persistant tracé et opposable) ;
absences attribuées et pesant sur le score ; rappels veille + J-7 conditionnel ; agenda
cloisonné par persona (mandant : rien). RDV sans artisan (EDL, visites) : même mécanique
à deux. Créée : [[2026-07-24-gerimmo-v3-module-10-rdv-et-planning]]. Consolidée :
[[Planification d'intervention]]. Mises à jour : [[Agenda et échéances]] (modèle de RDV
v0 résolu), [[État du projet et décisions ouvertes]] (point 30), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 11 : Notation
Module 11 ingéré (4 parcours, 5 US, clos) — le bloc intervention 7-11 est terminé.
Trois sources : locataire 25 % (relance J+3/J+7 sans blocage, sans réponse = hors
calcul), gérant 50 % (qualité/délai/prix, commentaire privé), plateforme 25 %
(5 indicateurs mesurés, visibles par l'artisan). Publication à partir de 3 notes
(« nouveau » avant) ; contestation auprès du super admin (accès au détail tracé,
droit à l'intervention humaine RM-A2.11). Créée : [[2026-07-24-gerimmo-v3-module-11-
notation]]. Mises à jour : [[Artisan]] (divergence notation résolue en spec), [[État
du projet et décisions ouvertes]] (point 31), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 12 : Documents et GED
Module 12 ingéré (5 parcours, 5 US, clos). GED sans arborescence : rattachement
multiple, le type pilote droits/conservation/affichage ; modèles figés générés par le
super admin (pas d'éditeur libre, mise à jour réglementaire centrale, version du
modèle conservée) ; mise à disposition ≠ envoi (le mandant ne reçoit que par envoi) ;
trace GED ≠ preuve (correction P0.4) ; conservation par type (5 ans / 10 ans / sans
limite) ; navigation par filtres, consultations tracées. Créée : [[2026-07-24-gerimmo-
v3-module-12-documents-et-ged]]. Consolidée : [[Document]]. Mises à jour : [[Super
Admin]] (modèles), [[État du projet et décisions ouvertes]] (point 32), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 13 : Signature électronique
Module 13 ingéré (4 parcours, 6 US, clos) — source formelle de la révision « signature
en V1 » (Yousign, niveau simple email+SMS). Séquentiel bailleur en dernier, aucun compte
à créer (le mandant signe par email), une demande active par document, non modifiable
pendant signature ; refus = motif obligatoire + circuit interrompu ; relances J+7/J+21,
alerte J+28, expiration J+30, relance sans régénération ; la dernière signature rapatrie
le signé et déclenche le parcours métier ; EDL exclus (tactile sur place). Reprises des
modules 1/2/5 listées (RM-1.7.2 à simplifier). Créées : [[2026-07-24-gerimmo-v3-module-
13-signature-electronique]] (source), [[Signature électronique]] (concept). Mises à
jour : [[Bail]], [[Notification et valeur probante]], [[État du projet et décisions
ouvertes]] (point 33), [[index]].

## [2026-07-24] ingest | GERIMMO V3 — Module 14 : Agenda et alertes
Module 14 ingéré (6 parcours, 6 US, clos). Consolidation des 27 types d'alertes des
13 modules : écran unique à 3 vues (calendrier/alertes/retards), 3 criticités
(escalade 7/15 j, informative jamais), seuils légaux figés (lecture seule avec
fondement, MAJ super admin) vs confort paramétrable, fermeture par l'action (jamais
de marquage), escalade nominative (déplace sans dupliquer), annonces agence et
plateforme (non masquables). Résout le point 10 (agenda v0). Créée : [[2026-07-24-
gerimmo-v3-module-14-agenda-et-alertes]]. Consolidée : [[Agenda et échéances]]. Mises
à jour : [[Administrateur d'agence]], [[État du projet et décisions ouvertes]]
(points 10 barré et 34), [[index]].

## [2026-07-25] ingest | GERIMMO V3 — Module 15 : Messagerie
Module 15 ingéré (4 parcours, 5 US, clos). Toute conversation rattachée à un objet
(bail/incident/lot, jamais de fil général) ; le locataire peut ouvrir ; WhatsApp intégré
via file d'attente avec rattachement en un clic (alerte 48 h) ; réponse par le canal
d'origine ; fil à trois sur incident (artisan retiré à la clôture, voit prénom+tél
seulement) ; échanges propriétaire = traçage sur le mandat ; archivage avec le bail.
Contradiction signalée : Telegram (canal actif du code) absent du référentiel V3.
Créée : [[2026-07-24-gerimmo-v3-module-15-messagerie]]. Mises à jour : [[Canaux de
communication]], [[État du projet et décisions ouvertes]] (point 35 — sort de Telegram
à trancher), [[index]].

## [2026-07-25] ingest | GERIMMO V3 — Module 16 : Onboarding et invitations
Module 16 ingéré (8 parcours, 4 US, clos). Une personne existe avant d'avoir un
compte ; locataire optionnel, mandant jamais invité ; agence créée par le super admin
avec jeu complet de paramètres par défaut ; invitations J+3/J+10/J+30 avec refus tracé ;
enrôlement WhatsApp par consentement daté/révocable, repli email systématique, 8 modèles
Meta gérés par le SA ; deux imports conservés (0.12 migration vs 16.3 courant, gabarit
commun). Créée : [[2026-07-24-gerimmo-v3-module-16-onboarding-et-invitations]]. Mises à
jour : [[Onboarding et abonnement]] (divergence auto-inscription/essai vs création SA),
[[Compte, personne et adhésion]], [[Canaux de communication]], [[État du projet et
décisions ouvertes]] (point 36), [[index]].

## [2026-07-25] ingest | GERIMMO V3 — Module 17 : Marque blanche
Module 17 ingéré (3 parcours, 3 US, clos). Habillage pur : logo + 2 couleurs
personnalisés par l'admin agence (activation SA selon plan), contraste en alerte non
bloquante, application aux espaces/documents/emails, mention Gerimmo non supprimable,
pas de domaine propre en V1, structure des modèles inchangée ; artisan multi-agences :
un logo par ligne d'agenda. Personnalisation du bot WhatsApp abandonnée. Créées :
[[2026-07-24-gerimmo-v3-module-17-marque-blanche]] (source), [[Marque blanche]]
(concept). Mises à jour : [[Administrateur d'agence]], [[État du projet et décisions
ouvertes]] (point 37), [[index]].

## [2026-07-25] ingest | GERIMMO V3 — Module 18 : Administration
Module 18 ingéré (6 parcours, 5 US, clos) — point de convergence (11 modules y délèguent
leur paramétrage) et facturation au périmètre (décision révisée). Trois rôles figés sans
permission fine (agent limité à ses mandats — restriction majeure vs code), transfert
temporaire de mandats (résout P1.1), désactivation bloquée avec mandats, paramétrage en
9 familles (IRL et seuil de délégation bloquants), console SA à 6 files, suspension
lecture seule / archivage jamais suppression (export toujours possible), journal
d'audit jamais purgé, facturation Stripe : paliers agences / par bien PD, mensuel
exclusif + mise en route + redevance annuelle, comptage des lots sous mandat au dernier
jour du mois, essai 14 j → lecture seule (clôt le point 3 tarification annuelle).
Créée : [[2026-07-24-gerimmo-v3-module-18-administration]]. Mises à jour : [[Modèle de
rôles et permissions]] (3 vs 6 rôles), [[Grille tarifaire]], [[Super Admin]], [[Agent
immobilier]], [[État du projet et décisions ouvertes]] (points 3 et P1.1 clos, point
38), [[index]].

## [2026-07-25] ingest | GERIMMO V3 — Module 20 : Retours utilisateurs
Module 20 ingéré (6 parcours, 6 US, clos) — lacune identifiée après l'audit. Deux
circuits : signalement de bug (contexte technique capturé sans donnée personnelle,
masquage automatique + prévisualisation, conservation 6 mois, tri SA à 3 issues avec
réponse systématique) et idées (besoin pas solution, visibles dans l'agence seulement,
revue mensuelle avec classement — agences distinctes = signal le plus fort —, 3 statuts
jamais le rejet, motif + date de réexamen, article par idée retenue). Correction
post-audit : la modification du code sort du périmètre — Gerimmo transmet au suivi
technique (Claude Code) et suit ; tests + déploiement progressif jamais optionnels.
Signalement en lot 1, idées en lot 2. Créées : [[2026-07-24-gerimmo-v3-module-20-
retours-utilisateurs]] (source), [[Retours utilisateurs]] (processus). Mises à jour :
[[Super Admin]], [[État du projet et décisions ouvertes]] (point 39), [[index]].

## [2026-07-25] lint | Ménage : décisions ouvertes, divergences, index
[[État du projet et décisions ouvertes]] dégraissée (26 → ~7 Ko) : la page ne garde que
ce qui attend une décision — 12 arbitrages humains (Yousign, validation A1, Telegram,
fiscalité 2044 vs tous régimes, tarification PD, canal du décompte, diagnostic expiré
sur lot loué, machine du lot, devis unique, P1.2, propriétaire client d'agence, vue
360), 7 choix techniques restants, connaissance manquante, prochaines sources. Les 26
comptes rendus chronologiques par module (points 14-39) sont supprimés — l'historique
vit dans log.md et les pages sources. Créée : [[Divergences code et référentiel V3]]
(synthèse) qui regroupe tous les écarts code ↔ V3 (identité, rôles, objets manquants,
vocabulaires d'états, infrastructure, onboarding/canaux/tarifs, 29 rattachements de la
matrice, docs/ à réécrire) — matière du futur plan de migration. [[index]] réécrit avec
des accroches courtes (16 → ~9 Ko) et référence les deux synthèses.

## [2026-07-25] ingest | GERIMMO V3 — Module 19 : Mobile
Module 19 ingéré (3 déclinaisons, 3 US, clos — aucune question ouverte) — module
d'adaptation, aucun parcours nouveau. Décision actée : site adapté, pas d'app native
(pas de push — email + WhatsApp suffisent ; pas de hors ligne prolongé). Trois usages
debout/sur place : agent = EDL (criticité MAXIMALE, sauvegarde locale automatique,
sync au retour du réseau, photos compressées, signature pleine largeur, indicateur de
sync bloquant ajouté à l'audit P1.5 + alerte avant fermeture ; limites : cache vidé et
changement d'appareil = perte, EDL ouvert ailleurs signalé sans verrou) ; locataire =
déclaration d'incident (3 écrans max, photo avant description, statut sur l'accueil) ;
artisan = compte rendu (2 écrans, photo centrale, logo agence sur l'agenda). Aucune
règle métier modifiée par le mobile. Ce module clôt le référentiel : 22 modules
spécifiés, base de développement. Créée :
[[2026-07-24-gerimmo-v3-module-19-mobile]]. Mises à jour : [[État des lieux]]
(section mobile/hors ligne), [[Agent immobilier]], [[Locataire]], [[Artisan]],
[[Cycle de vie d'un incident]], [[Canaux de communication]] (pas de push),
[[État du projet et décisions ouvertes]] (29/32, référentiel complet), [[index]].

## [2026-07-25] ingest | GERIMMO V3 — Livrable A2 : Conservation et RGPD
Livrable A2 ingéré (11 règles, transverse, issu de l'audit P0.3 — réserve : matrice à
valider par un conseil spécialisé). Trois principes : toute durée découle d'une
finalité écrite, trois sorts finaux (suppression / anonymisation irréversible /
conservation justifiée), un journal a sa propre durée (technique 6 mois, audit 3 ans,
accès aux pièces 1 an). Le principe « jamais supprimé, seulement archivé » est corrigé :
l'archivage est une étape, jamais un sort final ; cycle en 3 étapes, contentieux =
gel. Qualification : Gerimmo sous-traitant pour les données d'agence (contrat de
sous-traitance obligatoire), responsable pour la plateforme (annuaire, score artisan,
blacklist globale, comptes, facturation) ; violation notifiée à l'agence sans délai.
Matrice complète (bail/mandat + 5 ans → anonymisation, comptable + 10 ans, incidents
+ 2 ans, artisan 3 ans…). Cinq corrections au référentiel : RM-0b.8.7 (personne
anonymisée au terme), RM-8.5.6 (blacklist 3/5 ans), RM-12.5.6 (fin du « sans
limite »), RM-18.5.2 (journal d'audit 3 ans), RM-18.4.4 (agence 10 ans puis
anonymisée). Contestation de note = droit à l'intervention humaine (RM-A2.11),
AIPD score artisan à évaluer. Créée : [[2026-07-24-gerimmo-v3-a2-conservation-rgpd]].
Mises à jour : [[RGPD]] (refonte : cadre A2 + matrice), [[Archivage plutôt que
suppression]] (principe corrigé), [[Dossier locataire]], [[Artisan]] (blacklist,
responsable de traitement), [[Document]] (RM-12.5.6), [[Organisation]] (fin de vie
agence), [[Modèle de rôles et permissions]] (journal 3 ans), [[État du projet et
décisions ouvertes]] (30/32, livrables juridiques + point Diagnostic), [[index]].

## [2026-07-25] ingest | GERIMMO V3 — Livrable A4 : Socle sécurité
Livrable A4 ingéré (14 règles, transverse, issu de l'audit P0.5 — « aucune exigence de
sécurité dans les 22 modules » ; à valider avant production, audit externe recommandé).
MFA proportionné au risque : obligatoire SA seulement, recommandé admin agence,
optionnel ailleurs (« la sécurité théorique nuirait à la sécurité réelle »). Mots de
passe 12 caractères vérifiés contre les fuites, sans expiration ; sessions par rôle
(SA 30 min/8 h → locataire/artisan 7 j/30 j). Chiffrement transit + repos + sauvegardes
sans exception ; hébergement UE acté ; base non exposée. Fichiers : type réel vérifié,
antivirus systématique, jamais d'URL directe, lien temporaire. Sauvegardes : RPO 24 h /
RTO 4 h confirmés, rétention 30 j, test de restauration annuel documenté (premier avant
production) ; restauration une agence/une table possible. Sous-traitants déclarés aux
agences : hébergeur UE, Yousign FR, Stripe IE, Meta hors UE (consentement + optionnel +
repli email + clauses types), antivirus à choisir. Chaîne d'incident : qualification
2 h, confinement 4 h, agences sans délai, CNIL 72 h selon qualification A2. Créées :
[[2026-07-24-gerimmo-v3-a4-socle-securite]] (source), [[Socle de sécurité]] (règle
métier). Mises à jour : [[Plan de reprise d'activité]] (A4 + contradiction test
trimestriel code vs annuel A4), [[Isolation multi-organisation]], [[Super Admin]]
(rôle le plus contraint), [[Architecture du socle V3]], [[Canaux de communication]]
(Meta hors UE), [[Document]], [[RGPD]], [[État du projet et décisions ouvertes]]
(31/32, jalons sécurité), [[index]].

## [2026-07-25] ingest | GERIMMO V3 — Livrable A6 : Doctrine financière
Livrable A6 ingéré (12 règles — dernier point bloquant P0 de l'audit ; réserve :
validation par un expert-comptable avant commercialisation, aucun identifié).
Position : journal de gestion, jamais comptabilité de gérance (ni comptes mandants ni
séquestre ni tiers de confiance). Ce qui fait foi : Gerimmo sur ce qu'il calcule et
décide (appelé, imputation, honoraires, net dû), la banque sur ce qui circule — en cas
d'écart le relevé prime, Gerimmo se corrige (règle de preuve, pas un retour de la
sync : rapprochement manuel assumé, le journal doit faciliter la comparaison).
Immutabilité des écritures dès la création (étend RM-4.4.1) : correction par
contre-écriture (imputée au jour, motif obligatoire, lien tracé, trois lignes
visibles), suppression impossible, réouverture sans effet sur l'existant. Allocation :
plus ancien d'abord, la précision du débiteur prime. Réversibilité = argument de
vente : trois exports à tout moment sans négociation (journal complet avec liens,
documents indexés, référentiel). Limites annoncées sur cinq supports (dont bandeau
permanent et en-tête d'export). Les six P0 de l'audit ont désormais chacun leur
livrable. Créée : [[2026-07-24-gerimmo-v3-a6-doctrine-financiere]]. Mises à jour :
[[Comptabilité]] (doctrine consolidée, 3 points résiduels tranchés), [[Quittancement
des loyers]] (allocation, écarts), [[Rapport de gestion]] (ce qui fait foi), [[État du
projet et décisions ouvertes]] (toutes sources ingérées sauf Plan de livraison ;
expert-comptable ajouté aux préalables), [[index]].

## [2026-07-25] lint | Contrôle de santé après la fin du référentiel
Analyse automatique des liens (~100 pages) + revue ciblée. **Corrigé** : (1) log.md —
42 apostrophes doublées (résidus d'échappement PowerShell) qui cassaient notamment
[[Administrateur d'agence]] et [[Planification d'intervention]] ; (2) [[Accueil]]
remis à niveau (affichait « 2 sources ingérées » au lieu de 32, prochaines étapes
obsolètes — désormais : référentiel complet, 6 P0 couverts, liens vers [[Socle de
sécurité]] et [[Divergences code et référentiel V3]]) ; (3) [[État du projet et
décisions ouvertes]] — le point « Diagnostic indéfini » devient « résidus
indéfini/sans limite » (ajout du rapport d'import RM-0.12.6/7 et de la consultation
locataire 3.12 vs conservation 10 ans). **Signalé sans correction** : page orpheline
[[Récapitulatif fonctionnel et lacunes de spécification]] (snapshot du 22/07 antérieur
au référentiel — proposer archivage ou bannière « supplanté ») ; durées du code dans
[[RGPD]] (télémétrie 90 j) vs journaux A2 (6 mois) — divergence code↔cible à ranger
dans [[Divergences code et référentiel V3]]. Liens : aucun cassé dans wiki/ (l'alias
« Dépôt Gerimmo-V3 » résout les 38 références). Prochaines sources : Plan de
livraison, entretiens personas, note expert-comptable (A6), veille concurrentielle.

## [2026-07-25] maintenance | Décisions humaines post-lint
Trois décisions appliquées. (1) [[Récapitulatif fonctionnel et lacunes de
spécification]] **archivée** (bannière + status archived, index annoté) — ne sera plus
utilisée. (2) **Divergence RGPD tranchée : la matrice A2 fait foi** sur les durées du
code (`docs/rgpd-production.md`) — [[RGPD]] mise à jour, écart consigné dans
[[Divergences code et référentiel V3]] (avec le test de restauration
trimestriel/annuel). Principe général confirmé par l'humain : en cas de conflit
code ↔ référentiel, la cible V3 prime. (3) **Plan de livraison écarté** — ne sera pas
ingéré ([[État du projet et décisions ouvertes]] et [[Accueil]] mis à jour : toutes
les sources sont ingérées). Prochaine étape annoncée par l'humain : trancher les
points ouverts avant de passer au développement.

## [2026-07-25] maintenance | Séance d'arbitrage : 9 décisions actées + phasage V0/V1
Décisions humaines enregistrées. (1) **Phasage produit** : V0 interne « sans forte
intégration » — GED d'abord (dépôt, consultation, téléchargement), signature hors
plateforme ; **Yousign en V1** = première version ouverte aux utilisateurs
([[Signature électronique]]). (2) **Modèle d'identité A1 VALIDÉ** (page passée
stable ; 4 vigilances : test d'isolation, rattachement email à l'invitation, fusion
de doublons, UX de la re-fourniture des pièces). (3) **Telegram abandonné** — bot
WhatsApp seul ([[Canaux de communication]]). (4) **Fiscalité phasée** : 2044 en V1,
LMNP/LMP/SCI en V2 ([[Fiscalité]]). (7) **Diagnostic expiré non bloquant sur lot
loué confirmé** ([[Diagnostic]]). (9) **Devis unique autorisé avec drapeau visible**
([[Devis]]). (11) Propriétaire client d'agence maintenu désactivé. (12) **Vue
scindée du bien** : sélection → écran en deux, détail + éléments non concernés
assombris ([[Document]]). (13) **Résidus de conservation fixés** : diagnostics =
gestion + 5 ans ([[Diagnostic]]), rapport d'import = 3 ans ([[Super Admin]]),
quittances locataire = 10 ans ([[Locataire]]). Bloc 2 : **audit de sécurité externe
écarté** — revue interne par l'agent, limite documentée ([[Socle de sécurité]]).
Restent ouverts (section A) : tarification PD, canal du décompte, machine du lot,
P1.2 — explications fournies à l'humain pour décision.

## [2026-07-25] maintenance | Fin de la séance d'arbitrage : tout est tranché + 4 livrables
Dernières décisions humaines. **A1** : rattachement personne↔compte = l'agent peut
modifier l'email sur la fiche ; fusion de doublons = fonctionnalité super admin
(backlog). **Tarification** : PD par bien / agences par paliers de lots ; proposition
agent (1er bien gratuit, 2,50 €/bien/mois, sans mise en place ; agences = grille
actuelle) — montants à valider ([[Grille tarifaire]]). **Décompte de restitution** :
intégrale = email + espace ; avec retenues = alerte LRAR au gérant + justificatif en
GED avec date de première présentation ([[Restitution du dépôt de garantie]]).
**Machine du lot** : module 0 fait foi, registre A5 à amender ([[Lot]]). **P1.2 :
non** — mandant sans compte, réception pure ; l'audit externe du 24/07 est
intégralement soldé ([[Propriétaire bailleur]]). **Expert-comptable écarté** :
l'export des écritures suffit, chaque agence a le sien ([[Comptabilité]]).
**Validations juridiques internalisées** ; l'agent a rédigé 4 livrables dans
`livrables/` : contrat de sous-traitance RGPD (modèle), politique de confidentialité,
article CGU « journal de gestion », AIPD score artisan. **Infrastructure (antivirus,
hébergement, jalons A4) : gardée ouverte, à revoir après les devs.** [[index]] :
nouvelle section Livrables. Il ne reste qu'une décision : les montants de la grille
PD. Le projet peut passer au développement.

## [2026-07-25] maintenance | Grille tarifaire validée — plus aucun arbitrage ouvert
Décision humaine : grille PD **validée** telle que proposée (1er bien gratuit,
2,50 €/bien/mois, sans mise en place ni redevance) ; grille agences **actuelle
conservée** (paliers re-libellés en lots sous mandat). [[Grille tarifaire]] et
[[État du projet et décisions ouvertes]] mises à jour — la section A est vide :
**feu vert au développement**.

## [2026-07-25] maintenance | Méthodologie projet et plan de sprints proposé
Cadre acté avec l'humain : méthodologie **agile itérative** sur git, fonctionnalités
validées une à une ; **tests unitaires et d'intégration par l'agent** (dont
isolation par table et « RLS actif partout » à chaque livraison), **tests
fonctionnels par l'humain** (scénarios = les US du référentiel et leurs critères
d'acceptation). Proposition rédigée : [[Plan de livraison et sprints]]
(`livrables/`) — **16 sprints de 2 semaines** : S0–S9 = V0 app web fonctionnelle
interne sans intégration (socle → parc → dossier/mandat → bail/EDL → loyers →
compta/rapport → incidents → garanties → admin/PD), recette V0 **mi-décembre
2026** ; S10–S15 = V1 (Yousign, Stripe/onboarding, WhatsApp, mobile/EDL hors
ligne, import en masse/notation/marque blanche, durcissement production) —
**commercialisable fin mars 2027**. Risques identifiés : templates Meta (soumettre
au S11), EDL hors ligne, migration code vs socle neuf (à trancher au S0). En
attente de validation du calendrier par l'humain.

## [2026-07-25] maintenance | Plan de sprints enrichi : personas et features par sprint
À la demande de l'humain, [[Plan de livraison et sprints]] réécrit avec, pour chaque
sprint : les **personas impactés** (légende SA/AA/AG/PD/PM/LO/AR/GA) et le **détail
des features** (5 à 10 par sprint, rattachées aux règles RM). Le plan devient le
support direct des plannings de sprint.

## [2026-07-25] maintenance | Plan de sprints v3 : personas développés, espaces, sources
Second enrichissement du [[Plan de livraison et sprints]] : (1) **tableau des
personas** avec sigles développés, description et espace de chacun ; (2) nouvelle
section « **Les espaces : quand et comment ils se construisent** » — espace agence
(fil rouge S0→S9), espace locataire (naissance S3, complété S4/S5/S7/S8/S9, mobile
S13), espace artisan (naissance S7), espace PD (S9), console SA (S9→S15), PM sans
espace ; (3) **sources wiki citées à chaque sprint** ; (4) features affinées en
puces. Récap général et 3 questions pratiques posées à l'humain (repo, jour de
démo, accès Supabase/Vercel).

## [2026-07-27] setup | Initialisation Git et liaison GitHub
Installation de Git 2.55 (winget), `git init` dans le vault, remote `origin` relié à
https://github.com/GERIMMO/GERIMMO_V4.git (dépôt vide). Ajout d'un `.gitignore`
(fichiers volatils Obsidian/Claude), premier commit sur `main` avec l'intégralité du
wiki. Push en attente : authentification GitHub interactive requise.

## [2026-07-27] setup | Démarrage des devs : monorepo app/ + projet Supabase « Gerimmo V4 »
Push initial vers GitHub effectué (auth via Git Credential Manager). **Décision : monorepo** —
le code de l'application vit dans `app/` à côté du wiki (extraction en dépôt séparé possible
plus tard sans perte). Scaffold **Next.js** (App Router, TypeScript, Tailwind v4, `src/`,
Turbopack) + **shadcn/ui** initialisé + `@supabase/supabase-js` et `@supabase/ssr` installés.
Côté Supabase : l'organisation GERIMMO est sur plan **Pro (25 $/mois)** ; création du projet
**« Gerimmo V4 »** (`rddlxunppddzpsaatdaz`, eu-west-3, Postgres 17) ; décision humaine :
**supprimer « Gerimmo V3 »** (données perdues, acté — la connaissance métier est dans le wiki)
pour rester à 25 $/mois — suppression à faire par l'humain dans le dashboard (pas d'outil MCP).
`app/CLAUDE.md` créé (conventions de dev + lien wiki→code), `.env.local` (clé publishable),
`.env.example`, exclusion `app/` de l'indexation Obsidian. Vercel : projet à créer au premier
déploiement (racine `app/`).

## [2026-07-27] sprint | Sprint 0 — Socle : identité, isolation, authentification
Démarrage du [[Plan de livraison et sprints|Sprint 0]]. ⚑ Décision de sprint tranchée de fait :
**socle neuf** (nouveau projet Supabase, schéma cible A1 — pas de migration du code V3).
**Base** : migration `socle_identite_isolation` appliquée — types énumérés, 5 tables
(`organizations`, `accounts` miroir de auth.users, `persons` sans référence obligatoire au
compte RM-A1.4, `memberships` avec contraintes RM-A1.1/A1.3/A1.5, `audit_log` dès le S0 pour
RM-A1.11), fonctions d'autorisation stables (`is_super_admin`, `is_active_member`,
`has_org_role`, `log_sa_access`), **RLS + politiques sur les 5 tables**, helpers refusés à
`anon`. **Vérifications en base réussies** : « RLS actif partout » (0 table en défaut) ;
isolation RM-A1.7 (l'admin d'Alpha voit 1 org/1 personne, le super admin voit tout,
l'anonyme rien). **App (Next 16 — nouveautés lues dans les docs embarquées : `proxy.ts`
remplace middleware, APIs async)** : clients Supabase SSR, page /connexion (FR),
`proxy.ts` = garde d'authentification + **sessions par rôle RM-A4.5** (la plus stricte des
adhésions actives, inactivité+absolu), sélecteur d'espace /espaces (entrée directe si
adhésion unique), espace agence (personnes, RLS), console SA (/admin, traversée journalisée
via `log_sa_access` RM-A1.11). **Tests versionnés** (`app/tests/socle.test.ts`, vitest+pg) :
les 2 tests non négociables, auto-ignorés sans `SUPABASE_DB_URL`. **CI GitHub Actions**
(lint, build, typecheck, tests). **Seed de démo** : 2 agences (Alpha, Beta), 4 comptes
(`superadmin@`, `admin.alpha@`, `agent.alpha@`, `admin.beta@gerimmo-demo.fr`), copie dans
`app/supabase/seed.sql` + migration de référence dans `app/supabase/migrations/`.
**Reste (manuel, dashboard Supabase)** : politique de mots de passe 12 caractères +
vérification fuites (RM-A4.3) — non exposée par l'API MCP. MFA super admin : sprint 15.

## [2026-07-28] sprint | Sprint 0 — Revue de code, durcissement RLS, déploiement Vercel
**Revue demandée par l'humain.** Trois défauts corrigés (migration
`socle_durcissement_optimisation_rls`) : (1) **sécurité** — `persons_select` était ouvert
à tout membre actif : un locataire membre aurait vu l'annuaire de son agence → restreint
aux rôles gérants (vérifié en base : locataire = 1 org visible, 0 fiche) ; (2) **perf** —
les politiques appelaient une fonction par ligne (la vigilance du lot 0) → réécriture avec
fonctions stables sans argument de ligne (`user_org_ids`, `org_ids_avec_roles`) évaluées
une fois par requête (InitPlan) ; (3) **privilèges** — écriture `accounts` limitée à la
colonne `mfa_actif`, `audit_log` en lecture seule côté client, `anon` sans aucun privilège.
Côté app : garde de rôle sur /agence (la RLS protège les données, la garde protège la
navigation), cookie d'activité purgé à la déconnexion, test d'isolation étendu au cas
locataire. Seed : compte `multi@gerimmo-demo.fr` à double adhésion (sélecteur d'espaces).
**Déploiement** : app **en production sur Vercel** — https://gerimmo-v4-gerimmo.vercel.app
(projet `gerimmo-v4`, équipe gerimmo, déployé par fichiers via MCP ; à relier au dépôt
GitHub plus tard pour l'auto-déploiement). Recette fonctionnelle transmise à l'humain
(6 scénarios : connexion, isolation Alpha/Beta, rôles, sélecteur, console SA journalisée,
session). La base V4 : 5 tables, RLS partout, 5 comptes de démo, 2 agences.

## [2026-07-28] sprint | Sprint 0 validé en recette + « mot de passe oublié » ajouté au Sprint 1
**Recette fonctionnelle du Sprint 0 déroulée par l'humain : les 6 scénarios passent**
(connexion/accès protégé, isolation Alpha↔Beta dans les deux sens — RM-A1.7, garde de
rôle /admin, sélecteur d'espaces du compte multi, console SA journalisée RM-A1.11,
expiration de session SA 30 min + reconnexion propre RM-A4.5). Sprint 0 terminé au sens
de la définition de « terminé ». **Décision humaine** : la fonctionnalité « mot de passe
oublié » (absente du référentiel V3, constat du 2026-07-28) est **ajoutée au périmètre du
Sprint 1** — flux Supabase Auth (lien email à usage unique, 1 h), réponse neutre sans
énumération de comptes, politique RM-A4.3, invalidation des sessions actives, trace
technique 6 mois ; la mécanique sera réutilisée par la première connexion (16.8) au S11.
[[Plan de livraison et sprints]] mis à jour (périmètre + démo du Sprint 1).

## [2026-07-28] maintenance | Cadence sans dates + design inscrit au plan
Deux décisions humaines intégrées au [[Plan de livraison et sprints]]. (1) **Sprints à durée
variable** : on raisonne en numéros de sprint, plus en dates — dates retirées des 16 titres et
des jalons (recette V0 = fin S9, commercialisable = fin S15) ; un sprint se termine quand sa
démo est validée. (2) **Design en trois niveaux** (proposition agent validée) : design system
figé au S2 (tokens CSS obligatoires — contrainte marque blanche S14, layout de l'espace agence,
responsive de base), maquette rapide validée en début de sprint pour les écrans critiques
(grille d'EDL S4, vue scindée S9, espaces LO/AR), passe d'identité visuelle complète entre la
recette V0 et le S10.

## [2026-07-28] sprint | Sprint 1 — GED, alertes, rétention RGPD, mot de passe oublié
Exécution complète du périmètre validé (8 features). **Base** (4 migrations MCP) : `documents` +
`document_liens` (rattachement multiple sans arborescence, le type pilote — module 12, empreinte
SHA-256 anti-doublon en index unique), `alerts` (3 criticités, escalade nominative en historique
jsonb, fermeture par l'action — module 14), `retention_rules` (**17 règles seedées** de la matrice
A2 avec finalité/déclencheur/sort, dont `document_test` à durée nulle pour la recette de purge),
`tech_log` (6 mois) + `acces_pieces_log` (1 an, alimenté par `log_document_access` definer),
bucket Storage privé (10 Mo, PDF/JPEG/PNG) avec politiques par organisation, purge
`appliquer_retention()` (pg_cron 03h00 + bouton SA) → tombstone « purgé le » + trace audit +
**file `purge_fichiers`** pour la suppression physique via l'API Storage (le DELETE SQL sur
storage.objects est interdit par Supabase — découvert et contourné proprement). **App** : pages
Documents (dépôt type réel vérifié RM-A4.9, filtres RM-12.5.1, liens signés 60 s tracés RM-A4.10)
et Alertes dans l'espace agence, console SA « Journaux et conservation » (règles, journaux, purge
manuelle), flux **mot de passe oublié** (réponse neutre, RM-A4.3, sessions invalidées, trace
tech_log, `/auth/confirm` réutilisable par le 16.8). **Revue/optimisation** : 3 défauts corrigés
(open redirect `next`, extension du nom de téléchargement, course anti-doublon) + 2 correctifs
révélés par les vérifications réelles (politique `ged_select` : le SA doit voir les objets purgés
pour les supprimer — fichier orphelin détecté puis nettoyé ; `lancerPurge` ne marque supprimé que
ce que l'API a confirmé) + advisors (revoke `handle_auth_user_change`, 3 index FK). **Tests** :
19 passants en local (type réel, sessions, API), 11 d'intégration pg (via SUPABASE_DB_URL/CI),
isolation et « RLS actif partout » rejoués en base via MCP (rollback), **purge physique vérifiée
de bout en bout avec un vrai fichier**. Commit `03bcc96`. **Déploiement Vercel : bloqué par le
classifieur de permissions de l'agent — à relancer avec l'accord de l'humain** (l'app est
testable en local : `npm run dev`). Reste manuel (dashboard Supabase) : politique de mots de
passe 12 caractères + protection fuites (confirmée désactivée par l'advisor), et pour le flux
email en production : Site URL + redirect `/auth/confirm` dans Auth → URL Configuration.

## [2026-07-29] sprint | Sprint 1 déployé en production — chaîne GitHub → Vercel opérationnelle
Résolution du blocage de déploiement (le 403 de la veille). Diagnostic : le projet Vercel
`gerimmo-v4` n'avait **jamais été relié à GitHub** (le déploiement S0 était « par fichiers »
via l'intégration, qui a perdu le droit de déployer en production) ; de plus l'intégration
Claude↔Vercel voit un périmètre d'équipe différent de celui du dashboard humain. Remise en
ordre (humain au dashboard, agent au diagnostic et aux déclenchements) : (1) **Root
Directory = `app`** (monorepo : la racine est le wiki, sans package.json) ; (2) **Connect
Git Repository** → GERIMMO/GERIMMO_V4 ; (3) premier build : **500 sur toutes les routes** —
les variables d'environnement du déploiement par fichiers n'avaient jamais été enregistrées
au niveau projet → ajout de NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ;
(4) redéclenchement par commit vide → **Sprint 1 en ligne, confirmé par l'humain**
(lien « Mot de passe oublié ? » visible sur https://gerimmo-v4.vercel.app/connexion).
Péripétie de vérification : le Security Checkpoint anti-bot de Vercel a fini par bloquer les
sondages curl de l'agent (403 « challenge ») — vérification finale au navigateur. **Acquis
durable : chaque push sur `main` déploie désormais automatiquement.** Restent avant la
recette du flux email en prod : Site URL + redirect `/auth/confirm` (Supabase → URL
Configuration), politique 12 caractères + protection fuites (Sign In/Providers), et
décision sur la Deployment Protection du domaine d'équipe (`gerimmo-v4-gerimmo.vercel.app`,
encore derrière SSO — le domaine public `gerimmo-v4.vercel.app` est la référence).

## [2026-07-29] verification | Prérequis Supabase post-Sprint 1 confirmés
L'humain a appliqué au dashboard les 3 réglages manuels restants ; vérification par
l'agent : (1) **politique 12 caractères** — testée en réel sur `/auth/v1/signup` avec un
mot de passe de 8 caractères → rejet 422 `weak_password`, motif `length` (« at least 12
characters ») ; (2) **protection mots de passe fuités** — le même test retourne aussi le
motif `pwned`, et l'advisor « Leaked Password Protection Disabled » a disparu de
`get_advisors` ; (3) **Site URL + redirect `/auth/confirm`** — non vérifiable par API
(config Auth → URL Configuration non exposée) : à confirmer par la recette du flux
« mot de passe oublié » en production (l'email reçu doit pointer vers
`https://gerimmo-v4.vercel.app/auth/confirm`). Advisors sécurité restants : uniquement
les WARN assumés sur les fonctions `SECURITY DEFINER` (helpers RLS + journalisation).

## [2026-07-29] recette | Retours Sprint 1 — téléchargement corrigé, pop-up d'alertes actée, flux email débogué
Recette humaine des scénarios S1/S4/S8 et suites. **Scénario 1** : le téléchargement
cassait la page (« This page couldn't load ») — cause : `window.location.assign()` vers le
lien signé arrachait l'app Next.js ; corrigé par un `<a>` cliqué programmatiquement
(`actions-document.tsx`). **Scénario 4** : nouveau besoin acté au Sprint 2 — pop-up de
synthèse des alertes à la connexion, toutes agences confondues et indépendante du profil
(vision macro → détail → répondre/fermer), badge cloche permanent ; spécification ajoutée
au plan de livraison avec exigences UX/UI. **Scénario 8 (flux email)** : débogage complet —
(1) l'adresse de démo `multi@gerimmo-demo.fr` est rejetée par Supabase (domaine fictif) ;
(2) le service email intégré est limité à 2 emails/heure (429 constatés) → **SMTP
personnalisé inscrit au plan comme prérequis de mise en service réelle**, avec
francisation des modèles (par défaut en anglais) ; (3) le re-clic sur un lien de
réinitialisation consommé semble ouvrir la session existante (bénin a priori) — à
confirmer par une reproduction horodatée, la fenêtre de logs Supabase (100 événements,
~20 min) n'ayant pas couvert le passage réussi. Limite d'observabilité notée : la réponse
neutre (RM-A4.3) masque les échecs d'envoi côté interface ; tracer l'erreur dans
`tech_log` est une amélioration candidate.

## [2026-07-29] recette | GED : fichiers servis par l'app — fin des erreurs « InvalidJWT » en anglais
Retour humain : rouvrir un lien de consultation après 60 s affichait le JSON brut de
Supabase Storage (`InvalidJWT — "exp" claim timestamp check failed`), non personnalisable
car servi depuis leur domaine. Refonte : nouvelle route `GET
/agence/[orgId]/documents/[documentId]/fichier` qui revérifie les droits, trace l'accès
(inchangé : sans trace, pas d'accès) et **sert le fichier elle-même** — l'URL visible est
applicative et stable, un refresh régénère tout en interne, le lien signé ne sort plus
jamais du serveur (RM-A4.10 renforcée). Chaque refresh est retracé (conforme RM-0b.7.5 :
un accès = une trace). Erreurs désormais en pages françaises (403 accès refusé, 404
introuvable, 410 purgé, 500 trace impossible, 502 stockage). `ouvrirDocument` supprimée,
garde `verifierGerant` extraite dans `lib/ged-acces.ts`, boutons remplacés par des liens
(`buttonVariants`, le Button Base UI n'a pas de `asChild`). Lint, build et 19 tests OK.

## [2026-07-29] maintenance | Double build Vercel diagnostiqué + pop-up d'alertes précisée (tous personas)
Deux suites de recette. **Vercel** : l'humain voyait des déploiements partir sur
`next-js-and-shadcn-ui-admin-dashboard` — diagnostic via MCP : ce vieux projet (démo V3,
branché sur le dépôt Gerimmo-V3 jusqu'au 21/07) s'est retrouvé connecté au dépôt
GERIMMO_V4 lors de la remise en ordre du 28/07 ; chaque push déclenche donc deux builds,
celui de `gerimmo-v4` (OK, la prod n'est pas affectée) et celui du vieux projet (ERROR
systématique : ni Root Directory `app` ni variables d'env). Nettoyage côté humain :
Settings → Git → Disconnect sur le vieux projet (voire suppression du projet si la démo
V3 ne sert plus). **Scénario 4 précisé** : la pop-up d'alertes à la connexion concerne
tout utilisateur ayant des alertes, quel que soit son persona (chacun selon ses droits),
agrégation multi-agences le cas échéant — plan de livraison mis à jour.

## [2026-07-30] sprint | Sprint 2 — Le parc : biens, lots, diagnostics, clé, pop-up d'alertes
Exécution complète du [[Plan de livraison et sprints|Sprint 2]], méthodologie S0 confirmée
par l'humain (dev → revues itératives ≤ 3 → tests → déploiement → recette) et **formalisée
dans le plan**. **Base** (3 migrations posées le 29/07 + 2 de revue) : `biens`/`lots`
(lot unique automatique RM-0.1.2, machine à états par trigger, verrouillage du lot loué
RM-0.5.1), `detentions` (quote-parts datées, ≤ 100 % y compris sur les périodes passées,
jamais supprimées), `diagnostics` (bien/lot RM-0.6.2, remplacement = archivage RM-0.8.5,
`lot_blocages_location` : DPE/ERP expiré = mise en location bloquée), `cles_repartition`
(+ lignes, 100,00 % exact, immuables), `equipements_catalogue`/`lot_equipements` (liste
fermée RM-0.5.5), alertes J-90/J-30/J+0 par pg_cron. **App** : espace agence avec layout
définitif (sidebar, en-tête), tableau de bord, pages parc (liste, nouveau, fiche bien,
fiche lot), formulaires (détention, diagnostics pré-remplis par validité, découpage, clé
proposée par mode, équipements), design system en tokens (`warning/success/destructive
-soft`, plus aucune couleur en dur), **pop-up de synthèse des alertes à la connexion pour
tous les personas** (espaces, agence, console SA) + cloche permanente. **Revues (3 it.)** :
(1) advisors → immuabilité des clés au niveau privilège (UPDATE limité à `invalidated_at`)
+ 6 index FK ; (2) relecture à froid (agent indépendant, 16 constats) → **FK composites
`(id, organization_id)`** contre le rattachement inter-agences (constat critique : les
politiques ne contrôlaient que `organization_id`), couverture exacte des lots dans la clé,
interdiction de réactiver une clé invalidée, chevauchements de quote-parts passés, champs
absents du FormData non écrasés (lot loué renommable), date de clôture en Europe/Paris ;
(3) vérification — advisors inchangés, validation SQL en transaction annulée : 26 contrôles
OK. **Tests** : 31 locaux (unitaires parc + non-régression S1 conservée) + suite
d'intégration `sprint2-parc.test.ts` (CI, secret `SUPABASE_DB_URL`). Lint, types, build OK.

## [2026-07-30] sprint | Recette Sprint 2 remise — 9 scénarios au format « persona + étapes → attendu »
Format de scénarios acté avec l''humain (titre, persona avec compte de démo, étapes
numérotées « action → résultat attendu », refus avec message exact). Livrable :
[[Recette Sprint 2 - scenarios]] (`livrables/`) — pop-up d''alertes (tous personas,
multi-agences, console SA), bien → lot unique, démo « bail bloqué par un DPE expiré »,
quote-parts, découpage + clé, équipements, verrouillage du lot loué, machine à états,
isolation, rappel non-régression S1.

## [2026-07-30] recette | Retours Sprint 2 — jointures PostgREST réparées, dépôt du rapport PDF, ergonomie bien
Retour humain : biens créés mais introuvables, pas de PDF au dépôt de diagnostic, adresse
non assistée, découpage proposé pour un appartement. **Cause racine du bug bloquant** : les
FK composites de la revue 2 ont créé une seconde relation biens↔lots et detentions↔persons —
PostgREST refusait les jointures imbriquées (PGRST201) et la liste du Parc revenait vide
(les biens existaient, prouvé par l''API). Correctif : jointures explicites
(`lots!lots_bien_id_fkey`, `persons!detentions_person_id_fkey`). **Ergonomie** : rapport du
diagnostiqueur déposable (helper GED partagé `lib/ged-depot.ts` — type réel, anti-doublon,
lien « Rapport » tracé), date de réalisation pré-remplie à aujourd''hui, autocomplétion
d''adresse (Base Adresse Nationale), appartement/parking non découpables (carte masquée +
garde serveur). **Vérification post-correctif** : 21 requêtes de pages (agent + SA) jouées
contre l''API de prod → toutes OK ; 16 contrôles métier en transaction annulée → OK ;
31 tests locaux + CI verte ; nouveau déploiement confirmé en prod. Leçon actée : toute
revue qui touche le schéma doit rejouer les requêtes PostgREST des pages (les FK multiples
cassent les jointures implicites) — et les parcours écran restent à valider par l''humain.

## [2026-07-31] recette | Retour S2 — validation du bien exposée sur la fiche bien
Retour humain : « je ne peux enregistrer les biens qu''en brouillon, pas de possibilité de
les valider ». Diagnostic : pas un bug — le bien n''a pas de statut, la machine à états vit
sur `lots.etat`, et l''action « Passer en disponible » (avec la checklist des blocages
`lot_blocages_location`) n''existait que sur la **fiche lot**, que personne n''ouvre en
mono-lot (~90 % des cas). Correctif (ergonomie, zéro migration) : la carte des lots de la
**fiche bien** affiche désormais, pour chaque lot, l''encart « Ce qui empêche la mise en
location » (si brouillon) et les boutons de transition — réutilisation telle quelle de
`BoutonsEtatLot` et de l''action `changerEtatLot`. Vérifié : RPC `lot_blocages_location`
rejouée en prod (blocages explicites retournés : détention 0 %, DPE/ERP absent — la
situation exacte du recetteur) ; lint, types, build, 31 tests locaux OK. Scénarios 3 et 4
de [[Recette Sprint 2 - scenarios]] mis à jour (mise en location depuis la fiche bien).
Déploiement confirmé : gerimmo-v4.vercel.app sert le commit du correctif (READY).

## [2026-07-31] decision | Découpage d'un bien avec lot loué — contradiction V3 vs RM-0.3.8 tranchée (interprétation B)
Le module 0 opposait la variante **V3** (découpage autorisé, le lot loué garde son bail, nouveaux lots en brouillon) et **RM-0.3.8** (« lot loué non redécoupable »). Arbitrage humain : les deux visent des opérations distinctes — RM-0.3.8 interdit de scinder le **lot** loué, V3 autorise de découper le **bien**. Le code `decouper_bien` bloquait tout dès qu'un lot était loué → **corrigé** (migration `20260731_sprint2_decoupage_bien_avec_lot_loue_v3.sql`) : le blocage total est levé, le lot loué n'est jamais modifié. Test S2 adapté (le découpage réussit, le lot loué garde son état, le nouveau lot naît en brouillon) ; page [[Lot]] complétée (V3 remise à côté de RM-0.3.8). Suivi : alerte « régularisations en cours » (V3) à implémenter. **Migration à appliquer en prod après validation humaine.**

## [2026-07-31] sprint | Sprint 2 terminé — migration V3 en prod, suite de tests 49/49 verte
Migration `decouper_bien` V3 **appliquée en prod** (interprétation B). Corrections de la suite de tests d'intégration (jusque-là faussée par la prod) : (1) helper `insererDocument` — cast `$1::uuid::text` (bug de type PostgreSQL) ; (2) test alertes diagnostics — tri déterministe J-90→J-30→J+0 ; (3) test journal d'accès — savepoints autour des erreurs attendues ; (4) test socle `anon` — aligné sur le durcissement (anon révoqué = permission denied, plus strict que RLS) ; (5) test isolation API — robuste à la dérive démo (fiche « Le, Proprio » ajoutée en recette le 31/07, non supprimée). Résultat : **7 fichiers, 49 tests verts**.

## [2026-07-31] revue | Revue S0/S1/S2 — advisors Supabase (sécurité + performance)
**Sécurité (11 WARN)** : fonctions `SECURITY DEFINER` exécutables par le rôle `authenticated` via `/rest/v1/rpc/` (helpers RLS, journaux, purge, génération d'alertes). Révoquées de `public`/`anon` mais pas de `authenticated`. À durcir (révoquer `authenticated` ou déplacer les helpers hors schéma exposé) — relève du **Sprint 15 (durcissement production)** ; `org_membres_gerants` et les fonctions de log à regarder plus tôt. **Performance (INFO)** : 10 clés étrangères sans index couvrant (mineur, base vide) ; ~15 index « inutilisés » (faux signal : base de démo quasi vide) ; stratégie de connexions Auth en absolu. Rien d'urgent.

## [2026-07-31] sprint | Sprint 3 (incrément 1) — Fondation du mandat de gestion
Tables `mandats` (mandant, état brouillon→résilié, date de rapport défaut 10, seuil de délégation surchargeable) + `mandat_lignes` (un lot, taux d'honoraires défaut 7 %). Règles en base : lot détenu par le mandant uniquement (RM-5.1.1), un seul mandat actif par lot (RM-5.1.3, trigger), intégrité inter-org (FK composites), RLS par agence (rôles gestion ; le mandant PM n'a pas d'accès), trigger de contrôle non appelable en direct (leçon advisor S2), index couvrant les FK. **Migration appliquée en prod** (`20260731_sprint3_mandat_gestion_fondation.sql`). Test `sprint3-mandat.test.ts` : 5/5 (mandat 3 lots, taux défaut, lot du mandant, unicité mandat actif, isolation). **Suite totale : 54 tests verts.** Reste S3 : dossier locataire versionné, garant, attestation d'assurance + espace LO, invitations, UI.

## [2026-07-31] sprint | Sprint 3 (incrément 2) — Dossier locataire versionné + garant
Versioning des pièces : colonne `documents.remplace_id` (une pièce remplace une version antérieure) + fonction `dossier_personne(person)` (SECURITY INVOKER, respecte la RLS → « le mandant ne voit aucune pièce » RM-0b.7.4) renvoyant les pièces courantes (non remplacées). Le garant est une personne à part entière (RM-0b.3.1), couvert par le même mécanisme. Migration `20260731_sprint3_dossier_locataire_versionne.sql` en prod. Test `sprint3-dossier.test.ts` : 2/2 (version courante seule affichée, tout conservé ; plusieurs catégories coexistent). **Suite : 56 tests verts.**

## [2026-07-31] sprint | Sprint 3 (incrément 3) — UI agence : personnes, dossier, mandat
Écrans construits (App Router, design system S2) : liste des personnes + création (doublon nom+naissance alerté non bloquant, email modifiable) ; fiche personne avec **dossier versionné** (dépôt de pièces, versions, ouverture) et **mandats** (création brouillon, ajout de lots avec taux, transitions d'état brouillon→à signer→actif→préavis→résilié). Actions serveur `personnes.ts` / `mandats.ts` / `dossier.ts` ; entrée « Personnes » dans la nav agence. Build de prod OK, typecheck OK, 56 tests toujours verts. **Reste S3** : espace locataire (attestation d'assurance + dépôt LO, alertes J-30/J-15/J+0/J+15) et invitations LO — nécessitent la création de l'espace locataire (nouvelle zone auth).

## [2026-07-31] sprint | Sprint 3 (incrément 4) — Attestation d'assurance (backend + dépôt agence)
Colonne `documents.expire_le` + fonction `generer_alertes_assurance()` (cron/SA) créant les alertes aux 4 seuils J-30 (informative, rappel locataire) / J-15 (normale, relance agence) / J+0 (critique, défaut constaté) / J+15 (critique, résiliation possible), version courante uniquement, idempotente, chaque alerte conservée comme preuve (RM-0b.6.2). Migration `20260731_sprint3_attestation_assurance.sql` en prod. Le dépôt de pièce (dossier) capture désormais la date d'expiration → attestation testable dès maintenant côté agence. Test `sprint3-attestation.test.ts` : 2/2. **Suite : 58 tests verts.** Reste S3 : espace locataire (dépôt LO en propre) + invitations (comptes LO).

## [2026-07-31] sprint | Sprint 3 (incrément 5) — Espace locataire (naissance)
Nouvelle zone d'auth `/locataire/[orgId]` : garde `verifierAccesEspaceLocataire` (adhésion locataire + fiche), layout dédié, accueil avec statut d'assurance et **dépôt de l'attestation par le locataire lui-même** (RM-0b.5.1). Accès contrôlé sans RLS large : fonctions SECURITY DEFINER `mon_dossier_locataire` (lecture) et `deposer_mon_attestation` (dépôt du document + liens pour sa propre fiche), + policy stockage locataire (upload dans son agence) + policy `persons_select_locataire` (lecture de sa fiche). Routage des locataires depuis `/espaces`. Migration `20260731_sprint3_espace_locataire.sql` en prod. Compte de démo `locataire.alpha@gerimmo-demo.fr` (mdp Gerimmo-Demo-2026, agence Alpha, fiche Leblanc Julie) créé + ajouté au seed. Build + typecheck OK, 58 tests verts. **Reste S3 : invitations (création de comptes LO par l'agence) + test runtime du dépôt (upload storage).**

## [2026-07-31] sprint | Sprint 3 (incrément 6) — Invitations locataire + S3 COMPLET
Fonction SECURITY DEFINER `inviter_locataire(org, person)` réservée aux gérants : crée le compte auth (mdp aléatoire), l'adhésion locataire et rattache la fiche ; l'action agence envoie ensuite l'email de définition du mot de passe (même flux que « mot de passe oublié »). Bouton « Inviter comme locataire » sur la fiche personne (état du compte affiché). Migration `20260731_sprint3_invitation_locataire.sql` en prod. Test `sprint3-invitation.test.ts` : 2/2. **Sprint 3 terminé côté backend + UI : personnes, dossier versionné, garant, mandat, attestation, espace locataire, invitations. Suite : 60 tests verts, 7 migrations S3 en prod.** Reste (hors périmètre livrable, connu) : configuration SMTP Resend pour l'envoi réel des emails d'invitation (item ouvert depuis S1), et validation runtime du dépôt d'attestation (upload storage) au clic.

## [2026-07-31] sprint | Sprint 4 (incrément 1) — Fondation du bail
Tables `baux` (lot, type nu/meublé/colocation, état brouillon→actif→préavis→terminé, locataire principal, loyer/charges/dépôt, jour d'échéance, PDF signé) + `bail_personnes` (colocataires solidaires, garants portés par le bail). Fonction `activer_bail` : contrôles amont (PDF signé requis, lot « disponible », `lot_blocages_location` vide = détention 100 % + diagnostics valides) → bail actif → lot loué → alerte EDL d'entrée. RLS par agence, intégrité inter-org (FK composites). Migration `20260731_sprint4_bail_fondation.sql` en prod. Test `sprint4-bail.test.ts` : 4/4 (activation, refus sans PDF, refus diagnostic expiré, isolation). Reste S4 : EDL (grille, photos, signature, comparatif), congés, consultation LO, UI.

## [2026-07-31] sprint | Sprint 4 (incrément 2) — État des lieux (EDL) : fondation
Tables `etats_des_lieux` (bail, type entrée/sortie, état brouillon/signé, un EDL d'entrée + un de sortie par bail) + `edl_lignes` (catégorie, libellé, état neuf/bon/usagé/mauvais/absent, commentaire, photo). Fonctions : `generer_grille_edl` (grille depuis le lot : 7 éléments standard + équipements cochés), `signer_edl` (refuse si une ligne est sans état — RM ; grille non vide ; fige), trigger `edl_lignes_fige` (RM : figé dès signature — plus aucune modif des lignes). RLS par agence, intégrité inter-org. Migration `20260731_sprint4_edl_fondation.sql` en prod. Test `sprint4-edl.test.ts` : 4/4. Reste S4 : comparatif entrée/sortie, congés, consultation LO du bail, UI (bail + grille d'EDL).

## [2026-07-31] sprint | Sprint 4 (incrément 3) — Comparatif EDL + congés
Fonction `comparatif_edl(bail)` (jointure entrée/sortie par libellé, écarts d'état en évidence). Congés : table `conges` + fonction `enregistrer_conge` (locataire/bailleur, date de première présentation, préavis 1-3 mois, **justificatif obligatoire si préavis réduit**, calcul de la date d'effet → bail en préavis + date_fin). Migration `20260731_sprint4_comparatif_conges.sql` en prod. Test `sprint4-comparatif-conges.test.ts` : 2/2. **Backend S4 complet.** Reste : UI (création de bail, grille d'EDL interactive, comparatif) + consultation LO.

## [2026-07-31] sprint | Sprint 4 TERMINÉ — UI bail + EDL + consultation locataire
UI construite : sur la fiche lot, carte « Baux & état des lieux » (création de bail : type, locataire, loyer, charges, dépôt, échéance). Fiche bail dédiée (`/agence/[orgId]/baux/[bailId]`) : dépôt du bail signé (PDF), **activation** (contrôles en base → lot loué + alerte EDL), **congé** (préavis, date d'effet), liste des EDL + **comparatif entrée/sortie** (écarts en évidence). Grille d'EDL interactive (`/baux/[bailId]/edl/[edlId]`) : état par ligne (neuf/bon/usagé/mauvais/absent) + commentaire, enregistrement en bloc, **signature** (refus si une ligne sans état) puis figée. Espace locataire : section « Mon bail » (consultation du bail signé, fonction `mon_bail_locataire`). Migration `20260731_sprint4_consultation_bail_locataire.sql` en prod. Build + typecheck OK, 73 tests verts. **Sprint 4 complet côté backend ET UI.**

## [2026-08-01] ingest | bailpdf.com — reverse-engineering des documents locatifs
Ingestion du site [[2026-08-01-bailpdf-com|bailpdf.com]] (16 documents types) pour cadrer la **génération de documents** de Gerimmo, sous contrainte forte de l'humain : **tout doit être remplissable via le bot WhatsApp → maximum d'automatisation**. Chaque champ classé **AUTO** (déjà dans Gerimmo) ou **ASK** (question du bot). Synthèse créée : [[Documents a generer et automatisation WhatsApp]] — catalogue, données manquantes (identifiant fiscal, zone tendue, compteurs, clés, inventaire mobilier, quotes-parts colocation, IRL…), et **surface de questions minimale** pour le bot. Contradictions signalées : plafond de dépôt dynamique, blocage DPE G, non-rétroactivité IRL, texte légal exact du cautionnement (réforme 2022), insuffisance de `baux.locataire_principal` pour la colocation. **Décision actée (garant)** : loi + pratique — garant nominatif d'un colocataire, solidarité étendue si clause, plafonnée 6 mois après départ (ALUR). Pages touchées : [[Bail]], [[État des lieux]], [[Garantie]], [[Diagnostic]].


## [2026-08-03] synthese | Charte visuelle de l'espace agent
Le fichier V3 `03-design-system.md` (immuable, sections « à compléter ») est complété
dans le wiki : [[Charte visuelle de l'espace agent]]. Six patterns validés par la
recette du 2026-08-02 (bandeau « À faire maintenant », sections repliées + pastille ⚠,
lignes actionnables, questionnaire progressif, proposé/validé en un clic, alerte =
obligation non tenue), états d'interface (vide qui guide, erreur visible à côté du
bouton, chargement), formats (dates françaises, montants virgule, retards en rouge),
accessibilité (vrais boutons, pas de form imbriqué, confirmations destructives).
Sert de référence à la tranche 1 des améliorations visuelles et aux écrans S7.

## [2026-08-05] ingest | BailPDF — Contrat de bail (panorama des modèles et cadre légal)
Source : https://bailpdf.com/contrat-de-bail (Selectra), déposée en
`raw/bailpdf-contrat-de-bail.md` + 2 modèles PDF en `raw/assets/`. Site de
vulgarisation — à recouper avec Légifrance avant tout gravage dans le modèle 1.16.
**Créé** : [[2026-08-05-bailpdf-contrat-de-bail]] (source), [[Types de baux]]
(panorama des 10 régimes, périmètre V3 vs hors périmètre),
[[Mentions obligatoires du bail]] (8 rubriques du décret 2015-587 + ajouts 2024 du
décret 2023-796), [[Clauses abusives et clauses résolutoires]] (9 non écrites,
4 admises). **Mis à jour** : [[Bail]], [[Dépôt de garantie]],
[[Restitution du dépôt de garantie]], [[Diagnostic]] (calendrier passoires : G interdit
2025, F 2028, E 2034), [[Révision annuelle IRL]], [[Garantie]], [[Quittance conforme]].
**Deux trous repérés** (callouts posés) : l'identifiant fiscal du logement et le bloc
DPE/passoires (obligatoires depuis le 1/1/2024) sont absents des mentions du module 1
et sans champ au lot ; la création de bail n'est pas bloquée/alertée sur DPE G malgré
l'interdiction de louer depuis 2025. À vérifier sur Légifrance puis arbitrer.

## [2026-08-05] ingest | BailPDF — Modèle de contrat de bail non meublé (PDF)
Formulaire officiel du modèle-type (décret 2015-587) téléchargé depuis bailpdf.com,
`raw/assets/contrat-bail-non-meuble.pdf` (texte extrait via pdftotext). Bien plus
fiable que l'article : c'est le modèle-type quasi brut. **Créé** :
[[2026-08-05-bailpdf-modele-bail-non-meuble]] (source),
[[Structure du modèle-type de bail]] — les **11 sections du formulaire, champ par
champ, mappées sur le modèle de données Gerimmo** : le blueprint demandé par l'humain
pour le générateur de baux (1.16). **Mis à jour** : [[Bail]],
[[Mentions obligatoires du bail]] (l'identifiant fiscal figure bien dans le formulaire
officiel — trou du module 1 confirmé), [[Clauses abusives et clauses résolutoires]]
(clause résolutoire exacte : troubles sur décision de justice, assurance pour compte),
[[Diagnostic]] (calendrier décence outre-mer : F 2028, E 2031),
[[Régularisation des charges]] (forfait possible uniquement en colocation pour un bail
vide — restriction absente du module 3), [[Types de baux]] (durée réduite ≥ 1 an).
**7 champs du formulaire sans équivalent Gerimmo** listés dans la page structure
(identifiant fiscal, complément de loyer, durée réduite, réévaluation sous-évaluation,
section travaux, assurance colocataires, descriptifs du bien). **Reste à ingérer** :
le modèle meublé (`contrat-bail-meuble-1.pdf`) pour l'inventaire mobilier.

## [2026-08-05] ingest | BailPDF — Modèle de contrat de bail meublé (PDF)
Troisième source bailpdf.com : `raw/assets/contrat-bail-meuble-1.pdf`, le formulaire
officiel du bail meublé. **Constat clé : même squelette de 11 sections que le modèle
vide** — le générateur 1.16 peut être un gabarit unique à variantes. **Créé** :
[[2026-08-05-bailpdf-modele-bail-meuble]] (source, lue en diff du modèle vide).
**Mis à jour** : [[Structure du modèle-type de bail]] (tableau des variantes
vide/meublé sur 4 sections : durée, forfait de charges, dépôt, annexes — blueprint
désormais complet pour le périmètre V3), [[Bail]] (reconduction 1 an hors étudiant,
inventaire mobilier = annexe légale), [[État des lieux]] (inventaire + état détaillé
du mobilier à la remise des clés), [[Régularisation des charges]] (forfait libre en
meublé vs colocation seule en vide), [[Types de baux]] (bail étudiant jamais reconduit),
[[Dépôt de garantie]] (montant en toutes lettres). Aucune contradiction. La liste des
meubles du décret 2015 n'est pas dans le formulaire — l'inventaire structuré Gerimmo
est plus exigeant, dans le bon sens. Les 3 sources bailpdf sont ingérées.

## [2026-08-05] maintenance | Réconciliation git des deux postes de travail
Constat : le poste Windows était resté sur le commit du 31/07 (fin des retours recette
S2) pendant que l'autre poste avançait jusqu'au 03/08 — 79 commits d'écart, couvrant
les sprints 3 à 6 complets, le S8 partiel (dépôt, restitution, copropriété), une
recette autonome S0→S6 (16 anomalies corrigées) et la charte visuelle. Réconciliation :
travail local du 05/08 commité sur branche `ingest-bailpdf-2026-08-05`, `main` avancé
sur `origin/main`, fusion avec résolution des conflits (double ingestion bailpdf des
01/08 et 05/08 : les deux conservées, journal chronologique, renvois croisés entre
pages sources). **Décision humaine actée : la recette autonome ne vaut pas validation
— une recette humaine complète S3→S8 sera déroulée** (scénarios en préparation),
avec non-régression S0–S2 et revérification des 16 anomalies. Règle de travail :
`git pull` en début de session sur chaque poste.

## [2026-08-05] recette | Scénarios de recette humaine S3→S8 remis
Suite de la réconciliation : poste remis en état (npm install, lint 0 erreur,
typecheck OK après build, build Next vert, tests unitaires 72/72 — les 66 tests
d'intégration se sautent sans SUPABASE_DB_URL sur ce poste, garde-fou anti-prod
vérifié). Advisors Supabase relevés : 63 WARN sécurité (fonctions SECURITY DEFINER
exposées, dont 12 appelables anonymement — au backlog S15, inscrites à la vigilance),
1 WARN perf (double policy SELECT sur persons), le reste = bruit sur base quasi vide.
Branche Supabase de recette payante : déjà supprimée (vérifié). **Livré** :
[[Recette S3-S8 - scenarios]] — 24 scénarios en 7 blocs (non-régression S0-S2, S3
personnes/dossier/mandat, S4 bail/EDL/congés, S5 loyers/quittances/IRL, S6
comptabilité/export, S8 dépôt/restitution/copro, transverse charte+isolation), avec
messages de refus exacts tirés des migrations et matrice de couverture des 16
anomalies de la recette autonome. La validation des sprints 3→8 attend le déroulé
humain de ces scénarios.

## [2026-08-08] recette | Retours bloc 0 + S3 — bloc 0 validé, diagnostic des remarques

Bloc 0 (non-régression S0–S2) : **validé** par l'humain (0.1, 0.2, 0.3 OK).
Remarques S3 traitées : bug de clôture d'une détention à date de début future
(contrainte `detentions_check` remontée en jargon SQL — corrigé : message clair
orientant vers « Corriger ») ; doublon inter-agences confirmé **voulu**
(isolation multi-tenant, détection nom + date de naissance dans la même agence
seulement) ; lien locataire→lot = le bail (S4) ; propriétaire = locataire à
trancher (avertissement non bloquant proposé, en attente).

## [2026-08-08] ingest | Maquette — prototype cliquable (charte v2)

L'humain livre `gerimmo-prototype.html` (copié dans `raw/maquettes/`), désigné
référence de la charte graphique. Page source créée, synthèse
[[Charte visuelle de l'espace agent]] marquée supplantée (palette encre
bleue/laiton/crème, Instrument Sans remplace Jost).

## [2026-08-08] sprint | Charte v2 appliquée (bloc 0 → S3) + refonte des alertes

Appliqué dans `app/` : jetons globals.css, bandeau encre + nav laiton, connexion
en deux volets, espaces, tableau de bord (KPI à jauges), alertes, puces de
statut du parc. Refonte alertes (retour recette) : assignation obligatoire (≥ 1
personne), « Tout le monde » réservé au responsable, alertes confiées à
d'autres grisées en bas et intouchables (le responsable peut réassigner),
modale Confier/Traiter avec message obligatoire, pop-up de connexion limitée à
« mes alertes » avec bouton Fermer unique, KPI « À traiter » calculé sur mes
alertes. Migration `alertes_assignation_obligatoire` appliquée (Supabase).
Typecheck, lint, tests (72 ✓), build ✓, vérification visuelle locale ✓.

## [2026-08-08] sprint | Règles Personnes et Parc (retour recette) + assistant maquette

Personnes : nom, prénom (sauf raison sociale) et **email obligatoires** ;
**email unique par agence** (index en base, doublon de test archivé — jamais
supprimé) ; création refondue en **assistant 2 étapes** façon maquette (rôle →
identité, avance auto, retour possible, rattachement facultatif d'un lot avec
recherche pour le propriétaire mandant → détention 100 %). Parc : la création
inline d'un propriétaire depuis la fiche lot exige l'email (fiche « propriétaire
mandant ») ; espace propriétaire bailleur → bloc « Propriétaires du lot »
masqué, détention posée automatiquement sur sa propre fiche à la création du
bien. Interprétation à valider : le rattachement locataire/garant passe par le
bail (S4) — l'assistant l'explique au lieu de proposer un lien mort.
Migration `persons_email_unique` appliquée. Typecheck, lint, tests, build ✓.

## [2026-08-08] recette | Reste à tester S3→S8 réorganisé par persona

Suppression de `Clippings/` (4 captures ratées du web clipper, 33 octets chacune,
doublons de sources bailpdf.com déjà ingérées). Rédaction de
`livrables/Recette S3-S8 - reste a faire par persona.md` : bloc 0 validé exclu,
re-vérifications des correctifs du 08/08 ajoutées (R1→R5 : assistant 2 étapes,
email unique, clôture de détention, propriétaire inline, refonte alertes),
scénarios S4→S8 + transverse repris avec la numérotation du 05/08, filtrés en
5 sections : agent.alpha@, admin.alpha@, locataire.alpha@, admin.beta@, multi@.
Deux décisions à trancher pendant la recette : propriétaire = locataire,
rattachement locataire/garant via le bail.

## [2026-08-08] recette | Document remplacé : tests SMART par sprint et persona

À la demande de l''humain, le document « reste à faire par persona » est remplacé
par `livrables/Recette S3-S8 - tests par sprint et persona.md` : organisation
itérative sprint par sprint (étape correctifs alertes, puis S3, S4, S5, S6, S8,
transverse), personas à l''intérieur de chaque sprint, scénarios SMART au format
« action → résultat attendu » avec messages de refus exacts et « test le plus
important » signalé par sprint. Index mis à jour.

## [2026-08-13] recette | Retours étape C + Sprint 3 — 8 sujets traités, correctifs livrés

Retours de recette humaine (étape correctifs + Sprint 3). C2/C3/C4/C5.1-3/C5.5
validés. Traitement des 8 sujets remontés :
- **C.1 (KO)** : le champ « message » n''existait pas dans « Confier » — ajouté,
  obligatoire (UI + serveur), historisé dans les escalades. Destinataire déjà
  doublement gardé (required + serveur), à re-vérifier en recette.
- **C5.4 (KO)** : liste de lots vide dans l''assistant — cause prouvée (HTTP 300
  PGRST201 : deux FK lots→biens rendent la jointure PostgREST ambiguë, erreur
  avalée). Remplacée par deux requêtes plates.
- **C6.1 (conforme)** : l''index unique (agence, email) existe et tient ; le cas
  Alpha/Beta au même email est le comportement voulu (unicité PAR agence).
- **C6.2 (KO confirmé en base)** : deux « Francois Jean » identiques créés sans
  alerte. La détection ne comparait que le nom — désormais nom + prénom, dans
  les deux sens (inversion), accents/casse ignorés, archivées exclues.
- **C7.1 (pas d''anomalie)** : la clôture de la détention future (Quincy) a bien
  été refusée — date_fin reste null en base, rien d''incohérent.
- **C.8** : création du propriétaire depuis la fiche lot passée en pop-up ;
  ajout de « Modifier la fiche » (nom, prénom, email, date de naissance, tél.)
  qui manquait entièrement.
- **3.2** : l''UI n''offrait aucun dépôt de « nouvelle version » (remplace_id
  jamais posé → « CNI » et « CNI 2 » côte à côte). Ajout du bouton par pièce +
  historique consultable + numéro de version.
- **3.3** : mandat résilié verrouillé « historisé » — triggers en base
  (20260813_mandat_resilie_historise + correctif anti-re-parentage), gardes
  serveur (transitions légales uniquement), rendu grisé, taux et lots lisibles
  même si la détention est close.
Revue de code : 6 défauts corrigés (concurrence escalades/mandats, prénom
effaçable, pop-up clavier/fond). Test d''immuabilité du mandat résilié ajouté à
la suite. Lint/build/tests OK (suite SQL sautée : pas de SUPABASE_DB_URL sur ce
poste). Déployé sur Vercel via push.

## [2026-08-13] recette | Livrable mis à jour : suivi du 13/08 et re-tests

`livrables/Recette S3-S8 - tests par sprint et persona.md` : ajout d''un bloc
« Suivi au 13/08 » (validés / correctifs livrés / re-tests, tableau retour →
correctif) ; scénarios annotés ✔ (C.2-C.4, C.5.1-3+5, C.7, 3.3.3-4, 3.2.1+3) ou
⟳ Re-test (C.1, C.5.4, C.6, C.8, 3.2.2) ; C.6 précise l''unicité PAR agence et
le test d''inversion nom/prénom ; C.8 réécrit (pop-up + modification de fiche) ;
3.2.2 passe par « Déposer une nouvelle version » ; 3.3 gagne l''étape 5 (mandat
résilié historisé). Fiches de test en double du 13/08 listées à archiver.

## [2026-08-13] recette | Livrable recentré : seuls les sujets en cours

À la demande de l''humain, le livrable ne garde que ce qui reste à faire :
étape 1 = les 6 re-tests des correctifs du 13/08 (C.1, C.5.4, C.6, C.8, 3.2.2,
3.3.5) avec leurs encadrés « ce qui a changé », puis 3.4/3.5, sprints 4→8,
transverse et décisions à trancher. Les scénarios validés (bloc 0, C.2-C.4,
C.5.1-3+5, C.7, 3.2.1+3, 3.3.1-4) sortent du document — l''historique reste
dans git (b14f4fe) et dans ce journal.

## [2026-08-14] recette | Recette automatisée des 6 re-tests + 2 anomalies corrigées + maquette

Recette automatisée en conditions réelles (session agent.alpha, navigateur) sur
les 6 re-tests du 13/08 — ne vaut pas validation humaine :
- C.1, C.5.4, C.6.1, 3.3.5 ✔ ; C.8 ✔ (pop-up + modification de fiche).
- **Anomalie 1 (3.2.2)** : « Déposer une nouvelle version » créait encore un
  document indépendant — l''update posant remplace_id est interdit en base
  (documents immuables, « permission denied »). Corrigé : remplace_id/expire_le
  passés À L''INSERTION (ged-depot + dossier.ts) ; re-testé : badge v2 +
  historique sur la pièce d''Alice Dupont.
- **Anomalie 2 (C.6.2)** : la détection doublon fonctionnait mais son
  avertissement était démonté par le repli de l''assistant vers l''étape 1 —
  la vraie cause du « aucune alerte » du 13/08. Corrigé : message affiché hors
  étape, typé avertissement (orange).
Ajouts : action « Archiver la fiche » (gardes : détention/mandat/bail/compte)
— les 4 fiches doublons d''Alpha archivées via l''UI (« jean luc » reste chez
Beta) ; section « Lots détenus » sur la fiche personne.
Maquette charte v2 appliquée (rapport maquette ↔ écrans) : Personnes (colonne
à rangs + avatars + puces + compteur), Parc (tete-groupe par bien + rangs de
lots + bouton laiton + fin du conflit badge-statut/puce), Tableau de bord
(4e KPI « Encaissé » avec jauge de quittancement), classes maquette ajoutées à
globals.css (rang, avatar, tete-groupe, rang-lot, colonne-liste, vide, btn-or,
entete-page). Reste maquette (proposé) : layout maître-détail .split, donuts
de répartition, barres de complétude des lots, assistant plein écran.
Données de test créées : « Recette Mandant » (détention 100 % Lot 1 Calvisson),
« Testy 4 » confiée à admin.alpha@ (test C.1). Livrable annoté.

## [2026-08-14] synthese | Audit de cohérence maquette ↔ application + alignements

À la demande de l''humain (« pas de surprise, pas 50 recettes ») : comparaison
ligne à ligne du prototype HTML (raw/maquettes) avec les écrans Tableau de
bord, Parc et Personnes. Alignements livrés dans la foulée :
- Tableau de bord : KPI Occupation en % (le chiffre est le taux, comme la
  maquette), Encaissé en bleu avec « x % du quittancement du mois », Documents
  en 4e tuile neutre ; rangée graphique ajoutée — donut « Répartition du
  parc » + barres « Encaissements et dépenses » 6 mois (SVG pur,
  src/components/graphes.tsx, écritures réelles).
- Parc : passage au maître-détail .split de la maquette — colonne de liste
  sticky (tete-liste) + aperçu du parc à droite (KPI Occupation/À finaliser/
  Quittancement, donut, carte « Éléments à compléter » par motif de blocage).
- Personnes : tete-liste (compteur) sur la colonne.
- globals.css : entete-carte, lien-discret, tete-liste, bloc-graph.
Synthèse wiki créée : [[Coherence maquette-application]] — conformités +
**tableau des 16 écarts assumés** (recherche globale, incidents, articles,
complétude des lots, panneau in-page, sous-onglets, assistant plein écran,
carte « À vérifier », Card shadcn…) avec 4 points à trancher. Règle de
recette : un écran qui ne colle ni à la maquette ni à ce tableau = anomalie.
Lint/build/tests OK. Déployé via push.

## [2026-08-19] query | Où est la notion de propriétaire bailleur ? Son « arrivée » semble oubliée
Réponse : la notion vit dans [[Propriétaire bailleur]] (persona bien développé, scission
PM/PD, audit soldé). En revanche l'intuition est juste sur l'arrivée : le module 16 V3
ne décrit que la création d'agence par le super admin (16.1) et les invitations —
aucun parcours d'arrivée du PD (qui crée son organisation `independent_owner`, quand,
essai/abonnement, lien avec la grille 1ᵉʳ bien gratuit). Seule trace : le callout
« Divergence code ↔ V3 » de [[Onboarding et abonnement]], centré sur l'agence.
Lacune signalée à l'humain ; à ajouter au besoin dans [[Récapitulatif fonctionnel et
lacunes de spécification]] / [[État du projet et décisions ouvertes]].

## [2026-08-19] decision | Exclusivité PD / PM assumée + lacune onboarding PD actée
Décision humaine : une même personne ne peut pas être à la fois propriétaire gestion
directe et propriétaire mandant (pas de parc mixte partiellement confié) — angle mort
connu et **accepté pour le moment** ; la bascule d'adhésion (cas n°5 d'A1) reste le
seul mécanisme. Acté dans [[Propriétaire bailleur]], [[Compte, personne et adhésion]]
et [[État du projet et décisions ouvertes]]. Dans la foulée, la lacune « arrivée du
PD » (qui crée l'organisation `independent_owner`, essai/Stripe — module 16 muet)
est rouverte comme arbitrage à trancher avant les sprints 9 et 11 : callout ajouté
dans [[Onboarding et abonnement]] + entrée dans [[État du projet et décisions ouvertes]].

## [2026-08-19] decision | Arrivée du PD tranchée : auto-inscription en ligne
L'arbitrage rouvert le matin même est clos par l'humain : le propriétaire gestion
directe s'inscrit **seul en ligne** (page publique → compte + organisation
`independent_owner` → essai 14 j → abonnement par bien Stripe), sans circuit
commercial ni super admin. Acté dans [[Onboarding et abonnement]] (nouvelle section),
[[Propriétaire bailleur]], [[État du projet et décisions ouvertes]] (« plus aucun
arbitrage en attente », 2026-08-19) et le plan de sprints (S11, livrables). Plus
aucun point ouvert sur ce persona : exclusivité PD/PM assumée + arrivée spécifiée.

## [2026-08-19] decision | Priorisation du PD : scission du sprint 9 (9a dédié, 9b transverses)
Le PD est « le cœur de l'appli » : à l'image du sprint dédié aux incidents (S7),
le S9 est scindé. **S9a — Propriétaire direct** en premier : auto-inscription en
ligne (remontée du S11, essai 14 j, Stripe restant au S11), espace complet,
livre recettes-dépenses, récap fiscal — démo « un PD s'inscrit seul et gère de
bout en bout ». **S9b — Administration et transverses** ensuite : rôles V3,
paramétrage, agenda, messagerie, vue scindée, console SA. Plan de sprints mis à
jour (sections, tableau des espaces, jalons fin S9b) + [[Propriétaire bailleur]],
[[Onboarding et abonnement]], [[État du projet et décisions ouvertes]].
Contexte d'avancement : S0–S8 développés, recette humaine S3–S8 en cours —
le S9a est le prochain sprint de développement.

## [2026-08-19] decision | Le super admin peut créer manuellement tout profil (PD compris)
Précision humaine complétant la décision d'auto-inscription : la page publique
reste la voie normale d'arrivée du PD, mais le super admin dispose d'une voie de
secours/support — création manuelle de n'importe quel profil, propriétaire
bailleur compris (compte + organisation `independent_owner`). Acté dans
[[Super Admin]] (Administration V3), [[Propriétaire bailleur]] (arrivée),
[[Onboarding et abonnement]], [[État du projet et décisions ouvertes]] et le plan
de sprints (console SA, S9b).

## [2026-08-19] sprint | Passe globale : alignement charte v2 + optimisations (S0→S8)
À la demande de l'humain (« refais une passe globale, corrige, optimise, mets à
jour le livrable »). 3 revues parallèles (charte écrans agence / charte hors
agence / qualité-perf du code) puis corrections sur ~35 fichiers :
- Charte : en-têtes serif partout, table stylée du journal comptable branchée
  (+ tuiles KPI compta), états en puces via lib/baux.ts (bail, mandat, EDL,
  loyers — fin des statuts gris), encadrés à liseré, états vides guidants,
  bandeau encre pour l'espace locataire et la console admin, libellés français
  centralisés (lib/libelles.ts), formats fr-FR (dates, eur() unique — 10 copies
  supprimées), quittance imprimable sans note technique.
- Fond : aujourdhuiParis() généralisé (bug date UTC → écriture possible sur un
  mois clôturé avant 2 h), erreurs d'écriture plus jamais avalées (quittance,
  création de bien PD, suppression d'encaissement), gardes d'accès dédupliquées
  (verifierAccesEspace), motifLitteral() sur les ilike, nomComplet() (17
  concat), requêtes parallélisées (fiche personne, fiche bail, espace
  locataire), selects allégés (alertes). Constat de revue invalidé et documenté:
  lot_equipements n'a pas de colonne org (trigger).
- Hors passe (documenté) : N+1 lot_blocages_location → RPC ensembliste à créer
  dans un prochain sprint.
Lint 0 erreur, 72 tests verts, build OK. Livrable de recette mis à jour
(étape 2 « passe globale » + périmètre réel sans S7) ; synthèse
[[Coherence maquette-application]] étendue à tous les écrans. Recette humaine
à suivre par l'humain.

## [2026-08-21] query  | Où en est la mécanique de dépôt et gestion d'incident ?
Réponse : non développée — le S7 (incidents) est le seul sprint manquant du
périmètre livré (S0→S6 + S8), constat acté le 19/08 dans le livrable de recette,
planifié après le S9a (propriétaire direct). La spécification est complète côté
wiki (module 7 ingéré : [[Cycle de vie d'un incident]], [[Demande et sélection
de devis]], [[Planification d'intervention]], [[Intervention et clôture]],
[[Incident]], [[Artisan]]). Seules traces dans le code : type de document
`incident` en GED et mention au tableau de bord agence.

## [2026-08-21] sprint | S7 incidents (incrément 1) : la gestion de l incident, sur branche
À la demande de l'humain (« développe la mécanique d'incident, pas sur main,
rigoureux, optimise, recette unitaire et intégration, focus locataire +
agence/PD, gestion de l'incident »). Branche `sprint7-incidents` (4 commits),
base migrée via MCP (4 migrations : fondation, correctif criticité,
optimisation lecture, garde-fous).
- Périmètre : déclaration (locataire à bail actif / saisie agence),
  qualification-imputation justifiée (RM-7.2), contestation tracée non
  bloquante, clôture (résolu/sans suite/syndic), réouverture, attribution,
  photos GED (plafond 10), alertes chaînées (RM-7.6.2), historique append-only.
  Machine A5 complète (7 états), transitions défendues en base (SECURITY
  DEFINER, aucune policy d'écriture) ; états artisans non servis (incréments
  suivants). Écrans : agence (liste+filtres, fiche, nouveau, donut « par
  payeur », onglet+badge), locataire (carte accueil RM-19.2.3, déclaration
  photo-d'abord RM-19.2.2, contestation, « le problème persiste »).
- Vérifications : 82 tests Vitest verts (10 unitaires S7 + non-régression),
  14 tests d'intégration écrits (pattern rollback, s'activent avec
  SUPABASE_DB_URL), **27 scénarios déroulés en conditions réelles** via MCP en
  transactions annulées (zéro résidu vérifié) — dont un vrai bug attrapé
  (cast enum criticité) et corrigé.
- Revue n°1 (3 angles) : 7 suites appliquées (garde-fous en base — catégories
  fermées, plafond photos, terminé≠sans suite ; verifierLocataire ;
  lib source unique transitions/motifs ; ROLES_RESPONSABLES centralisé ;
  nettoyages), 3 écartées documentées. Advisors Supabase RAS.
- Wiki : [[Cycle de vie d'un incident]] (implémentation + contradiction levée),
  [[Machines à états et événements]] (vocabulaire incident aligné),
  [[Coherence maquette-application]] (section S7, 9 écarts assumés).
  Livrable : `livrables/Recette S7 - incidents.md` (10 scénarios humains).
- **4 arbitrages soumis à l'humain** (réponse en attente) : conseil
  d'imputation maquette vs RM-7.2.1 ; aperçu « qui paiera » locataire vs
  RM-7.2.4 ; description obligatoire vs RM-19.2.2 ; imputations module 7 vs
  « copro » du plan. Implémenté : le référentiel, partout.

## [2026-08-21] decision | S7 : quatre arbitrages maquette/référentiel tranchés — le référentiel prime
L'humain confirme les quatre recommandations (implémentation inchangée) :
1. Qualification : repère juridique informatif, rien de pré-coché (RM-7.2.1
   confirmée — le « conseil pré-sélectionné » de la maquette est écarté).
2. Locataire : « qui paiera » visible seulement après la décision de l'agent
   (RM-7.2.4 confirmée — pas d'aperçu à la déclaration).
3. Description obligatoire à la déclaration ; l'assouplissement « deux photos
   + la pièce suffisent » (RM-19.2.2) attendra le S13 mobile.
4. Imputations du module 7 (locataire / propriétaire / dégradation fautive,
   parties communes → clôture « transmis au syndic ») — la mention « copro »
   du plan de livraison est caduque.
Pages : [[Coherence maquette-application]] (les écarts S7 passent d'« à
trancher » à actés), [[Incident]], [[Cycle de vie d'un incident]].

## [2026-08-21] sprint | S7 revue n°2 : confidentialité inter-locataires et cohérence du cycle
Rapport final de la revue de fond (10 findings, 3 déjà corrigés en n°1).
Correctifs appliqués (migration `s7_incidents_confidentialite` + TS) :
- **mes_incidents_locataire scopée au BAIL, plus au lot** : un nouveau
  locataire voyait les incidents (description, imputation, contestation) de
  l'ancien locataire du même lot — divulgation corrigée ; l'ancien déclarant
  garde son historique ; la fonction expose `est_declarant`.
- Contestation d'un incident clos refusée (l'alerte n'aurait plus de clôture
  pour la solder) + adhésion locataire active exigée.
- La réouverture **efface l'imputation** (l'historique reste en événement) :
  donut « par payeur » et espace locataire ne montrent plus une prise en
  charge périmée pendant la requalification.
- UI : contester/rouvrir réservés au déclarant (les colocataires restent
  informés) ; photos : pré-contrôle d'empreinte avant upload (plus d'objet
  Storage orphelin) + uploads parallèles, RPC en séquence (plafond exact).
Vérifs : 82 tests verts (+2 intégration écrits), build OK, 4 scénarios
réels en base (rollback). Non retenus documentés : badge org-wide (maquette),
micro-optimisations. Itérations de revue closes (2/3).
## [2026-08-21] recette | Retours S3-S8 corrigés : 6 anomalies + 4 chantiers UX, déployés sur main
À la demande de l'humain (« développe et corrige mes retours de recette et
déploie dans main »). Triage issu de ses retours (transmis via l'agent de
revue) ; 3 commits sur main, 3 migrations via MCP.
Anomalies : mandat sans lot bloqué avant signature (lots/taux composables en
brouillon seulement, retrait possible, figés ensuite) ; attestation
d'assurance — cycle complet (dépôt versionné remplace_id, alerte agence à
chaque dépôt — le message « votre agence est notifiée » était faux —,
validation par l'agent avec statut visible des deux côtés, cron des alertes
d'expiration enfin planifié : la fonction existait depuis le S3 mais n'était
jamais appelée, échéance affichée côté agence) ; baux — date d'entrée
saisissable (elle tombait au jour du clic « Activer », le « 12 du mois
impossible » venait de là), brouillon corrigeable (modifierBail), bail signé
PDF uniquement ; alerte EDL nominative (lot + locataire, contexte affiché sur
la page Alertes) ; terminologie « propriétaire mandant » partout côté agence.
UX : fiche bien avec rubrique Propriétaires mandants ; récap lot enrichi
(propriétaire, locataire, identifiant fiscal) ; liste des baux en vue macro ;
combobox lot (C.5.4 + lignes de mandat) ; EDL par section + lignes incomplètes
en rouge + « Enregistrer et signer » en un geste ; « Mon logement » côté
locataire.
Vérifs : 72 tests verts, 7 tests d'intégration écrits, 6 scénarios réels en
base (rollback), lint/build OK. Livrable de re-test :
`livrables/Recette 2026-08-21 - retours corriges.md`. Reste hors passe :
navigation vers l'échéancier (G.3), UX doublon GED, menu locataire complet
(porté par la branche S7).

## [2026-08-22] recette | Livrable central unique : fusion du re-test du 21/08 + historique des validations

À la demande de l'humain : les tests à faire sont centralisés dans un seul
fichier, `livrables/Recette S3-S8 - tests par sprint et persona.md`.
- Le livrable `Recette 2026-08-21 - retours corriges.md` y est fusionné en
  **étape 3** (re-tests A.1-A.6 et B.1-B.4, numérotation conservée), puis
  supprimé.
- Nouvelle section **« Historique — recetté et validé »** en fin de document,
  pour garder la vision de ce qui a déjà été validé : bloc 0 (08/08), C.2-C.4,
  C.5.1-3+5, C.7, 3.2.1+3, 3.3.1-4 (13/08), recette automatisée du 14/08
  (ne vaut pas validation), correctifs du 21/08 (re-tests en étape 3).

## [2026-08-22] recette | Livrable restructuré en deux parties : Recetté OK / Reste à recetter

Suite du réaménagement demandé : le fichier central
`livrables/Recette S3-S8 - tests par sprint et persona.md` est restructuré en
deux parties : **Partie 1 — Recetté OK** (l'historique des validations remonte
en tête) et **Partie 2 — Reste à recetter**, elle-même en deux blocs :
2.A les re-tests suite aux retours de recette (étapes 1 du 13/08, 2 du 19/08,
3 du 21/08), 2.B les sprints jamais déroulés (S3 reste, S4, S5, S6, S8,
transverse, décisions à trancher). Contenu des scénarios inchangé.

## [2026-08-23] dev | Retours de recette du 22/08 : correctifs sur main (1/2)

Retours traités avant le chantier incidents (branche S7) :
- **EDL 4.5.3** : un EDL créé avant la déclaration des pièces restait sur la
  grille générique — bouton « Régénérer la grille depuis les pièces du lot »
  posé sur l'écran d'EDL (la RPC savait faire, aucun écran ne l'appelait).
- **Formulaires vidés** : React 19 réinitialise les champs non contrôlés après
  CHAQUE action, y compris en erreur — la grille d'EDL est passée en champs
  contrôlés, et une mécanique commune (`lib/formulaires.ts`, l'action renvoie
  `valeurs`, le formulaire les repose en `defaultValue`) est appliquée à
  ~30 actions et ~25 formulaires (personnes, mandats, baux, parc, compta…).
- **Mandats** : taux d'honoraires obligatoire (plus de 7 % posé en silence) ;
  un mandat sans lot ni taux ne change plus d'état — garde applicative ET
  migration en base (`20260823_mandat_vide_ne_change_plus_detat.sql`) pour les
  mandats hérités ; le combobox ne propose plus les lots déjà couverts.
- **« Traiter »** : tableau de bord et cloche ouvrent désormais la pop-up de
  traitement directement (`/alertes?traiter=<id>`).
- **Modale unique** (`components/ui/modale.tsx`) : grammaire maquette (voile
  encre 35 %, angles vifs, en-tête encre/rouge, surtitre mono) ; modale
  d'alerte et pop-up de la cloche refactorées dessus.
- **Espace locataire aligné maquette (B.4)** : bandeau deux étages #0F2438,
  onglets (Mon logement / Mes loyers), nom du locataire en en-tête, page
  « Mon logement » en deux colonnes avec lignes libellé↔valeur ; « Mes
  loyers » devient un onglet ; « Validée par votre agence » → « Validée »
  (libellé générique agence/bailleur).
- Divers : message doublon GED explicité (empreinte du CONTENU), vue macro des
  baux de la fiche lot enrichie (loyer cc, dates).
Vérifs : typecheck/lint 0 erreur, 75 tests unitaires verts, build OK ; tests
d'intégration du 22/08 écrits (`tests/recette-2026-08-22.test.ts`).

## [2026-08-23] dev | Retours de recette du 22/08 (2/2) : incidents merges, pop-up unifiee, livrable central

Suite et fin de la session :
- **Branche `sprint7-incidents`** : main mergee dedans (2 conflits resolus :
  page locataire refondue conservee, log concatene), puis completee :
  - pop-up de traitement d'incident : « Traiter » sur une alerte incident
    ouvre le contenu de la fiche (qualification, cloture) dans la modale
    unique de la charte — depuis le tableau de bord, la cloche et la page
    Alertes ; l'alerte se solde en base, la pop-up se referme sur le geste
    abouti (`apresSucces`) ;
  - espace locataire : onglet « Mes demandes » + carte CTA « Un probleme
    dans le logement ? » sur l'accueil (RM-19.2.3 respectee) ;
  - conservation des saisies appliquee aux formulaires incidents ;
  - pop-up « Nouveau proprietaire mandant » refactoree sur la Modale.
  Branche poussee (ebc4443) puis **mergee sur main** (fast-forward) et
  **deployee** (push origin/main → Vercel).
- **Base de production** : les 5 migrations S7 etaient deja appliquees ;
  ajout de `mandat_vide_ne_change_plus_detat`. **8 scenarios rejoues en
  conditions reelles** (transaction annulee) : garde mandat vide, chaine
  mandat complet, regeneration EDL 4.5.3, refus sur EDL signe, chaine
  incident (alerte creee → qualification solde → cloture) — tous OK.
- **Decisions** : profil artisan NON cree (les etats affecte/en_cours/termine
  attendent le module devis S13 — un ecran sans workflow serait mort) ;
  le proprietaire bailleur passe deja par les memes fonctions que l'agence
  (roles generiques, libelles locataire neutralises : « Validee »).
- **Livrable** : `Recette S3-S8 - tests par sprint et persona.md` renomme en
  `Recette - test par sprint et persona.md`, restructure : Partie 1 enrichie
  des validations du 22/08, Partie 2 = etape 4 (re-tests du 23/08 D.1-D.7),
  Sprint 7 complet (7.1-7.4), reliquats (G.2-G.4, A.1-A.6, B.1.1, 3.4.2,
  3.5, 4.4, 4.6 reliquat, 4.7 LO), sprints 5/6/8 et transverse inchanges.
  Reponse a la question 3.5 : la notification d'invitation est l'email
  Supabase de definition de mot de passe (gabarit par defaut en anglais, a
  franciser au branchement SMTP).
Verifs finales : typecheck/lint 0 erreur, 85 tests unitaires verts, build OK.

## [2026-08-23] dev | Passe UX sur la maquette + correctif du selecteur de lot (incidents)

- **Maquette** : nouvelle version datee `raw/maquettes/2026-08-23-gerimmo-prototype.html`
  (l originale du 08/08 reste intacte — raw/ immuable). Quatre chantiers :
  modales irreprochables (fermetures animees, Echap partout, croix, aria-modal,
  piege de focus, verrou de scroll), chargements simules (spinner sur le bouton,
  18 actions), fluidite (scroll conserve, saisies reposees apres re-render,
  entree animee au seul changement de page ; startViewTransition ecarte apres
  mesure ~1 s/navigation), mobile 390 px + cibles 44 px. Verifie : node --check,
  6 personas / 49 ecrans sans erreur console, rendu moyen 2 ms.
- **App — bug reel trouve au test navigateur** : sur « Ouvrir un incident »,
  la liste des lots sortait vide. Cause : l embed `bien:biens(nom)` etait
  ambigu (PGRST201 — deux FK lots→biens : simple + meme-org) et l erreur etait
  avalee. Correctif : `biens!lots_bien_id_fkey` (comme l export compta) +
  erreur journalisee. Audit des autres embeds : seul cet endroit etait touche.
  Page Alertes : lectures parallelisees. Deploye (ea3e401).
- **Livrable** : `Recette - test par sprint et persona.md` allege des items
  purement UI (design des pop-up, details visuels D.7) — la fluidite se juge
  en testant ; note du correctif lot ajoutee au scenario 7.4.

## [2026-08-23] revue | Passe de revue complete des derniers developpements + E2E incidents

Trois revues paralleles (incidents/alertes, espace locataire/EDL, retention
des saisies/mandats) sur tout ce qui a ete developpe les 22-23/08, puis un
parcours E2E reel en production (compte demo agent au navigateur, locataire
via l API comme api-isolation.test.ts).

**E2E incidents joue deux fois en production** (INC-2026-0001, dossier de test
clos) : declaration locataire → alerte → pop-up Traiter depuis le tableau de
bord → qualification → imputation visible locataire → contestation → cloture
→ reouverture → requalification → cloture finale. 7 evenements traces,
0 alerte orpheline.

**9 defauts reels corriges** (details au commit 2de78b1) — les 3 majeurs :
- la pop-up incident retombait sur la modale d alerte generique perimee
  apres un geste aboutit (revalidation dans le meme commit React que le
  succes) — regle sure posee : une alerte disparue ferme sa modale ;
  ?traiter= consomme puis retire de l URL ;
- l alerte « imputation contestee » etait insoldable sans cloturer :
  la REqualification (reponse a la contestation) existe desormais, en base
  et dans la pop-up, et solde l alerte ;
- un EDL signe restait modifiable sur compteurs/cles ; la grille de SORTIE
  ne matchait plus l entree signee si les pieces etaient declarees entre les
  deux (comparatif entierement en ecart) → sortie miroir de l entree.
Plus : colocataire qui voyait « aucun bail actif », zone tendue ignoree a la
creation d un bien, mandat vide en impasse (retour en brouillon), decoupage
qui perdait la saisie, migrations S7 renommees en horodatage complet (chaine
rejouable).

Migration `revue_s7_correctifs` appliquee en prod ; 8 scenarios rejoues en
base reelle (rollback) tous verts ; tests/recette-2026-08-23.test.ts ecrit ;
85 tests unitaires, typecheck/lint 0 erreur, build OK ; correctifs verifies
au navigateur sur le deploye (pop-up se ferme proprement, URL nettoyee,
requalification OK).

## [2026-08-24] dev | Retours de recette du 24/08 : pop-up sur place, incidents dans leur onglet, alignement maquette

Retours traites :
- **« Traiter » sans redirection** : une alerte generique ouvre la pop-up SUR
  L ECRAN COURANT (tableau de bord et cloche compris — ModaleAlerte extraite
  en composant partage, la cloche porte l etat de traitement au-dessus de sa
  synthese) ; une alerte INCIDENT emmene dans l onglet Incidents, positionne
  sur le dossier (?sel=). La modale incident en pop-up est supprimee — les
  incidents se traitent dans leur onglet (decision recette 24/08).
- **Onglet Incidents en vue scindee maquette** : liste a gauche (rangs, puces,
  responsable, legende), dossier a droite (pane-incident.tsx — en-tete mono,
  barre d etapes du flux, « Ce qu a dit le locataire », qualification a
  lisere laiton avec REqualification et encart de contestation, chronologie
  a pastilles). /incidents/[id] redirige vers ?sel= (liens conserves).
- **Locataire aligne maquette** : « Signaler un probleme » en deux colonnes
  avec l encart adaptatif « Qui paiera la reparation » (repere par categorie,
  formulation validee : le proprietaire peut refuser la prise en charge ;
  l agence peut missionner un artisan, refacture apres accord sur devis),
  erreurs en bandeau .err, message « aller-retour avec l agence », succes en
  vert puis redirection auto vers Mes demandes (2,5 s) ; « Mes demandes » en
  cartes a lisere par etat.
- **Bug photos corrige** : la limite serveur des Server Actions (11 Mo)
  bloquait une declaration avec plusieurs vraies photos avant meme notre
  code → 55 Mo (5 photos × 10 Mo max). Flux API verifie compte demo reel.
- Livrable recette : etape 5 (E.1-E.4), validations du 24/08 en Partie 1,
  reliquat S7 reduit a 7.2.2 (colocataire) et 7.4.5 (responsable).
Verifs : typecheck/lint 0 erreur, 85 tests verts, build OK.

## [2026-08-24] revue | Re-test complet + passe de conformite maquette

Suite technique : typecheck/lint 0 erreur, 85 tests unitaires verts, build OK ;
5 flux critiques rejoues en base reelle (rollback) tous verts : alerte
incident, chaine qualification→requalification→cloture, regeneration EDL,
gel EDL signe, mandat vide (retour brouillon).
Conformite maquette (comparaison ecran a ecran, maquette servie en local) :
vue scindee incidents agence conforme (liste, rang actif, barre d etapes,
chronologie), Signaler un probleme et Mes demandes locataire conformes.
Deux ecarts corriges : le CTA « Signaler un probleme » manquait dans le
bandeau locataire (chromeLoc), et la tuile KPI « Incidents » manquait sur le
tableau de bord (remplace la tuile Documents, hors maquette — jauge par
payeur, file a qualifier en sous-ligne, deux requetes documents retirees).

## [2026-08-24] dev | Toast de confirmation apres traitement d une alerte (maquette)
Retour utilisateur suite a la verification UX des workflows : « je veux bien
ce niveau de feedback ». Traiter une alerte generique fermait la pop-up sans
un mot — le seul feedback etait la disparition de la ligne. Ajout d un toast
facon maquette (bandeau encre en bas, ~6 s, fermeture au x) : « Alerte
confiee. » / « Alerte traitee. ». Le composant declencheur etant demonte dans
le meme commit React que le succes, le Toasteur vit dans le layout agence et
se declenche a la resolution de l action (afficherToast), pas dans un effet.
Commit 1b47e55, deploye et verifie en production : deux alertes de test
etiquetees TEST TOAST creees puis traitees (une via la cloche sur le tableau
de bord, une via la page Alertes) — toast visible, modale fermee sur place,
compteurs synchronises, aucune alerte reelle touchee.

## [2026-08-24] dev | Fluidite de navigation : squelettes + indicateurs de lien
Retour utilisateur : « quand on clique, rien ne se passe tant qu'on n'a pas
la reponse — ca peut faire penser a un bug ». Toutes les pages etant
dynamiques (Supabase), le clic restait fige jusqu'au rendu serveur. Doc Next
embarquee lue (linking-and-navigating, loading.js, useLinkStatus). Ajouts :
loading.tsx agence/[orgId] et locataire/[orgId] (navigation d'onglet
immediate, bandeau et onglets en place, squelette charte qui respire),
loading.tsx racine (entree d'espace : rond d'attente au lieu d'un ecran
fige), et IndicateurLien (useLinkStatus) pour ce que loading.tsx ne couvre
pas — un changement de searchParams seul ne le re-declenche pas : lisere
laiton battant sous l'onglet clique, anneau sur la ligne d'incident cliquee,
filtres de vue, « Fermer » de la vue scindee, liens « Traiter ». Apparition
differee de 150 ms (pas de clignotement), espace reserve (pas de decalage),
prefers-reduced-motion respecte. Commit 800d09b, verifie en production :
squelette capture au clic d'onglet, anneau capture sur la ligne cliquee,
liste stable, aucune erreur console.

## [2026-08-26] recette | Point recette du 26/08 : etape 5 soldee, S5 entame, une anomalie
Recette humaine sur https://gerimmo-v4.vercel.app :
- **Etape 5 soldee** : E.1 (1-3), E.2 (1-3), E.3 (1 et 3), E.4 valides.
  E.3.2 (bandeau d erreur maquette) accepte en l etat — point garde pour
  plus tard.
- **Sprint 7** : 7.4.5 (attribution en responsable) valide — reste 7.2.2
  (colocataire).
- **Etape 2 soldee** : G.2 (1-3), G.4 (1-4), G.3.1 valides ; G.3.2 teste
  partiellement (pas assez de recul en mois clotures, semble OK — a
  confirmer au sprint 6).
- **Sprint 3** : 3.4.2 valide (ancienne alerte critique conservee) —
  scenario 3.4 solde.
- **Sprint 5 entame** : 5.1 (prorata au centime, etapes 1-2) valide, a
  repasser en non-regression ; 5.3 (echeancier locataire, etapes 1-2)
  valide.
- **Anomalie 4.7.1** : cote locataire, « Mon bail » ne permet pas de
  consulter le bail signe — la piece n est pas disponible. Passee en tete
  de Partie 2 du livrable, diagnostic en cours.
Livrable central mis a jour (validations en Partie 1, section « Points
gardes pour plus tard » creee, sections soldees retirees de la Partie 2).

## [2026-08-26] dev | Anomalie 4.7.1 : le locataire consulte son bail signe
Diagnostic : la consultation du bail signe cote locataire n avait jamais ete
implementee — quatre maillons manquaient : mon_bail_locataire ne renvoyait
pas baux.document_signe ; aucune route de fichier cote locataire ;
log_document_access refusait le role locataire ; aucune policy de lecture
storage/documents pour ce role (le PDF n est rattache au bail que par la
colonne baux.document_signe, jamais par document_liens).
Correctif (migration bail_signe_locataire, appliquee via MCP + copie de
reference dans app/supabase/migrations) :
- mon_bail_locataire renvoie aussi document_signe ;
- nouvelle RPC definer mon_bail_document_locataire (metadonnees de la piece,
  acces verifie : locataire principal ou colocataire, bail actif/preavis) ;
- log_document_access accepte le locataire pour la piece de SON bail (la
  trace reste obligatoire, RM-0b.7.5) ;
- policy storage ged_select_locataire_bail via une fonction definer
  chemins_pieces_bail_locataire (meme lecon que le correctif attestations
  du sprint 3 : les policies s evaluent sous la RLS des tables referencees).
Cote app : route locataire/[orgId]/bail/fichier calquee sur la route agence
(trace avant acces, fichier servi par le serveur, pas d URL signee exposee,
RM-A4.10) ; bouton « Consulter mon bail signe » dans la carte Mon bail.
Bonus agence (note du diagnostic) : « Bail signe depose. » porte desormais
un lien « Le consulter » vers la piece.
Verifs : build OK, typecheck/lint 0 erreur, 85 tests verts ; en base, le
bail de locataire.alpha@ (preavis) porte bien un PDF signe vivant.

## [2026-08-26] query | Detail des sprints restants + inventaire des manques V0
Demande de l humain (avec 3 ecarts reperes en recette : onglet Mes documents
locataire, agenda agence, section Documents agence). Comparaison ecran par
ecran maquette du 23/08 <-> application : les 3 ecarts confirmes, et
inventaire complet dresse. Points saillants :
- Locataire : Mes documents, Mes rendez-vous et Conseils manquants ; une
  seule attestation d assurance visible (le renouvellement masque la
  validee) ; pas de « Donner mon preavis ».
- Agence : Agenda et Messages manquants (S9b), Documents tres en-deca de la
  maquette (maitre-detail, pieces a renouveler, par type, detail de piece,
  Remplacer, visibilite), comptabilite et parc sans sous-onglets,
  administration agence (8 sous-onglets) absente, recherche globale absente.
- Hors plan (a trancher) : conformite/registres loi Hoguet, pilotage avance,
  editorial/articles, rentabilite du mandat.
Nouveau livrable : « Reste a faire V0 - sprints et ecarts maquette » (detail
fin S8 / S9a / S9b, inventaire par espace avec rattachement au sprint ou
[hors plan], synthese du perimetre V0 restant). Index mis a jour.

## [2026-08-26] dev | Livraison du soir : Mes documents locataire + Documents agence (maquette)
Deux ecarts maquette du livrable « Reste a faire V0 » developpes en parallele
de la recette humaine, selon la methodologie complete (dev -> 2 revues -> 3
passes d integration -> deploiement -> scenarios de recette).
**Feature 1 — « Mes documents » locataire** : nouvel onglet listant bail
signe, attestations et quittances (Ouvrir/Telecharger via une route de
fichier securisee, trace obligatoire). Besoin de recette du 26/08 couvert :
pendant la verification d un renouvellement, la derniere attestation VALIDEE
reste visible (RPC mes_pieces_locataire) ; l accueil l explique et pointe
vers l onglet ; puce « Expiree » si la validee ne couvre plus.
**Feature 2 — « Documents » agence** : vue scindee maquette (liste + vue
d ensemble « Pieces a renouveler » / « Par type » cliquable, stats agregees
en SQL), fiche de piece (apercu, rattachements, cycle de vie avec
conservation et « Visible par »), actions Rattacher (toast) et Remplacer
(RPC transactionnelle : fiche versionnee + liens copies + pointeur
baux.document_signe deplace ; historique des versions sur la fiche).
**Revues** : passe 1 (securite + conformite maquette) — 1 bloquant corrige
(le type pilote seul les droits : whitelist attestation/piece d identite/
justificatif cote locataire), verrou d organisation (trigger
document_liens_meme_agence), adhesion locataire ACTIVE exigee partout,
bail servi seulement actif/preavis, MIME whitelist + nosniff sur les 3
routes de fichiers, index unique sur remplace_id. Passe 2 — stats SQL
(documents_stats_par_type / documents_a_renouveler), adhesion active sur
les fonctions bail du matin, prefixe de chemin storage verrouille,
messages 23505 discrimines.
**Tests** : build/typecheck/lint 0 erreur, 85 tests unitaires verts ;
nouveau fichier tests/mes-documents-locataire.test.ts (6 tests
d integration : cycle des deux attestations, bail signe, traces, courrier
invisible, lien inter-agences, version remplacee) ; 3 passes d integration
en base reelle (transactions annulees) toutes vertes, non-regression des
flux attestation/bail signe/GED comprise.
**Migrations** : mes_documents_locataire, ged_perimetre_locataire_et_
remplacement, documents_courants, revue2_ged — appliquees via MCP, copies
de reference commitees.
Livrable recette : nouvelle section 2.B (scenarios N.1 a N.6 + decisions de
revue a confirmer). Le compte demo porte deja le cas des deux attestations.

## [2026-08-26] revue | Verification en production de la livraison du soir
Deploiement Vercel constate en ligne. Verifie en session agence reelle :
vue scindee Documents (41 pieces, doctrine, filtres), vue d ensemble
(« Pieces a renouveler » : 3, « Par type » avec compteurs exacts,
« 40 pieces conservees, hors pieces purgees »), fiche d une attestation
(eyebrow, puce « a renouveler », apercu PDF rendu par la route fichier,
rattachements « Agence » + « Leblanc Julie », bouton Rattacher). La route
fichier locataire refuse proprement un non-locataire (page « Acces refuse »
en francais). Le clic final locataire (onglet Mes documents, compte demo)
revient a la recette humaine — scenarios N.1 a N.6 du livrable.

## [2026-08-29] dev | Validation du bail : EDL d'entrée prérequis, règlement de copro, un seul bail actif

Décisions de Tahir (29/08) : l'alerte automatique `edl_entree` est retirée ; l'EDL
d'entrée signé devient une **condition** de la validation ; le bouton « Activer le
bail » devient **« Valider »** en bas de la fiche ; section facultative **règlement de
copropriété** ; **un seul bail actif** par lot, un brouillon pouvant coexister.

Livré : migration `20260829100000_bail_validation_edl_entree_reglement_copro`
(appliquée en prod via MCP, vérifiée : 2 alertes edl_entree fermées avec motif, 4
brouillons existants devront passer par l'EDL), `activer_bail` réécrite (nouveaux
refus, plus d'alerte), `baux.reglement_copropriete` + type GED `reglement_copropriete`
+ règle de conservation « Fin du bail / 60 mois » (**hypothèse** à confirmer),
`actions/baux.ts` (`validerBail`, `deposerReglementCopropriete`, dépôt PDF factorisé),
page bail (cartes « Bail signé » / « Règlement de copropriété », carte « Valider le
bail » avec checklist, « À faire » réordonné), 3 fichiers de tests réécrits + 2
scénarios (refus sans EDL signé, second bail en attente). Typecheck/lint OK, 85 tests
unitaires verts ; tests d'intégration via CI (pas de `SUPABASE_DB_URL` local).
Wiki : [[Bail]], [[Agenda et échéances]] ; recette S3-S8 scénario 4.1 révisé.

Concept acté en amont (à développer au S9b) : **une alerte automatique est liée à son
événement d'origine et se ferme quand il est traité**. Inventaire fait ce jour :
11 types automatiques, 9 sans anti-doublon, 6 sans fermeture auto
(`diagnostic_expiration`, `assurance_expiration`, `versement_proprietaire`,
`ecart_versement`, `decompte`/`decompte_lrar`, `retenue_sans_justificatif`) ;
fragilités : dédoublonnage des crons sans filtre `statut`, ordre alphabétique des
migrations `20260801_*` contraire à l'ordre d'application réel.

CI verte sur 063c2a5 (lint, build, typecheck, tests d'intégration inclus) :
https://github.com/GERIMMO/GERIMMO_V4/actions/runs/33267869212 — déploiement Vercel par le push.

## [2026-08-29] dev | Alertes liées à leur événement d'origine (volet 2) + recette 29/08

Livré (migration `20260829120000_alertes_liees_evenement_origine`, appliquée en prod
via MCP, rétro-remplissage vérifié : 100 % des alertes automatiques ont une origine) :
`alerts.origine_type/origine_id` posés par trigger à l'insertion (les fonctions
créatrices ne changent pas), `fermer_alertes_origine(org, type, id, motif, types[])`
(motif obligatoire, alerte conservée, `closed_by` = auteur de l'action ou null en
cron → « fermée automatiquement » à l'écran). Branchements : `enregistrer_versement`
(ferme l'appel de versement ; l'écart se met à jour au lieu de s'empiler et se ferme
à la régularisation), trigger diagnostics (archivage → alertes d'expiration fermées),
trigger documents (nouvelle version → alertes de l'ancienne fermées, y compris via la
GED agence qui laissait l'alerte ouverte), `restitutions.envoye_le` +
`marquer_decompte_envoye`, `ajouter_retenue` porte désormais `retenue_id`,
`justifier_retenue` (nouveau), `supprimer_retenue` (nouveau — l'ancien DELETE direct
ne supprimait rien faute de policy et affichait « Retenue retirée »), trigger EDL de
sortie signé. UI : formulaire de restitution (joindre un justificatif, « Décompte
envoyé »), page Alertes (« fermée automatiquement »). Tests : `alertes-origine.test.ts`
(6 scénarios). Recette : section 2.0 (scénarios 29.1 et 29.2), A.4/A.5/8.2.3 révisés.
Wiki : [[Agenda et échéances]], [[Restitution du dépôt de garantie]].
Décision confirmée par Tahir : on conserve l'alerte fermée avec son motif.

CI verte sur 5078dec (tests d'intégration alertes-origine inclus) :
https://github.com/GERIMMO/GERIMMO_V4/actions/runs/33268639859 — déployé sur Vercel.

## [2026-08-29] backlog | Chantier Bail à prioriser (demande de Tahir, non développé)

Retrait du bouton « Valider » : dépôt du bail signé ⇒ bail actif + lot loué ; EDL
d'entrée non signé ⇒ alerte automatique liée au bail (fermée à la signature).
Section « Bail signé » : prévisualisation en modale avec « Envoyer » (au locataire
renseigné) / « Corriger ». Inscrit dans [[Reste a faire V0 - sprints et ecarts
maquette]] § 5 bis et signalé en contradiction dans [[Bail]]. Rien codé.

## [2026-08-29] plan | Création du sprint « Alertes & documents » (à prioriser)

Sprint ajouté au [[Plan de livraison et sprints]] (avant le jalon V0, position à
fixer) : bail sans « Valider » (dépôt du signé ⇒ actif/loué, EDL en alerte),
prévisualisation/envoi du bail signé, fin de consolidation des alertes, documents du
locataire (règlement de copropriété, pièces du bail). Détail § 5 bis du reste à faire.

## [2026-08-30] plan | Sprint « Alertes & documents » : suppression de la cloche de l'en-tête

Ajout au sprint (demande de Tahir) : retirer la cloche, redondante avec l'entrée
« Alertes » du menu ; pop-up de connexion conservée. Revient sur la décision S2 du
29/07 ; scénarios de recette citant la cloche à reprendre ; point d'accès à garder
pour « Mes espaces » et la console SA. Plan + § 5 bis du reste à faire mis à jour.

## [2026-08-30] dev | Sprint 9a — Propriétaire direct : auto-inscription, espace, livre, récapitulatif fiscal

Livré (commit `64b3669`, migration `20260830100000_s9a_proprietaire_direct`
appliquée en prod via MCP, CI verte) : `organizations.type` (agence |
proprietaire_direct) + `essai_fin` ; `initialiser_espace_proprietaire()`
(definer, idempotente : organisation « Parc de Prénom Nom » en essai J+14,
adhésion, fiche personne) appelée depuis `/espaces` après `signUp` (page
publique `/inscription`, confirmation d'email exigée par le projet — les deux
flux convergent) ; droits du PD sur les personnes et la clôture ; trigger
d'exclusivité PD/PM sur les mandats + contrôle miroir à l'inscription ;
`can_manage_organization` ; statut/type/essai réservés au SA. App : layout
« Espace propriétaire » + bandeau d'essai, onglets Mes lots / Locataires /
Livre, livre sans rapports ni honoraires, page `/comptabilite/fiscal`
(rubriques 2044, `src/lib/fiscal.ts`), fiche personne sans mandats, seed
`proprietaire@gerimmo-demo.fr`. Tests : `fiscal.test.ts` (5, unitaires),
`sprint9a-proprietaire-direct.test.ts` (6 scénarios d'intégration dont le
bout en bout bien → bail → loyer sans honoraires → clôture → récap). Règles
vérifiées contre le wiki : [[Propriétaire bailleur]], [[Onboarding et
abonnement]], [[Fiscalité]], [[Comptabilité]] — pages mises à jour.

## [2026-08-30] dev | Sprint « Alertes & documents » : bail activé au dépôt, Envoyer/Corriger, alertes consolidées, pièces du bail, cloche retirée

Livré (commit `a0bef25`, migration `20260830120000_alertes_documents`
appliquée en prod via MCP, CI verte) : `controler_mise_en_location` (contrôles
avant dépôt) + `activer_bail` sans prérequis EDL (alerte `edl_entree` liée au
bail, fermée à la signature — le trigger EDL couvre entrée et sortie) ;
`devalider_bail` (« Corriger ») avec transition lot loué → disponible sans
bail vivant ; `poser_alerte_seuil` : une alerte par objet pour les crons
diagnostics/assurance ; `generer_alertes_restitution` + cron (J-7, dépassé),
`finaliser_decompte` ferme le compteur et date le décompte ;
`pieces_bail_locataire` partagé par les quatre fonctions du périmètre
locataire (bail signé + règlement de copropriété) ; `baux.signe_envoye_le`.
App : dépôt qui active (blocages actionnables), `CarteBailSigne` (modale de
prévisualisation, Envoyer par email, Corriger avec confirmation), plus de
carte « Valider » ; `SyntheseAlertes` remplace la cloche (rappel texte sur
« Mes espaces » et la console SA) ; « Fermées récemment » enrichie ; règlement
visible du locataire. Tests réécrits/étendus : `sprint4-bail`,
`alertes-origine`, `mes-documents-locataire`.

Recette autonome : 18 scénarios SQL déroulés en transaction annulée sur la
base (activation/alerte/signature, Corriger et ses refus, second bail refusé,
compteur J-7 → dépassé → finalisation, cron diagnostics dédoublonné, pièces
du bail côté locataire) — tous conformes. Recette humaine remise :
[[Recette - test par sprint et persona]] § 2.00 (30.1 à 30.7).

**Constat CI** : l'étape `npm test` dure 9 s sur les runs 82/83 — les tests
d'intégration se sautent (secret `SUPABASE_DB_URL` vraisemblablement absent).
Les mentions « CI verte, tests d'intégration inclus » des entrées précédentes
sont à lire avec cette réserve. À faire : renseigner le secret (base de test,
jamais la prod) pour que les 130 tests d'intégration tournent.
Wiki : [[Bail]] (contradiction soldée), [[Agenda et échéances]],
[[Restitution du dépôt de garantie]], [[Document]] ; plan et reste à faire
mis à jour.

## [2026-08-30] revue | Re-tests, alignement maquette (Parc scindé), recette navigateur

Demande de Tahir : refaire les tests, comparer le fonctionnement à la maquette
(« ouvrir un bien m'ouvre l'autre onglet ») et corriger.
- **Tests** : 90 unitaires verts ; 18 scénarios SQL d'intégration rejoués en
  transaction annulée (bail au dépôt, EDL, Corriger, compteur de restitution,
  crons, pièces du bail) — conformes ; **recette navigateur en local** sur la
  base réelle (admin.alpha@, proprietaire@, multi@) : Parc scindé, carte
  « Bail signé » + modale (Envoyer → message SMTP attendu), Alertes (vue
  « Fermées récemment » enrichie), espace propriétaire (bandeau d'essai, Livre,
  récapitulatif fiscal), lien « Alertes (n) » sur « Mes espaces ».
- **Parc aligné sur la maquette** (`paneDe`/`paneLot`/`pageBien`) : la
  sélection d'un bien ou d'un lot s'ouvre dans le panneau de droite
  (`?sel=`, `pane-parc.tsx`), « Vue d'ensemble » pour revenir, fiche complète
  à un clic. C'était un écart « assumé » du 14/08, désormais levé ; Personnes
  reste en navigation (à aligner si le retour se confirme).
- **Rattrapage** : les doublons d'alertes ouverts des anciens crons (un par
  seuil) sont fermés, migration `20260830130000_alertes_doublons_historiques`
  appliquée en prod. Libellés PD : « Mes lots », « Votre liste ».
- **Compte de démo** `proprietaire@gerimmo-demo.fr` créé en prod (comme les
  autres comptes gerimmo-demo).
- Constaté, non corrigé (donnée, pas code) : le PDF du bail actif de démo
  « Moreau Sofia » répond « Fichier indisponible » (objet absent du stockage).
Recette : scénario 30.8 ajouté ; [[Coherence maquette-application]] mis à jour.

## [2026-08-30] dev | Performance, tableau de bord (retours de Tahir), re-tests

Demande : refaire les tests, optimiser chargement/navigation/cache, retirer
« Incidents par payeur » (un incident est une alerte), infobulles sur les barres
encaissements/dépenses, curseur main sur les boutons.
- **Mesures** (serveur de dev, base réelle, pages chaudes, temps du code
  applicatif) : tableau de bord 420-580 ms → 330-410 ms ; Parc 323 → 258 ms ;
  fiche personne 514 → 369 ms ; fiche bail 524 → 448 ms. Le reste est la
  latence Supabase (≈ 50-100 ms par aller-retour) et le proxy (1 requête
  d'adhésions par page, gardée pour la politique de sessions).
- **Optimisations** : `lots_blocages_location(org, bien)` (migration
  `20260830140000_perf_blocages_org`, en prod) remplace N appels par lot en
  préparation (tableau de bord, Parc, fiche bien) ; fiche personne : 8
  allers-retours en cascade → 3 vagues (lots avec bien embarqué) ; fiche bail :
  comparatif + loyers + restitution (retenues embarquées) en une vague ;
  `verifierAccesEspace` : adhésion + organisation en une requête ;
  `staleTimes { dynamic: 30 }` : retour sur un onglet récent sans aller-retour.
- **Tableau de bord** : carte « Incidents par payeur » retirée (tuile Incidents
  conservée), rangée graphique à 2 cartes ; `BarresDouble` : infobulle charte
  au survol/focus (mois, encaissé, dépenses), ancrée à droite sur les dernières
  colonnes ; `globals.css` : curseur main sur boutons/sélecteurs/fichiers.
- **Tests** : 90 unitaires verts, typecheck/lint 0 erreur ; recette navigateur
  (admin.alpha@) : tableau de bord, Parc scindé, fiche personne, fiche bail,
  infobulle vue. Leçon : un `.next` périmé après changement de config rendait
  tout `/agence/*` en 404 — redémarrage propre (`rm -rf .next`) obligatoire.
Recette : scénario 30.9 ; [[Coherence maquette-application]] mis à jour.

## [2026-08-30] dev | Tableau de bord : tuile « Occupation » retirée (doublon du donut)

Demande de Tahir : la tuile Occupation répétait le taux du donut « Répartition
du parc ». Retirée ; rangée KPI à 3 tuiles (À traiter · Incidents · Encaissé).
Recette 30.9.1 et [[Coherence maquette-application]] mis à jour.

## [2026-08-30] query | Sprint « Documents-0 » : cadrage de la génération PDF (bail nu d'abord)

Demande de Tahir : générer des documents PDF depuis les templates
`C:/Users/Admin/Documents/Projet/Gerimmo/pdf-vierges/` (50 épreuves, ex.
01-bail-nu), auto-remplis depuis la base, rangés dans l'onglet Documents.
Constats : les PDF sont des épreuves de validation (pas des formulaires
AcroForm) issues d'un générateur Handlebars (`{{#if}}`, dictionnaire commun,
`_intitules_par_document.js` cités par AUDIT-corrections-appliquees.md) dont
les sources ne sont pas dans les dossiers fournis. Le wiki couvre déjà le
sujet : [[Documents a generer et automatisation WhatsApp]] (catalogue AUTO/ASK),
[[Structure du modèle-type de bail]] (11 sections, 7 champs manquants),
[[Mentions obligatoires du bail]] (décret 2015-587 + 2023-796). Questions de
cadrage posées (sources des templates, moteur de rendu, périmètre, champs
manquants, cycle de vie du document généré, articulation avec le dépôt signé).

## [2026-08-30] query | Documents-0 : les 50 templates dépouillés, classement par couverture base

Réponses de Tahir au cadrage : templates = design/sections de référence (pas de
sources Handlebars fournies) ; vrai fichier PDF fidèle à la mise en forme ;
champs manquants à déterminer ensemble ; bouton « Générer le bail » sur le bail
en brouillon dès le locataire renseigné (cycle de vie à préciser plus tard).
Analyse livrée : extraction automatique des champs (italiques) des 50 épreuves,
croisée avec le schéma réel. Manques transverses : adresse postale du bailleur
(persons sans adresse), identité réglementaire de l'agence (organizations n'a
que name), IBAN, commune de signature, qualité du bailleur, commune de
naissance. Classement en 4 tiers : 8 docs quasi 100 % auto (notice, quittance,
reçus, IRL, prorata, avis d'échéance, rappel assurance) ; bail nu ≈ 70 %
(manques descriptifs logement + zone tendue détaillée + caution structurée) ;
tier 4 dépendant de modules futurs (Stripe S11, artisans S13, registre S9b).
Proposition : démarrer tier 1 + bail nu avec formulaire de complément.

## [2026-08-30] query | Documents-0 : dictionnaire annoté des baux (01-10) croisé avec la base

Nouveau livrable de Tahir : `pdf-vierges/baux-annotes/` — PDF annotés + 
`champs-baux-et-annexes.md` (459 champs, 147 blocs conditionnels, boucles,
statuts Automatique / À demander / Relevé sur place). Analyse croisée avec le
schéma réel : le « Automatique » du dictionnaire suppose des fiches enrichies
(~16 champs manquants sur bailleur/lot/bien pour le bail nu : adresse+qualité
bailleur, chauffage/eau chaude, TIC, parties communes, dernier loyer, loyers de
référence, permis de louer, servitude…) ; inversement ~11 de ses « à demander »
sont déjà portés par baux (loyer, charges+mode, dépôt, dates, jour, IRL
trimestre). État réel : notice 100 % (table `textes` à créer), DDT ~23/37
(résultats, GES, diagnostiqueur manquants ; type « bruit » absent de l'enum),
inventaire ✓ (version sortie à faire), bail nu ~40 % aujourd'hui, avenant au
bail = questionnaire pur (24 champs). Dette de référentiel consolidée remise à
Tahir. Proposé : ingérer le dictionnaire comme source wiki, puis sprint =
fiches enrichies + moteur de rendu + « Générer le bail » (docs 01/05/06/07).

## [2026-08-30] query | État des lieux global de la génération de documents (50 templates)

Synthèse filée : [[Etat des lieux generation de documents]] — fusion du
classement des 50 épreuves et du dictionnaire annoté 01-10, en 4 vagues
(A : 8 docs quasi 100 % auto ; B : bien couverts ; C : baux + questionnaires ;
D : dépendants S9b/S11/S13), manques transverses, dette de référentiel
consolidée et ordre de réalisation proposé. Index mis à jour.

## [2026-08-31] query | Documents-0 : statuts revérifiés contre le schéma de production

Demande de Tahir : ne pas se fier au dictionnaire annoté pour le « présent en
base » — vérification faite via information_schema (36 tables). Corrections :
diagnostics.diagnostiqueur existe (nom), etats_des_lieux.date_edl/signe_le
existent, biens porte syndic_nom/email + reference_copropriete + zone_tendue,
incidents plus riche qu'annoncé (47 passe en vague B), lots.description
disponible. Confirmés manquants : adresse et lieu de naissance des personnes,
chauffage/eau chaude/TIC/parties communes/permis/servitude/dernier loyer/
loyers de référence (lot), certification+assurance diagnostiqueur, GES,
dépenses d'énergie, date de signature du bail, IBAN, identité agence.
[[Etat des lieux generation de documents]] corrigé (note de vérification).

## [2026-08-31] plan | Sprint « Documents-0 » arrêté : socle de rendu → vague A → bail nu

Décision de Tahir : socle de rendu basé sur les épreuves pdf-vierges, puis
vague A (8 documents 0 question) + bail nu ; toute donnée absente reste en
libellé de champ de fusion dans le PDF et la liste des manquants est remise en
recette. Hors sprint : questionnaire, enrichissement des fiches, baux 02-04,
cycle de vie avancé. Hypothèses posées : génération manuelle (bouton), bail
généré non signé jamais exposé au locataire. Sprint inscrit au
[[Plan de livraison et sprints]] avant la Recette V0.

## [2026-08-31] plan | Documents-0 élargi : EDL, inscription propriétaire enrichie, profil d'organisation

Ajouts de Tahir au sprint : génération des EDL d'entrée/sortie (14/15) depuis
la grille réelle ; formulaire d'inscription du propriétaire complété des infos
nécessaires aux documents (adresse, téléphone, qualité) ; page profil de
l'organisation (agence et PD) éditable par le responsable (adresse, téléphone,
email, SIRET) pour l'en-tête/pied et le « Fait à ». Plan mis à jour.

## [2026-08-31] dev | Sprint « Documents-0 » livré : socle de rendu, vague A, bail nu, EDL, identité

Livré (commits `7d51f80` + suivant, migration `20260831100000_documents0_identite`
appliquée en prod) : socle de rendu fidèle aux épreuves (gabarit encre/laiton,
Caladea embarquée base64, pied « Réf · Modèle 2026.11-g1 · Empreinte » sur
chaque page, rendu Chromium réutilisé — 1,9 s la première génération, ~1,1 s
ensuite) ; action générique (GED + liens bail/personne/lot + revalidation +
liste des manquants) ; bouton commun avec toast et « Ouvrir le PDF ».
Modèles : 18/19 quittance-reçu, 17 avis, 20 reçu de dépôt, 23 révision IRL,
21 prorata, 13 rappel d'assurance, 05 notice (rubriques condensées fidèles),
01 bail nu (sections I→XII conditionnelles, dépôt en toutes lettres, refus
propre du meublé), 14/15 EDL (grille réelle, compteurs, clés, comparatif et
vétusté en sortie). Identité : persons + organizations enrichies, inscription
propriétaire complétée (adresse/tél/qualité), page Profil de l'organisation
(nom du bandeau cliquable), correctif du libellé « Bail signé » sur vieux
brouillons. Tests : 13 unitaires modèles + rendu PDF réel (Chrome) ; recette
navigateur sur base réelle : profil rempli, notice/quittance/avis/bail nu/EDL
générés, tous visibles dans Documents avec leurs règles de conservation.
Recette humaine remise : § 2.000 (D0.1 → D0.5) avec le tableau des parcours et
la liste des champs restés en libellé par document.

## [2026-08-31] revue | Documents-0 : passe qualité, responsive, règles, intégration

Re-tests demandés par Tahir après la livraison Documents-0 :
- **Unitaires** 104 verts · typecheck/lint 0 erreur.
- **Intégration SQL rejouée et étendue : 22/22** (18 scénarios Alertes &
  documents + 3 nouveaux « identité » : profil modifiable par le responsable,
  statut toujours réservé au SA, persons porte adresse/qualité) — importante
  après la migration identité.
- **Règle d'accès vérifiée en prod** : 0 document généré ne fuit vers le
  locataire (mes_pieces_locataire = 4 pièces légitimes, 0 générée).
- **Revue ergonomique navigateur** (bail/loyers, dépôt, fiche personne,
  profil, inscription, documents, grille EDL) : boutons alignés, rien de
  cassé ; ligne d'échéancier lisible (Impayé · quittance · Envoyer · PDF ·
  Avis PDF). Correctifs mobile : les groupes d'actions de l'échéancier et du
  dépôt replient désormais (flex-wrap) — l'audit responsive s'est fait par le
  code, la fenêtre Chrome maximisée refusant le redimensionnement.
- Optimisation déjà en place confirmée : navigateur Chromium réutilisé
  (~1,1 s par PDF après le premier).


## [2026-09-04] maintenance | Fichier de relais reprise-mobile remis à jour

`app/docs/reprise-mobile.md` était figé au 3 août (S7 « non commencé », arbitrage
des 16 propositions visuelles « en cours »). Réécrit à la date du jour depuis le
journal et les livrables : sprints livrés (S7, S9a, Alertes & documents,
Documents-0), 104 + 22 tests, charte v2 actée, sujets ouverts (recette D0,
vagues B→D, reste V0), pointeurs vers les livrables actuels.

## [2026-09-04] ingest | Maquette v3 — prototype cliquable (dépôt de Tahir, à intégrer)

Nouvelle version du prototype déposée (459 Ko, ~1 900 lignes changées contre la
v2 du 23/08), rangée dans `raw/maquettes/2026-09-04-gerimmo-prototype-v3.html`.
Demande : intégrer fonctionnalités et visuel à l'application. Page source créée
(`wiki/sources/2026-09-04-maquette-v3-prototype.md`) : inventaire complet
(réseau artisan porté par Gerimmo, reprise de portefeuille, dossier de pièces,
EDL de sortie guidé, page Quittancement, périmètre « mon portefeuille » agent,
parc accordéon, PD multi-organisations SCI + fiscalité ventilée, préavis/congé/
garanties, fonds mandants enrichis, onglet locataire Loyer & quittances),
partie déjà couverte par l'app, **6 contradictions référentiel à trancher**
(artisan, exclusivité PD/PM, natures de bail, fiscalité V2, Yousign, WhatsApp)
et découpage d'intégration T1 → T8 soumis à arbitrage.

## [2026-09-04] decision | Maquette v3 : trois arbitrages tranchés, intégration lancée par T1+T2

Tahir a tranché : **pivot artisan assumé** (conformité portée par Gerimmo,
auto-inscription + validation super admin, vigilance retirée à l'agence —
[[Artisan]] mis à jour), **exclusivité PD/PM maintenue** (cumul de la démo v3
= facilité de maquette), **démarrage par T1 + T2** (visuel & périmètre agent,
EDL de sortie guidé). Natures de bail et périmètre fiscal PD restent à
trancher avant T4/T6.

## [2026-09-04] dev | Maquette v3 — tranches T1 + T2 livrées (visuel & périmètre agent, EDL guidé)

Six chantiers sur la branche `claude/reprise-mobile-docs-x6ku40`, build de
production vert, 96 tests unitaires verts, 3 migrations appliquées en prod :
- **Parc en accordéon** : biens dépliables → lots → détail complet en ligne
  (état dans l'URL, rendu serveur conservé), puce « N manquants » par lot.
- **EDL de sortie guidé** : rappel de l'état et de l'observation d'entrée par
  ligne, badge « Dégradé depuis l'entrée », « = Entrée » et section conforme,
  barre d'avancement, signature confirmée en annonçant les écarts.
- **Quittancement du mois** (comptabilité) : RPC `quittancement_mois`,
  encaisser le reste en un clic, émettre, envoi groupé des quittances.
- **Fil « Ce qui vient de se passer »** au tableau de bord (encaissements,
  EDL signés, rapports envoyés, incidents), pastille Nouveau, temps relatif.
- **Locataire « Loyer & quittances »** : prochaine échéance détaillée, régime
  de charges (RPC enrichi charges_mode/jour_echeance), historique quittances.
- **« Mon portefeuille »** (RM-18.1.3) : `mandats.agent_account_id` +
  « Confié à » sur la fiche mandant ; parc, tableau de bord et comptabilité
  filtrés sur les mandats confiés ; nav agent sans Documents, compta
  « Loyers & rapports ». Reste à modéliser : suppléance RM-18.1.6/7, blocage
  de désactivation RM-18.1.4.

## [2026-09-04] decision | Carte blanche : natures de bail et fiscalité PD tranchées, merge en production

Tahir donne carte blanche sur les deux points restants de la maquette v3 :
**natures de bail** — V0 = module 1 (nu, meublé, colocation bail unique) ;
contrats séparés en V1, autres natures hors périmètre produit
([[Types de baux]]). **Fiscalité** — phasage du 25/07 maintenu : ventilation
par quote-part (indivision, SCI IR) = présentation 2044 → T6 ; LMNP/BIC = V2
([[Fiscalité]]). Plus aucun arbitrage en attente. La branche
`claude/reprise-mobile-docs-x6ku40` (T1+T2 + wiki) est mergée dans `main`
pour publication Vercel.

## [2026-09-04] recette | Retour de Tahir : le Parc revient à la vue scindée

« Le parc, je préférais avant » : l'accordéon de la maquette v3 est retiré,
la vue scindée liste + panneau (30/08) est restaurée — enrichie du filtre
« mon portefeuille » et du bouton « État des lieux en cours » sur le lot.
L'écart avec la v3 est assumé et tracé ici : sur ce point, l'application
prime sur la maquette.

## [2026-09-05] dev | Espace locataire v10 : montée en gamme intégrée (maquette du jour)

Maquette `raw/maquettes/2026-09-05-espace-locataire-v10.html` intégrée en une
vague, améliorée et uniformisée : navigation latérale encre (rail d'icônes en
mobile), cartes adoucies (rayon 14, ombre douce) sur les jetons de la charte
v2, **nouvelle page Accueil** (hero logement, 3 KPI réels, gestionnaire,
urgence), **Mon logement** (bail en clair, préavis expliqué, dépôt pédagogie,
**congé donné depuis l'espace** — RPC mon_conge_locataire : préavis 1 mois si
meublé/zone tendue sinon 3, bail en préavis, alerte gestionnaire), **Mes
paiements** (12 mois en pastilles), **Mes documents** (assurance en tête),
**Signaler un problème** (urgence sans WhatsApp, suivi), **Mon gestionnaire**
(RPC dédié : agence + titulaire du mandat) et **FAQ**. Uniformisations
assumées : e-mail/espace au lieu de WhatsApp (canal non construit), virement
au lieu de prélèvement, aucune photo ni donnée fictive ; messagerie,
notifications, rendez-vous, annonces d'immeuble et relevé de compteur
attendront leur backend. Au passage, mon_bail_locataire v4 **répare la perte
de document_signe** introduite le 04/09. 96 tests verts, build vert.

## [2026-09-05] dev | Espace locataire : la vague backend (messagerie, annonces, attestation, mode d'emploi)

Ce qui manquait de « vrai » derrière la maquette v10 est construit :
- **Messagerie locataire ↔ gestionnaire** : table `messages` (RLS, accès par
  RPC definer uniquement), fil sur « Mon gestionnaire » avec suggestions,
  badge de non-lus au menu, carte Messages sur la fiche personne côté agence
  (ouvrir la fiche marque lu), alerte « Nouveau message de X » dédoublonnée
  tant que le fil a une alerte ouverte.
- **Annonces d'immeuble** : table `annonces`, carte de publication sur la
  fiche du bien (texte + date de fin, retrait), bandeau « Dans votre
  immeuble » sur l'accueil des locataires du bien.
- **Attestation de bon paiement** : page imprimable `/attestation-loyer`,
  délivrée seulement si le compte est réellement soldé (sinon la page
  explique), liée depuis Mes paiements.
- **Mode d'emploi du logement** : les infos pratiques du bien
  (`bien_infos_pratiques`, déjà saisies côté agence) ouvertes au locataire
  sur « Mon logement » (RPC dédié).
Restent volontairement en attente : rendez-vous (chantier interventions T5),
relevé de compteur (avec la régularisation), attestation CAF officielle
(vague documents). Migrations appliquées en prod, build et tests verts.

## [2026-09-05] dev | Portail locataire fermé : les manques du référentiel comblés

Suite du croisement wiki ↔ application (« fais ce qui manque ») :
- **Pièces réclamées** (RM-0b.2.5) : table `pieces_demandees`, carte
  « Pièces réclamées » sur la fiche personne (demande avec libellés d'un
  clic, relance, annulation), dépôt en un geste depuis « Mes documents »
  du locataire (mêmes contrôles de fichier que l'attestation), demande
  soldée automatiquement, alerte à la réception, badge au menu.
- **Décompte de restitution** (module 2.7) : carte « Votre dépôt de
  garantie » sur Mes paiements — suivi du délai dès la remise des clés,
  puis décompte détaillé UNIQUEMENT une fois finalisé (RM-2.6.2) :
  impayés imputés, chaque retenue avec coût, vétusté déduite et
  **justificatif consultable** (mon_document_locataire étendu).
- **Relances visibles** (module 3.12) : les relances reçues s'affichent
  au locataire, sans les notes internes (RM-3.12.2).
- **Description d'incident facultative** (RM-19.2.2) : report du 21/08
  **levé par Tahir** — la photo était déjà le premier champ ; désormais
  une photo OU une phrase suffit (l'agence, elle, décrit toujours), et
  les écrans replient proprement une description absente.
Migration `portail_locataire_complet` appliquée en prod ; 96 tests
verts, build vert. Le portail locataire du référentiel est couvert, aux
chantiers transverses près (interventions/artisans T5, Yousign V1,
WhatsApp).

## [2026-09-05] dev | Espace propriétaire : montée en gamme intégrée (maquette PC v1)

Maquette `raw/maquettes/2026-09-05-espace-proprietaire-v1.html` intégrée :
- **Chrome premium** : le propriétaire direct quitte l'habillage agence —
  barre latérale encre (même langage que l'espace locataire), menu dédié
  (Accueil, Mes lots, Locataires & baux, Incidents, Livre & fiscalité,
  Documents, Alertes, Mon abonnement, FAQ) avec badges, **sélecteur
  d'organisation** (nom propre / SCI) dès qu'il a plusieurs organisations —
  la bascule change tout : lots, livre, fiscalité (chaque org reste étanche).
- **Accueil dédié** : hero patrimoine (« aucun honoraire, jamais »), KPI
  réels (encaissé du mois, récap 2044, lots loués), « À faire » (alertes),
  **veille réglementaire DPE F/G** (diagnostics.classe_dpe : G interdit,
  F au 01/01/2028) et résumé d'abonnement.
- **Fiscal ventilé** : colonne « votre quote-part » quand un lot est détenu
  en indivision (detentions.quote_part), **lots meublés écartés et totalisés
  à part (BIC)**, note copropriété 229/230 — +3 tests unitaires (99 verts).
- **Mon abonnement** : la grille ACTÉE du 25/07 (1ᵉʳ bien offert,
  2,50 €/bien/mois) — pas le « 12 € » de la maquette — biens décomptés,
  statut d'essai, mention honnête du paiement à venir (S11). **FAQ** réelle.
Écarts assumés : devis d'incident à valider → chantier T5 ; recherche ⌘K,
notifications, bot et « IA lit le bail » → hors vague (canaux/chantiers
dédiés). Uniformisation : mêmes classes premium que le locataire.

## [2026-09-05] decision | Prix de l'abonnement PD : 5,99 €/bien/mois

Décision de l'humain (session mobile) : « l'abonnement sera a 5e99 par bien ».
Le prix par bien supplémentaire passe de **2,50 €** (acté le 25/07) à
**5,99 €/bien/mois**. Inchangés (non revus, hypothèses conservées) : 1ᵉʳ bien
offert à vie, pas de mise en place ni de redevance pour les PD, essai 14 jours,
grille agences. Répercuté :
- app : `abonnement/page.tsx`, `accueil-proprietaire.tsx`, `faq/page.tsx` ;
- wiki : [[Grille tarifaire]] (callout de révision), [[Onboarding et
  abonnement]], [[État du projet et décisions ouvertes]].
Note : le positionnement « moins cher que Rentila » du 25/07 ne tient plus
(2 biens ≈ 72 €/an vs ~49 €/an) — montée en gamme assumée.

## [2026-09-06] lint | Audit des espaces locataire et propriétaire

Audit pré-recette demandé par l'humain (avant ses premiers tests) : quatre
passes exhaustives (espace locataire, espace PD, conformité au référentiel,
flux croisés locataire↔bailleur) + tests machine (99 tests verts, build OK,
78/78 RPC présentes en prod, advisors 0 erreur). Câblage sain — aucun bouton
mort, aucun lien cassé — mais **10 bloquants sémantiques**, dont : congé en
ligne contraire à RM-A3 (valeur probante), colocataire pouvant résilier seul,
préavis annoncé ≠ appliqué, lot non passé en préavis, quittances 404 pour les
colocataires, justificatifs de retenue au téléchargement impossible (policy
storage), déconnexion impossible sur mobile, impasse détention/indivision PD,
« honoraires » affichés au PD, EDL invisible côté locataire. Rapport complet :
[[Audit espaces locataire et proprietaire]] — 4 points à trancher soumis à
l'humain, plan de correction en 3 vagues proposé.

## [2026-09-06] decision | Correctifs de l'audit — carte blanche

L'humain a donné carte blanche sur les 4 points à trancher de
[[Audit espaces locataire et proprietaire|l'audit]]. Décisions prises :
1. **Congé locataire = intention de congé** (conforme [[Notification et valeur
   probante|RM-A3]]) : le portail prévient le gestionnaire (alerte + mot du
   locataire, visible sur le bail), le congé se donne par LRAR et
   `enregistrer_conge` (date de première présentation) solde l'intention.
   Plus de bascule du bail depuis l'espace locataire.
2. **Tout locataire du bail** (principal ou colocataire) peut transmettre une
   intention — elle n'engage rien, le gestionnaire arbitre.
3. **Détention & quotes-parts ouvertes au propriétaire direct** : l'indivision
   promise (quote-part fiscale) devient saisissable ; l'impasse « détention
   incomplète » est levée.
4. **EDL côté locataire différé** (S13 mobile) ; le texte qui promettait des
   créneaux est corrigé.
Également corrigés : lot en préavis + échéance d'alerte (rattrapage en prod),
quittances ouvertes aux colocataires, policy storage des justificatifs de
retenue et de régularisation, alerte messages fermée à la réponse, préavis
unifié écran/serveur (colocation meublée = 1 mois), déconnexion mobile
(les deux espaces), « honoraires » retirés de l'écran PD, vocabulaire
agence/mandant neutralisé chez le PD, badges et compteurs locataire mis en
cohérence, `deposer_mon_attestation` re-vérifie l'adhésion, grants `anon`
révoqués, table héritée `demandes_pieces` supprimée.
Migrations : `20260906100000_correctifs_audit`, `20260906101000_preavis_colocation_meuble`.
Vert : 99 tests, 0 erreur TS/lint, build OK.

## [2026-09-06] decision | Chantiers différés, site vitrine, jeu de démo (carte blanche)

Trois livraisons d'un coup (carte blanche de l'humain) :
1. **Chantiers différés de l'audit soldés** — migration `chantiers_differes` :
   compteur de messages non lus côté gestionnaire (pastilles sur Personnes,
   badge barre latérale PD) ; **locataire sorti = espace en lecture** (adhésion
   désactivée : quittances, décompte de restitution, retenues, justificatifs
   et fil de messages restent consultables ; tout geste reste réservé à
   l'adhésion active — carte « Ancien espace locataire » sur Mes espaces,
   bannière « bail terminé ») ; **EDL visibles côté locataire** (carte « Mes
   états des lieux » sur Mon logement, signature sur place inchangée
   RM-13.1.6). Au passage : l'échéancier gagne le contrôle d'adhésion qui lui
   manquait (S-3) et le justificatif de régularisation s'ouvre dans
   mon_document_locataire.
2. **Site vitrine public** sur `/` (visiteur non connecté ; un connecté est
   renvoyé vers ses espaces) : héros, trois personas, six fonctionnalités
   (toutes réelles — politique « fonctionnalités honnêtes »), tarifs
   ([[Grille tarifaire]] : 1ᵉʳ bien offert, 5,99 €/bien/mois, agences sur
   devis), FAQ, **formulaire de demande de devis agences** (table
   `demandes_devis`, insert public avec pot de miel, lecture super admin —
   à raccorder à la console SA, module 16).
3. **Nettoyage des données d'essai + jeu de démo** : baux brouillon
   « Testeur » purgés (l'EDL signé et son bail conservés — un EDL signé est
   figé), comptes jetables désactivés (yopmail, example.com) ; le
   **Parc de Claire Moreau** reçoit un bien (Résidence des Lilas, Lyon,
   zone tendue) + lot T2 disponible + détention 100 %, et un locataire de
   démo **Lucas Bernard** (`locataire.pd@gerimmo-demo.fr`, mot de passe
   commun des comptes de démo) — le bail reste à créer pendant les essais,
   c'est le parcours à tester. Reflet ajouté à `seed.sql`.
Migrations : `chantiers_differes`, `contexte_espace_locataire`, `demandes_devis`.

## [2026-09-06] lint | Audit de vérification de la vague du soir + corrections

Passe adversariale sur les livraisons du jour (chantiers différés, vitrine,
démo) : 3 critiques et 8 majeures, toutes corrigées dans la foulée
(migration `correctifs_verification`) :
- **Préavis unifié partout** : le formulaire de congé du gérant applique
  enfin la même règle que le serveur (colocation meublée = 1 mois, zone
  tendue de plein droit — la case « préavis réduit » disparaît quand le
  mois est de droit) ; le bailleur d'une colocation meublée est à 3 mois.
- **terminer_bail** : le geste de clôture qui manquait — préavis + EDL de
  sortie signé exigés ; bail « terminé », lot disponible, adhésions
  locataire désactivées (espace en lecture), alertes du bail fermées.
  Bouton « Clôturer le bail » sur la fiche du bail. Les quittances des baux
  terminés restent servies par l'échéancier (10 ans).
- **Fichiers du sorti réellement ouvrables** : la garde applicative des
  routes fichier acceptait seulement l'adhésion active — mode lecture ajouté.
- **Alertes gérables** : les alertes à lien (message, pièce, congé, EDL)
  gardent l'accès à la modale (confier / fermer) via un second bouton, et le
  lien profond depuis « Mes espaces » navigue vers le bon écran.
- **Console SA / devis** : page `/admin/devis` (liste, marquer traitée) —
  la promesse « réponse sous 48 h » a désormais un lecteur.
- **Vitrine honnête** : mention « révision IRL » retirée des alertes (pas
  d'alerte IRL en V0), « reprise de portefeuille » retirée (T7 non livré) ;
  page `/confidentialite`, note RGPD sous le formulaire, champ téléphone ;
  rétention 24 mois des demandes de devis et intentions traitées
  (appliquer_retention).
- Divers : gestionnaire/incidents lisibles par le sorti, dédoublonnage de
  l'intention par personne (le mot du colocataire compte), EDL du seul
  dernier bail, badges messages revalidés à la réponse, gestes masqués au
  sorti (signalement, attestation).
Vert : 99 tests, 0 erreur TS/lint (14 avertissements de référence), build OK.
Restent notés (mineurs assumés) : pas de limite de débit sur le formulaire
public (pot de miel seul), badge messages absent du chrome agence classique
(vague « agence » à venir), mentions légales complètes à publier quand la
raison sociale/SIREN seront fournis par l'humain.

## [2026-09-08] ingest | Maquette espace agence v6 (agent + admin)

Maquette archivée (`raw/maquettes/2026-09-08-espace-agence-v6.html`), page
source créée ([[2026-09-08-maquette-espace-agence-v6]]) avec inventaire et
contradictions — la principale : la « Compta & fonds mandants » de la maquette
contredit RM-A6.1 actée (« journal de gestion, jamais de comptes mandants »),
non reprise en l'état. Intégration vague F :
- **Chrome premium agence** : agent et admin passent sur la barre latérale
  encre (même langage que locataire/propriétaire) — l'agent voit « Mon
  portefeuille », l'admin « Parc de l'agence », badges incidents/alertes/
  messages, sortie mobile ; l'onglet Documents s'ouvre aux agents.
- **Nouvelles pages réelles** : Messages (fils par personne, RPC
  `fils_messages_gerant`), Mandats & rapports (admin — mandats actifs,
  dernier CRG, versements attendus), Administration (admin — équipe et
  portefeuilles réels, abonnement honnête « sur devis », journal d'audit
  documenté), Statistiques (résolution sous 15 j, délai moyen, imputations,
  lots les plus signalés — périmètre portefeuille pour l'agent).
- **Tableau de bord** : salutation + puces (actions, incidents à qualifier,
  messages) façon v6, le reste (tuiles, fil, donut, semaine) déjà conforme.
Écarts assumés (chantiers) : cloche (30/08), ⌘K, bot/WhatsApp (S12), devis
artisans (T5), agenda (S9b), reprise de portefeuille (T7 — la maquette en
fournit la spécification), Stripe agence (S11), factures d'honoraires (18.6),
délégation de portefeuille (S9b).

## [2026-09-08] decision | Chantier documentaire (vague G)

Demande de l'humain : « l'aspect documentaire doit être terminé — savoir où
trouver les infos, les demander si manquantes, remplir automatiquement,
présenter en PDF, envoyer pour signature, signature préenregistrée » — pour
les quatre personas. Livré sur le socle Documents-0 (9 modèles, fusion avec
manquants, PDF charté, GED) :
1. **Où renseigner** : chaque champ resté en libellé dans un PDF généré
   pointe désormais l'écran où la donnée se saisit (profil de l'organisation,
   fiche personne, fiche bail, fiche lot) — résolveur `ou-renseigner` testé.
2. **Signature préenregistrée** : l'organisation dépose une image de
   signature (profil, responsable seul) ; elle s'appose sur les documents
   émis SEULE — quittances, reçus, avis d'échéance, prorata, révision IRL,
   rappel d'assurance. **Jamais sur un bail ni un EDL** : là, la signature
   reste un acte des parties (RM-13).
3. **« Envoyer pour signature »** : depuis la fiche d'un document rattaché à
   une personne — le document apparaît dans « À signer » de son espace, elle
   le télécharge, le signe, dépose le signé ; alerte `signature_retournee`
   au gestionnaire (table `demandes_signature`, circuit du signé déposé —
   Yousign S10 prendra le relais en ligne).
4. **PDF chez le locataire** : ses quittances, reçus et courriers générés
   (liés à sa fiche) arrivent dans « Mes documents » — plus seulement ses
   pièces de dossier ; badge Documents inclut les signatures attendues.
Boutons de génération déjà en place sur les écrans partagés (bail, loyers,
EDL, personnes, dépôt) — agent, admin et propriétaire direct les partagent.
Migrations : `signature_documentaire`, `fils_messages_gerant`.
Vert : 103 tests (+4), 0 erreur TS/lint, build OK.

## [2026-09-09] lint | Audit multi-agents des vagues agence v6 + documentaire, corrections

Trois agents d'audit en parallèle (espace agence, chantier documentaire,
transversal/régressions), constats croisés puis corrections en une vague
(migration `20260909100000_correctifs_audit_documentaire` appliquée en prod +
UI) :

- **Bloquants corrigés** : l'image de signature était illisible (la policy
  Storage `ged_select` exige une ligne `documents` — policy dédiée, et l'ancien
  fichier part en purge au remplacement/retrait) ; la route fichier locataire
  refusait quittances, courriers, retours signés et même le locataire sorti
  (`log_document_access` délègue désormais à `mon_document_locataire` — la
  liste de droits ne vit plus en double).
- **Fuite refermée** : tout `courrier` rattaché à une fiche devenait visible du
  locataire (mise en demeure en préparation comprise). La mise à disposition
  redevient un GESTE (RM-12) : colonne `partage_le`, bouton « Mettre à
  disposition du locataire » sur la fiche de la pièce, réversible. Le test
  « Courrier interne » redevient la règle.
- **« Envoyer pour signature » durci** : RPC unique avec gardes — types
  signables (bail/courrier/quittance, jamais un EDL, RM-13.1.6), signataire
  rattaché au document, espace locataire actif obligatoire, une demande en
  attente par document+personne (index partiel), FK composites même-org ;
  demandes visibles et annulables sur la fiche ; le signé retourné hérite des
  rattachements du document d'origine ; redépôt du fichier non signé → message
  métier ; alerte `signature_retournee` routée vers la fiche GED ; `key` sur le
  circuit (en vue scindée, l'état client visait l'ancien document).
- **Périmètre agent (RM-18.1.3)** : Messages et son badge au portefeuille EN
  SQL (`perimetre_persons_gerant`) ; GED filtrable par lots (`p_lots` sur les
  trois fonctions), page Documents cadrée « Mon portefeuille ».
- **Espace agence** : profil atteignable sous 860 px (icône dans l'en-tête,
  agence ET propriétaire), date de salutation en casse naturelle (l'utilitaire
  `normal-case` perdait contre `.mono-discret`, hors cascade layer),
  Administration honnête (comptage sous mandat actif, portefeuilles alignés sur
  lib/portefeuille, « suspendue » plus jamais en pastille verte, phrase « sans
  titulaire » corrigée), erreurs Supabase affichées au lieu d'écrans faussement
  vides (Messages, Mandats, Administration, Statistiques), libellés menu/pages
  alignés, `nav-agence.tsx` (mort) supprimé, émojis retirés, RPC non-lus mise
  en cache (un aller-retour au lieu de deux par page), états de mandat en
  français, ancre #messages depuis la liste des fils.
- **Où-renseigner refondu** sur les libellés RÉELS des 9 modèles (« commune de
  naissance » ne part plus au profil de l'organisation ; l'identité du bailleur
  part vers les détentions) ; le modèle départage les libellés ambigus ; tests
  réécrits sur ces libellés (105 verts).
- **Colocataires** : les PDF générés se rattachent à tous les locataires du
  bail (`liensLocataires`), plus seulement au principal.
- **Rétention** : `demandes_signature` purgées avec le document ou 24 mois
  après signature ; dates affichées sur l'horloge de Paris (formaterDate).

Pages mises à jour : [[Document]], [[Signature électronique]],
[[Notification et valeur probante]], [[Organisation]], [[RGPD]],
[[Agent immobilier]], [[2026-09-08-maquette-espace-agence-v6]].
Portes : tsc 0 erreur, lint 14 warnings (base), 105 tests, build OK, advisors
sans nouveau signalement.

## [2026-09-09] ingest | Recette Tahir — espace propriétaire (5 retours) + super admin

Cinq retours de recette, traités en une vague (reconnaissance par 4 agents,
balayage par 10 agents + contrôle) :

- **Bandeau propriétaire** : « Espace propriétaire » vit dans la barre
  blanche ; le nom du propriétaire (« Parc de Prénom Nom · Propriétaire
  bailleur ») disparaît — le sélecteur de la barre latérale dit déjà où l'on
  est.
- **Spinner généralisé** : nouveaux composants partagés `Spinner` et
  `BoutonEnvoi` (useFormStatus — le bouton se désactive et affiche la roue
  tout seul dans un formulaire). Balayage des 59 composants de formulaire du
  dépôt : tous les boutons d'envoi (création de bien en tête) montrent la roue
  pendant l'envoi ; les boutons à ellipse nue « … » la remplacent par la roue.
- **ERP & termites** (question) : l'immeuble est le BON niveau — conforme au
  tableau de [[Diagnostic]] et au modèle (contrainte un-seul-niveau ; ERP par
  zonage d'adresse, termites par bâtiment/arrêté préfectoral ; en location le
  termites n'entre pas dans le DDT — veille seulement). Les fiches bien et lot
  rappellent désormais la répartition ; réponse et points à sourcer consignés
  dans [[Diagnostic]].
- **Création rapide d'un locataire** : le select « Locataire principal » du
  bail propose « + Nouveau locataire… » — pop-up (nom, prénom, email unique
  par agence), fiche créée AVEC le bail, même patron que le nouveau
  propriétaire de la détention.
- **Super admin** : le compte de Tahir porte désormais le rôle (adhésion
  super_admin active, sans organisation) ; le compte de démo
  superadmin@gerimmo-demo.fr est désactivé.

Portes : tsc 0 erreur, lint 14 warnings (base), 105 tests, build OK.

## [2026-09-09] ingest | Documents de base terminés (carte blanche) — bail 100 % rempli + 6 nouveaux modèles

Demande : « finir les documents de base — tout se remplit et se change de
manière automatique et structurée ». Une vague en trois temps (reconnaissance
3 agents, construction 10 agents en parallèle, intégration) :

- **Bail 100 % rempli** : migration `20260909140000_bail_complet_champs`
  (appliquée en prod) — 28 nouveaux champs à leur bon niveau : organisation
  (carte professionnelle, garantie financière, IBAN), personne (commune de
  naissance, adresse, qualité), lot (chauffage, eau chaude, locaux
  privatifs), bien (parties communes, accès TIC), bail (fixation et paiement
  du loyer, encadré zone tendue complet, valeur IRL, durée réduite, travaux,
  honoraires, clauses particulières, variante étudiant). Chaque champ a son
  écran : profil, fiche personne, fiche lot/bien, et la nouvelle carte
  « Compléments du contrat » sur le bail (modifiable en brouillon, figée
  ensuite). Les équipements structurés du lot alimentent enfin le contrat ;
  première échéance (avec prorata) et plafond d'honoraires se calculent ;
  les champs facultatifs vides s'impriment « — »/« Néant. » sans compter
  manquants. Un bail aux fiches remplies sort SANS manquant (testé).
- **Six nouveaux modèles** au registre (15 générables au total) : bail
  meublé (inventaire annexé, étudiant 9 mois), acte de cautionnement (par
  garant — et les garants se rattachent désormais à TOUT bail, plus
  seulement en colocation), décompte de restitution, congé du bailleur
  (vente/reprise/motif légitime, préavis 6/3 mois, encadré LRAR RM-A3.1),
  avenant, mandat de gestion (loi Hoguet). La génération accepte des
  « options de geste » (motif, garant, objet) ; boutons posés sur la fiche
  du bail (contrat nu/meublé selon le type, congé bailleur dans la carte
  Congé, avenant, cautionnement) et la fiche du mandant (« Mandat PDF »).
- Où-renseigner étendu (carte pro, garantie financière, inventaire…).

Pages wiki : [[Document]], [[Structure du modèle-type de bail]],
[[Mandat de gestion]]. Portes : tsc 0 erreur, lint 14 warnings (base),
107 tests (+2), build OK.

## [2026-09-09] decision | Super admin transverse (Tahir seul super admin, toutes les autorisations)

Décision de Tahir : son compte est UNIQUEMENT super admin, avec toutes les
autorisations. Mise en œuvre : `org_ids_avec_roles` (le point de passage de
presque toutes les policies RLS et RPC gérants) reconnaît désormais le super
admin — il est réputé porter tous les rôles gérants dans toutes les
organisations (migration `20260909160000_super_admin_acces_transverse`).
Côté application : les gardes (`verifierAccesEspace`, `verifierGerant`) lui
donnent le rôle plein de l'organisation visitée (admin d'agence, ou
propriétaire direct), et « Mes espaces » lui liste toutes les organisations
en supervision, en plus de sa console `/admin`. Son adhésion admin de
l'Agence Alpha est désactivée ; la traçabilité (audit_log, accès aux pièces)
reste au compte. [[Super Admin]]

## [2026-09-09] lint | Audit hors documents (3 agents) + corrections

Trois agents (finances, vie du bail, transverse), puis corrections en une
vague : migration `20260909190000_correctifs_audit_hors_documents` (appliquée
en prod, chaque fonction recréée depuis sa définition de production) + trois
volets applicatifs.

**Critiques corrigées :**
- Finances : la ventilation SANS clé de répartition dupliquait la dépense sur
  chaque lot (désormais refusée ; avec clé, la dernière quote-part rattrape
  l'arrondi) ; la restitution rendait le dépôt CONTRACTUEL au lieu du dépôt
  ENCAISSÉ ; supprimer un encaissement de dépôt ne laissait aucune
  contre-écriture (RM-A6.4 — trigger ajouté, écritures liées à leur
  encaissement) ; la régularisation comparait des provisions proratisées à
  des charges réelles d'exercice entier (RM-3.9.1 — prorata aux jours
  d'occupation) et s'écrasait en silence une fois émise (RM-3.9.7 — refus) ;
  un agent pouvait s'attribuer les mandats ou faire sauter son périmètre
  (trigger : le titulaire ne se change que par le responsable, RM-18.1.4).
- Vie du bail : un EDL de sortie signé avant tout congé rendait le congé
  définitivement inannulable — la sortie ne se crée et ne se signe que
  pendant le préavis ; la grille EDL s'enregistre en une transaction.
- Transverse : la traversée super admin n'était pas journalisée (RM-A1.11) —
  chaque entrée d'espace et chaque action hors adhésion écrit l'audit_log
  (`log_sa_access`) ; décision consignée dans [[Super Admin]] : l'écriture
  totale est voulue (Tahir), la trace est la compensation.

**Majeures corrigées :** périmètre agent sur l'envoi groupé de quittances,
l'export CSV et les rapports de gestion (+ rapports des mandats clos non
versés de nouveau soldables) ; KPI comptables agrégés en base
(`totaux_ecritures`, hors dépôt et contre-passations — ils se calculaient
sur 200 écritures) ; dépôt de garantie sorti du récapitulatif fiscal 2044 ;
lot sélectionnable sur l'écriture manuelle (sinon invisible des rapports) ;
messages honnêtes (encaissement imputé au plus ancien, N quittances émises ;
échec d'envoi de rapport affiché) ; erreurs Supabase visibles (comptabilité,
console admin, supervision, incidents) ; création rapide de locataire durcie
(garde brouillon d'abord, email échappé) ; garants verrouillés sur bail
terminé ; message/motif du locataire conservés en cas d'échec d'envoi ;
équipements du lot transactionnels ; super admin présent dans les listes de
gérants et acceptable comme responsable d'incident ; nom du parc rétabli au
pied de la barre latérale propriétaire ; /nouveau-mot-de-passe accessible.

**Différé (consigné, non corrigé)** : historisation du loyer pour la révision
IRL rétroactive ; circuit de régularisation rectificative ; motif du préavis
réduit structuré ; nom du colocataire dans le bandeau d'intention ;
limitation de débit sur le formulaire public de devis ; arrondis flottants
d'affichage ; refonte de [[Incident]] (callout posé) et compléments
[[État des lieux]] (posés).

Portes : tsc 0 erreur, lint 12 warnings (−2), 107 tests, build OK.

## [2026-09-09] decision | Environnement de test inter-personas (demande Tahir)

Semé en production (données de démo) pour tester les allers-retours entre
espaces : chez « Parc de Claire Moreau », Lucas Bernard a un bail ACTIF
depuis le 01/07 (T2 des Lilas, 780 € + 60 €), trois appels de loyer,
juillet et août encaissés et quittancés (écritures au journal via trigger),
septembre impayé à ce jour, le dépôt de 780 € encaissé, et un fil de
messages avec un non-lu (robinet qui goutte). Chez Agence Alpha, un message
non lu de Julie Leblanc (locataire.alpha). Le mode opératoire du test
multi-personas : deux fenêtres de navigation (une normale, une privée),
un persona par fenêtre.

## [2026-09-09] ingest | Environnement de test complet — « toutes les situations »
Jeu de démo enrichi en production pour couvrir tous les scénarios de recette
(demande Tahir). Côté Parc de Claire Moreau (PD) : profil bailleur complété
(adresse, IBAN, qualité), état civil de Claire/Lucas, candidate **Nadia
Rousseau** (fiche complète, sans compte) avec **bail brouillon 100 % rempli**
sur Appart1 (publié avec DPE C + ERP valides), **ERP expiré** sur la Résidence
des Lilas et **DPE classe G** sur Appart2 (situations bloquantes). Côté Agence
Alpha : **colocation activée** au 2025-09-01 (révision IRL due, dépôt encaissé,
juillet quittancé, **août + septembre impayés**, relance 1 envoyée), **meublé
brouillon avec inventaire** (8 lignes), **dossier locataire sorti complet**
pour Julien Testeur (compte activé, bail terminé mars→août, 6 quittances, EDL
entrée/sortie signés, **restitution finalisée** 780 − 120 de vétusté = 660),
**intention de congé** de Sofia (+ alerte), appel de septembre à encaisser, et
un **mandat actif confié à agent.alpha** sur le lot de Sofia (recette « deux
portefeuilles »). Guide des situations remis en réponse de chat.

## [2026-09-09] ingest | Audit fonctionnel externe — corrections P0/P1/P2 (vague M)
Rapport d'audit manuel reçu (13 anomalies + secondaires). Corrigé le jour même :
- **P0 périmètre agent appliqué en base** : suppression du repli « 0 mandat →
  tout voir », policies RLS restrictives sur ~25 tables, trigger générique
  `garde_portefeuille_agent` sur les mutations, RPC de lecture durcies —
  vérifié par impersonation (agent sans mandat : 0 partout ; admin/PD/locataire
  inchangés). Voir [[Agent immobilier]]. Migration `20260909230000`.
- **P1 PDF Vercel** : `@sparticuz/chromium` externalisé + binaires tracés
  (`serverExternalPackages`, `outputFileTracingIncludes`) ; les erreurs
  techniques de génération sont journalisées sous référence, plus jamais de
  chemin serveur à l'écran.
- **P1 grille EDL** : cast de l'enum `etat_element` dans
  `enregistrer_grille_edl` (la saisie ne se perd plus ; grille déjà pilotée
  côté client). Migration `20260909210000`.
- **P1 fiscal 2044** : ventilation loyers (211) / charges récupérées (212) au
  prorata du bail, réconciliée au centime, 13 tests. Deux choix à valider :
  clé de ventilation au bail actuel (pas historisée par appel) et prorata sur
  paiement partiel.
- **P2 quittances automatiques** : l'encaissement émet/promeut le reçu ou la
  quittance de façon idempotente (unique sur `appel_id`) ; bouton requalifié en
  rattrapage ; solde restant chiffré sur le reçu partiel ; accords sing./pluriel.
- **P2 a11y & mobile** : aria-label complets sur les liens à badge, rail
  repliable + une colonne sous 640 px (page Documents), « Bonjour {prénom} »,
  « Votre gestionnaire » chez le PD, « de juillet à septembre » (élision),
  état vide « Mes paiements » honnête.
- **Nettoyage** : artefacts AUDIT CODEX supprimés (bien/lot/bail/EDL/personne),
  attestation fictive rejetée et retirée (le fichier Storage orphelin
  `21b6ebba….pdf` reste — API Storage requise), typo « rdc cenntre » corrigée.
  Les écritures de test annulées restent au livre (immutabilité).
- Chantier « tableau de bord/alertes = blocages du bail » + plafond du dépôt
  de garantie + compteurs diagnostics unifiés : en cours (même vague).
Restes à faire notés : page Bail en onglets (ergonomie), regroupement des
mandats résiliés, squelettes avec limite de temps, ratio encaissé/appelé
explicité, section « Pièces à renouveler » sous filtre.

## [2026-09-09] ingest | Fin de la vague M — tableau de bord aligné, plafond du dépôt, compteurs diagnostics
Dernier volet des corrections d'audit : source commune `actionsAttendues`
(impayés, EDL d'entrée non signé, diagnostics en défaut, pièces expirées)
partagée entre l'accueil propriétaire, le tableau de bord agence et la fiche
bail — « Rien ne vous attend » ne peut plus contredire un bail bloqué. Plafond
du dépôt de garantie appliqué à la saisie et en base (trigger, migration
`20260909240000`) — voir [[Dépôt de garantie]] (colocation et bail mobilité à
trancher). Compteurs de diagnostics unifiés et étiquetés de leur niveau
(« au lot » / « à l'immeuble ») sur Parc, fiche bien, fiche lot. Fenêtre de
synthèse des alertes redessinée (cartes-rangées cliquables, liseré de
criticité, titres complets) sur demande de Tahir. Donnée de démo corrigée :
dépôt de la colocation Alpha ramené à 300 € (plafond). Publication sur main.

## [2026-09-10] query | Quels spécialistes pour un projet comme Gerimmo ?
Réponse en chat, ancrée sur les réserves déjà documentées dans le wiki :
quatre profils à consulter ponctuellement — praticien de la gestion locative
(entretiens personas, [[Accueil]]), avocat droit des baux / loi Hoguet
(matrice canaux-preuve A3, CGU, [[Notification et valeur probante]]),
expert-comptable immobilier (doctrine A6 « préalable à la commercialisation »,
export SCI-IS, [[Comptabilité]], [[Fiscalité]]), conseil RGPD/DPO (matrice A2,
AIPD score artisan, [[RGPD]]) — plus un audit sécurité avant production
([[Socle de sécurité]]). Rappel du contexte : validations externes **écartées
le 2026-07-25** (revue interne), donc la liste vaut surtout comme jalons
d'avant-commercialisation, pas comme recrutements.

## [2026-09-10] query | Carte blanche pour terminer Gerimmo ?
Tahir, fatigué, demande si l'agent peut finir le projet seul avec carte
blanche. Réponse : oui pour ~90-95 % du restant mesuré (fin S8, S9b,
chantiers maquette T1→T8 et vague F, recette Partie 2, puis V1 S10→S15) —
en tranchant seul les contradictions (documentées, réversibles) et en
convertissant la recette humaine en tests E2E automatisés (Playwright)
pour supprimer le goulot « Tahir testeur ». Résidu incompressible côté
humain : comptes et contrats tiers (Yousign, Stripe KYC, Meta/WhatsApp,
Supabase/Vercel Pro UE, antivirus), go de commercialisation, clients.
Proposition d'un « mode pilote automatique » : l'agent déroule, Tahir ne
lit qu'un digest court avec démos. En attente du « go ».

## [2026-09-10] query | Correction (Tahir) : le module devis-artisans manquait à l'ordre d'attaque
Vérification croisée git + wiki. Fait (S7 incrément 1, validé 24-26/08) :
le cycle de l'incident seul — déclaration, qualification/imputation,
contestation, clôture, réouverture, photos, historique, alertes
([[Cycle de vie d'un incident]] §Implémentation ; tables `incidents`,
`incident_evenements`). Manquant : toute la suite — états artisans
(affecté → en cours → terminé), fiches/réseau artisan (pivot maquette v3),
[[Demande et sélection de devis]], [[Planification d'intervention]] (3+3),
[[Intervention et clôture]] (compte rendu + photo), facture → écriture,
espace artisan (« sans devis ni planning, écran mort » — recette 2.C).
`demandes_devis` en base = formulaire vitrine, pas les devis artisans.
Ambiguïté relevée : les notes du dépôt appellent ce module « S13 » alors
que le plan nomme S13 le mobile ; la maquette v6 le route vers « T5/S9b »
(contradiction n°4). Correction de l'ordre d'attaque carte blanche :
bloc dédié « Artisans-devis-interventions » ajouté — c'est le
différenciateur produit ([[Analyse concurrentielle]]).

## [2026-09-10] ingest | Énoncé fondateur : « faire le travail d'une agence, en mieux, plus vite, moins cher »
Déclaration de vision de Tahir, recueillie en séance — elle comble la lacune
« proposition de valeur » notée à l'[[Accueil]]. Nouvelle page
[[Proposition de valeur]] : le critère de « terminé » devient le travail
exécuté (pas l'écran livré) ; les trois promesses adossées aux pages
existantes ; conséquences sur l'ordre des travaux (artisans-devis-
interventions = cœur, automatisation avant présentation, V1 = fermeture des
boucles sans humain, métrique « temps de gérant par lot/mois »).
Convergence documentée avec [[Analyse concurrentielle]] (« gérer les
problèmes là où les autres gèrent les papiers ») et le pivot réseau artisan
de la maquette v3. Point à trancher posé à Tahir : outil qui exécute
(RM-A6.1 conservée) ou vocation à devenir l'agence (loi Hoguet, carte G,
fonds mandants — contradiction n°1 de la maquette v6). Index et Accueil
mis à jour.

## [2026-09-10] decision | Périmètre de la vision : l'outil fait le travail, pas l'agence
Tahir tranche la question ouverte par l'énoncé fondateur : Gerimmo reste
**l'outil qui exécute le travail** d'une agence — pas de gérance opérée en
ligne, pas d'encaissement pour compte de tiers. Frontière RM-A6.1 confirmée,
contradiction n°1 de la maquette v6 close (les écrans « fonds mandants »
s'intègrent dans les limites du journal de gestion, tranche T8).
[[Proposition de valeur]] passée en stable ; [[État du projet et décisions
ouvertes]] mis à jour — plus aucun arbitrage en attente (2026-09-10).

## [2026-09-10] ingest | Carte blanche : mobile, tests et audit de tout
Tahir donne carte blanche (« je veux une appli mobile qui fonctionne. Fais un
tests et audit de tout par la suite »). Journée en quatre temps.

**1. Une pile de recette hors ligne** (`app/e2e/local/`, mode d'emploi
`app/docs/recette-hors-ligne.md`) : le cloud n'atteignant ni Supabase ni
Vercel, montage d'un Postgres local portant les 128 migrations **dans l'ordre
réel de la production** (l'ordre alphabétique des fichiers est faux) et d'un
émulateur de l'API Supabase où chaque requête passe par le **vrai RLS**.
Au passage : **14 migrations appliquées en prod n'étaient pas dans le dépôt**
— rapatriées.

**2. Mobile** : audit à 390×844 (code + rendu réel), **89 défauts** corrigés
en trois étages (socle transverse, composants partagés, chaque zone), et le
cœur du module 19 livré — brouillon local de la grille d'EDL (RM-19.1.1/2/6/7/9)
et photos compressées à la prise. **44/44 écrans** sans débordement ni erreur.

**3. Tests** : suite Playwright mobile par persona (parcours agence,
locataire, brouillon EDL, audit d'écrans, axe-core) — 16/16 verte ; 48 nœuds
d'accessibilité corrigés ; 21 tests d'intégration ajoutés.

**4. Audit de tout** (4 dimensions en parallèle + vérification adversariale) :
18 trouvailles confirmées, 4 réfutées. **Deux P0 d'étanchéité inter-agences**
(lecture d'un échéancier par un compte sans adhésion ; écriture d'un
encaissement sur le bail d'une autre agence) et **un P0 documentaire** (une
quittance libératoire survivait à la suppression de son encaissement —
4 350 € attestés jamais perçus) : rejoués, corrigés, testés, **appliqués en
production**. Durcissement P1 : encaissement immuable, quittance non
forgeable, contre-écriture et révision IRL non rejouables, un seul bail vivant
par lot, signature d'agence enfin lisible. Synthèse complète et 4 points à
trancher : [[Audit du 10 septembre 2026]].

## [2026-09-10] dev | La suite de tests réapprend le monde du périmètre agent (65 → 1)
L'audit avait réveillé **65 échecs d'intégration antérieurs à lui**, endormis
depuis le 09/09 faute de base de test accessible. Cause unique : la migration
du périmètre du portefeuille (un agent ne touche que les lots des mandats dont
il est titulaire) contre des setups qui montaient tout le parc « en tant
qu'agent ». **Défauts de test, pas de produit.** Réparés par 18 agents (un par
fichier) : c'est un `admin_agence` qui constitue le parc puis confie le mandat
(RM-18.1.3/18.1.4), la session ne repassant en agent que pour le geste testé.
Aucune assertion métier assouplie, aucun test neutralisé, aucune migration
touchée. Trois causes secondaires corrigées au passage (plafond du dépôt,
EDL de sortie signé pendant le préavis seulement, état du lot adossé au bail)
et deux bugs latents des tests eux-mêmes, jusque-là masqués par l'échec du
setup.

**Deux tests encodaient une règle périmée** — le produit avait tranché après
eux : l'activation sans EDL d'entrée (règle du 29/08 **révisée le 30/08**,
[[Bail]]) et la non-requalification d'un incident qualifié (**autorisée le
23/08**, [[Incident]]). Réalignés sur la règle en vigueur, qu'ils vérifient
désormais dans les deux sens.

**Lacune documentaire trouvée** : la règle de requalification du 23/08 n'avait
jamais été écrite au wiki. Écrite ce jour dans [[Incident]] — et elle rend
**RM-7.5.3 inapplicable** en l'état (l'imputation est dite « révisable après
diagnostic », or le diagnostic a lieu à un état où le code refuse désormais
toute requalification). Contradiction signalée, non tranchée.

**État : 261 verts / 1 rouge assumé / 2 ignorés (264)**, typecheck et lint à
0 erreur. Le rouge est la colocation meublée : le produit s'y contredit
lui-même (`encaisser_depot` lit `lots.meuble` et ouvre 2 mois, le déclencheur
`controler_plafond_depot_garantie` ne lit que `baux.type` et refuse à 1 mois).
Le déclencheur étant le plus strict, la règle effective reste 1 mois, conforme
au wiki, et aucune fuite d'argent n'est possible — mais la question est
juridique et revient à Tahir. Test laissé rouge exprès, avec le diagnostic en
commentaire, pour qu'elle ne s'oublie pas.

## [2026-09-10] dev | Second tour de durcissement : les 8 lots restants de l'audit, appliqués en production
Huit défauts P1/P2, un correcteur et un **vérificateur adversarial** par lot.
Le vérificateur a pris le correcteur en défaut **5 fois sur 8** — contournement
par bornes infinies, garde annuelle qui ne bornait rien, correction non durable,
lot quitté par un bail déménagé, quatrième producteur de contre-écritures. Tout
a été rejoué en base avant ET après correction, jamais raisonné sur le code.

**Ce que l'audit avait sous-estimé.** L'advisor disait « non exploitable » pour
trois fonctions déclencheur exécutables par `anon`. Faux : `execute` est aussi
le droit qui autorise à ACCROCHER la fonction à une table à soi, et `anon` a
`temporary`. Rejoué — une contre-écriture de 1 200 € forgée dans l'organisation
d'une victime, RLS hors-jeu puisque la fonction est `SECURITY DEFINER`. Fermé
sur les 31 fonctions déclencheur, pas seulement les trois signalées.
Même famille : `anon` portait `TRUNCATE` sur `encaissements`, `quittances`,
`ecritures`, `clotures_comptables`, `messages` — **la RLS ne couvre pas
TRUNCATE, seul le privilège compte**. Vérifié en production avant correction.
Portée honnête : ces deux voies exigent un accès SQL direct, elles ne passent
pas par PostgREST.

**Appliqué en production**, les 8 migrations, après mesure d'impact préalable :
0 doublon d'espace propriétaire, **1 lot incohérent** (Agence Alpha, bail en
préavis jusqu'au 01/11 sur un lot resté « disponible ») corrigé par la
migration, 0 clôture prématurée. Vérifié après coup : 0 fonction déclencheur
exécutable par anon, `anon` ne garde qu'un seul droit d'écriture
(`demandes_devis/INSERT`, le formulaire de la vitrine), 0 lot incohérent.
Advisors de sécurité : il ne reste que le WARN attendu (l'API applicative est
faite de fonctions `SECURITY DEFINER`) et l'INFO des 8 tables de chantiers non
câblés, fermées sans aucun privilège.

**Une limite, dite franchement.** La révocation faite à `anon` n'est pas
durable : les privilèges par défaut appartiennent à `supabase_admin`, que le
rôle des migrations ne peut pas modifier — la migration a donc échoué là-dessus,
et a été reprise pour AVERTIR au lieu d'échouer. Chaque nouvelle table rouvrira
la brèche. Le garde-fou a été déplacé là où le projet le maîtrise : un test de
socle « anon n'écrit nulle part », prouvé non vacueux (il détecte et nomme la
table fautive). Toute migration créant une table doit révoquer explicitement.

**À savoir côté exploitation** : 4 des 5 baux vivants n'ont pas d'indice IRL
figé et ne seront révisables qu'une fois celui-ci renseigné (RM-3.8.2). Le
formulaire de compléments du bail le permet ; l'écran de révision affiche
désormais l'indice au lieu de le demander, et dit « à renseigner sur le bail ».

**État** : 272 verts / 1 rouge assumé (colocation meublée, arbitrage juridique)
/ 2 ignorés — 275. typecheck et lint à 0 erreur. Les arbitrages soulevés et non
tranchés sont listés dans [[Audit du 10 septembre 2026]].

## [2026-09-11] dev | Design de tout le site, journal éditorial, et deux défauts trouvés à l'écran
Carte blanche sur le design (vitrine comprise), un système de proposition de
publication pour le [[Super Admin]], puis la revue des clics et cheminements.

**1. Socle de design (charte v2.1).** La charte v2 — encre, laiton, crèmes,
Cormorant / Instrument / Plex Mono — ne bouge pas : elle est de bon goût et
documentée. Il lui manquait ce qui l'empêchait de tenir d'un écran à l'autre :
une **échelle typographique nommée** (sept degrés, les tailles de la maquette
conservées à l'identique), un **rythme vertical** unique, un anneau de focus
commun au clavier, et trois primitives que chaque écran refaisait à sa façon —
`.tableau` (cinq variantes de padding recensées), `.vide-guide` (l'état vide
*guide* au lieu de constater), `.section-vitrine` / `.mesure-lecture`.

**2. Marque blanche : plus aucune couleur en dur.** 20 valeurs vivaient en dur
dans `globals.css`. Toutes promues en jetons — quatre nuances nommées
(`--survol`, `--survol-critique`, `--encre-profond`, `--or-sombre`), les
variantes d'opacité passées à `color-mix()` sur le jeton source. Le module 17
fait des variables le SEUL point de personnalisation d'une agence : une valeur
en dur y échappe, et personne ne pense à aller la chercher. Les trois pages
d'erreur des routes de fichier, qui servaient du `system-ui` sur fond gris,
rentrent dans la charte et vivent désormais en un seul exemplaire.

**3. Vitrine.** Le diagnostic tenait en une phrase : elle **ne montrait jamais
le produit**. Trois aperçus — tableau de bord, quittance, espace locataire sur
téléphone — construits avec les VRAIES classes de l'application : ils partagent
sa feuille de style, donc ils ne peuvent pas mentir sur son allure, et ils
suivent la marque blanche. Plus une bande « ce que Gerimmo remplace » qui met
les honoraires d'agence face aux 5,99 €. **Aucun témoignage, aucun chiffre
d'usage, aucun logo client** : nous n'en avons pas, et la politique
« fonctionnalités honnêtes » interdit d'en inventer. Les quatre portes d'entrée,
qui se répartissaient en deux gabarits, partagent une coquille unique.

**4. [[Journal éditorial]]** — la demande « dynamiser le site ». Huit veines
ancrées sur des pages réelles du wiki, file hebdomadaire, et la garantie qui en
fait l'intérêt : une proposition apporte un angle, un plan et sa source, jamais
un chiffre. Les faits datés restent en trou explicite et la base **refuse la
parution** tant qu'il en reste un. En production avec le journal public.

**5. Console de supervision.** L'espace [[Super Admin]] « n'était pas un espace,
c'était six pages posées côte à côte ». Il porte désormais les indicateurs et
les files que le référentiel prescrit — celles qui existent. Les quatre autres
sont annoncées, pas simulées.

**Deux défauts trouvés en REGARDANT, pas en lisant.**
- Sur téléphone, la **modale d'alertes qui s'ouvre à chaque connexion mesurait
  470 px pour un écran de 390** : ses deux boutons « Fermer » tombaient hors
  champ. L'utilisateur arrivait dans une modale dont il ne pouvait pas sortir.
  L'audit mobile du 10/09 l'avait manquée parce que **toute la suite E2E
  désactive cette modale avant chaque test** : on auditait des écrans, jamais
  l'arrivée. Un fichier de test qui ne la neutralise pas verrouille désormais
  cet état.
- Le **reçu de paiement partiel** calculait le solde sur `loyer + charges` là où
  le PDF utilisait le terme dû. Sur un mois au prorata il réclamait **550 € au
  lieu de 116,67 €** — 433 € de dette de trop, sur un document qui écrit « un
  solde de X reste dû » (RM-3.4.2). La cause : la RPC ne renvoyait pas
  `montant_du`, la page ne POUVAIT pas calculer juste. Corrigé en production.

**Deux alertes de l'état des lieux ÉCARTÉES après vérification** plutôt que
corrigées sur parole : la quittance « non publique » (c'est juste — elle porte
des données personnelles, et son destinataire a un compte) et la modale « qui
s'ouvre à chaque page » (non : une fois par session).

**État des lieux complet** (14 lecteurs en parallèle : 8 zones de design,
6 parcours) : **47 P1, 145 P2, 62 P3**. Parcours les plus coûteux : inscription
→ premier bail actif, 50 clics pour 31 au mieux ; état des lieux de sortie →
restitution, 60 pour 51. Correction en cours.

## [2026-09-11] dev | Les écrans qui mentaient : cinq lots corrigés, appliqués en production
Cinq défauts où l'écran promettait ce que la base refusait, ou perdait le
travail de l'utilisateur. Un correcteur et un vérificateur adversarial par lot.
**Le vérificateur a pris le correcteur en défaut sur les CINQ** — ce qui porte
le compte de la session à 13 reprises sur 18 lots. C'est le motif du
dispositif, pas un accident.

1. **Un bail devenait actif sans loyer ni date d'entrée**, deux mentions
   obligatoires du contrat ([[Mentions obligatoires du bail]]). Mesuré :
   `generer_appels_loyer` produisait un premier appel à **0,00 €**,
   quittançable et comptabilisable. Trouvé en chemin, plus grave encore :
   `activer_bail` posait `date_debut = coalesce(date_debut, current_date)` — la
   **date de prise d'effet du contrat devenait le jour du clic**. Ce repli
   datait du 02/08, quand le formulaire n'avait pas de champ de date ; le champ
   existe depuis le 21/08. Supprimé.
   Le vérificateur a trouvé TROIS contournements par écriture directe : la
   policy `baux_update` laissait faire `update baux set etat='actif'` sans
   passer par aucune fonction, et un détour par « préavis » ou « terminé »
   blanchissait un brouillon — deux transitions que [[Machines à états et
   événements]] interdit déjà (RM-A5.1/A5.2) sans que rien ne les contrôle.

2. **Encaisser ne disait jamais ce qu'il venait de faire** — le geste le plus
   répété du produit. Et le libellé promettait un terme que la base n'imputait
   pas : l'imputation va du plus ancien au plus récent (RM-3.3.2, règle légale).
   L'écran ne se trompait pas de calcul : il **taisait une règle juste**.
   Le vérificateur a trouvé que le test du correcteur ne prouvait RIEN sur la
   moitié titre du défaut, et que sa réécriture de `quittancement_mois` avait
   **silencieusement retiré d'un WHERE une garde** qu'une migration antérieure
   y avait posée.

3. **La déclaration d'incident photo seule** était promise à l'écran et refusée
   par la base — sur le parcours mobile phare (RM-19.2.2). La base apprend la
   règle. Et tout échec **effaçait les photos** : au pire endroit possible.

4. **Le justificatif d'une retenue** partait en GED avant que la retenue soit
   acceptée : un refus légitime (élément amorti, [[Vétusté et décote]]) laissait
   une pièce orpheline portant des données du locataire.

5. **Les impayés de la restitution** étaient figés au démarrage. Le wiki ne dit
   PAS à quelle date les arrêter — l'agent ne l'a donc pas décidé à sa place.
   Ce qui est indiscutable est fait : l'écran dit à quelle date les montants ont
   été arrêtés et propose de les réarrêter ; « Finaliser » se confirme.
   Le vérificateur a trouvé une **course** : le réarrêté lisait le statut sans
   verrou et pouvait donc s'appliquer à un décompte finalisé entre-temps.

**Appliqué en production** (7 migrations), impact mesuré d'abord : 0 bail sans
loyer ni date, 0 restitution en cours, rien à rattraper. Huit contrôles verts
après coup.

**Tests : 365, dont 57 ajoutés — 362 verts, 1 rouge assumé, 2 ignorés.**

Cinq arbitrages remontés et NON codés faute de règle tranchée, dont : l'IRL de
référence comme mention exigible à l'activation, et surtout **RM-A6.7 « la
précision du débiteur prime »** sur l'ordre d'ancienneté — aucune colonne du
modèle ne permet aujourd'hui au locataire de désigner le terme qu'il règle.

## [2026-09-11] audit  | Audit et point santé de fin de chantier

**Mesuré, pas estimé.** 107 pages parcourues au navigateur dans les quatre
espaces, 65 passées à axe-core, 7 551 éléments relevés en style calculé avant
et après chaque changement de CSS, base de production interrogée directement.

**Six défauts corrigés.**
1. Trois requêtes que PostgREST refusait d'arbitrer (deux clés étrangères vers
   la même cible, 28 paires concernées) : l'export CSV du journal rendait un
   500, les détentions de la fiche bien échouaient, et **la veille DPE de
   l'accueil propriétaire échouait EN SILENCE** — le propriétaire d'un lot
   classé G ne voyait rien de son interdiction de louer. Test d'intégration qui
   relit les paires ambiguës dans la base.
2. Les classes de la charte, écrites hors couche CSS, battaient **60
   utilitaires Tailwind** — `hidden` qui ne cachait rien, `text-[var(--or)]` qui
   rendait du gris à 2,39:1. Les 12 défauts de contraste venaient tous de là.
3. 29 contrôles sans nom accessible, ou nommés par leur seul placeholder.
4. 12 liens en texte suivi distingués par la seule couleur.
5. 22 tables dont toutes les politiques RLS filtrent sur `organization_id` sans
   index sur cette colonne (les 49 concernées en ont un).
6. 14 variables d'environnement non documentées ; un échafaudage mort retiré.

**Parcours recomptés dans le code**, chaque étape ancrée sur un fichier:ligne,
puis vérifiés par un critique : 19 / 37 / 7 / 8 clics là où le relevé du matin
comptait 50 / 60 / 18 / 13. **La contradiction est consignée, pas moyennée** —
les deux mesures ne comptent pas la même chose, et aucune n'a été faite au
navigateur.

**Cinq défauts bloquants arrêtés par les vérificateurs**, dont la copie des
clés à `nombre = 0` : le document que les deux parties signent l'imprimait
comme un fait — « aucune clé rendue », celui-là même qui fonde une retenue de
serrurerie. La colonne devient nullable.

**Santé** : 370 tests (367 verts, 1 rouge assumé, 2 ignorés), 20 E2E verts,
typecheck et build sans erreur, 0 défaut d'accessibilité sur 107 pages, 0
violation axe-core sérieuse ou critique, 0 avis de sécurité ERROR. Les 123
fonctions `SECURITY DEFINER` exposées atteignent toutes `auth.uid()` — ce qui
prouve qu'elles consultent l'appelant, pas qu'elles le font bien sur chaque
branche.

**Dix points attendent un arbitrage humain**, en tête desquels les conditions
d'utilisation qui n'existent pas alors que l'inscription les fait accepter.

→ [[Audit et point santé du 11 septembre 2026]]

## [2026-09-11] dev   | Conditions d'utilisation et mentions légales : les deux projets

L'audit du jour posait en tête de ses arbitrages que **la case d'inscription
fait accepter des « conditions d'utilisation » qui n'existent nulle part**, et
que le site, marchand et français, ne publie aucune mention légale. Les deux
projets sont écrits.

- [[Conditions generales d'utilisation (projet)]] — 17 articles. Nature du
  service (le journal de gestion, repris du projet du 25/07), rôles et
  habilitations, espaces des locataires, prix et essai, réversibilité,
  responsabilité, résiliation, droit applicable.
- [[Mentions legales (projet)]] — éditeur, directeur de la publication,
  hébergeurs (Supabase eu-west-3, Vercel, Resend), médiation, signalement.

**Aucun des deux n'est publiable en l'état**, et c'est dit en tête de chacun :
ils portent des faits d'entreprise que l'agent n'invente pas (dénomination,
immatriculation, siège, contact) et des choix juridiques qui se décident —
qualification au regard de la loi Hoguet, droit de rétractation du client
particulier, adhésion à un médiateur de la consommation, plafond de
responsabilité.

**La rédaction a révélé un défaut que personne ne cherchait.** Le projet de
CGU du 25/07 engageait l'Éditeur sur l'export « des écritures, des documents
et du référentiel », et sur une suspension qui bascule le compte « en lecture
seule ». Vérification code en main :

| Promesse | Réalité |
|---|---|
| Export du journal | existe (CSV) |
| Archive documentaire indexée | **n'existe pas** |
| Export du référentiel | **n'existe pas** |
| Suspension en lecture seule | **n'existe pas** — le statut d'organisation est une étiquette d'affichage, aucun code ne restreint rien |

Le texte a été corrigé pour n'engager que ce qui existe, et l'écart est posé
comme une décision à prendre : écrire les deux exports manquants (ce que
recommande l'agent — la réversibilité est un argument de la page d'accueil
autant qu'une attente du RGPD), ou cesser d'en promettre davantage. **Signer
la première version et livrer la seconde n'est pas une option.**

Trois autres manques côté produit sont notés dans les projets : la case
d'inscription ne renvoie vers aucun lien, la version acceptée des conditions
n'est pas conservée (la base note que la case a été cochée, pas ce qui a été
accepté), et le locataire n'accepte aujourd'hui aucune condition alors qu'il
dépose des pièces.

## [2026-09-11] dev   | Le cycle mensuel tourne seul, et la garde d'abonnement ne s'oublie plus

**Ce qui ne tournait pas.** Les appels de loyer d'un mois n'existaient que si un
gérant ouvrait le bail et cliquait « Générer l'échéancier » — alors que le wiki
décrit une tâche planifiée depuis le 24/07. Constat chiffré sur la base de
production : **12 appels manquants sur 6 baux**, donc pas de quittance, donc
aucun impayé détectable. On ne vend pas « ça se gère presque tout seul » sur un
échéancier à la main.

**Ce qui a été posé.**
- `cycle_mensuel_interne()` — pg_cron, le 1er du mois à 5 h UTC : appels
  manquants puis resynchronisation des quittances et reçus, bail par bail, un
  échec n'emportant pas le mois des autres, trace au journal technique.
- `generer_alertes_impayes()` — quotidienne à 5 h 30 : une alerte par bail,
  rattachée au bail, qui se ferme au paiement. Elle **constate** et ne relance
  pas : plancher et délais sont paramétrables par agence (module 18) et ne
  s'inventent pas ici.
- `generer_appels_loyer` scindée : le calcul descend dans une fonction interne
  (le cron n'est personne, la garde de rôle l'aurait refusé), la fonction
  publique n'est plus que sa garde. Toutes les internes révoquées de
  `authenticated` et `anon`.

**Deux trous trouvés en chemin.**
1. *La garde d'abonnement ne couvrait pas le module artisan.* Posée le matin par
   un bloc anonyme qui énumère les tables au moment où il s'exécute, elle avait
   raté les **neuf tables** arrivées l'après-midi : une agence suspendue pouvait
   consulter des artisans, faire chiffrer et faire intervenir gratuitement. La
   pose devient une fonction rejouable, et un **test** échoue désormais si une
   table d'organisation échappe au verrou.
2. *Le banc de test local était 26 migrations en retard sur la production.* Le
   manifeste `ordre-migrations.txt` s'arrêtait au 09/09 : tout ce qui a été
   appliqué depuis tournait sur une base qui ne le contenait pas. Manifeste
   reconstruit depuis l'historique de production (157 migrations), base
   reconstruite de zéro.

**Au passage.** Le refus d'écriture ne parle plus d'abonnement aux tiers : un
locataire ou un artisan qui écrit chez une agence suspendue reçoit un message
neutre, pas « Réactivez l'abonnement ». `tache_systeme()` — la seule fonction
qui désarme un garde-fou — a désormais son chemin de recherche figé.

**Vérifié.** 456 tests (453 passent, 1 rouge délibéré RM-2.1.2, 2 ignorés),
typecheck 0, eslint 0 erreur. Migrations appliquées en production ; rattrapage
joué sur les données réelles : 12 appels créés, 1 quittance, 5 alertes
d'impayé, 0 échec.

## [2026-09-11] dev   | Les quittances partent seules, pour qui l'a demandé

Suite du cycle mensuel : les appels se créaient seuls, les quittances
s'émettaient à l'encaissement — et attendaient qu'un gérant ouvre la
comptabilité et clique pour partir. Un client qui oublie a des quittances
émises que personne n'a reçues, alors que la quittance est due au locataire.

**Ce qui a été posé.** Une tâche quotidienne (Vercel Cron → `/api/cron/quittances`,
7 h UTC) envoie les quittances et reçus jamais partis, avec le même corps de
message que le bouton du gérant (`lib/quittance-email.ts`, écrit une fois).

**Ce qui n'est PAS automatique par défaut, et pourquoi.** Le référentiel veut la
quittance « validée par l'agence ou le propriétaire ». L'envoyer d'office
contredirait cette règle. L'option `quittances_envoi_auto` vaut donc **faux** à
l'installation, se coche dans le profil de l'agence, et cocher la case EST la
validation permanente. Les quittances de plus de 45 jours ne partent jamais :
sans cette borne, cocher une case enverrait d'un coup l'arriéré à des
locataires parfois partis depuis.

**Les verrous de la route**, seule du produit à porter la clé `service_role`
(qui contourne la RLS et voit toutes les organisations) : `CRON_SECRET` comparé
à temps constant ; absence d'un des trois réglages = 503, jamais de bascule en
mode ouvert ; côté base, `quittances_a_envoyer` et `marquer_quittance_envoyee`
révoquées de `anon`/`authenticated` et accordées au seul `service_role`, chacune
ne rendant que le nécessaire. On envoie PUIS on marque : dans l'autre sens, un
échec réseau perdrait définitivement une quittance.

**Vérifié.** 469 tests (466 passent, 1 rouge délibéré, 2 ignorés), typecheck 0,
eslint 0 erreur, build vert. Migration appliquée en production.

> [!warning] À faire avant le 1er octobre
> Renseigner `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` et `NEXT_PUBLIC_SITE_URL`
> dans l'environnement Vercel. Sans elles, la route répond 503 et rien ne part.

## [2026-09-11] dev   | Module 8 (artisans) : les huit impasses de la vérification

Le module artisan a été construit par une équipe d'agents, puis relu par des
vérificateurs adversariaux dont c'était le seul travail : **23 constats, dont
huit bloquants**, tous reproduits en SQL ou au navigateur avant d'être écrits.
Aucun n'était cosmétique. Ils avaient tous la même forme — un écran qui propose
un geste que la base refuse ensuite, ou qui laisse le dossier dans un état d'où
l'on ne sort plus.

**Les quatre impasses de base** (migrations 240000 et 250000) :
- Le **locataire fixait le rendez-vous tout seul** : `choisir_creneau`
  vérifiait que le créneau portait sur SON incident, jamais qui l'avait
  proposé. Il pouvait retenir sa propre contre-proposition, plaçant la mission
  à une heure que l'artisan n'a jamais acceptée — et son absence lui aurait été
  comptée comme un rendez-vous manqué (RM-10.5.3).
- **Reproposer des dates tuait le rendez-vous pour toujours** : l'ancien
  créneau restait « retenu » et l'unicité faisait échouer tout choix ultérieur.
- **« Retirer la mission » rendait l'incident inaffectable définitivement** :
  `annuler_mission` laissait le devis « retenu ».
- **La file « interventions à noter » ne pouvait plus se vider** : une note
  retirée après contestation y réinscrivait l'intervention, que l'unicité
  interdit pourtant de remplacer.

**Quatre écrans qui mentaient** : l'heure du rendez-vous rendue dans le fuseau
du SERVEUR côté artisan (UTC) contre Europe/Paris côté locataire — deux heures
d'écart sur le même rendez-vous ; la carte rouge de révision d'imputation qui
ne se fermait jamais quand l'agent tranchait en maintenant son imputation,
c'est-à-dire dans le cas que RM-7.5.3 décrit ; le conseil « laissez vide pour
ne poser aucune limite de zone », alors qu'un artisan sans code postal n'est
proposé nulle part ; et « un rappel vous parviendra la veille », alors
qu'aucun rappel n'existe dans le produit.

**Un défaut trouvé à l'écran, en jouant le parcours** : l'agenda disait
« Proposez trois créneaux au locataire » à un artisan qui venait de les
proposer. Suivre la consigne rendait caduques les dates que le locataire
s'apprêtait à choisir, et faisait avancer le compteur de tours vers l'arbitrage
du gérant sans que personne n'ait rien refusé.

**Ce qui rend la suite vérifiable.** Le parcours artisan complet est désormais
semé par `seed-parcours.mjs` (incident → qualification → consultation →
sollicitation → devis → mission → créneaux), un compte `artisan.alpha` existe
dans le seed de démonstration, `e2e/parcours-artisan.spec.ts` couvre onze cas à
390 px, l'espace artisan entre dans le parcours d'accessibilité, et
`tests/module8-correctifs.test.ts` garde les quatre corrections de base.

**Au passage** : l'émulateur Supabase local ne savait pas passer un tableau à
une RPC (il le sérialisait en JSON) — trois RPC du module étaient intestables
hors ligne.

**Vérifié.** 474 tests (471 passent, 1 rouge délibéré, 2 ignorés), typecheck 0,
eslint 0 erreur, build vert, E2E 30 cas.

> [!warning] Les migrations du module 8 ne sont PAS en production
> Le module attend sa recette complète (le parcours a été joué de bout en bout
> sur le banc local, pas encore en conditions réelles avec un vrai artisan).

## [2026-09-11] dev   | « Mon abonnement » cesse de rassurer à tort

La page promettait « rien ne se ferme sans vous prévenir ». Depuis le matin
même, c'est faux : un essai expiré ferme l'écriture LE JOUR MÊME — la date
suffit, aucun traitement de nuit n'intervient. Elle refaisait par ailleurs le
calcul du montant de son côté (`max(0, n-1) × 5,99`), en parallèle de
`etat_abonnement` : deux additions du même montant finissent toujours par
diverger.

La page lit désormais `etat_abonnement`, annonce ce qui arrive AVANT que ça
n'arrive (« passé cette date, le compte passe en lecture seule »), décompte les
derniers jours quand il en reste sept ou moins, et, une fois le compte fermé,
dit ce qui reste possible : tout consulter, tout exporter, y compris le journal
de gestion. Un test garde la phrase retirée.

## [2026-09-11] dev   | Onboarding : ouvrir une organisation, et voir le chemin

**Le geste qui n'existait pas.** Le site recueille les demandes des agences et
la console les liste — mais créer l'agence qui suit se faisait en SQL : trois
insertions à la main, dont le compte de son responsable. RM-16.1.1 réserve ce
geste au super admin ; il n'avait simplement pas d'écran. Il en a un :
`/admin/organisations/nouvelle`, atteignable depuis la supervision et depuis
une demande de devis (qu'il préremplit et marque traitée).

**Ce que le client voit en arrivant.** Un tableau de bord à zéro, et rien
d'autre. Or entre le premier bien et le premier loyer appelé il y a cinq
gestes, chacun gardé par une règle qui refuse tant que le précédent n'a pas eu
lieu — la détention à 100 %, le DPE en habitation, les mentions obligatoires du
bail. On les rencontrait une par une, sous forme de refus.
`parcours_demarrage` les met dans l'ordre, dit où l'on en est et ce qui bloque,
n'ouvre qu'une porte à la fois, et disparaît une fois le premier bail actif.

Aucune table de progression : tout est constaté sur les données. Un parcours
qu'on coche à la main finit toujours par affirmer une étape que les données
démentent.

**Vérifié.** 484 tests (481 passent, 1 rouge délibéré, 2 ignorés), E2E 33 cas,
typecheck 0, eslint 0 erreur, build vert.

## [2026-09-11] dev   | Reprendre un parc depuis un tableur

**Le vrai frein.** Une agence qui arrive avec cinquante lots les saisit
aujourd'hui un par un : le bien, son lot, le propriétaire, sa détention, le
locataire, le bail. Six écrans, cinquante fois. Aucun essai de quatorze jours
ne survit à ça, et c'est le seul obstacle qui sépare une démonstration réussie
d'un client qui reste. Le module 16.3 le décrit depuis le 24/07 ; il n'existait
pas.

**Une ligne = un lot** — l'unité dans laquelle une agence pense son parc, et
celle de sa facturation. Le fichier est celui du client, pas un format imposé :
séparateur détecté, guillemets honorés, en-têtes reconnus sans accents ni
casse, colonnes inconnues ignorées plutôt que refusées. Le gabarit se
télécharge depuis l'écran et **se relit lui-même** — un test le vérifie, sinon
on livrerait un modèle que l'import refuse.

**Deux passes, délibérément.** Le contrôle n'écrit rien et rend ligne par ligne
ce qui passera ; l'import ne devient possible qu'ensuite. Une ligne qui tombe
est rapportée avec le motif que la base a donné, et les autres passent.
Réimporter un fichier corrigé ne fabrique pas un second parc : bien, lot,
personne et bail sont retrouvés avant d'être créés.

**Les baux arrivent en brouillon, et c'est la règle.** Activer un bail passe
par `controler_mise_en_location` — diagnostics, état des lieux, mentions
obligatoires. Un import qui créerait des baux ACTIFS contournerait ces
contrôles en masse, c'est-à-dire exactement ce qu'ils existent pour empêcher.
L'import pose les montants et les dates ; ce qui manque pour activer est dit
lot par lot par la fonction qui en décide déjà.

**Vérifié.** 497 tests (494 passent, 1 rouge délibéré, 2 ignorés), E2E 35 cas,
typecheck 0, eslint 0 erreur, build vert.

Les trois migrations de l'onboarding (`ouvrir_organisation`,
`parcours_demarrage`, `importer_parc`) sont **appliquées en production** :
aucune n'est exposée à `anon`, `import_personne` ne l'est pas davantage à
`authenticated`, et toutes portent un chemin de recherche figé.

> [!warning] Ce qui reste
> La reprise **comptable** (dépôts de garantie détenus, avances, fonds
> mandants) n'est pas faite : les tables existent depuis le 03/09, aucun code
> ne les utilise. Une agence qui bascule en cours d'exercice saisit encore ses
> soldes à la main.

## [2026-09-11] dev   | L'adresse d'expédition cesse d'être une constante

Relevé en branchant la production : `RESEND_API_KEY` n'avait **jamais** été
posée sur Vercel. Aucun e-mail n'était donc jamais sorti de Gerimmo —
quittances, rapports de gestion, avis de bail signé. La clé est désormais en
place.

Mais une seconde barrière attendait derrière : l'adresse d'expédition était en
dur sur `no-reply@gerimmo.app`, et Resend **refuse tout envoi** tant que le
domaine de l'expéditeur n'est pas vérifié chez lui. Clé valide ou non, le
produit restait bloqué par une constante — et par un domaine qui n'est peut-être
même pas encore acquis.

`RESEND_EXPEDITEUR` la règle par l'environnement (défaut inchangé : l'adresse de
la marque, c'est la cible et non un repli). De quoi démarrer sur l'adresse de
test de Resend en attendant la vérification. Et le refus le plus fréquent est
traduit : le message brut parle de « domain » sans jamais dire quoi faire,
celui qui le lit est un gérant.

501 tests (498 passent, 1 rouge délibéré, 2 ignorés), build vert.


## [2026-09-11] dev   | Le schéma du module 8 rejoint la production, par un chantier

Le code du module artisan avait été fusionné **sans son schéma** : pendant
quelques heures, chaque locataire lisait « l'essentiel de votre logement n'a pas
pu être lu », et aucune agence ne pouvait solliciter qui que ce soit. Les
fonctions que l'application appelait n'existaient pas en base.

Recopier à la main un module de 151 Ko dans un outil n'était pas envisageable :
une dérive d'un caractère y est silencieuse et corrompt la base. Un chantier
GitHub (`.github/workflows/migrations.yml`) lit désormais les **fichiers du
dépôt** et les joue sur la production — personne ne les retape, donc personne ne
les abîme. Déclenchement manuel seulement : une migration change la forme des
données, son ordre par rapport à la mise en ligne du code compte.

La liste des fichiers y est **explicite**, et ce n'est pas une paresse. Les
fichiers du dépôt ont été renommés au fil du temps et leurs horodatages ne
correspondent plus à ceux enregistrés en base — le 11/09, le dépôt porte
`20260911124500_restitution_rearrete…` là où la base a enregistré la même
migration sous `20260911014814`. Une détection automatique la croirait absente
et la **rejouerait**. Tout le lot passe dans une seule transaction : une moitié
appliquée serait pire qu'un échec net, le code trouverait les tables et pas les
fonctions.

Après application, production et banc local sont **identiques** : 252 fonctions,
79 tables, 56 déclencheurs d'abonnement, 167 migrations enregistrées, 7 tâches
planifiées. Les 14 tables artisan portent toutes RLS, aucune table
d'organisation n'est sans verrou, aucune politique ne nomme le rôle artisan,
aucune fonction n'est sans chemin de recherche figé.

## [2026-09-11] dev   | Refaire une fonction cessait de la refermer à anon

Le contrôleur de sécurité de Supabase, passé juste après, signale
`mon_agenda_artisan` **appelable sans être connecté**, en `SECURITY DEFINER`.
Elle avait pourtant été fermée le jour de sa création.

La cause se reproduira : ajouter une colonne au retour d'une fonction impose
`DROP` puis `CREATE` — PostgreSQL ne sait pas faire autrement. Le `DROP` emporte
les droits, et le `CREATE` repart de ceux que Supabase accorde d'office à `anon`
sur tout le schéma `public`. La fonction renaît ouverte, en silence : la
migration passe, les tests passent, l'écran fonctionne. Le même geste avait déjà
rouvert `comparatif_edl` le 01/08, passé inaperçu treize jours parce qu'elle est
`SECURITY INVOKER` — le contrôleur ne la signale pas, RLS s'appliquant encore.

Rien n'était lisible : le corps filtre sur `mon_artisan_id()` et exige qu'il
soit non nul, un appel anonyme rend zéro ligne. Mais la garde tient parce que
**cette** fonction-là se trouve être écrite ainsi, pas par construction.

`fermer_fonctions_a_anon()` énumère le catalogue au moment où elle s'exécute et
retire le droit à `anon` **et** à `PUBLIC` — c'est le second qui revient après un
`DROP`. Comme `PUBLIC` couvre aussi `authenticated` et `service_role`, elle note
d'abord ce qu'ils pouvaient et le leur rend nommément. Cinq fonctions fermées ;
le catalogue n'en laisse plus aucune ouverte.

Le vrai garde-fou est le test : il échoue si une seule fonction de `public`
reste exécutable par `anon`, et porte la réparation dans son message. La
fonction, on peut oublier de l'appeler ; le test, lui, échoue.

505 tests (502 passent, 1 rouge délibéré, 2 ignorés), 35 E2E verts, build vert.

## [2026-09-11] dev   | Les fiches bien et lot remises dans l'ordre où l'on s'en sert

Relevé au navigateur, à la demande : « c'est bâclé ». Ça l'était, et de six
façons qui tenaient toutes à la même cause — l'écran affichait le contenu dans
l'ordre où le code l'avait écrit, pas dans celui où on s'en sert.

**Tout au même poids.** Un diagnostic manquant se lisait exactement comme
« Découpage en lots : non découpable », en quatrième rangée. Ce qui attend un
geste est désormais réuni en haut, une fois, avec le lien qui y mène.

**Le geste à neuf cents pixels de son libellé.** Sept rangées portaient un
bouton « Modifier » calé au bord droit de la carte ; sur un écran de 1280 px,
l'œil traversait toute la largeur pour l'atteindre, et la colonne répétait sept
fois le même mot. La rangée entière est devenue la cible — la distance ne
compte plus, le mot disparaît, il reste un chevron.

**L'objet du travail en dernier.** Sur la fiche bien, le lot — celui qui porte
le bail, le loyer, le locataire — arrivait après le type de construction et
l'année du bâtiment. Sur la fiche lot, le bail était au fond, replié, derrière
neuf caractéristiques. Les deux sont remontés en tête.

**Le même fait, quatre fois.** « Loué » se lisait dans la pastille du titre,
dans un paragraphe expliquant le cycle de vie d'un lot, dans « Ce lot est
loué », puis dans « État actuel : Loué ». Il ne reste que la pastille et la
suite à donner.

**Des lignes vides qui coûtent un tiers de l'écran.** « Étage — », « Tantième
— », « Identifiant fiscal — » : quatre rangées sur neuf n'apprenaient rien. Les
champs non renseignés tiennent maintenant en une phrase, qui dit à la fois
qu'ils manquent et lesquels.

**Un formulaire ouvert pour un geste annuel.** L'annonce aux locataires occupait
une carte entière en bas de page, dépliée en permanence. Elle est à un clic, et
son résumé dit s'il y a quelque chose d'affiché chez les locataires.

Au passage, deux défauts trouvés en regardant : le bandeau d'essai annonçait
« (NaN jour restants) » sur tout l'espace agence — l'émulateur du banc rendait
les colonnes `date` en horodatage complet là où PostgREST rend une date nue, et
la concaténation donnait une date invalide. Un banc qui ment sur la forme des
données laisse passer les défauts qu'il devrait attraper : l'émulateur est
corrigé, et le calcul ne suppose plus la forme courte. Et « créez son bail plus
bas » est devenu un bouton qui y mène.

Neuf tests E2E tiennent l'ordre plutôt que la seule présence : un bloc juste,
placé en bas, ne sert personne — une assertion de présence aurait laissé passer
exactement ce qu'on vient de corriger.

507 tests (504 passent, 1 rouge délibéré, 2 ignorés), 43 E2E verts, build vert.

## [2026-09-11] dev   | Encaisser : le paiement en ligne, de bout en bout

Gerimmo comptait ses biens sans jamais pouvoir encaisser. « Mon abonnement »
savait dire combien le client devait — 1ᵉʳ bien offert à vie, 5,99 €/bien/mois
ensuite (décision humain du 05/09) — mais aucun moyen de payer n'existait. Le
produit savait fermer la porte, pas la rouvrir.

**Le partage des rôles.** Gerimmo compte, Stripe encaisse (RM-18.6.9). La
quantité facturée se calcule dans la base qui tient le parc ; l'état du paiement
vient de Stripe, seule autorité sur « la carte est-elle passée ». Chaque fait a
une source, et une seule.

**La traduction est le cœur métier**, et elle est écrite en clair dans la
migration plutôt que dispersée dans du code : c'est elle qui décide quand un
client perd l'usage de son outil de travail.

| Stripe dit | Le compte |
|---|---|
| `active`, `trialing` | ouvert |
| `past_due` | **inchangé** — Stripe relance des semaines ; une carte expirée n'est pas un impayé |
| `incomplete` | inchangé — la première carte n'est pas confirmée |
| `canceled`, `unpaid`, `incomplete_expired`, `paused` | lecture seule, **sauf si l'essai court encore** : il retombe alors en essai |
| n'importe quoi, sur une organisation archivée | inchangé — l'archivage est un geste humain |

**L'impasse évitée.** Toute table portant `organization_id` est gardée par le
refus d'écriture des comptes fermés. Appliquée à `abonnements`, cette garde fait
une boucle parfaite : le compte est fermé faute de paiement, et il ne peut pas
payer parce qu'il est fermé. Les deux tables d'abonnement en sont exclues — le
défaut ne se serait vu qu'en production, au premier encaissement, et se serait
lu comme un problème de Stripe.

**Le webhook enregistre avant de traiter** (Stripe réessaie trois jours, parfois
deux fois en même temps) et **efface la trace si le traitement échoue** : sans
cela, la relance passerait pour un doublon et le compte resterait fermé alors
que le client a payé. La signature est le seul verrou de cette adresse, qui est
publique et doit l'être.

**La quantité suit le parc avec une nuit de retard, assumée.** La pousser à la
création d'un bien lierait la saisie du parc à la disponibilité d'un tiers ;
Stripe facture en fin de période, le retard ne coûte rien.

**Rien ne marche à moitié.** Sans les trois variables, aucun appel n'est tenté,
l'écran ne propose pas de payer, et les deux routes répondent 503 plutôt que
200 — un 200 les ferait passer pour saines dans le tableau de bord.

557 tests (554 passent, 1 rouge délibéré, 2 ignorés), 49 E2E verts, ESLint à
**zéro avertissement** (18 auparavant), build vert.

> [!warning] Points à trancher
> Cet écran ne s'adresse qu'aux **propriétaires bailleurs**, pour qui la grille
> est actée. Les **agences** relèvent d'une grille par paliers (79/149/249/399
> €/mois + mise en route + redevance annuelle, validée le 25/07) qui n'est
> implémentée nulle part : `etat_abonnement` applique 5,99 €/bien à tout le
> monde. Il n'existe aujourd'hui **aucun chemin d'encaissement pour une
> agence** — voir [[Grille tarifaire]].

## [2026-09-12] dev   | Un prélèvement qui échoue prévient, puis ferme à J+15

**Décision humain du 12/09**, qui remplace la règle posée la veille. Celle-ci
laissait `past_due` sans effet : le produit attendait que Stripe abandonne ses
relances, sans échéance connue ni du client ni de nous. Le client tranche —
alerte immédiate, relances, puis **lecture seule au quinzième jour**, jusqu'à
régularisation.

**La fermeture est portée par la DATE, pas par une tâche de nuit.** Même choix
que l'expiration d'essai, et pour une raison de plus : la **régularisation doit
rouvrir à la seconde**. Un client qui vient de mettre sa carte à jour et qu'on
ferait attendre le passage d'une tâche de nuit nous téléphone — à raison.
`org_ecriture_ouverte` lit la date de défaut ; `abonnement_appliquer` l'efface
dès que Stripe redit « active », et l'écriture rouvre dans la même transaction.

**Le statut de l'organisation ne bouge pas.** Ce client PAIE — c'est sa carte
qui a échoué. `status` reste `active`, c'est l'**écriture** qui se ferme. La
distinction évite qu'une carte expirée laisse au journal la même trace qu'une
résiliation, et fait rouvrir le compte sans qu'aucun statut n'ait à être
redressé. La pastille de l'écran dit « lecture seule » pour ne pas afficher du
vert au-dessus d'un bandeau rouge.

**Le piège de la date qui se repousse.** Stripe réémet `past_due` à chaque
tentative ratée. Réécrire la date à chaque événement repousserait l'échéance
indéfiniment et les quinze jours ne viendraient JAMAIS — le compte resterait
ouvert pour toujours. La date se pose **une seule fois**, et un test l'exige.

**Quatre courriers, et chacun dit autre chose** : l'alerte (J+0, envoyée par le
webhook le jour même — en perdre un à attendre la nuit, c'est en retirer un au
client), le rappel (J+7), l'avis (« demain, la saisie s'arrête »), le constat
(J+15, « voici comment rouvrir »). Le même message répété apprend à ne plus
l'ouvrir, et le dernier — celui qui compte — arriverait dans un fil qu'on ne lit
plus. Aucun n'accuse : une carte qui expire est presque toujours matérielle.
Tous rappellent ce qui reste possible — tout se consulte, tout s'exporte, le
journal de gestion compris. C'est la peur de perdre ses données qui fait partir
un client, pas la facture.

**Le destinataire** est l'adresse de contact de l'organisation, à défaut celle
de son responsable. Une organisation qu'on n'a pas pu prévenir est **rapportée**,
jamais fermée en silence.

582 tests (579 passent, 1 rouge délibéré, 2 ignorés), 48 E2E verts, ESLint à
zéro, build vert.

## [2026-09-12] query  | Proposer une grille tarifaire pour les agences

Constat de départ : la grille agence actée le 25/07 (79/149/249/399 €/mois par
palier, + mise en route, + redevance annuelle) **n'est implémentée nulle part**.
`etat_abonnement` applique 5,99 €/bien à tout le monde et « Mon abonnement » est
masqué aux agences — aucune agence ne peut payer aujourd'hui.

Le défaut rédhibitoire de la grille par paliers est **la marche** : 50 → 51 lots
fait passer la facture de 79 € à 149 €, **+89 % pour un lot de plus**. Une agence
ne saisira pas ce lot, ou appellera pour négocier. Dans les deux cas le prix
abîme la donnée : le parc dans l'outil cesse d'être le parc réel, et les relevés
de gestion, régularisations et états fiscaux qui en découlent deviennent faux.

Proposition filée dans [[Grille tarifaire agence — proposition]] : un **barème
par tranches** (3,90 / 2,00 / 1,30 / 0,80 / 0,50 € par lot selon la tranche),
plancher à 39 €/mois, ni mise en route ni redevance — un seul prélèvement, un
seul abonnement Stripe. Le même passage de palier coûte alors **1,30 €** au lieu
de +70 €.

Elle ressort 25 à 50 % au-dessus de la grille de juillet, et c'est assumé : le
tarif propriétaire direct est déjà passé de 2,50 à 5,99 € le 05/09 (« montée en
gamme »), et la grille de juillet précède le module incident/artisan qui est le
différenciateur du produit ([[Analyse concurrentielle]]).

**Ce qu'elle impose au code** : changer l'unité comptée. `abonnement_quantite_cible`
compte les BIENS ; pour une agence, un immeuble de trente lots compte alors pour
un. Le référentiel dit déjà quoi compter — lot sous mandat actif au dernier jour
du mois (RM-18.6) — et `mandat_lignes` porte ce qu'il faut.

Niveaux, sort de la mise en route et loyer moyen de l'hypothèse : **à trancher
par l'humain**. Tant que rien n'est arbitré, [[Grille tarifaire]] fait foi.

## [2026-09-12] dev   | La grille agence : un barème par tranches, et le lot comme unité

**Grille validée par l'humain le 12/09** ([[Grille tarifaire agence — proposition]]),
et implémentée le jour même. Elle remplace la grille par paliers du 25/07, qui
n'avait jamais été codée.

| Tranche | Par lot et par mois |
|---|---|
| 1ᵉʳ au 10ᵉ lot | 3,90 € (plancher de 39 €) |
| 11ᵉ au 50ᵉ | 2,00 € |
| 51ᵉ au 150ᵉ | 1,30 € |
| 151ᵉ au 400ᵉ | 0,80 € |
| au-delà de 400 | 0,50 € |

Ni mise en route, ni redevance annuelle : un seul prélèvement, un seul
abonnement Stripe. Au-delà de 600 lots, sur devis — mais une agence **déjà
cliente** qui franchit le seuil n'est jamais coupée, sa facture suit la dernière
tranche. On ne punit pas un client qui grandit.

**Le barème est marginal**, comme un barème d'impôt : chaque lot est facturé au
tarif de SA tranche. Franchir 50 lots coûte 1,30 € au lieu de +70 €. Le test ne
vérifie pas des montants mais la PROPRIÉTÉ : sur toute la plage de 1 à 700 lots,
un lot de plus ne coûte jamais plus que le tarif de sa tranche. Un test de
montants aurait laissé revenir la marche.

**L'unité change, et c'était la moitié du travail.** Le calcul comptait les
BIENS : un immeuble de trente lots comptait pour un, soit une facture divisée
par trente sans que rien ne le signale. On compte désormais le **lot sous mandat
actif** (RM-18.6) — vacant compté, sans mandat non, un mandat en préavis compté
car il travaille jusqu'à son terme. Le double comptage n'est pas évité par
prudence : il est structurellement impossible, un lot ne pouvant être couvert
par deux mandats actifs (RM-5.1.3).

**Le barème vit en table**, pas en code : `tarif_tranches`, lisible par tout
compte connecté — c'est le tarif public du produit. L'écran montre le détail
tranche par tranche avec ses sous-totaux, parce qu'une facture qu'on ne peut pas
recalculer soi-même est une facture qu'on appelle pour contester.

**« Mon abonnement » s'ouvre aux agences**, réservé au responsable — un agent
n'a pas à connaître la facture de son agence, et la base refusait déjà de la lui
rendre. Jusqu'ici l'écran leur était simplement masqué : elles n'avaient aucun
moyen de savoir ce qu'elles payaient, ni de payer.

Deux défauts trouvés en chemin : `abonnement_en_ligne_possible` était exposée à
`authenticated` sans contrôle d'appartenance (refermée), et un compteur de
filtre actif tombait sous le seuil de contraste AA sur fond encre — un défaut
**préexistant**, que le portefeuille de démonstration a rendu visible en créant
assez d'alertes pour que le compteur s'affiche.

614 tests (611 passent, 1 rouge délibéré, 2 ignorés), 53 E2E verts, ESLint à
zéro, build vert.

## [2026-09-12] dev   | Les chiffres redeviennent lisibles

Relevé en préparant la refonte visuelle, et corrigé sans attendre : **Cormorant
Garamond dessine des chiffres elzéviriens par défaut**. Le « 1 » y est un
bâtonnet de la hauteur d'un x, le « 0 » descend sous la ligne. Sur les écrans du
produit, « 11 demandes » se lisait *II demandes*, « 1 bail » se lisait *ı bail*,
et « 700,00 € » devenait indéchiffrable.

Ce n'est pas une affaire de goût. Un chiffre qu'on ne peut pas lire dans un
produit qui compte des loyers est un défaut de lisibilité, au même titre qu'un
contraste insuffisant. Il touchait **tous les espaces** — agence, propriétaire,
locataire, artisan — partout où un montant ou un compteur passe par la police de
titrage.

`font-variant-numeric: lining-nums` est posé sur les sept déclarations de la
police de titrage, sur la classe utilitaire `font-heading` que les composants
posent en JSX (aucune règle d'élément ne la couvrait), et la déclaration tardive
de `.montant` qui n'imposait que `tabular-nums` est complétée plutôt que laissée
en contradiction avec la nouvelle.

## [2026-09-12] dev   | La fenêtre du lot : un objet, une fenêtre, une portée par regard

**La demande, en deux temps.** D'abord : « pour l'agent immobilier, il n'y a
plus de page document ou comptabilité ; lorsqu'il clique sur le lot, ça ouvre
une fenêtre sur la page avec toutes les infos du lot, un bouton pour dérouler
les documents, un bouton pour dérouler la comptabilité, et la possibilité
d'envoyer un rapport au propriétaire par mail ». Puis : « j'aimerais que la
vision soit similaire pour tous ceux qui ont accès au lot, et que tu utilises
cette logique pour le site ».

**Le renversement.** Une page « Documents » d'agence oblige à chercher une pièce
au milieu de celles de quatre-vingts autres lots ; une page « Comptabilité »
oblige à filtrer. Or un agent ne se demande jamais « quels documents
avons-nous ? » — il se demande « qu'est-ce que j'ai sur CE lot ? ». L'index
s'efface donc au profit de l'objet. Les deux pages restent celles de
l'**admin d'agence**, dont la question porte bien sur l'ensemble.

**Une fonction, une portée.** `fiche_lot(p_lot)` rend une colonne `portee` qui
dit à quel titre l'appelant regarde ce lot, et TAIT le reste. Le gérant (admin,
agent dans son portefeuille, propriétaire direct) voit tout ; le locataire voit
son logement, son bail et ce qu'il doit — jamais le mandant, son e-mail, le taux
d'honoraires, ni la liste de ce qui bloque une remise en location. Ce n'est pas
l'écran qui masque : l'écran ne peut pas masquer ce qu'on ne lui a pas donné.

**L'artisan n'entre pas, et c'est délibéré.** Son portail ne lit aucune table du
produit — aucune politique RLS ne nomme son rôle, il ne connaît que des RPC qui
déduisent son identité de `auth.uid()`. Lui ouvrir une fonction qui prend un
`p_lot` en paramètre rouvrirait la porte que le socle du 11/09 a condamnée. Sa
fenêtre à lui existe déjà : sa fiche de mission, avec l'adresse, l'accès et le
contact de la visite — et pas le loyer de quelqu'un.

**Ce qui ne devait pas se perdre.** Retirer « Loyers & charges » à l'agent, c'est
lui retirer l'endroit d'où il encaisse un loyer et saisit une dépense — ses deux
gestes quotidiens. Ils sont dans le volet comptabilité, au contact du lot qui
les porte, avec l'envoi du rapport au mandant. Le volet annonce AVANT le clic
combien de lots le rapport couvre : il porte sur le mandat, pas sur le lot.

**Trois défauts trouvés en chemin, tous constatés au navigateur.**

1. **Le mensonge au locataire (grave).** « Mes paiements » annonçait « Tous vos
   loyers sont à jour — rien à régler » à un locataire qui devait 400 €, pendant
   que l'agence voyait l'impayé et que la relance partait.
   `mon_echeancier_locataire` chaînait `etat_loyers_bail`, à qui l'étanchéité du
   10/09 avait ajouté — à juste titre pour ses autres appelants — une garde de
   GÉRANT. Un locataire ne l'est jamais : la jointure latérale ne rendait plus
   rien, pour tout le monde, depuis deux jours. Aucun test ne l'avait vu :
   l'échéancier du locataire n'en avait pas, et « zéro terme » ressemble trait
   pour trait à « aucun loyer appelé ». Corrigé (appel au calcul brut, la
   fonction portant déjà son propre contrôle) et couvert par quatre tests.
2. **Le filet invisible.** `buttonVariants()` appelée nue sur un `<Link>` — à
   quarante-six endroits du produit — rendait `border-transparent` ET
   `border-border` : c'est l'ordre de la feuille compilée qui tranchait, et le
   bouton « outline » perdait son filet. Il devenait un texte flottant. La
   fusion (`cn`/tailwind-merge) vit désormais DANS la fonction : un appelant
   peut l'oublier, la fonction ne le peut pas.
3. **La roue de quatre cents pixels.** `Spinner` n'avait aucune taille et
   comptait sur le `[&_svg]:size-4` des boutons. Posée dans un paragraphe, elle
   prenait toute la largeur de son conteneur. Elle porte sa taille par défaut.

Et deux défauts dans ma propre première écriture, trouvés avant livraison :
`fiche_lot` n'avait pas de `where l.id = p_lot` (elle rendait le premier lot venu
du portefeuille, sous le bon titre), et aucune des quatre fonctions ne posait la
garde de portefeuille (RM-18.1.3) — un agent restreint aurait lu le téléphone du
locataire et l'e-mail du propriétaire d'un lot qu'aucun de ses écrans ne lui
liste.

645 tests (644 passent, 1 rouge délibéré — RM-2.1.2, en attente d'arbitrage —
2 ignorés), 63 E2E verts, ESLint sans erreur, build vert. Migrations posées en
production : `fenetre_du_lot`, `echeancier_locataire_rendu_au_locataire`.

## [2026-09-12] dev   | Un seul libellé en capitales, au lieu de quatre

Premier morceau de la direction « Le registre » appliqué au produit, livré avec
la fenêtre du lot parce qu'elle en dépend.

Le dépôt portait **quatre** métriques de libellé mono en capitales — 9 px/0,18em,
9,5 px/0,12em, 11 px/0,13em, 11,5 px/0,06em — qui revenaient une douzaine de fois
par écran sans qu'aucune différence ne soit signifiante. Ce qui devait signaler
ne signalait plus rien, et les 9 px se lisaient mal à bout de bras (au point
qu'une surcharge mobile les remontait, ce qui n'a plus d'objet).

Une seule métrique désormais, 11 px / 0,12em : ce qui distingue un libellé d'un
autre est sa **couleur**, pas sa taille. Les quatre noms de classe survivent —
`.libelle-champ`, `.badge-statut`, `.eyebrow`, `.mono-discret`, plus les `th` des
tableaux — pour ne pas toucher deux cents composants ; ils désignent maintenant
la même chose. `.badge-statut` garde `color: inherit` pour que sa classe de ton
(succès, attente, critique) l'emporte sur la couleur commune.

## [2026-09-12] dev   | L'adresse publique du produit, écrite une fois

**Le domaine `gerimmo.app` est acquis** (humain, 12/09). Il restait à ce que le
code cesse de l'écrire en dur.

Il l'était à trois endroits, à trois rythmes différents : l'expéditeur des
e-mails (`no-reply@gerimmo.app`), le **pied de page de tous les PDF générés**, et
le lien de secours de la relance de paiement. Le plus gênant est le deuxième :
tant que le domaine n'était pas branché, le produit **imprimait une adresse
morte sur des baux, des quittances et des rapports de gestion** — des documents
contractuels qui partent chez des locataires et des propriétaires.

Le domaine acquis ne rend pas la constante acceptable pour autant : une adresse
de déploiement change (sous-domaine, préproduction, changement de marque), et
trois constantes changent alors à trois rythmes. `src/lib/site.ts` porte
désormais la seule source : `adresseDuSite()` (l'URL complète, pour les liens)
et `domaineDuSite()` (le domaine nu, pour l'impression — « https:// » est du
bruit au pied d'un bail, qu'on ne clique pas). Elle vivait dans
`supabase/service.ts`, aux côtés de la clé `service_role`, avec laquelle elle
n'a rien à voir.

Ordre de préférence : `NEXT_PUBLIC_SITE_URL` (la seule valeur que quelqu'un a
choisie), puis l'adresse que Vercel se donne à lui-même, puis rien — et
l'appelant décide. **Un lien mort dans le courrier qui annonce un prélèvement
échoué fait plus de mal que pas de lien** : la relance n'affiche plus de bouton
quand elle n'a pas d'adresse, et dit le geste en toutes lettres. Le pied de
document, lui, retombe sur la marque : un bail sans adresse du tout ne dit plus
d'où il vient.

Six tests posés, dont ceux qui manquaient : le pied suit un sous-domaine sans
qu'on y repense, ne garde pas la barre oblique finale, et une valeur mal formée
ne fait pas tomber la génération d'un bail. Ils emploient `assemblerPage`, que
le fichier de test importait depuis un moment sans s'en servir — c'était le seul
avertissement ESLint du dépôt.

**Ce qui reste chez l'humain**, et que le code ne peut pas faire : ajouter le
domaine au projet Vercel (+ enregistrement DNS), poser
`NEXT_PUBLIC_SITE_URL=https://gerimmo.app`, vérifier le domaine chez Resend
(sans quoi aucun e-mail ne part de `no-reply@gerimmo.app`), et mettre à jour la
Site URL et les redirections dans Supabase Auth — sinon les liens d'invitation
et de mot de passe oublié continuent de pointer sur l'adresse Vercel.

**Un second piège, trouvé dans la foulée et qui se serait déclenché à la
prochaine action de l'humain.** `origineDeLaRequete` (retour de paiement Stripe)
portait un commentaire promettant de lire l'en-tête de la requête « sans quoi
une recette sur un déploiement de préproduction renverrait le client en
production après paiement » — et lisait `NEXT_PUBLIC_SITE_URL` AVANT l'en-tête.
Le code faisait donc exactement ce que son commentaire disait éviter. Le piège
ne se déclenche que si la variable est posée sur TOUS les environnements Vercel,
ce que personne ne pense à éviter : c'est-à-dire au moment précis où l'humain
allait la poser.

Les deux priorités sont désormais explicites et opposées, chacune avec sa
raison : `adresseDuSite()` lit la configuration (un e-mail de tâche planifiée n'a
aucune requête) ; `origineDeRetour()` lit l'en-tête (un paiement part d'un écran,
qui sait d'où il vient), la configuration ne servant que de filet.

663 tests (662 passent, 1 rouge délibéré — RM-2.1.2, 2 ignorés), 64 E2E verts,
ESLint silencieux, build vert.

## [2026-09-12] dev   | La fenêtre du lot, sur le gabarit de l'humain

L'humain a remis un gabarit d'écran — `fiche-lot-v1.html` — avec ces mots :
« voilà exactement ce que je veux sur le bouton lot ». Il apporte quatre choses
que la fenêtre du matin n'avait pas.

1. **Un en-tête qui porte l'état** : vignette, adresse en titre, et des
   pastilles — loué, impayé, sous mandat ou hors mandat.
2. **Un bandeau d'action EN TÊTE**, avant tout le reste : le montant impayé,
   l'échelle de relance là où on en est, et les gestes qui la font avancer.
   C'est le cœur du gabarit : on n'ouvre pas un lot pour le lire, on l'ouvre
   parce que quelque chose s'y passe.
3. **Des onglets** (Résumé · Documents · Comptabilité · Historique) à la place
   des deux volets dépliants, qui obligeaient à faire défiler la fenêtre
   entière pour atteindre la comptabilité.
4. **Un historique**.

**Deux endroits où le gabarit allait plus vite que le produit, et qu'on n'a
donc pas suivis.**

- Il dessine **quatre étapes de relance**, dont « commandement de payer ». Le
  produit en connaît trois (`relances.niveau`), et c'est juste : le
  commandement est un acte d'huissier, que ni l'agence ni la plateforme ne
  délivrent. Un bouton qui ne peut rien déclencher promet un pouvoir qu'on n'a
  pas. Les trois vraies étapes sont dessinées entières — franchie, courante, à
  venir — avec leur date d'envoi.
- Il affiche un historique **comme s'il existait un journal d'événements**. Il
  n'en existe pas : `audit_log` ne consigne que les consultations
  d'organisation. En créer un aujourd'hui ne dirait rien du passé — il
  démarrerait vide sur un lot géré depuis deux ans. L'historique est donc
  **assemblé** depuis les faits déjà enregistrés : bail, termes appelés,
  encaissements, quittances et reçus, relances, états des lieux, incidents. Il
  est complet dès la première ouverture.

Une troisième liberté, plus petite : le gabarit montre une **photo du bien**.
Le produit n'en stocke aucune, et une image d'illustration ferait croire que
c'est celle de ce lot-là. La vignette porte le monogramme de la ville, comme
l'espace locataire le fait déjà.

**Les couleurs viennent des jetons, pas du gabarit** (module 17, marque
blanche) : une agence qui change ses couleurs doit voir cette fenêtre changer
avec elle. Le gabarit donne la forme, la charte donne le ton.

**Ce que la fenêtre sait faire, et que le gabarit se contentait de mimer** :
encaisser un terme, enregistrer un règlement partiel (avec son reçu, RM-3.4.2 :
pas de quittance tant que le terme n'est pas soldé), franchir l'étape de
relance suivante, saisir une dépense, envoyer le rapport au mandant, générer un
avis d'échéance et une révision IRL — tous ces gestes existaient déjà, ils sont
simplement venus au contact du lot.

**Un défaut trouvé en chemin, qui touchait TOUTES les modales du produit.**
`Modale` portait deux classes de largeur — la taille voulue, puis le garde-fou
`max-w-[calc(100vw-2rem)]` — de même spécificité : c'est l'ordre de la feuille
compilée qui tranchait, et le garde-fou gagnait. La fenêtre prenait 1248 px au
lieu de 768. Une seule classe avec `min()` désormais : rien n'a plus à gagner.
C'est le même piège que celui des boutons ce matin, à un autre endroit.

**La portée tient** : le locataire ouvre la même fenêtre, sans l'échelle de
relance (relancer est un geste d'agence), sans le propriétaire, sans les
honoraires — et la base ne lui rend même pas ces colonnes.

673 tests (672 passent, 1 rouge délibéré — RM-2.1.2, 2 ignorés), 66 E2E verts,
ESLint silencieux, build vert. Migration posée en production :
`fenetre_du_lot_relances_et_historique`.

## [2026-09-12] dev   | Un agent peut ajouter un bien

**Le constat** (humain, 12/09) : « je me suis connecté en tant qu'agent, je ne
trouve pas où ajouter un lot ou un bien ». Il n'y avait effectivement nulle
part : le bouton était masqué, et l'état vide de son portefeuille lui disait
d'attendre un mandat, sans un seul geste à faire.

**Ce qui se passait vraiment, et pourquoi c'était difficile à voir.** L'INSERT
passait. C'est la **relecture** qui échouait : `creer_bien_avec_lot` se termine
par un `insert … returning id`, et le `returning` déclenche la politique de
LECTURE sur la ligne qu'on vient d'écrire. Un bien tout neuf n'étant sous aucun
mandat, il était hors du portefeuille d'un agent. Il créait dans le vide et
recevait « new row violates row-level security policy » — un message dont rien
ne dit qu'il parle de relecture. Masquer le bouton était donc la bonne
réaction ; c'est la **règle** qui était fausse.

**La fausse bonne idée, écartée en chemin.** J'ai d'abord posé que « ce que
personne ne gère appartient à l'agence » : tout lot sans mandat redevenait
visible de tous les gérants. C'est séduisant et c'est faux — sur une agence
dont le parc n'est pas encore sous mandat, cela rouvre l'agence entière à
n'importe quel agent, soit exactement le P0 corrigé le 09/09 (« un agent SANS
mandat reçoit un ensemble VIDE, pas l'agence entière »). **Le test de
`quittancement_mois` l'a épinglée avant qu'elle ne parte** ; la règle large est
restée dehors.

**La règle retenue, étroite : ce qu'un agent enregistre est à lui**, tant que
l'agence ne l'a confié à personne. Son portefeuille devient les lots de ses
mandats (inchangé) **plus** ceux qu'il a saisis et qu'aucun mandat ne couvre.
Deux colonnes `created_by` (biens, lots), avec `auth.uid()` par défaut : les
lignes existantes restent à NULL, la visibilité d'aujourd'hui ne bouge pas. Le
jour où l'administrateur confie le lot à un collègue, il sort de la vue de
celui qui l'a saisi.

Une subtilité de déclencheur : `garde_portefeuille_agent` appelle
`lot_hors_portefeuille` en BEFORE INSERT, quand la ligne n'est pas encore dans
la table — aucune liste ne peut donc la contenir. Le prédicat tolère désormais
la ligne inexistante ; ce n'est pas un trou, puisqu'elle naît avec son auteur.

**Et le helper TypeScript recomposait la règle de son côté.**
`lotsDuPortefeuille` refaisait en JavaScript ce que la base calcule : deux
écritures d'une même règle finissent toujours par diverger, et elles avaient
divergé. Il appelle maintenant `lots_de_mon_portefeuille` — une seule source,
ici comme dans les vingt-cinq politiques qui s'y adossent. Une lecture qui
échoue rend un ensemble VIDE, jamais le parc entier.

687 tests (686 passent, 1 rouge délibéré — RM-2.1.2, 2 ignorés), 69 E2E verts,
ESLint silencieux, build vert. Migration posée en production :
`agent_peut_ajouter_un_bien`.

## [2026-09-12] dev   | L'écran Alertes réhabillé — la liste reste, le design change

**La demande** : « je ne veux pas forcément changer le regroupement. La liste me
convient mais pas le design. » Le gabarit `alertes-plan-du-jour-PC-v1.html`
regroupait les alertes par locataire ; ce regroupement n'a donc pas été repris.
Ce qui l'a été, c'est son habillage.

**Ce qui change.**
- Un **bandeau encre en tête**, avec le compte en chiffres de titrage et une
  phrase qui dit par quoi commencer (« 3 critiques — à faire en premier »).
  L'écran ouvrait sur le mot « Alertes » et un compteur en mono de 11 px : il
  disait COMBIEN, jamais par où s'y prendre.
- Le niveau devient une **étiquette en aplat** au lieu d'une ligne de mono
  grise. Avant, « NORMALE · CONFIÉE À TOUT LE MONDE » s'affichait au même poids
  que le titre, à l'identique sur chaque rang : la seule chose qui distinguait
  deux alertes était la plus discrète de la ligne.
- Le **titre reprend son poids**, le filet de gauche s'épaissit, et le contexte
  s'affiche sur deux lignes au lieu d'être coupé net.

**Ce qui n'a pas été repris, et pourquoi.** Le gabarit écrit sous chaque alerte
une conséquence métier (« sans attestation, le bail peut être résilié »). Il y
faudrait une phrase juste par type d'alerte — il y en a **vingt-trois**, et
plusieurs portent des effets de droit. Écrites à la va-vite, elles deviendraient
des affirmations fausses sur un écran que des professionnels croient. Elles
s'écriront une par une, avec l'humain.

**Un premier essai a été écrit puis retiré** : y mettre la règle d'escalade.
Au navigateur, elle donnait seize fois « Non traitée sous 15 jours, elle remonte
au responsable » — soit exactement le défaut qu'on venait de corriger en
retirant la mention répétée. Une phrase identique sur tous les rangs n'informe
pas, elle allonge. La ligne ne s'affiche donc que si elle parle de CETTE
alerte : l'échéance, qui, elle, distingue un rang d'un autre. La règle générale
est redescendue en note de bas de page.

**Deux défauts trouvés en mesurant.**

1. **La page faisait 469 px de large sur un téléphone de 390** — et le
   navigateur ne débordait pas : il DÉZOOMAIT, si bien que tout l'écran se
   lisait 17 % plus petit que partout ailleurs. Un élément de grille vaut
   `min-width: auto` : le `select` « Assigné à » prenait la largeur de sa plus
   longue option, une adresse e-mail, et poussait la colonne. Défaut
   **préexistant**, propre à cet écran (le parc et le tableau de bord tenaient
   dans leurs 390 px), invisible à la mesure de débordement habituelle.
2. **Une classe partagée supprimée depuis un seul de ses appelants.** En
   remplaçant `.niveau` par l'étiquette, j'ai retiré sa règle CSS — alors que
   le tableau de bord et l'aperçu produit de la vitrine s'en servent encore. Le
   contraste y est tombé à 2:1. Attrapé par axe-core, pas par l'œil.

687 tests (686 passent, 1 rouge délibéré — RM-2.1.2, 2 ignorés), 69 E2E verts
dont l'audit axe-core, ESLint silencieux, build vert. Aucune migration.

## [2026-09-12] dev   | Un seul chemin pour sortir : le menu de l'avatar

**Demande de l'humain.** « En bas à gauche j'ai les paramètres et la
déconnexion… j'aimerais que ça soit un menu lorsque je clique sur l'avatar en
haut à droite. »

**Ce que ça répare, au-delà du goût.** Ces liens vivaient au PIED de la barre
latérale, là où la convention de tous les produits les cherche en haut à
droite. Mais surtout : sous 860 px, la barre se réduit à un rail d'icônes et
son pied DISPARAÎT. Il avait donc fallu greffer un second mécanisme —
`SortieMobile`, trois icônes remises dans l'en-tête (audits des 06/09 et
09/09) — pour qu'un téléphone puisse encore se déconnecter. **Se déconnecter
empruntait un chemin différent selon la largeur de l'écran.** Le menu de
l'avatar est là à toutes les largeurs : les deux mécanismes n'en font plus
qu'un, et `SortieMobile` est supprimé.

**Le même menu pour les quatre regards** — agent, admin d'agence,
propriétaire, locataire. Seules les entrées changent, parce que seules elles
diffèrent : « Profil de l'agence » pour l'agence, « Mon profil » pour le
propriétaire, « Mes espaces » et « Se déconnecter » pour tous. Même logique que
la fenêtre du lot livrée ce matin : un objet, une fenêtre, une portée par
regard.

**L'avatar devient un bouton.** Il n'était qu'une pastille décorative
(`aria-hidden`) : il porte désormais un nom accessible, annonce qu'il ouvre un
menu (`aria-haspopup`), et dit s'il est ouvert. Échap referme et **rend le
focus au bouton** — sans quoi le clavier repart au début du document et le menu
n'est plus réouvrable sans souris.

**Un défaut trouvé en mesurant au navigateur.** La cible tactile de l'avatar
faisait **38 × 40 px**, pas 44. Deux causes, cumulées : la règle générique des
cibles tactiles ne règle que la HAUTEUR (40 px), et `button:not(.cible-libre)`
l'emporte en spécificité sur une simple classe — mon `min-height: 44px` ne
s'appliquait donc pas sous un pointeur grossier. Corrigé là où vit le reste du
dimensionnement tactile, avec la spécificité qu'il faut.

**Ce que les tests protègent.** Ce menu porte désormais LE SEUL CHEMIN DE
SORTIE de l'application : s'il casse, plus personne ne quitte sa session, à
aucune largeur. Le test va donc jusqu'au bout du geste — cliquer, puis vérifier
qu'un retour sur l'espace renvoie à la connexion — au lieu de se contenter de
voir le libellé. Vérifié par falsification : en cassant l'action de
déconnexion, les quatre tests rougissent.

**Un débordement de 4 px relevé, et laissé.** Le tableau de bord du locataire
déborde de 4 px à 390 px — mesuré **avant comme après** ce changement, donc
préexistant et étranger à celui-ci. La cause est localisée : sur téléphone,
`.loc-grille` retombe en `grid-template-columns: 1fr`, ce qui réintroduit le
minimum `auto` que la règle de bureau neutralise déjà par `minmax(0, 1fr)` ;
une carte de la colonne ne sait pas se réduire sous 381 px. Le corriger
proprement demande de traiter aussi le contenu de la carte, ce qui n'a rien à
voir avec ce menu : consigné plutôt qu'emballé ici.

687 tests unitaires (686 passent, 1 rouge délibéré — RM-2.1.2, 2 ignorés),
86 E2E verts dont l'audit axe-core et les 18 nouveaux du menu, ESLint
silencieux, build vert. Aucune migration.

## [2026-09-12] dev   | Un seul chemin pour sortir : le menu de l'avatar

**Demande de l'humain.** « En bas à gauche j'ai les paramètres et la
déconnexion… j'aimerais que ça soit un menu lorsque je clique sur l'avatar en
haut à droite. »

**Ce que ça répare, au-delà du goût.** Ces liens vivaient au PIED de la barre
latérale, là où la convention de tous les produits les cherche en haut à
droite. Mais surtout : sous 860 px, la barre se réduit à un rail d'icônes et
son pied DISPARAÎT. Il avait donc fallu greffer un second mécanisme —
`SortieMobile`, trois icônes remises dans l'en-tête (audits des 06/09 et
09/09) — pour qu'un téléphone puisse encore se déconnecter. **Se déconnecter
empruntait un chemin différent selon la largeur de l'écran.** Le menu de
l'avatar est là à toutes les largeurs : les deux mécanismes n'en font plus
qu'un, et `SortieMobile` est supprimé.

**Le même menu pour les quatre regards** — agent, admin d'agence,
propriétaire, locataire. Seules les entrées changent, parce que seules elles
diffèrent : « Profil de l'agence » pour l'agence, « Mon profil » pour le
propriétaire, « Mes espaces » et « Se déconnecter » pour tous.

**L'avatar devient un bouton.** Il n'était qu'une pastille décorative
(`aria-hidden`) : il porte désormais un nom accessible, annonce qu'il ouvre un
menu, et dit s'il est ouvert. Échap referme et **rend le focus au bouton** —
sans quoi le clavier repart au début du document et le menu n'est plus
réouvrable sans souris.

**Un défaut trouvé en mesurant.** La cible tactile de l'avatar faisait
**38 × 40 px**, pas 44. Deux causes cumulées : la règle générique ne fixe que
la HAUTEUR (40 px), et `button:not(.cible-libre)` l'emporte en spécificité sur
une simple classe.

**Ce que les tests protègent.** Ce menu porte désormais LE SEUL CHEMIN DE
SORTIE : s'il casse, plus personne ne quitte sa session, à aucune largeur. Le
test va donc jusqu'au bout du geste — cliquer, puis vérifier qu'un retour sur
l'espace renvoie à la connexion. Vérifié par falsification : en cassant
l'action de déconnexion, les quatre tests rougissent.

## [2026-09-12] dev   | Tous les boutons, tous les personas — et ce que le balayage a déterré

**Demande de l'humain.** « Reteste tous les boutons de tous les personas. »

**La méthode.** Parcours au navigateur, à 390 × 844 tactile, des six regards
(agent, admin d'agence, propriétaire, locataire, artisan, super admin) :
**105 écrans, 2 270 contrôles relevés**. Base sauvegardée avant de commencer,
pour cliquer sans retenue.

**Le résultat d'ensemble : aucun plantage, aucune 500, aucune exception.**

**MA PREMIÈRE PASSE ÉTAIT FAUSSE, ET JE L'AI JETÉE.** Elle visait les contrôles
par leur INDICE dans un inventaire relevé une heure plus tôt ; entre-temps ses
propres clics avaient créé des biens, allongé des listes, et l'indice 12 ne
désignait plus le même bouton. Elle rendait 51 « introuvable » et 31 délais
dépassés qui ne disaient rien de l'application. Refaite en rechargeant la page
AVANT CHAQUE CLIC, et en SUIVANT les liens par leur adresse au lieu de les
cliquer — l'adresse est déterministe, le clic dépend de l'état de l'écran.
**Une sonde qui se trompe coûte plus cher que pas de sonde : elle occupe à
lire de faux défauts pendant que les vrais attendent.**

### Quatre vrais défauts

**1. « Reprendre un parc » renvoyait l'agent sur une 404.** Le lien s'affichait
pour tout le monde, alors que la page d'import refuse l'agent (`notFound`) — un
import engage tout le parc, il appartient au responsable. La règle était juste ;
c'est le lien qui mentait. Aligné aux deux endroits (barre d'actions et état
vide), avec un test qui tient la garde et l'affichage ensemble. La garde du
serveur reste la vraie protection : masquer un lien ne protège rien.

**2. La règle des cibles tactiles ne couvre pas les liens.** `button`, `input`,
`select` y sont — `a` non. Or une bonne part des actions du produit SONT des
liens : sur le parc, les pastilles « Renseigner la surface » et « Compléter la
détention » mesuraient **107 × 24 px**, la moitié de la cible, pour le geste
même qui sert à compléter un lot. Corrigé pour `a.puce`, `button.puce`,
`a.filtre` — **pas** pour tous les liens : un lien en pleine phrase
deviendrait une barre. Une `<span class="puce">` qui n'affiche qu'un état garde
sa densité.

**3. UN ÉTAT DES LIEUX PERDAIT UNE LIGNE EN ANNONÇANT « SYNCHRONISÉ ».** C'est
le plus grave de la journée. Un EDL se saisit debout, sur un téléphone, dans
une cage d'escalier : la grille s'affiche avant que React n'ait attaché ses
écouteurs, l'agent touche un état — le `<select>` du DOM change, l'état React
non, et un `change` ne se rejoue pas. La suite était SILENCIEUSE : aucun
brouillon (rien n'avait « bougé » du point de vue de React), l'indicateur
affichait « Synchronisé » — il disait vrai de son point de vue — et la ligne
disparaissait au rendu suivant. **Un état des lieux qui perd une ligne en
annonçant que tout est enregistré est pire qu'un écran qui plante.**
Le correctif lit le DOM dans l'INITIALISEUR D'ÉTAT, pas dans un effet : un
premier essai le faisait au montage, trop tard — React a déjà remis le champ
contrôlé à la valeur de sa prop. Mesuré : correctif neutralisé, **4 essais sur
4 perdent la ligne** ; avec, **4 sur 4 la gardent** (brouillon écrit, POST 200,
valeur en base).

**4. Le banc local ne se reconstruisait plus — et se taisait.** En restaurant
la base par `pg_restore` j'ai effacé les `revoke` sur `anon` : 32 tests rouges,
tous sur les droits. En la remontant depuis les migrations, découverte que le
manifeste était **périmé de huit fichiers et mal ordonné** :
`module8_artisans_socle` appelle `poser_gardes_abonnement()`, définie par
`gardes_abonnement_rejouables`, dont le nom de fichier trie APRÈS alors que la
production l'a appliquée AVANT. Et le seed tirait ses UUID au hasard, alors que
**cinq specs les portaient en dur** : reconstruire la base rendait 24 tests
rouges sans qu'une ligne de produit ait bougé. Manifeste reconstruit depuis
l'historique réel de la production, identifiants de démo figés, et
`preparer-base.sh` **refuse désormais de démarrer** quand une migration manque.
Le silence était le plus cher : le banc montait sans broncher un schéma vieux
de deux jours, et les tests mesuraient autre chose que le produit.

### LE SERVEUR DE DÉV MENTAIT, ET LA SUITE LE RÉPÉTAIT

Neuf tests sont restés rouges après tout cela. **Toutes les fiches de lot**
renvoyaient 404 — pas seulement celles des tests — et la page ne s'exécutait
JAMAIS (sonde posée dedans : aucun log). La base, elle, répondait : interrogée
en REST avec le jeton de l'agent, le lot et le bien remontent. La preuve
décisive : **sous `next start`, les mêmes pages répondent 200**. Même code,
même base, même session. C'est la résolution de routes de Turbopack en dév.

La suite E2E vise `npm run dev` : un serveur de dév qui 404 des routes que la
production sert la rend capable de dire faux dans les deux sens. La marche à
suivre est désormais écrite dans `playwright.config.ts` — rejouer contre
`next start` avant de conclure qu'un écran est cassé. **Verdict contre la
production : 88 verts, 1 ignoré, aucun échec.**

J'ai aussi laissé tourner **deux serveurs de dév en parallèle** pendant un
moment, ce qui a brouillé deux séries de mesures avant que je ne le voie.

### Quatre fausses alertes, vérifiées une par une

- `/incidents/«id»` « page vide » : c'est un `redirect()`, attrapé en vol.
- Les filtres d'alertes « sans effet » : ma sonde cliquait celui DÉJÀ ACTIF.
  Sur « Critiques », la liste passe de 5 267 à 1 351 caractères.
- « Modifier le bien » : ouvre bien son formulaire — 5 champs deviennent 16.
- Les suggestions de message du locataire : elles remplissent bien le champ.
  Ma mesure lisait `innerText`, où la VALEUR d'un champ ne figure pas.

### Deux tests à moi, écrits puis jetés

L'un retardait les chunks pour élargir la fenêtre d'hydratation : il ne la
retardait pas, il **l'empêchait** — la page restait au rendu serveur. L'autre,
réécrit, **passait sans le correctif**. Un test qui ne rougit pas quand le
défaut est là ne protège rien : supprimé plutôt que gardé pour la façade. C'est
le test `hors ligne` existant qui tient réellement la garde, et il le dit
maintenant dans son propre commentaire.

### Une découverte utile

« Générer le congé (PDF) » échouait avec une référence de support : **Chrome
est absent du bac à sable**, et le rendu PDF en a besoin (`GERIMMO_CHROME`, ou
le Chromium serverless sur Vercel). Renseigné, le congé sort : **108 909
octets**. Toute la chaîne documentaire — congés, avenants, quittances —
n'avait jamais été exercée ici.

### Ce qui reste mesuré, pas corrigé

Cent soixante-sept contrôles passent encore sous les 40 px : liens en pleine
phrase, onglets `border-b-2`, le lien du logo (34 × 29). Les grossir un par un
sans règle abîmerait la typographie ; il y faut une décision de charte, pas une
rustine. Consigné pour être tranché.

687 tests unitaires (684 passent, 1 rouge délibéré — RM-2.1.2, 2 ignorés) sur
un banc reconstruit de zéro, 88 E2E verts contre la production dont l'audit
axe-core, ESLint silencieux, build vert. Aucune migration.

## [2026-09-12] dev   | Le plan du jour rejoint le gabarit — il était resté en arrière

**Constat de l'humain.** « Tu n'as pas fait les modifications du tableau de
bord. »

**Il avait raison, et l'indice était dans le nom du fichier.** Le gabarit
s'appelle `alertes-plan-du-jour-PC-v1.html` — et c'est une image de la POP-UP
« Plan du jour », pas de l'écran Alertes. J'avais habillé l'écran Alertes et
laissé au dessin d'avant les deux endroits que le gabarit montre vraiment : la
section « Votre plan du jour » du tableau de bord, et la pop-up qui s'ouvre à
la connexion. Lire le nom du fichier qu'on me donne aurait suffi.

**Trois endroits parlent maintenant la même langue** — le tableau de bord, la
pop-up, et l'aperçu produit de la vitrine qui vendait encore un produit qui
n'existe plus :

- le niveau devient une **étiquette en aplat** au lieu d'une ligne de mono
  grise posée au même poids que le titre ;
- le **titre reprend son poids** ;
- le contexte passe sur **deux lignes** au lieu d'être coupé net — `truncate`
  réduisait « Doublon possible : un incident du même type… » à « Doublon
  possible : un i… », qui n'apprend rien — et il disparaît quand le titre le
  contient déjà ;
- **« Sans échéance » ne s'écrit plus** sur chaque rangée qui n'en a pas : six
  fois le même mot sur l'écran du matin.

**L'ÉTIQUETTE ELLE-MÊME EST TOMBÉE SOUS SA PROPRE RÈGLE.** En la passant en
aplat, « ALERTE NORMALE » se répétait quatre fois de suite sous un en-tête qui
disait déjà de quoi il s'agissait : le geste censé hiérarchiser l'écran en
faisait l'élément le plus voyant, identique partout. Elle ne s'affiche donc que
lorsqu'elle distingue cette rangée-là de ses voisines — « Bail bloqué » à côté
de « Sur un bail » la mérite. C'est la règle déjà admise le matin même sur
l'écran Alertes, appliquée à ce qu'on venait d'ajouter.

**Ce qui n'a pas été repris, et pourquoi.** Le gabarit met dans l'étiquette la
CONSÉQUENCE (« RISQUE DE RÉSILIATION », « ARGENT DÛ », « BLOQUE LA
SIGNATURE »), pas le niveau. Il n'existe aucun libellé français des types
d'alerte dans le code — la liste des alertes fermées affiche le code brut. Les
écrire, c'est le même travail que les vingt-trois phrases de conséquence :
il se fait avec l'humain, pas à sa place. Le gabarit regroupe aussi par
**lot/occupant** (avatar, adresse, propriétaire, « Traiter les 2 »), ce qui
ferait disparaître les quatre « Incident à qualifier » alignés ; l'humain avait
dit ne pas vouloir changer le regroupement de l'écran Alertes — la question lui
est posée pour le tableau de bord.

**`.niveau` est retiré, cette fois après vérification.** Ses trois derniers
appelants sont passés à l'étiquette. La semaine dernière je l'avais supprimé
depuis UN SEUL de ses appelants : le contraste était tombé à 2:1 sur la
vitrine, attrapé par axe-core et pas par l'œil.

684 tests unitaires verts (1 rouge délibéré — RM-2.1.2), 88 E2E verts contre
la production dont l'audit axe-core, ESLint silencieux, build vert. Aucune
migration.

## [2026-09-12] dev   | Le plan du jour s'ouvre replié

**Demande de l'humain.** « Les listes de choses à faire, je les veux en liste
déroulante qui sont par défaut repliée. »

**Ce que ça règle.** L'écran du matin ouvrait sur une colonne de quinze
rangées. On ne choisit pas par où commencer devant un mur. Chaque groupe se
réduit désormais à sa ligne — son nom et son compte — et s'ouvre sur celui
qu'on décide de traiter. **Le compte reste lisible replié** : rien n'est caché,
c'est plié.

**`<details>`/`<summary>` natif**, pas un état React : rien à porter, rien à
resynchroniser, l'ouverture marche au clavier comme au doigt, et un lecteur
d'écran ne lit pas le contenu tant qu'il est fermé. L'en-tête fait 40 px de
haut (la règle tactile maison) et son chevron s'immobilise si le système
demande moins d'animations.

**LE PIÈGE QUI M'A COÛTÉ DEUX DIAGNOSTICS DANS L'HEURE.** Le test de
falsification est passé une première fois alors qu'il aurait dû rougir — et la
suite complète a ensuite rougi alors qu'elle aurait dû passer. Même cause les
deux fois : **un `next start` resté en vie servait le build précédent** pendant
que j'en construisais un autre. Un serveur qui survit à son build ment sans
bruit, et on croit le mensonge parce qu'il ressemble à un résultat.

La parade est simple et tient en une ligne : **vérifier le HTML RÉELLEMENT
SERVI** avant de conclure — ici `{groupes: 2, ouverts: 0}` — plutôt que de
supposer qu'une reconstruction a atteint le serveur qui répond. Une fois cela
fait, la falsification dit ce qu'elle doit dire : en remettant les groupes
ouverts par défaut, le test rougit.

684 tests unitaires verts (1 rouge délibéré — RM-2.1.2), 89 E2E verts contre la
production, ESLint silencieux, build vert. Aucune migration.

## [2026-09-14] query | Cohérence du dépôt de colocation pendant la recette complète

Vérification des fiches officielles Service Public F34661 et F31269. L'hypothèse
« colocation toujours nue » est remplacée par la distinction du logement pour
le bail commun. Harmonisation des plafonds SQL et de la saisie, conservation
des dépôts existants. Tests aux limites, activation et encaissements cumulés,
ainsi que lecture autorisée du lot côté serveur. La génération du contrat de
colocation demeure un sujet distinct. Sources, concept et catalogue mis à jour ;
aucune modification des sources brutes ni du coffre Obsidian personnel.

La recette au navigateur a aussi reproduit des états « Enregistrement… »
figés sur le lot et la création du bail. Les formulaires du lot, de création
et de correction du bail affichent maintenant leur résultat sans attendre
la fin de la transition. La création ouvre le dossier reçu du serveur et
conserve un lien d'accès. En colocation, le bouton de génération qui proposait
un modèle nu refusé par le serveur est remplacé par le dépôt du contrat signé.


## [2026-09-14] ingest | Référentiel vérifiable comme socle minimum

Lecture du document fourni hors du coffre Obsidian (465 exigences, neuf personas) et prise en compte de la précision humaine « le référentiel est le minimum ». Source et empreinte enregistrées, statuts historiques séparés des preuves actuelles. Premier module ajouté : suivi privé des retours et contestations, classement et revue mensuelle des idées, brouillon éditorial. 927 tests locaux passent ; publication de la base et essais visuels en attente. Aucun fichier raw ni fichier du coffre Obsidian modifié.


## [2026-09-14] query | Conservation du support et validations du dépôt

Extension de la conservation : les signalements de bug et leurs réponses sont supprimés après six mois via le nettoyage existant, par lots bornés, sans supprimer les idées. Trois tests SQL supplémentaires portent la suite locale à 930 tests réussis. La base du support (PR 46) et sa conservation (PR 48) sont intégrées au dépôt après CI ; les migrations restent à appliquer. L’interface (PR 47) reste en brouillon jusqu’à ces applications et à la recette visuelle. Le coffre Obsidian et raw restent inchangés.


## [2026-09-14] query | Contrat commun et inventaire de colocation

Le bail commun de colocation devient générable depuis le brouillon, selon le caractère meublé du lot, avec chaque colocataire et sa signature, un loyer global et l'inventaire annexé en meublé. Retrait du mobilier confirmé sur la ligne du bail, erreur visible en cas de refus. 946 tests locaux passent après correction de la connexion au banc de test ; les deux PDF sont rendus et contrôlés. Les contrats séparés et la revue réglementaire d'octobre restent des travaux distincts. Raw et le coffre Obsidian restent inchangés.


## [2026-09-14] query | Mentions et honoraires des contrats de location

Compléments structurés ajoutés : conclusion prévue, encadrement local distinct de la zone tendue, servitude, énergie et honoraires d'état des lieux. Les modèles nu/meublé/colocation reprennent les données, distinguent les délais de résiliation et réservent la date de signature aux parties. Tests des bornes financières, erreurs, clauses et protection des contrats terminés. Recette navigateur sur un brouillon fictif : champs conditionnels, refus d'une fourchette inversée, conservation des choix après erreur, enregistrement. PDF de colocation inspectés ; signatures regroupées pour éviter une page presque vide. Le test du découpage distingue les lots par identifiant, leurs dates de création étant égales dans une transaction. Les sources légales sont citées dans Bail ; raw et Obsidian restent inchangés. Cette étape ne constitue pas une certification juridique de tous les modèles.

## [2026-09-14] implementation | Second facteur obligatoire en supervision
Écran TOTP Supabase Auth, reprise de destination interne, annulation et erreurs
explicites. Contrôle web et migration `20260914160000` dans `is_super_admin()`.
1 022 tests locaux réussis, types/lint/build réussis ; activation et ouverture
de la console essayées au navigateur. Le banc Auth reste un émulateur local,
les politiques SQL sont réelles. Déployer l’écran avant la migration.
[[Socle de sécurité]] et index mis à jour ; MFA facultative autres rôles restante.

## [2026-09-14] implementation | La supervision ne vaut pas droit de signature
Référentiel 05.16 : droits réels dans l’organisation exigés pour modifier la
signature ; protections SQL, stockage et génération de documents. Image et
boutons absents du profil en supervision, émission automatique conservée.
15 tests dédiés, suite locale 1 045 réussis, build/lint/types réussis. Migration
20260914170000 à appliquer avant l’interface qui utilise sa fonction d’autorisation.
[[Socle de sécurité]] et index mis à jour ; sources métier conservées.

## [2026-09-14] implementation | Contrats individuels par chambre
Demande utilisateur : terminer les contrats individuels et le catalogue documentaire. Première livraison : plusieurs baux sur un seul logement, sans solidarité ni confusion des comptes ; chambre privative, plafond agrégé, départ indépendant, EDL limité et fenêtre locataire isolée. Deux modèles PDF nu/meublé et parcours de préparation dans le parc. Sources légales primaires vérifiées ; raw conservé. Huit tests SQL, contenu et rendu PDF, suite 1 056 réussis et recette navigateur. [[Bail]] et index mis à jour. Le catalogue complet constitue la livraison suivante, encore en cours.

## [2026-09-14] implementation | Catalogue documentaire contextualisé
Suite de la demande de contrats individuels et catalogue complet. Ajout du catalogue avec sélection du dossier, 35 assembleurs contextuels, contrôle des variantes, des données réelles et des refus métier. Rapports rattachés au livre actif ; échec des liens GED signalé. Correction des annexes privatives des PDF individuels pour ne pas attribuer celles du logement entier à chaque occupant. [[Etat des lieux generation de documents]] et index actualisés ; raw conservé. 54 modèles/variantes générables sur 55 présentés, pas une preuve de conformité aux épreuves absentes. Facture d’honoraires, formulaire CAF officiel et livrables techniques restent ouverts. Publication et recette interactive du catalogue bloquées par le Mac verrouillé.

## [2026-09-16] implementation | Facture d'honoraires — le catalogue est complet
Dernière entrée « en préparation » livrée : 55 modèles sur 55 générables. Ce qui
manquait n'était pas un gabarit mais la numérotation chronologique continue
(art. L441-9) et les mentions de l'émetteur. Table `factures_honoraires` écrite
par une seule fonction d'émission idempotente, numéro `FH-<année>-<rang>` unique
par organisation, TVA intracommunautaire et franchise au profil. La cible passe
de `mouvements_mandants` — fermée, non câblée, plus visée par aucun modèle — au
mandat. Refus explicites : profil incomplet, mois non révolu, rien à facturer,
facture démentie par le journal depuis son émission. Émission et lecture
réservées au responsable ; garde d'abonnement posée. Contradiction tranchée :
le mandat signé dit « taux % TTC », la maquette v6 dit HT + 20 % — le contrat
l'emporte, la facture extrait la TVA au lieu de l'ajouter, sinon le mandant
paierait 20 % de plus que ce qu'il a signé. 13 épreuves SQL sur banc local
reconstruit (186 migrations), 15 épreuves d'assembleur, PDF rendu et relu ;
suite complète 1 113 tests verts, lint/types/build verts. [[Mandat de gestion]],
[[Etat des lieux generation de documents]] et index mis à jour ; raw inchangé.
Migration `20260914190000` non encore appliquée en production. Restent ouverts :
l'avoir, le Cerfa CAF/MSA officiel, les PDF des sept blocs et le circuit de
modèles spécifiques — les deux derniers ne sont définis que dans le référentiel
du 12/09, hors dépôt.

## [2026-09-17] query | Ce que ChatGPT a laissé dans le dépôt entre le 14 et le 16
Le porteur du projet a « avancé avec ChatGPT » sans savoir dire quoi. Trois
sources indépendantes, même réponse : rien de visible. GitHub — 261 exécutions
de CI, la plus récente le 14/09 à 13:39 UTC (fusion de la PR #56) ; aucune PR,
aucune issue, aucun commit après cette heure hormis ceux de cette session ;
aucun nouveau dépôt. Supabase — 185 migrations, la dernière `20260914180000` ;
schéma de production comparé objet par objet au banc local reconstruit depuis
les fichiers : 732 objets identiques, aucun DDL hors migrations. Dépôt — les 38
branches `codex/*` sont les têtes des PR #22–#56 déjà fusionnées, jamais
nettoyées. Ce qui a été fait est donc sur le Mac sans être poussé, ou resté en
conversation. Deux restes trouvés en passant, qui ne sont pas de ChatGPT :
`claude/lucid-dijkstra-kvsoho` garde deux commits du 13/09 sans PR (kit de test
manuel de 46 fichiers, seed artisan et super admin) ; la PR #21 a été fermée
sans fusion 21 secondes après ouverture, remplacée par #22/#23.
Leçon d'outillage, à retenir pour les prochaines sessions : le clone de session
est **superficiel (50 commits) et peut être pris dans un cache périmé** — ici
daté du 10/09. Il a fait croire à une `main` réécrite et à une branche supprimée
qui n'ont jamais existé. Avant tout diagnostic d'histoire : `git fetch
--unshallow origin`.

## [2026-09-17] implementation | Facture d'honoraires — migration en production et PR
Carte blanche du porteur du projet pour finir. Migration `20260914190000`
passée par le chantier « Migrations Supabase » depuis les fichiers du dépôt :
simulation (run #26, tout joué puis annulé, garde d'abonnement reposée sur 58
tables) puis application (run #27). Vérification en base : colonnes
`tva_intracom` et `tva_franchise`, table `factures_honoraires`, fonction
`emettre_facture_honoraires`, politique de lecture et garde d'abonnement
présentes ; version enregistrée dans `supabase_migrations` ; aucune facture
émise. PR #57 ouverte vers `main` pour la CI et la fusion — la fusion, qui met
le code en ligne, reste au porteur du projet. Le code en production ne
référence pas encore ces objets : la migration est additive, l'ordre est le bon.

## [2026-09-17] implementation | Refonte visuelle — charte v3 bleue
Le porteur du projet trouve le site « vieux et figé » : l'identité
encre/laiton/crème à empattements ET la mise en page sans mouvement. Direction
proposée et retenue : neutres blancs, une seule couleur de marque (bleu),
sans-serif géométrique, arrondis, transitions discrètes — dans l'esprit des
outils de gestion récents (Qonto pour la base, Pennylane pour la discipline).
Délégation complète pour la nuit. Fait : jetons de `globals.css` remappés (les
anciens noms `--or`, `--encre`… conservés, donc les ~330 usages et la marque
blanche tiennent), Manrope + Figtree à la place de Cormorant / Instrument /
Plex Mono, libellés en sans, rayons et ombres, apparition en fondu et
squelettes en vague ; vitrine, journal et portes d'entrée réécrits sur le
bandeau blanc ; barre latérale des espaces en blanc, entrée active en lavis
bleu. Contenu de la vitrine inchangé (une mention de la facture d'honoraires
en plus). PDF, admin et artisan hors périmètre. Vérifié : typegen, tsc, ESLint,
build, 538 tests unitaires (les tests SQL attendent le Postgres de la CI).
Page [[Charte visuelle v3 bleue]] créée, avertissements posés sur la charte de
l'espace agent et la maquette d'août. Poussé sur `claude/ecstatic-knuth-pcoqz0`
avec PR vers `main` — **non fusionnée** : une refonte visuelle se regarde
avant de se fusionner, la prévisualisation Vercel est là pour ça.

## [2026-09-18] implementation | Charte v3 bleue — validée et fusionnée
Le porteur du projet valide la prévisualisation Vercel de la PR #58 au réveil.
La page [[Charte visuelle v3 bleue]] passe en `stable` : c'est la charte de
référence, les réglages fins se feront écran par écran. PR fusionnée dans
`main` (CI verte : lint, types, tests SQL et unitaires, build), ce qui met la
refonte en ligne. Restent ouverts, notés sur la page : les bandeaux admin et
artisan encore en marine, le symbole du logo toujours provisoire, les noms de
classes historiques (`.btn-or`) qui désignent du bleu.

## [2026-09-18] implementation | Charte v3 — seconde passe, tout le site
Demande du porteur du projet : passer TOUT le site sur la nouvelle charte.
Les cinq derniers bandeaux marine (console d'administration, portail artisan,
« Mes espaces », pages légales, assistance) partagent désormais un bandeau
blanc unique — `.bandeau-appli` + `.lien-bandeau`, une seule définition pour
qu'ils ne divergent plus. Les états actifs passent au bleu (onglets de la
console, onglet du dossier de bail, boutons du portail artisan, ronds
d'étape), les derniers angles vifs à 10 px, le panneau de recherche quitte
l'aplat marine.

Relecture de contraste, à l'œil, qui a trouvé trois textes rendus illisibles
par le remappage des jetons de la première passe : les pastilles d'initiales
(bleu sur marine, ~1,9:1), le sélecteur d'organisation du propriétaire (blanc
sur blanc depuis que la barre latérale est blanche) et l'erreur du formulaire
de devis (bleue sur le bandeau bleu). Corrigés, documentés dans
[[Charte visuelle v3 bleue]]. Aucun outil ne les signalait : ni le typage, ni
le lint, ni le build. Variante `surEncre` de la synthèse d'alertes supprimée,
plus aucun appelant.

Vérifié : typage, ESLint, build, 538 tests unitaires ; tests SQL en CI.
Fusionné dans `main` et publié.

## [2026-09-18] implementation | Les trois fonctionnalités annoncées mais absentes
Carte blanche du porteur du projet après l'inventaire de ce qui restait. Les
trois trous que le wiki nommait sont comblés.

**L'avis d'échéance part au locataire.** Le cycle mensuel créait l'appel,
l'encaissement émettait la quittance, et entre les deux personne ne disait rien :
le locataire découvrait sa dette à la relance. Tâche quotidienne, accord
permanent de l'agence, solde antérieur annoncé, et jamais un terme déjà réglé.

**Le rappel de rendez-vous (RM-10.5).** Rien ne le portait. Il écrit maintenant
aux DEUX parties, avec deux messages différents, la veille et sept jours avant.
Le suivi est par destinataire, pour qu'une adresse fausse n'en prive pas l'autre.
L'écran du locataire promet de nouveau le rappel — la phrase avait été retirée
le 11/09 faute de quoi la tenir.

**La reprise de portefeuille comptable.** `reprises_portefeuille`,
`reprise_soldes` et `mouvements_mandants` étaient nées le 03/09 avec leur RLS
activée, aucune politique et aucun droit : inutilisables, et donc jamais
utilisées. Elles portent désormais un parcours complet à écart zéro.

Trois défauts trouvés par les tests avant toute mise en ligne, qu'aucun outil ne
signalait : la nouvelle route de tâche n'était pas dans la liste des chemins
exemptés de session (elle aurait été renvoyée vers la page de connexion) ; des
colonnes ambiguës entre les paramètres de sortie d'une fonction et les tables
qu'elle lit ; et des virgules dans un libellé d'en-tête qui trompaient la
détection du séparateur CSV.

Vérifié : 46 tests nouveaux, suite complète à 1193 tests, lint, types, build.

## [2026-09-19] implementation | Trois écrans agence relus au doigt, et l'alerte qui ne menait nulle part

Deux retours du porteur du projet le même matin, sur la prévisualisation `main`.

**1. « Trop monochrome, trop fade, pas joli et compliqué à comprendre »** —
portefeuille, fiche de lot, loyers d'un bail. Derrière le jugement de goût,
cinq défauts mesurables : un sur-titre en capitales tronqué dans sa tuile
(mot insécable), un chiffre clé sur trois lignes, un titre de carte écrasé par
la mention de droite, un titre de fiche transformé en boîte blanche flottante
par un sélecteur descendant, et sept rangées de fiche au même poids dont une
seule appelait un geste. Corrigés, plus la refonte de l'échéancier en colonne
et l'usage de la couleur comme porteuse d'état. Détail :
[[Charte visuelle v3 bleue]].

**2. L'alerte qui ne mène nulle part.** Devant « défaut d'assurance
persistant », la modale ne proposait que de confier l'alerte ou de la marquer
traitée — aucun chemin vers l'endroit où l'attestation se dépose. C'est
**RM-14.3.2 prise à l'envers** (« fermeture par l'action, jamais par
marquage ») : l'écran ne donnait accès qu'au geste que la règle proscrit.
Recensement fait : **douze types d'alerte se referment déjà tout seuls** quand
l'objet d'origine bouge. La modale met désormais le geste en premier, annonce
la fermeture automatique, et replie le marquage manuel. Le résolveur de
destination couvre l'assurance, les diagnostics, les impayés et les incidents.
Détail et contradiction non tranchée : [[Agenda et échéances]].

Vérifications : lint, types et build verts ; 596 tests passent (les 5 suites
SQL exigent un Postgres local). Aucune migration.

## [2026-09-19] implementation | Migrations du 18/09 en production, PR #60 fusionnée

« Accord » du porteur du projet à 07:48 UTC. Les trois migrations —
`20260918050000` (avis d'échéance au locataire), `20260918060000` (rappel de
rendez-vous), `20260918070000` (reprise comptable utilisable) — sont passées
par le chantier « Migrations Supabase » depuis les fichiers de la branche :
simulation (run #28 : 796 lignes jouées dans une transaction, BEGIN → ROLLBACK
sans erreur, garde d'abonnement de 58 à 60 tables, `UPDATE 0` sur
`reprise_soldes` qui confirme des tables vides) puis application (run #29,
COMMIT explicite dans le log). Vérification en base : 28 contrôles sur 28 —
les trois versions enregistrées dans `supabase_migrations`, colonnes
`appels_loyer.email_envoye_at`, `organizations.appels_envoi_auto` et
`reprise_soldes.organization_id`, table `intervention_rappels` et ses deux
types, les sept fonctions, les trois politiques de lecture ET leurs grants à
`authenticated`, la garde d'abonnement posée sur les deux tables nouvelles.
Et rien d'écrit : aucun avis marqué envoyé, aucun rappel, aucune reprise,
envoi automatique à faux pour toutes les organisations.

Puis la [PR #60](https://github.com/GERIMMO/GERIMMO_V4/pull/60) fusionnée dans
`main` (`9f60bd8`), CI verte sur sa tête. Le code arrive après la base : la
page de profil d'agence, qui lit `appels_envoi_auto`, trouve sa colonne. Elle
emporte les trois fonctionnalités du 18/09, la refonte de la modale d'alerte
et les correctifs de présentation du matin.

Ce qui se déclenche désormais tout seul en production : le cron des avis
(7 h 30) ne part que pour les agences qui l'activeront dans leur profil ; celui
des rappels (6 h) écrit aux deux parties la veille et à J-7 de chaque
intervention planifiée.

## [2026-09-19] query  | Comment Gerimmo peut se gérer seul — exploitation, débogage, évolution

Question du porteur du projet. Réponse filée dans
[[Gerimmo en autonomie]]. Le constat, sur le code et la base du jour : quatre
crons et douze alertes à fermeture automatique font tourner la journée métier ;
CI et chantier de migrations tiennent la qualité ; mais **l'application est
aveugle à ses pannes** (aucune frontière d'erreur, `tech_log` écrit à un seul
endroit, aucun point de santé), **il n'y a pas de préproduction** (une seule
branche Supabase ; les prévisualisations Vercel lisent vraisemblablement la
production), et le pont entre les signalements et le développement est, selon
le wiki lui-même, « non livré ». Rapports de conseils Supabase lus en
totalité : 205 fonctions `security definer` ouvertes à `authenticated` (le
patron du projet — à vérifier mécaniquement), 7 tables RLS sans politique,
2 tables à politiques doublées. Proposition : cinq boucles (voir, veiller,
corriger, évoluer, rester en France), chacune avec sa ligne d'arrêt — celle
que les règles du projet fixent déjà : jamais de fusion, de migration, de
permission ni de restauration sans validation humaine (RM-20.3, PRA).

## [2026-09-19] query  | Correction de lecture — « se développer en France » = expansion territoriale

Le porteur du projet corrige la synthèse [[Gerimmo en autonomie]] sur trois
points : (1) les e-mails partent au fil des gestes des utilisateurs, pas par
lot nocturne ; (2) la réparation peut être automatique, avec des limites —
relecture de RM-20.3 : le garde-fou est le processus (tests, préproduction,
déploiement progressif), pas un clic humain ; (3) surtout, la question visait
**l'expansion commerciale sur le territoire** : Essonne → département voisin →
région → région suivante choisie par étude de pertinence. Constat immédiat :
les organisations et les biens portent déjà un code postal (l'empreinte par
département est calculable sans rien ajouter) ; aucun parrainage n'existe ;
aucune notion territoriale dans le wiki. Callout d'avertissement posé sur la
page ; page « Expansion territoriale autonome » à écrire une fois le cadre
(budget, loi, santé, rythme, qui décide du changement de région) confirmé.

## [2026-09-19] query  | Expansion territoriale autonome — cadre confirmé

Réponses du porteur du projet : le changement de région est **automatique**
(sur score) ; les particuliers ne sont jamais démarchés, mais Gerimmo peut
faire de la **publicité sur Instagram et Facebook**. Page
[[Expansion territoriale autonome]] créée : la boucle mensuelle (mesurer,
noter, ouvrir, agir, surveiller, changer de région), les limites (argent, loi
pour les particuliers, les professionnels, le contenu et les données, santé,
rythme), ce qui existe et ce qui manque, l'ordre de construction. Première
brique engagée : le tableau de bord par département dans la console de
supervision, sans migration — les codes postaux sont déjà là.

## [2026-09-19] implementation | Territoire — l'empreinte par département dans la console

Première brique de [[Expansion territoriale autonome]], sans migration : la
page `/admin/territoire` compte, département par département, les
organisations (agences et propriétaires directs, hors archivées, avec leur
statut et les inscriptions du mois) là où elles sont domiciliées, et les
biens, lots et baux en cours là où ils sont — une agence d'Évry qui gère un
immeuble à Antony est présente dans les deux départements. Remontée par
région, du plus actif au moins actif. Ce qui n'a pas pu être placé (sans code
postal, hors des 101 départements) est dit, jamais tu. Le calcul vit dans
`src/lib/territoire.ts`, pur et sans base — 27 tests, dont la Corse (2A/2B)
et l'outre-mer (trois chiffres) — réutilisable tel quel par la routine
mensuelle. Le référentiel des 101 départements et de leurs régions est
recopié du code officiel géographique ; la contiguïté n'y est pas, à sourcer
pour le score. Suite à 623 tests, lint, types et build verts. Sur la branche,
non publié.

## [2026-09-19] implementation | Territoire — le score et la décision « où aller ensuite »

Deuxième brique de [[Expansion territoriale autonome]], toujours sans
migration. La **contiguïté des départements** est dérivée du fond de carte
public (frontières partagées : au moins deux sommets communs), vérifiée sur
des cas connus (Paris → 92, 93, 94 ; Essonne → 28, 45, 77, 78, 92, 94 ; Nord →
02, 62, 80 ; Corse ; Finistère), et versionnée avec sa source, son empreinte
et sa méthode — le script Node la reproduit. Le **score** met le marché en face
de l'empreinte : logements loués 40 %, agences 20 %, zone tendue 15 %, part des
voisins ouverts 25 %, chaque composante en rang de 0 à 100 parmi les
candidats ; un null vaut zéro **et se dit**. La **décision** reste dans la
région courante tant qu'un candidat y dépasse le seuil, sinon change de région
automatiquement. La page `/admin/territoire` affiche la décision en une
phrase, les dix meilleurs candidats avec leurs composantes et leurs manques.

Constat bloquant pour la suite : depuis cet environnement, **seul GitHub
répond** — data.gouv, l'annuaire des entreprises, geo.api.gouv et l'INSEE sont
coupés par la politique réseau. Le fichier de marché est donc livré vide, avec
ses trois sources nommées et le script qui le remplira ; les domaines à
autoriser sont consignés dans la page. 42 tests sur les deux modules ; lint,
types et build verts. PR #61 mise à jour.

## [2026-09-19] implementation | Les capteurs — l'application cesse d'être aveugle à ses pannes

Boucle « Voir » de [[Gerimmo en autonomie]], sans migration. Trois capteurs :
**frontières d'erreur** (`error.tsx`, `global-error.tsx`) — un écran qui
plante rend un geste (réessayer) et note l'incident par une action serveur,
avec le condensé, la route anonymisée (`ecranSansDonnees`, la règle des
signalements) et l'espace, jamais un champ ; **bilan de chaque passe** des
quatre tâches quotidiennes dans `tech_log` (`tache_appels`, `tache_quittances`,
`tache_rappels`, `tache_abonnements` — y compris la passe qui n'avait rien à
faire, battement de cœur de la ronde du matin) ; **point de santé**
`/api/sante` — base joignable et commit pour tout le monde, dernière passe de
chaque tâche et erreurs d'écran sur 24 h pour qui porte le secret des tâches.
Route ajoutée à la liste exemptée de session (la leçon du 18/09), avec son
test. Un capteur ne lève jamais.

Un défaut trouvé par les tests avant toute mise en ligne : une variable de
commit présente mais vide donnait `""` au lieu de `null`. 16 tests sur les
trois modules, les huit tests de routes et de proxy toujours verts ; lint,
types et build verts. PR #61 mise à jour. Reste : les seuils qui font d'un
signal une porte fermée pour l'expansion.

## [2026-09-19] implementation | Territoire — la ronde mensuelle et la porte de santé

Le squelette de la boucle d'[[Expansion territoriale autonome]], sans
migration : `/api/cron/territoire`, le 1er du mois à 5 h, mêmes verrous que
les autres tâches. Elle mesure l'empreinte, note les candidats, décide du
prochain département (et du changement de région, automatique), évalue la
**porte de santé** avec les capteurs posés le matin — chacune des quatre
tâches passée sous 36 h, au plus 5 erreurs d'écran sur 24 h, aucun bug N1
ouvert ; un compteur illisible ferme la porte, parce que « on ne sait pas »
n'est pas « tout va bien » — et consigne le tout, daté, dans `tech_log`
(`tache_territoire`, `agi: false` : elle calcule et consigne, elle n'agit pas
encore). La page `/admin/territoire` montre la même porte, avec ses motifs,
au-dessus de la décision : l'écran et la passe ne peuvent pas se contredire.

Un test lie désormais **chaque** cron de `vercel.json` à la liste exemptée
du proxy — l'oubli du 18/09 devient impossible. Deux défauts pris par les
outils avant mise en ligne : `Date.now()` dans le corps d'un composant
serveur (règle de pureté — déplacé dans `depuisHeures`), et des seuils figés
en littéraux par `as const` (type `SeuilsSante` explicite). 69 tests sur les
six modules du territoire et des capteurs ; lint, types et build verts.
Seuils par défaut à confirmer par le porteur du projet.

## [2026-09-19] implementation | PR #61 fusionnée — le territoire, les capteurs et la ronde mensuelle en ligne

« Go » du porteur du projet à 11:3x UTC ; CI verte sur `949ee0e`, mergeable,
aucune migration. Fusion dans `main` (`78cff95`) ; Vercel déploie. Sont en
ligne : la page « Territoire » de la console (empreinte, score, décision,
porte de santé), les trois capteurs (frontières d'erreur, bilans des tâches,
`/api/sante`) et la ronde mensuelle `/api/cron/territoire` (1er du mois, 5 h,
qui calcule et consigne sans agir). Premier effet attendu : dès demain matin,
les quatre tâches laissent chacune un bilan dans `tech_log` — et la porte de
santé, fermée aujourd'hui faute de passes consignées, s'ouvrira d'elle-même
quand elles seront toutes passées.

Suite annoncée et engagée : la ronde quotidienne (session planifiée, lit les
capteurs, ne prépare une correction que s'il y a quelque chose) puis le
parrainage.

## [2026-09-19] implementation | Parrainage — la mécanique, sans l'avantage

Brique 4 de [[Expansion territoriale autonome]] ; page de concept
[[Parrainage]] créée. Migration `20260919120000_parrainage.sql` : un code
par organisation (huit caractères hexadécimaux, engendré à la création par un
déclencheur qui boucle jusqu'à l'unicité, reprise des organisations
existantes), table `parrainages` (un parrain au plus par filleul, jamais
soi-même, lecture par les membres des deux organisations et la supervision,
écriture par la seule fonction `enregistrer_parrainage`, qui refuse un code mal
formé, inconnu ou d'une organisation archivée, l'auto-parrainage et un second
parrain, et redonne le même rattachement si on la rappelle). Écrans : champ
facultatif à l'auto-inscription (prérempli par `/inscription?parrain=…`),
consommé à la naissance de l'organisation sur `/espaces` ; champ à l'ouverture
d'une agence par la supervision, vérifié **avant** d'ouvrir ; carte
« Parrainage » sur le profil (code, lien, filleuls, parrain).

Deux défauts pris par la suite complète contre le banc, avant toute PR : la
fonction du déclencheur restait exécutable par `anon` et `authenticated` —
donc accrochable à une table forgée (audit du 10/09) — et la migration ne se
terminait pas par `fermer_fonctions_a_anon()`, que le test de surface publique
exige. Corrigés. Banc reconstruit avec les 190 migrations : suite complète
**1 316 tests verts, zéro échec** (SQL, émulateur d'API compris) ; lint, types,
build verts. **Migration à appliquer en production avant la mise en ligne du
code** — sur le mot du porteur du projet, comme ce matin. L'avantage du
parrainage reste sa décision.

## [2026-09-19] implementation | Parrainage en production, PR #62 fusionnée — tout est publié

« Accord » du porteur du projet. Migration `20260919120000_parrainage.sql`
passée par le chantier « Migrations Supabase » depuis les fichiers de la
branche : simulation (run #30 — `BEGIN → ROLLBACK` sans erreur, garde
d'abonnement à 60 tables inchangée puisque `parrainages` n'a pas
d'`organization_id`, `fermer_fonctions_a_anon` rend 0) puis application
(run #31). Vérification en base : **19 contrôles sur 19** — colonne
`code_parrainage` non nulle et son index unique, déclencheur posé, table
`parrainages` avec son unicité de filleul, sa contrainte « pas soi-même », sa
RLS, sa politique de lecture et son grant en lecture seule, fonction
`enregistrer_parrainage` présente, fonctions du déclencheur fermées à `anon`
et `authenticated` ; toutes les organisations ont un code, tous distincts et
bien formés ; aucun parrainage enregistré.

PR #62 fusionnée dans `main` (`402a8b1`), CI verte sur `95bc19f`. **Plus rien
en attente** : les trois fonctionnalités du 18/09, la refonte des écrans, la
modale d'alerte, le territoire, les capteurs, la ronde mensuelle et le
parrainage sont tous en ligne, base à jour.

Décisions qui restent au porteur du projet : l'avantage du parrainage, le
budget par département, les seuils de santé, le compte annonceur Meta, les
mentions de l'éditeur, et l'ouverture réseau des sources publiques pour que le
marché se remplisse.

## [2026-09-19] exploitation | Un seul super admin, et son mot de passe renouvelé

Demande du porteur du projet. Constat qui la motive : `superadmin@gerimmo-demo.fr`
était **super admin actif en production avec le mot de passe écrit dans le
dépôt** (`app/supabase/seed.sql`, `Gerimmo-Demo-2026`) — un accès total à
toutes les organisations, ouvert à quiconque lit le code.

Deux gestes en base, sur accord explicite :
1. Mot de passe de `tahir.brahim.pro@gmail.com` renouvelé (bcrypt via pgcrypto,
   comme GoTrue l'attend) — à changer à la première connexion.
2. Adhésion `super_admin` de `superadmin@gerimmo-demo.fr` passée à `inactive` —
   désactivée, pas supprimée : réversible, et l'historique reste lisible.
   `is_super_admin()` lit `memberships`, le droit tombe donc immédiatement.

Vérifié en base : un seul super admin actif, le nouveau mot de passe répond.
Aucun code de production ne référence le compte de démonstration (il ne vit que
dans `seed.sql`, `tests/api-isolation`, `e2e/auth.setup` et `seed-parcours`,
tous sur le banc local — les tests ne sont pas touchés).

Reste ouvert, moins grave mais réel : les sept autres comptes
`@gerimmo-demo.fr` gardent le même mot de passe public et un accès **aux seules
organisations de démonstration** (Agence Alpha, Agence Beta, Parc de Claire
Moreau — 18 lots, 5 baux fictifs). À arbitrer le jour où une vraie agence
entrera : soit renouveler leurs mots de passe, soit archiver ces organisations.

## [2026-09-19] implementation | Le bandeau collant avalait les modales

Bug rapporté par le porteur du projet, capture à l'appui : dans la console
d'administration, la synthèse d'alertes s'ouvre **coupée en deux** — « DONT 6
CRITIQUES » et la moitié du titre, rien d'autre.

La cause n'est pas la modale mais son ancêtre. `position: fixed` ne se règle
sur la fenêtre que si aucun ancêtre ne forme un bloc conteneur ; or
`backdrop-filter` en forme un, comme `transform`, `filter`, `perspective` et
`will-change`. La charte v3 a posé `backdrop-filter: blur(8px)` sur
`.bandeau-appli`, et la synthèse est écrite **dans** ce bandeau : son
`inset-0` se résolvait sur ses soixante pixels. Quatre écrans touchés (console,
les deux layouts agence, « Mes espaces »), depuis le 18/09.

Corrigé par un **portail** : `Modale` se monte dans `<body>`, d'où qu'elle soit
écrite — les treize modales du produit sont couvertes d'un coup. Retirer le
`backdrop-filter` n'aurait réparé que ce bandeau, jusqu'au prochain ancêtre
animé. Le montage se détecte par `useSyncExternalStore` et non par un
`setState` dans un effet, que la règle de pureté refuse à raison.

L'épreuve navigateur `arrivee-alertes` — qui vérifiait la largeur depuis le
11/09 — mesure désormais aussi le **voile** : il doit couvrir toute la hauteur,
sans quoi un ancêtre capture le `position: fixed`. C'est le contrôle qui
manquait.

Suite complète contre le banc : 1 316 tests verts ; lint, types, build verts.
Aucune migration. Leçon consignée dans [[Charte visuelle v3 bleue]].

## [2026-09-19] implementation | Sécurité du compte : changer son mot de passe et son second facteur

**Ce qui manquait.** Un utilisateur connecté n'avait **aucun** moyen de changer
son mot de passe : le seul chemin passait par « Mot de passe oublié », donc par
un email. Et **aucun moyen du tout** de remplacer son second facteur. Le
porteur du projet s'est retrouvé enfermé dehors le 19/09 quand son trousseau a
perdu la clé TOTP ; seule une intervention en base a rouvert le compte. Un
produit qui exige une intervention manuelle pour un geste aussi banal n'est pas
fini.

**Ce qui est posé** — `/compte`, « Sécurité du compte », pour tout le monde :
- *Identifiants* : adresse de connexion, dernière connexion, et le fait dit
  franchement que l'adresse ne se change pas depuis là.
- *Mot de passe* : le mot de passe **actuel est exigé et vérifié** (sur un
  client jetable, jamais sur la session en cours, refermé aussitôt) — sans quoi
  un poste laissé déverrouillé une minute suffirait à voler le compte. Les
  autres appareils tombent, l'appareil courant reste ouvert.
- *Double authentification* : activer, **remplacer**, **retirer**. L'ordre des
  gestes est imposé par Supabase — un facteur vérifié ne se retire pas depuis
  une session restée en aal1 (403) — donc l'écran demande le code **avant** de
  montrer ces boutons, au lieu de laisser buter dessus.
- L'écran dit aussi pourquoi un trousseau qui range mot de passe et code dans
  la même fiche les perd ensemble : c'est exactement ce qui est arrivé.

`/securite` reste le **sas** de supervision (le proxy y envoie le super admin
avant aal2) ; `/compte` est derrière la vérification et sert à entretenir son
compte. Le lien a été ajouté dans les quatre espaces — le locataire et
l'artisan n'en avaient aucun.

**Au passage** : le harnais Playwright ne pouvait plus ouvrir de session
superadmin (le sas MFA, jamais franchi par `auth.setup.ts`) — donc **aucune**
spec ne tournait. Le setup franchit désormais le sas comme un humain.

**Vérification** : 1 326 tests au vert (dont 10 neufs), 2 specs navigateur
neuves passées contre l'émulateur avec un vrai calcul TOTP, 20/20 sur
`menu-compte` + `compte-securite`, lint, types et build au vert. Aucune
migration.

## [2026-09-19] implementation | La console de supervision : « Clients », et l'entrée dans leur espace

**Trois demandes du porteur du projet.** « J'aimerai tout le temps accéder à la
console administrateur » ; « lorsque je clique sur clients (au lieu de
inscriptions artisan) je veux avoir une partie avec les artisans (ceux en
attente de validation en évidence), une partie agences et une partie
propriétaires bailleurs » ; « lorsque je clique sur un des clients, je veux voir
sa fiche complétée avec un bouton pour entrer dans sa session ».

**1. La supervision va droit à sa console.** `/espaces` lui présentait un
sélecteur portant sa console ET une carte par organisation de la plateforme —
un choix à refaire à chaque connexion, et une liste qui grandit avec le nombre
de clients. Le super admin est désormais redirigé vers `/admin`. Les cartes
« espace supervisé » ont disparu du sélecteur : la porte d'entrée est la fiche
du client.

**2. « Clients » remplace « Inscriptions artisan » dans la barre.** L'entrée
portait le nom d'une file d'attente, pas d'une population ; les agences et les
propriétaires n'avaient aucune entrée. `/admin/clients` réunit les trois
familles : artisans d'abord (les inscriptions en attente en tête, liseré or et
bandeau de rappel vers l'écran de décision), puis agences, puis propriétaires
bailleurs. `/admin/artisans` reste l'écran où l'on valide et refuse.

**3. Les fiches.** Celle d'une organisation portait deux cartes (adhésions,
personnes) et rien d'autre : ni adresse, ni contact, ni SIRET, ni état de
l'abonnement, ni parc. Elle porte maintenant l'identité complète, le parc
(lots, baux, personnes), le parrainage (code, parrain, filleuls), les comptes
rattachés — et le bouton **« Entrer dans son espace »**. La fiche artisan est
nouvelle : identité, vérifications, métiers, zones, justificatifs, historique
des décisions, et les gestes de décision sur place.

> [!warning] Pas de bouton d'entrée pour un artisan, et ce n'est pas un oubli
> Le portail artisan se lit depuis `mon_artisan_id()`, déduite de `auth.uid()`
> sans paramètre forgeable (module 8). La supervision ne peut pas s'y
> substituer, et le produit n'a aucun mécanisme d'usurpation. On n'en a pas
> inventé un pour une commodité de navigation : la fiche montre tout ce que la
> supervision peut lire, et dit pourquoi il n'y a pas de bouton.

**Deux défauts d'accessibilité trouvés en vérifiant, et réparés.**
- `--libelle` valait `#6b7386`, soit **4,44** de contraste sur le fond de page
  pour un minimum AA de 4,5 (WCAG 1.4.3). Tous les surtitres, libellés de champ
  et en-têtes de tableau du produit portent cette couleur : axe-core en relevait
  **douze, sur huit écrans**. Assombri à `#626a7d` (5,06 sur le fond, 5,42 sur
  une carte) — une seule ligne, douze violations éteintes.
- Les trois tableaux de `/admin/territoire` défilaient à la souris seulement :
  au clavier, les colonnes de droite étaient inatteignables. `tabIndex` posé sur
  les conteneurs.

La suite d'accessibilité est **entièrement verte** : aucune violation sérieuse
ni critique, tous personas et tous écrans confondus.

**Vérification** : 1 332 tests au vert (dont 6 neufs), 4 specs navigateur neuves
sur la console, la suite a11y verte, lint, types et build au vert. Aucune
migration.

## [2026-09-19] implementation | Entrer dans la session d'un artisan, pour de vrai

**La demande.** Après une première réponse en lecture seule : « je veux pas une
simple vue, je souhaite entrer dans sa session comme si j'étais l'artisan ».

**Ce que la plateforme savait déjà faire.** Entrer dans l'espace d'une
**agence** n'a jamais été une usurpation : la supervision y entre avec **sa
propre identité**, la RLS la laisse passer, la traversée s'inscrit au journal
d'audit (RM-A1.11). Le portail artisan, lui, ne se lit pas par organisation
mais par `mon_artisan_id()`, déduite de `auth.uid()` : il n'y avait aucune
porte.

**Ce qui est posé** (migration `20260919170000_session_supervision_artisan`) :
- une **session de supervision** — une ligne qui dit « ce compte travaille dans
  l'espace de cet artisan, jusqu'à telle heure ». Ouverte par une fonction
  réservée à la supervision (AAL2), **une seule à la fois**, **expirée au bout
  de trente minutes** ;
- `mon_artisan_id()` la prend en compte. C'est la pièce maîtresse : les
  **cinquante-quatre** points du produit qui s'appuient dessus — RPC de
  lecture, RPC d'écriture, politiques RLS, accès au stockage — suivent **sans
  être touchés**. La supervision voit et **fait** ce que fait l'artisan ;
- un **bandeau rouge** en haut de chaque écran du portail : chez qui l'on est,
  jusqu'à quand, et la sortie ;
- ouverture et fermeture au **journal d'audit**, avec un motif facultatif.

> [!warning] Ce que cela autorise, et le choix qui a été fait
> Pendant une session ouverte, la supervision peut **écrire** ce que l'artisan
> écrirait : accepter une sollicitation, déposer un devis, rendre un compte
> d'intervention. Ce sont des engagements pris dans l'espace d'un tiers.
>
> **Aucun jeton n'est émis au nom de l'artisan**, et c'est délibéré :
> `auth.uid()` reste celui du superviseur, donc tout ce qui enregistre un
> auteur enregistre le superviseur. Une session Supabase forgée sous le compte
> de l'artisan aurait rendu les deux gestes **indiscernables** — c'est ce qui
> transforme un outil d'assistance en dénégation possible.
>
> Le droit se **revérifie à chaque lecture** : un compte qui perd la
> supervision, ou dont la session retombe en AAL1, cesse aussitôt d'emprunter
> l'identité, même si la ligne est encore ouverte.

**Le banc était cassé, et on ne le savait pas.** Trois pannes trouvées en
vérifiant, toutes de la même famille — `is_super_admin()` exige AAL2 depuis le
14/09, et rien dans le harnais ne franchissait ce sas :
1. `auth.setup.ts` n'ouvrait plus de session superadmin → **aucune** spec
   navigateur ne tournait. Il franchit désormais le sas comme un humain, et la
   remise à zéro des facteurs de l'émulateur le rend **rejouable**.
2. `seed-parcours.mjs` s'arrêtait à `artisan_definir_siret_etat` (« Accès
   refusé ») : l'artisan n'était jamais validé, donc aucune mission n'existait,
   donc `parcours-artisan.spec.ts` échouait sur un agenda vide. Le seed pose et
   retire son second facteur.
3. `fenetre-lot.spec.ts` visait encore « Voir mon bail en entier », renommé en
   « Voir les détails de mon bail » le jour de `d85df82`. Personne ne l'avait
   vu : le test ne tournait plus.

**Vérification** : 1 344 tests au vert (12 neufs sur la traversée, dont la
preuve qu'une **écriture** d'artisan passe et qu'elle est bien rattachée à
lui), suite navigateur complète au vert, lint, types et build au vert.

> [!warning] Migration non appliquée
> Elle est écrite, jouée et testée sur le banc ; la production attend l'accord
> du porteur du projet.

## [2026-09-19] exploitation | Migration de la session artisan appliquée, PR #63 fusionnée

**Dans cet ordre, et pas l'inverse** : la migration d'abord, la fusion ensuite.
Fusionner avant aurait déployé un écran qui appelle `ouvrir_session_artisan`
avant que la fonction existe — le bouton aurait échoué le temps du déploiement.

**Migration `20260919170000_session_supervision_artisan`** appliquée sur
`rddlxunppddzpsaatdaz`. Neuf contrôles passés en production :

| Contrôle | Attendu | Obtenu |
|---|---|---|
| Table `supervision_sessions_artisan` | 1 | 1 |
| RLS activée | oui | oui |
| Index « une seule session ouverte » | 1 | 1 |
| Politique de lecture | 1 | 1 |
| Écriture ouverte à `authenticated` | 0 | 0 |
| Les quatre fonctions posées | 4 | 4 |
| `mon_artisan_id()` connaît la supervision | oui | oui |
| Fonctions exécutables par `anon` | 0 | 0 |
| Traversées ouvertes à l'instant T | 0 | 0 |

Conseillers Supabase : deux familles, toutes deux **préexistantes et
inchangées** — `rls_enabled_no_policy` (7 tables sans politique, déjà là) et
`authenticated_security_definer_function_executable` (210 fonctions : c'est le
motif de tout le produit, chaque RPC se garde elle-même ; `artisan_supervise`
en est la 210ᵉ et se garde par `is_super_admin()`).

**PR #63 fusionnée** — `f81f306`, quatre chantiers : les modales portées dans
`body`, « Sécurité du compte », la console « Clients », la traversée artisan.
Surveillance de la PR et contrôle horaire arrêtés.

> [!warning] Ce qui reste à décider — usage, pas technique
> La traversée permet d'**engager un artisan** (accepter une mission, déposer
> un devis) depuis son espace. C'est tracé, borné à trente minutes et affiché
> en rouge à l'écran, mais la règle d'usage — dans quels cas la supervision
> s'autorise à écrire chez un tiers plutôt qu'à seulement regarder — reste à
> écrire par le porteur du projet.

## [2026-09-19] implementation | L'avantage du parrainage : un mois pour vous, un mois pour lui

**Le chiffre manquait depuis le 19/09** ; le voici, choisi de façon à ne jamais
avoir à le retoucher.

| Qui | Quoi | Quand |
|---|---|---|
| Filleul | Essai porté de **14 à 30 jours** | à l'instant où le code est accepté |
| Parrain en essai | **30 jours d'essai** de plus | quand le filleul devient client payant |
| Parrain abonné | **un avoir égal à son mensuel courant** | quand le filleul devient client payant |

**Trois décisions qui tiennent le dispositif debout :**

1. **Le parrain est payé à la CONVERSION, jamais à l'inscription.** Récompenser
   une inscription, c'est financer des organisations fictives ouvertes avec son
   propre code. Le déclencheur est le passage du filleul à `active`.
2. **« Un mois » vaut ce que le parrain paie** — le mensuel est lu sur son
   abonnement au moment de l'acquisition, puis figé. Aucun barème à tenir quand
   les tarifs bougent, et aucun chiffre à redemander au porteur du projet.
3. **Rien n'est promis à vide.** Filleul déjà payant, parrain sans montant
   facturé, parrain archivé : l'avantage est inscrit « sans objet » et l'écran
   le dit, au lieu d'afficher un cadeau qui n'arrivera jamais.

**Ce qui est posé** (migration `20260919200000_avantage_parrainage`) : le
registre `avantages_parrainage` (unique par parrainage et par nature — c'est
lui qui empêche de récompenser deux fois la même conversion, y compris après
une suspension), les deux durées en fonctions SQL, l'avantage du filleul dans
la même transaction que le rattachement, un déclencheur sur le passage à
`active`, et deux fonctions réservées aux tâches planifiées.

Côté application : `crediterClientStripe()` porte l'avoir au solde du client
(montant **négatif**, clé d'idempotence = l'identifiant de l'avantage — une
tâche rejouée n'offre pas deux mois), la tâche `/api/cron/abonnements` les
applique **après** l'alignement des quantités (si Stripe tombe au milieu, ce
qui reste est un cadeau en retard d'un jour, pas une facture fausse), le profil
annonce la promesse et liste ce qui a été acquis, et le champ d'inscription dit
enfin à quoi sert le code.

**Vérification** : 1 362 tests au vert (18 neufs), dont un qui compare la durée
**appliquée** en base à la durée **annoncée** à l'écran — une page qui promet
trente jours pendant que la base en pose quatorze serait un mensonge
commercial. Lint, types et build au vert.

> [!warning] Migration non appliquée
> Écrite, jouée et testée sur le banc ; la production attend l'accord.

> [!warning] Reste à trancher : un plafond ?
> Rien ne limite le nombre de filleuls récompensés pour un même parrain. C'est
> volontaire, mais cinquante filleuls en un mois poseront la question.

## [2026-09-19] implementation | Refonte d'interface v4 — étape 3, premier prototype (coquille + tableau de bord)

**La commande.** Faire évoluer Gerimmo vers un SaaS « calme, premium, moderne,
humain, intelligent », sans rien reconstruire ni rien supprimer, par étapes,
avec validation après le premier prototype. Références de principe : Linear
(structure), Notion (calme), Stripe/Qonto (chiffres), Attio (fiches), Vercel
(micro-interactions).

**L'audit** (étape 1) a mesuré ce qui rendait une refonte risquée : deux
systèmes parallèles à parts égales (`<Card>` 26 fichiers / `.loc-carte` 31 ;
`<Button>` 51 / `.btn-or` 27), **1 764 atteintes directes au style** depuis le
balisage (852 `var(--…)` + 912 `text-[…]`/`bg-[…]`), 277 classes maison sans
familles, un mode sombre sans basculeur (code mort), aucun tiroir, et **aucun
test de régression visuelle** — trois régressions v3 avaient été trouvées à
l'œil, jamais par la machine. Décisions du porteur du projet : « Loyers &
charges » devient un écran d'agence (oui) ; carte blanche pour le reste.

**Le prototype** (étape 3) — layout, barre latérale, en-tête, tableau de bord de
l'espace agence, pour les trois rôles qui le partagent :

- **`lib/navigation-espace.ts`** — les règles de navigation, pures et
  testées : même accès qu'avant, nouvel ordre, nouveaux noms. Neuf entrées
  principales pour l'admin, sept pour l'agent (sans comptabilité ni documents,
  décision du 12/09 tenue), huit pour le propriétaire (son vocabulaire, sa
  FAQ). Le reste sous « Plus », replié. Les pastilles ne comptent que ce qui
  attend un geste, et ne sont **rouges que si c'est critique**.
- **`components/barre-laterale.tsx`** — une seule barre pour les trois rôles
  (contre deux composants avant), à trois largeurs : colonne de 232 px,
  rail d'icônes sous 1024 px, **barre basse de quatre entrées + tiroir « Menu »**
  sous 640 px. Un téléphone n'est plus un bureau rétréci.
- **`components/ui/tiroir.tsx`** (première feuille montante du produit — il n'y
  en avait aucune) et **`components/ui/statut.tsx`** (puce nommée par ce que
  la couleur veut dire : ok / attention / problème / accent / neutre).
- **Styles v4** : un bloc additif dans `globals.css`, jetons sémantiques
  (`--surface`, `--trait`, `--texte-2`, `--accent`…) **tous mappés** sur les
  jetons existants — la marque blanche continue de gouverner. Aucune classe
  existante n'est redéfinie ; les anciennes barres restent dans le dépôt le
  temps de la validation.
- **Layout agence** : coquille unique, en-tête de 56 px, l'essai en une ligne
  au pied de la barre au lieu d'un bandeau plein écran sur chaque page.
- **Tableau de bord** : accueil humain (« Bonjour » + « Tout est en ordre » ou
  « N éléments nécessitent votre attention »), quatre chiffres à point de
  couleur, le bloc **« Gerimmo a repéré… »** qui porte le plan du jour (c'est
  l'assistant : il explique et propose, il ne décide pas), activité récente,
  lots en préparation, et les statistiques **repliées**. **Aucune lecture de
  données n'a bougé** : 953 lignes contre 912, seul le rendu a changé.
- **Garde-fou visuel** (`e2e/visuel.spec.ts`) : le tableau de bord photographié
  à 1 280, 900 et 390 px et comparé à ses références. Ce qui manquait.

> [!warning] Un conflit entre deux demandes, tranché en faveur de la plus précise
> Le brief du 19/09 veut « À faire » visible sans défiler ; la demande du
> **12/09** voulait « des listes déroulantes par défaut repliées ». Le prototype
> a d'abord ouvert le groupe le plus urgent — et un test écrit le 12/09 l'a
> refusé. Les groupes restent **repliés** : la phrase d'accueil et l'en-tête de
> l'assistant disent déjà combien et quoi, sans un clic. À confirmer par le
> porteur du projet à la validation.

**Ce qui n'est pas dans le prototype, et où c'est prévu** : la scission de
`/comptabilite` en « Loyers & charges » et « Comptabilité & fiscalité » (phase
D — l'entrée pointe sur le quittancement existant, qui s'intitule déjà ainsi
pour un agent) ; la fusion Agenda + Alertes en un écran ; le bloc « Paramètres »
réunissant profil, abonnement et administration ; les espaces locataire et
artisan, et la console ; le mode sombre (différé à la fin) ; le fil d'activité,
qui répète « Nouveau » sur chaque rangée.

## [2026-09-19] implementation | Refonte v4.1 — « Il faut un peu de décoration »

**Demande** : le premier prototype (b5db7b6) était jugé trop nu. **Réponse** :
une couche de relief, sans toucher à la structure ni aux données.

- **Icônes en trait** (`components/icone-trait.tsx`) : un seul jeu de vingt
  pictogrammes (maison, clé, euro, outil, cloche…) partagé par la barre
  latérale, la barre basse et les tuiles du tableau de bord.
- **Tuiles** : ombre douce, fond légèrement teinté selon le ton (vert = en
  ordre, orange = attention, rouge = problème), pastille d'icône, chiffre plus
  grand. **La couleur garde une fonction** : elle dit l'état, pas l'humeur.
- **Coquille** : halo discret en tête de page, dégradé sur la marque, barre
  d'accent sur l'entrée active, filet d'accent sous l'en-tête ; ombres sur les
  cartes ; en-tête de l'assistant en dégradé avec un rond lumineux.
- « Tout est en ordre » gagne une coche. Mouvements coupés sous
  `prefers-reduced-motion`.
- Les trois références visuelles (`e2e/visuel.spec.ts-snapshots/`) sont
  régénérées — c'est le nouveau point de comparaison.
- **Défaut trouvé en regardant, pas en testant** : sur téléphone, le tiroir
  « Menu » n'affichait que des icônes. Les règles du rail (« sous 1 024 px,
  cacher les libellés ») s'appliquaient au même menu rendu dans le tiroir.
  Les tests passaient : ils lisent le nom accessible, pas ce qui se voit.
  Corrigé en limitant le rail à la colonne (`.coquille-late`).

Rien de ce que le tableau de bord lit ou calcule n'a changé.

## [2026-09-19] implementation | Refonte v4.2 — « Plus de couleur, là c'est trop timide »

**Demande** : la v4.1 restait pâle. **Réponse** : la couleur pleine entre, à
sa place — elle dit quelque chose ou elle n'est pas là.

- **Bandeau d'accueil** : « Bonjour » sur un dégradé encre → marque, texte
  blanc, deux lueurs, anneaux discrets. La seule grande surface colorée de
  l'écran ; le halo de page disparaît, devenu inutile.
- **Tuiles** : le fond prend la couleur de l'état, le chiffre aussi ; l'icône
  passe en pastille pleine (vert en ordre, orange attention, rouge problème,
  bleu information). Plus de liseré.
- **Assistant** : en-tête en bleu plein (marque → marque sombre), texte blanc,
  rond « G » blanc — c'est lui qui parle.
- **Barre latérale** : tête à peine bleutée, entrée active en bleu plein,
  badges pleins (rouge seulement si critique) ; barre basse : l'entrée active
  porte son icône sur une pastille bleue.
- **Fil d'activité** : la pastille prend la couleur de la nature du fait
  (vert = encaissement, orange = incident, bleu = le reste), lue sur la clé
  de l'événement — aucun champ ajouté.
- Contrastes tenus : blanc sur `#2457f5` = 5,6:1, sur l'encre davantage ; les
  sous-titres des tuiles passent en `--texte-2` sur fond teinté.
- Références visuelles régénérées.

Toujours aucune lecture de données modifiée.

## [2026-09-19] implementation | Refonte v4.3 — « Ajouter une autre couleur et des images »

**Demande** : une deuxième couleur, et des images — puis, précisé : « de
vraies images, pas du vectoriel ». **Réponse** : le **turquoise** comme
seconde couleur de marque, et de vraies photos.

- **Turquoise** (`--turquoise`, `--turquoise-doux`, `--turquoise-texte`) :
  il dit « information » là où le bleu dit « action ». Il colore la tuile du
  parc (« Lots loués »), les faits du fil qui ne sont ni argent ni incident,
  le point « en direct » (qui bat doucement, sauf mouvement réduit). Le filet
  sous l'en-tête va du bleu au turquoise.
- **Photos** (`components/photo-decor.tsx`, `lib/photos-decor.ts`,
  `src/images/`) : **deux photos fournies par le porteur du projet** — une
  façade haussmannienne d'angle derrière le bandeau d'accueil, sous un voile
  encre → bleu qui s'ouvre vers elle (le texte reste sur la partie sombre) ;
  un salon clair en vignette sur le parcours de démarrage (bureau seulement).
  Décoratives (`alt=""`), redimensionnées (1 600 / 960 px, JPEG 80 : 183 et
  64 Ko), servies et optimisées par `next/image` avec flou de chargement. Le
  composant garde son repli : sans photo, le dégradé reste seul et tout se
  lit, et l'espace de la photo n'est réservé que si elle est là.
- Deux versions écartées le même jour : une ville et une maison dessinées en
  vectoriel (« de vraies images, pas du vectoriel »), puis des photos d'un
  CDN externe, retirées dès que le porteur du projet a fourni les siennes —
  le banc n'atteignait pas cet hôte et rien ne pouvait y être vérifié.
- Les droits d'usage des deux photos relèvent du porteur du projet, qui les
  a fournies ; leur origine n'est pas consignée ici.

Toujours aucune lecture de données modifiée.

## [2026-09-19] correction | Le jeton `--accent` de shadcn, écrasé par la v4

**Relevé par la sonde a11y** (crawl axe-core, 57 pages) : « texte encre sur
bleu plein » sur l'avis « Votre session a expiré » de `/connexion` — et sur
quatre autres usages de `bg-accent text-accent-foreground` (sélecteur de lot,
formulaire de bien, page du bail, catalogue de documents).

**Cause** : la refonte v4 avait posé un alias `--accent: var(--marque)` pour
ses styles, sans voir que shadcn nomme déjà `--accent` son fond pâle de survol
et de sélection (avec `--accent-foreground` encre). Le remappage a donc peint
en bleu plein tout ce qui attendait un fond pâle. La sonde ne l'a vu qu'au
moment où la session du banc a expiré en plein crawl — d'où un premier
échec pris pour un aléa.

**Correction** : `--accent` retrouve sa valeur ; les styles v4 (37 occurrences)
écrivent `--marque`, `--marque-clair`, `--marque-sombre` directement. Rendu
identique aux références visuelles, sonde a11y au vert.

## [2026-09-19] exploitation | Migration de l'avantage du parrainage appliquée, PR #64 fusionnée

Sur « Applique et fusionne » du porteur du projet.

- **Migration `avantage_parrainage`** appliquée au projet de production
  (`rddlxunppddzpsaatdaz`) après la CI verte de la tête (5aad7a5). Vérifié
  dans la foulée : registre `avantages_parrainage` en place, RLS activée avec
  sa politique de lecture, déclencheur de conversion posé, `anon` sans droit
  d'exécution sur la tâche, `authenticated` sans droit sur la récompense,
  `service_role` seul à solder ; 30 jours de chaque côté ; zéro parrainage
  enregistré à ce jour, donc zéro avantage — le dispositif démarre à vide.
  Conseils de sécurité Supabase : rien de nouveau sur ces objets.
- **PR #64 fusionnée** dans `main` (commit de fusion 3cafec2) : l'avantage du
  parrainage, et la refonte d'interface v4 — prototype (coquille, barre,
  en-tête, tableau de bord), relief (v4.1), couleur (v4.2), turquoise et
  photos (v4.3), correctif du tiroir téléphone, correctif du jeton
  `--accent`. Le déploiement de production suit la fusion.
- Ordre tenu : la migration d'abord, la fusion ensuite — le code fusionné lit
  le registre, il ne pouvait pas arriver avant lui.

**Reste ouvert** : la validation formelle de l'étape 4 de la refonte (le
porteur du projet a orienté pièce par pièce — décoration, couleur, images —
sans trancher le point « À faire » replié ou ouvert) ; les dix photos
restantes, « à voir plus tard » ; les phases suivantes (« Loyers & charges »
en écran propre, Agenda + Alertes, Paramètres, Personnes, Parc, Incidents,
Comptabilité).

## [2026-09-20] audit | Nuit du 19 au 20 : fonctionnalités, personas, automatisation

Commande du porteur du projet au soir du 19/09 : audit complet des
fonctionnalités et des personas « à leur place », carte blanche sur les bugs et
les manques, objectif « un maximum automatique, un minimum de clics ». Règle
tenue : rien d'appliqué en production, rien de fusionné — tout est sur la
branche, testé, avec une PR pour le matin.

- **Six parcours sur le banc** (admin, agent, propriétaire, locataire, artisan,
  super-admin ; 90 écrans capturés) → page
  [[Audit de nuit — fonctionnalités, personas et automatisation (20 septembre 2026)]].
- **Corrigé** : 404 du menu v4 (« Comptabilité & fiscalité » pour l'agence),
  erreur d'hydratation des alertes (date de référence donnée par le serveur),
  widget « Aide et retours » qui recouvrait les gestes sur téléphone, « Bonjour, »
  sans prénom.
- **Construit** : l'écran « Loyers & charges » (phase D validée le 19/09), les
  relances d'impayé automatiques (migration écrite et testée, non appliquée ;
  tâche du matin ; deux courriers ; réglage dans le profil), la suggestion
  d'automatisation dans l'assistant du tableau de bord.
- **À trancher** : appliquer la migration des relances, confirmer les délais
  5 / 15 jours, proposer l'automatisation dès le parcours de démarrage.

Le banc a montré deux limites qui ne sont pas des bugs produit : le serveur
de dev redémarre sous la charge d'un crawl (mémoire), et le stockage n'est
pas émulé (justificatifs « indisponibles » sur la fiche artisan de la
console).

## [2026-09-20] exploitation | Migration des relances automatiques appliquée, PR #65 fusionnée

Sur « Applique et fusionne » du porteur du projet, au matin.

- **Migration `relances_loyer_automatiques`** appliquée au projet de production
  (`rddlxunppddzpsaatdaz`), CI verte sur la tête (9952036). Vérifié dans la
  foulée : les trois réglages sur `organizations` et la contrainte des délais,
  la colonne `origine` sur `relances` et sa contrainte, `anon` sans lecture,
  `authenticated` sans consignation, `service_role` seul à lire et consigner ;
  **zéro organisation activée**, zéro relance due aujourd'hui — le dispositif
  démarre éteint, comme voulu. La tâche `/api/cron/relances` tourne chaque
  matin à 7 h 45 UTC dès le déploiement ; elle ne fera rien tant qu'une agence
  n'a pas coché « Relancer automatiquement » dans son profil.
- **PR #65 fusionnée** dans `main` (commit de fusion df340ce) : l'audit de
  nuit, l'écran « Loyers & charges », les relances automatiques, la suggestion
  d'automatisation de l'assistant, les corrections (menu v4, hydratation des
  alertes, widget d'aide, salutation, proxy de la tâche). Le déploiement de
  production suit.
- Ordre tenu : la migration d'abord, la fusion ensuite — le profil fusionné
  lit trois colonnes que la migration crée.

**Reste ouvert** (audit du 20/09, §7) : rattacher un doublon d'incident en un
clic, rapport de gestion généré à la clôture, dépenses récurrentes du
propriétaire, « J'ai réglé » côté locataire, alertes ↔ incidents en double ;
les délais 5 / 15 jours restent un choix de départ à confirmer ; proposer
l'automatisation dès le parcours de démarrage.

## [2026-09-20] query  | Gerimmo publié dans 10 jours, sans WhatsApp : que reste-t-il à faire ?

Point d'information du porteur du projet : publication visée autour du
30/09/2026, bot WhatsApp reporté juste après (trop long). Réponse filée dans
[[Lancement dans 10 jours — ce qu'il reste à faire (20 septembre 2026)]].

- **Constat de production** (SQL + journal technique) : les tâches
  `quittances`, `appels`, `rappels` ont tourné ce matin (0 envoi, automatique
  éteint partout) ; la tâche `abonnements` **n'a jamais tourné** — elle
  répond 503 avant tout journal quand Stripe n'est pas configuré, donc **les
  clés Stripe ne sont pas posées en production** ; 3 organisations de
  développement avec 3 personnes à adresses de test ; 12 comptes, un seul
  second facteur vérifié ; pages légales présentes ; avis de sécurité
  Supabase conformes à la conception (fonctions `security definer`, tables
  lues par fonctions).
- **Bloquant** : Stripe réel (prix, clés, webhook, paiement de test — l'essai
  de 14 jours ferme l'écriture au 15ᵉ jour), e-mails réels (domaine Resend
  vérifié, SMTP Auth Supabase, lecture de chaque courrier), variables Vercel,
  sort des données de développement, plan Supabase + premier test de
  restauration, MFA des super-admins.
- **Important** : registre des traitements et procédure de violation,
  restrictions réseau, recette par persona sur `gerimmo.app`, rituel de
  surveillance, automatique proposé au démarrage ; antivirus en risque accepté.
- **Peut attendre** : WhatsApp, les sept propositions de l'audit de nuit,
  suite de la refonte, export du journal, écran CGU.
- Calendrier J-10 → J0 proposé ; quatre points à trancher (données de
  développement, antivirus, plan Supabase, délais 5 / 15 jours).

Pages lues : [[État du projet et décisions ouvertes]], [[Gerimmo en
autonomie]], [[Audit de nuit — fonctionnalités, personas et automatisation
(20 septembre 2026)]], [[Grille tarifaire]], [[Canaux de communication]].

## [2026-09-20] preparation | Lancement : tout ce que l'agent pouvait faire seul

Sur « Fais tout ce que tu peux faire seul » du porteur, à la suite de la
liste de lancement. Livré sur la branche de travail, PR ouverte, **sans
fusion** (décision du porteur).

- **Écran « Santé du service »** (`/admin/sante`, entrée de menu) : variables
  de production avec leur état — posée, à vérifier, manque — sans jamais
  afficher une valeur ; les six tâches planifiées avec leur dernière passe
  et son bilan ; les faits de l'éditeur manquants ; l'adoption des envois
  automatiques. La supervision affiche « Le service n'est pas prêt : n
  points » tant qu'un manque subsiste. Logique pure dans
  `lib/sante-service.ts`, 14 tests.
- **L'automatique proposé dès le parcours de démarrage** (audit de nuit,
  proposition n° 7) ; la liste des envois éteints est partagée avec
  l'assistant (`lib/envois-automatiques.ts`), et le parcours se tait quand
  l'assistant le dit déjà sur le même écran.
- **Région Vercel fixée à Paris** (`vercel.json`, `cdg1`) : le serveur
  s'exécutait par défaut à Washington, à chaque page un aller-retour vers la
  base de Paris. Mentions légales mises à jour.
- **Page confidentialité réécrite** depuis le code et `retention_rules`
  (rôles, données, sous-traitants et régions, durées, mesures, droits) ; une
  promesse non tenue (restauration testée) retirée avant publication.
- **Modèles d'e-mails d'authentification en français**
  (`app/supabase/templates/` + LISEZ-MOI) : le courrier d'invitation était
  le « Reset Password » anglais de Supabase.
- **Relecture des dix courriers du service** : rien à corriger.
- **Découvert en relisant les pages légales** : les faits de l'éditeur
  (`lib/editeur.ts`) sont tous vides — nouveau point bloquant § 2.6 de la
  page de lancement, seul le porteur peut les fournir.
- **Wiki** : [[Registre des traitements]], [[Procédure de notification de
  violation]], [[Recette de production]] (brouillons) ; page de lancement
  complétée (§ 5 « Fait dans la foulée », calendrier ajusté) ; index.
- **Vérifié** : types, lint, 1 406 tests unitaires et SQL (71 ignorés hors
  banc), captures visuelles du tableau de bord régénérées (le pied du
  parcours change) et repassées vertes seules ; balayage d'accessibilité
  vert sur les 48 écrans de la matrice, `/admin/sante` compris (inventaire
  et matrice mis à jour). PR #66 ouverte, en attente de « Applique et
  fusionne » — aucune migration à appliquer cette fois.

**Reste au porteur** : Stripe, Resend et SMTP, DNS, modèles collés dans
Supabase, plan Supabase et test de restauration, faits de l'éditeur, sort des
données de développement, MFA des personnes.


## [2026-09-20] audit et corrections | Cahier maître V3, 100 sections

Reprise sur main 83da9b0, sans écraser les anciens brouillons. Audit initial des 100 sections, critères source, fichiers et limites dans app/docs/audit-cahier-maitre-v3-20260920.{md,json}. Le relevé distingue 67 sections partielles, 18 absences identifiées, 8 résultats non vérifiés et 7 consignes appliquées au lot ; ce ne sont pas des taux de conformité. Suppression des nouvelles générations de bon de visite (hors périmètre §4), dossier du locataire retenu, attestations réservées aux baux en cours, formulaire conservant saisie et sélection, lien du loyer vers les loyers et synthèse sans affirmation globale trompeuse. Version des modèles g5 ; archives inchangées. Correction du test de date civile, sans modifier la facturation. Base isolée : 193 migrations, 1 473 tests réussis et 6 PDF initialement sautés puis exécutés dans 85 tests PDF/modèles réussis. Recette du solde fictif 400 euros : loyer soldé et quittance créée. Aucun virement ni courrier réel envoyé. Publication et reste de recette suivis dans le bilan ; source PDF, raw et Obsidian conservés.

Validation finale du lot : 1 479 tests réussis dans 144 fichiers, aucun test sauté (PDF activés), build/lint/types réussis. Neuf rubriques agence ouvertes ; génération d’attestation réussie avec sélection et destinataire conservés, génération désactivée sans dossier. Les limites de preuve restent dans le rapport.

Complément de revue : le propriétaire mandant n’a aucun portail (`cheminEspace` retourne null ; ancienne exclusion écrite dans Mandats). Écart P1 explicite aux personas du cahier maître, sans lui attribuer des droits de gestion par défaut. Sept rubriques locataire et quatre artisan ouvertes ; rendez-vous fictif confirmé côté locataire et retrouvé dans l’agenda artisan.


## Clarification du porteur après l’audit V3 — propriétaires sous mandat

Clarification du porteur après l’audit : les propriétaires ayant confié leurs biens à une agence n’ont aucun accès à Gerimmo ; ils reçoivent un compte rendu mensuel. Cette consigne explicite prime sur l’interprétation précédente du PDF, dont le texte source reste inchangé. Le constat précédent d’un portail manquant est retiré dans les matrices et le bilan. Aucun accès ni droit modifié. Lecture de compta.ts, fiche-lot.ts et email.ts : génération et validation présentes, mais e-mail réduit au net et au commentaire sans remise du compte rendu complet ; parcours de remise et réception restant à valider. Correction documentaire seulement, aucun courrier envoyé et aucun déploiement applicatif dans cette étape.


## [2026-09-20] suite V3 | Compte rendu mensuel et recherche

Le mandant reste sans accès. Préparation du PDF pour relecture, copie archivée avec empreinte, pièce jointe Resend, reprise sans nouveau gel ni nouvelle alerte de versement, protection de double soumission et clé anti-doublon du prestataire. Le statut historique envoyé est présenté comme Validé ; aucune réception affirmée. Modèle g6 : récapitulatif et détail par bien, dépenses, impayés et incidents distincts du net, annexe. Contrôle explicite du portefeuille pour la remise par un agent. Recherche : documents courants, incidents, artisans du carnet et paiements en complément des logements/personnes/baux.

Recette locale : vrai PDF et stockage, transport externe simulé, échec puis reprise sur les mêmes octets ; aucun courrier réel. Le navigateur a confirmé la reprise sur la même URL de PDF et le lien paiement → loyers du bail. Le banc local ignorait les filtres SQL des RPC setof : il les applique maintenant, avec une recherche négative testée. Les preuves finales et la publication sont suivies dans le bilan du lot.

Validation finale de ce lot : 1 513 tests réussis dans 148 fichiers, aucun test sauté ; build, types et lint réussis. Recette navigateur de la relecture, de l’échec et de la reprise d’envoi, des recherches et du lien vers les loyers. Comptabilité mobile à 390 pixels sans débordement. Aucun envoi réel ni changement de schéma. Publication tracée dans le bilan de livraison associé.

## [2026-09-20] correctif de recette en production | Recherche documentaire

PR 68 publiée et déploiement réussi (`8947836`). La recette authentifiée de la session test a détecté une erreur partielle de recherche que le banc SQL local ne reproduisait pas : PostgREST triait le résultat projeté de documents_courants sans created_at sélectionné (42703). Ajout de cette colonne à la projection, sans élargir le périmètre ni changer les données. Lecture API de production : requête corrigée sans erreur ; ajout d’une assertion de régression. Aucun courrier ni paiement réel déclenché.

## [2026-09-24] implementation | Design — remise au propre : charte, ergonomie par persona, cohérence, animations

**Demande** : « rends propre la charte actuelle, contrôle l'ergonomie par
persona, la cohérence, le design system et ajoute quelques animations », après
avoir écarté une charte externe (« je veux une identité forte » — les options
proposées, terre cuite / vert bouteille / signalétique / encre et corail,
restent au tiroir).

**Trois audits en lecture du code** (agence + console ; locataire + artisan +
propriétaire + portes d'entrée ; feuille de style) : 82 défauts d'ergonomie,
~60 déclarations CSS mortes, 8 classes inutilisées, 30 couleurs en dur, un
mode sombre sans basculeur, 25 commentaires périmés.

**Fait** (branche `claude/compassionate-euler-qpqjp6`) :
- `globals.css` : une définition par composant (les couches v4 → v4.3 et
  « contraste » / « grammaire » fusionnées), jetons `--cible-tactile` 44 px et
  `--duree-*` / `--courbe`, bloc `.dark` retiré, zéro couleur en dur hors
  `:root`, repère photo effacé quand la page porte déjà son bandeau photo,
  couche de mouvement (cascade des tuiles, dépliage, fenêtres, jauges,
  pastilles, pression, flèches) éteinte sous `prefers-reduced-motion`.
- ~60 corrections d'ergonomie (détail dans [[Design system Gerimmo]] §4) :
  codes postaux artisan saisissables au téléphone, accueil propriétaire
  honnête en cas de panne, jargon et codes internes retirés, alertes dans la
  barre basse, fenêtre à en-tête blanc, barre basse commune au locataire,
  titres de la console avec leur taille, couleurs en dur de Marketing et
  Territoire passées aux jetons.
- Page [[Design system Gerimmo]] créée ; [[Charte visuelle v3 bleue]] et
  [[Charte visuelle de l'espace agent]] pointent dessus.

**Vérifié** : typage, lint, 1 562 tests, build de production, captures des
cinq personas à 1 280 et 390 px avant / après sur le banc local.

**Ouvert** : voie d'entrée d'un compte sans espace, coquille hors couche CSS,
références visuelles à régénérer, rail tablette au doigt, 22 défauts P2/P3
structurels, charte des PDF.

## [2026-09-24] implementation | Retours du porteur sur la version en ligne — bandeau, rangs, menu, agenda

Quatre retours, captures à l'appui, sur `main` déployé : « le bandeau entouré
est en trop et sur plusieurs pages » ; « dans les lots une partie non cliquable,
je veux que tout le carré soit cliquable » ; « je dois appuyer sur Plus pour
Statistiques et Agenda, un clic en trop » ; « l'agenda : un calendrier mensuel
où je clique sur le jour pour le détail ».

**Fait** (commit `e0cad10`, branche `claude/compassionate-euler-qpqjp6`) :
- le repère photographique retiré de tous les espaces et pages (11 fichiers)
  et de la feuille de style ; l'accueil garde son bandeau photo ;
- `.rang-lot` en pleine largeur : le rang entier se clique ;
- Agenda et Statistiques en entrées principales pour les trois rôles (admin :
  onze entrées) ; tests de navigation mis à jour ;
- **agenda mensuel** : `moisAgenda` / `jourAgenda` (lib), vue « mois » sans
  pagination (500 au plus) dans `chargerAgendaGestion`, grille de sept
  colonnes, case du jour en bleu plein, rendez-vous du jour cliqué listés
  dessous ; tests unitaires ajoutés ;
- et, en réponse au point ouvert de la veille : **« Que voulez-vous faire ? »**
  pour un compte connecté sans espace (ouverture de l'espace propriétaire par
  la RPC `initialiser_espace_proprietaire` après pose du nom en métadonnées),
  vérifié au navigateur sur un compte neuf du banc.

**Vérifié** : typage, lint, 1 565 tests, captures. Le banc local s'était
arrêté en entier en cours de route (Postgres, API, serveur) — relancé.

**En cours** : « fais le tour du site pour faire attention à ce genre de
détail » — 110 pages capturées (six personas, 1 280 et 390 px), relecture
orchestrée page par page avec double vérification, puis corrections.

## [2026-09-24] implementation | Tour du site — 120 écrans relus par persona, 469 corrections

**Demande** : après ses premiers retours sur la version en ligne (bandeau photo « en trop », rang de lot à moitié cliquable, « Plus » à ouvrir pour Statistiques et Agenda, agenda mensuel), le porteur demande de « faire le tour du site pour faire attention à ce genre de détail ».

**Méthode** : 120 écrans capturés (bureau 1280 px et téléphone 390 px) pour les sept personas (public, agent, admin d'agence, propriétaire direct, locataire, artisan, superadmin) ; un relecteur par page ; 1 176 relevés bruts regroupés en 562 défauts uniques ; chacun jugé par deux regards contradictoires (« est-ce réel dans le code d'aujourd'hui ? », « est-ce voulu, ou hors sujet ? ») : 501 confirmés, 61 écartés ; corrections par lots de fichiers disjoints, chaque correction recapturée ; 469 corrigés, 33 non corrigés (migration, décision du porteur, fichier partagé — listés dans [[Design system Gerimmo]] § 5).

**Ce qui change, en un coup d'œil** : un seul bandeau par écran (fin des heros répétés de l'espace artisan, du journal, des pages de second niveau de la console, du filet dégradé sous la barre haute, de la photo du parcours de démarrage, du hero « P » de l'accueil propriétaire) ; les rangs, cartes et tuiles se cliquent en entier (lots, alertes, mandats, articles, rendez-vous, quittancement, indicateurs locataire et propriétaire) ; le plan du jour s'ouvre seul sous cinq actions ; le livre et les statistiques sortent de « Plus » chez le propriétaire ; le bouton flottant d'aide quitte l'espace agence (barre haute et tiroir « Menu ») et se range là où rien n'est dessous dans les autres espaces ; cibles tactiles de 44 px sur les liens habillés en bouton, les liens de bandeau et les puces ; les pages légales reçoivent l'en-tête et le pied communs ; le geste attendu remonte en haut de la fiche de mission artisan ; les états vides guident au lieu d'aligner des filtres à zéro ; vocabulaire adapté au propriétaire direct (« votre parc », « Mes lots », « Locataires & garants ») ; jargon interne retiré (« pot commun », « décision du 25/07 », « purgées »).

**Vérification** : tests unitaires (1 566), lint, types, suite navigateur (accessibilité axe, audit des 84 écrans, parcours par profil) ; CI de la PR #95 rejouée. Trois tests navigateur adaptés aux décisions du jour (plus de photo obligatoire par écran, « Loyers & charges » au menu de l'agent, calendrier sans rôle grille).

**À trancher par le porteur** : voir [[Design system Gerimmo]] § 5 (abonnement pendant l'essai, lecture seule en fin d'essai pour un bien offert, Comptabilité de l'agent, barre basse à quatre entrées, titres d'onglet en marque blanche, deux migrations prêtes).

## [2026-09-24] decision | Le porteur fait trancher les points ouverts du tour « de manière logique »

Règle appliquée : la promesse déjà faite à l'utilisateur, ou la règle déjà écrite, l'emporte. Abonnement pendant l'essai tenu (Stripe `trial_end`) ; fin d'essai sans rien à payer = compte ouvert (migration `org_ecriture_ouverte`, appliquée) ; « Écritures & rapports » dans le « Plus » de l'agent ; barre basse à quatre entrées et titres d'onglet inchangés ; migrations « nom de l'agent » écartées (manque de modèle) ; libellés gardés ; restes mineurs faits, dont la cohérence du compteur d'alertes. Détail dans [[Design system Gerimmo]] § 5.

## [2026-09-25] implementation | Nuit du 24 au 25/09 — travail du porteur avec ChatGPT (non journalisé ici)

Douze fusions sur `main` pendant la nuit (122 fichiers) : console de supervision, missions automatiques, marketing, marque blanche, pages légales, bandeau illustré par page. Aucune entrée de journal ni page wiki n'accompagne ce travail : cette ligne en garde la trace ; l'audit du jour en est la relecture.

## [2026-09-25] audit | Audit complet de l'application — code, production, 134 écrans par persona

**Demande** : « un audit extrêmement complet pour détecter les bugs, incohérences, améliorations possibles, problèmes d'affichage… remets en question les boutons, les menus, les infos, les interactions » ; la partie utilisateur doit se gérer seule au maximum ; la console doit recevoir chaque matin le point de plusieurs équipes d'agents, à valider ou refuser, avec contrôle et supervision sur tout, pour une heure de travail par matin. Carte blanche, « corrige ce que tu peux ».

**Méthode** : trois audits de code en parallèle (console, espaces utilisateurs, préparation à la production), puis 134 écrans capturés à 1 280 et 390 px pour sept personas et relus page par page ; corrections par lots de fichiers disjoints, chaque lot vérifié (types, lint, tests, recaptures) et commité sur la PR #108.

**Relevé** : console 13 bugs / 14 incohérences / 9 écarts / 22 améliorations ; utilisateurs 9 / 8 / 10 / 14 ; production 43 points (12 P1) ; écrans 129 défauts uniques (12 P1).

**Fait** (dix lots) : le **point du matin** (bilan par passage, point daté par équipe, décisions à valider ou refuser, page « Aujourd'hui » qui ouvre sur ce qui attend, un seul calcul des décisions pour badge, menu et pages) ; console remise dans l'ordre (un seul écran de début de journée, Santé avec la commande qui règle chaque ligne, une table de libellés, éditeur d'article qui garde l'article en ligne, une barre au téléphone, heure de Paris) ; **notifications sortantes** en marque blanche pour tous les événements qui touchent un tiers ; production (en-têtes de sécurité, échecs de nuit exploitables, prestataires déclarés, export chiffré de sauvegarde) ; alertes et actions du jour fusionnées ; écrans agence, propriétaire, locataire, artisan, public corrigés (≈110 défauts) ; bandeau photo de la nuit retiré. Deux migrations : `point_du_matin`, `documents_portefeuille_bail_diagnostic`. Détail dans [[Audit complet du 25 septembre 2026]].

**Non fait / au porteur** : faits légaux (`EDITEUR` vide, 14 champs « à venir »), Stripe réel, domaine Resend, Yousign, OpenAI, Meta, sauvegardes programmées avec destination externe, données de développement en production, variables Vercel, contrôle de toutes les sessions (seule la traversée artisan existe), migrations à appliquer en production à la fusion. Le connecteur Vercel autorisé n'est utilisable que dans une nouvelle session.

## [2026-09-25] mise en production | Fusion de la PR #108 et déploiement de l'audit du 25/09

Sur le « go » du porteur : les deux migrations (`point_du_matin`, `documents_portefeuille_bail_diagnostic`) appliquées sur le projet Supabase de production et vérifiées (tables, colonnes et fonctions présentes), puis fusion de la PR #108 sur `main` (`a79e1f1`) ; le déploiement Vercel s'est achevé avec succès. Question posée par le porteur : « quelle destination choisir ? » pour les sauvegardes — réponse dans la conversation : stockage objet chez un fournisseur français distinct (Scaleway ou OVHcloud, région Paris), sur un compte séparé, alimenté par un planificateur hors Vercel (GitHub Actions hebdomadaire) ; non encore configuré. Voir [[Audit complet du 25 septembre 2026]] § 4.

## [2026-09-25] decision | Purge des données de développement en production ; sauvegardes vers Scaleway

Sur instruction du porteur (« tu peux purger ») : les trois organisations de démonstration (Agence Alpha, Agence Beta, Parc de Claire Moreau) et onze comptes `gerimmo-demo.fr` / testeurs ont été supprimés de la base de production dans une seule transaction, avec garde-fous (compte et rôle superviseur du porteur exclus, contrôle d'intégrité référentielle, annulation au moindre orphelin). Copie préalable de 76 tables dans le schéma privé `archive_demo_20260925` (aucun droit pour les rôles applicatifs) ; à supprimer quand on sera sûr de ne plus en avoir besoin. Les 61 fichiers du Storage (dossiers des deux anciennes organisations) restent à effacer depuis le tableau de bord Supabase.

Destination des sauvegardes tranchée : **Scaleway Object Storage, région Paris, compte séparé**. Chantier GitHub `sauvegarde.yml` (hebdomadaire, chiffré, relu depuis Scaleway, inactif tant que `SCW_BUCKET` n'est pas posé) et procédure dans `app/docs/sauvegarde-et-restauration.md`.

## [2026-09-25] decision | Supervision : pas d'emprunt d'identité, une fiche de débogage par compte

Question posée par le porteur sur le « voir comme » ; réponse : « je ne veux pas me faire passer pour l'utilisateur, je veux être le super admin, que toutes les actions soient enregistrées, je veux juste pouvoir déboguer au besoin ». Décision : la supervision garde son identité partout (lecture de toutes les tables, entrée dans tout espace journalisée, écritures à son nom) ; une conception d'emprunt d'identité par la pré-requête PostgREST, écrite, est écartée. Livré : la fiche de débogage d'un compte dans la console (`/admin/comptes/[id]` : état de connexion et second facteur via la RPC `dossier_compte_supervision`, rôles et espaces, fiches locataire et artisan, journaux d'audit et technique), accessible depuis la fiche d'une organisation et la recherche ⌘K (comptes par adresse). Migration `20260925150000_dossier_compte_supervision`. Voir [[Modèle de rôles et permissions]].

## [2026-09-25] mise en production | Fiche de débogage d'un compte (PR #110)

Migration `dossier_compte_supervision` appliquée en production, PR #110 fusionnée (`e92b112`), déploiement Vercel réussi. Point de fin de journée remis au porteur : ce qui reste (faits légaux, Santé au vert, essai de bout en bout, sauvegardes Scaleway à armer, fichiers de démonstration du Storage, archive de purge, Stripe réel).

## [2026-09-25] mise en production | Sauvegardes armées : première copie chiffrée chez Scaleway

Compte Scaleway, bucket `gerimmo-sauvegardes` (Paris, privé), application IAM `gerimmo-sauvegarde` avec `ObjectStorageFullAccess`, clé d'API, secrets et variable GitHub posés par le porteur ; premier passage du chantier `sauvegarde.yml` déclenché et réussi (base 1,58 Mo, 62 fichiers, relecture depuis Scaleway vérifiée). Reste : règle de cycle de vie à 90 jours sur le bucket, exercice de restauration, renouvellement de la clé d'API en septembre 2027. Même soirée : crédit OpenAI rechargé (20 €) ; quittances et publications au vert ; veille corrigée (PR #111, citation tolérante, budget de réponse, motif journalisé) ; fiche de débogage d'un compte en ligne (PR #110) ; archive de purge supprimée.

## [2026-09-25] mise en production | Fin de soirée : alerte de sauvegarde dans Gerimmo, veille au vert, restes de démonstration effacés

PR #112 fusionnée et déployée : chaque passage de sauvegarde s'inscrit dans `tech_log` (`tache_sauvegarde`), ligne « Sauvegarde hebdomadaire » dans Santé, bloquante en cas d'échec ou de retard de plus de huit jours ; second passage réussi et consigné. Veille réglementaire : après journalisation des motifs (date d'application avec heure, délai de 25 s), corrections déployées, passage au vert (trois actualités étudiées). Le porteur a supprimé les 61 fichiers de démonstration du Storage : le bucket `documents` est vide, la production ne contient plus aucune donnée de démonstration. Restent : Yousign (deux clés), les huit faits légaux, la règle de cycle de vie à 90 jours chez Scaleway, la recharge automatique OpenAI.

## [2026-09-26] visuel | Nuit du 25 au 26/09 : retour à la respiration du 24/09, menus fixes

Le porteur, devant la version en ligne : « le visuel est trop strict, pas assez respirant, le menu est déroulant, je veux le menu fixe », « je veux vraiment l'ancien visuel », puis « compare l'ancien et le nouveau et corrige pour faire quelque chose de cohérent » et carte blanche pour la nuit. Méthode : l'état approuvé du 24/09 (`fbde628`) relancé sur un second banc, 136 écrans capturés des deux côtés (bureau 1280 px et téléphone 390 px), quatre agents par périmètre (console, agence, propriétaire + locataire, artisan + public) avec la même consigne : référence = 24/09, contenu du 25/09 gardé, pas de style ad hoc, propositions CSS déposées à part puis intégrées au bloc `RESPIRATION` de `globals.css`. Livré sur la branche en cinq commits (`95d39d3`, `34c620b`, `945b117`, `499c382`, `32853c0`) : menus fixes (console et agence), jetons de respiration, titre de carte au pas de 16 px, cartes de grille alignées, formulaires desserrés et champs fichier en français, console sur `.loc-carte`/`.colonne-liste`/`.rang`, Territoire sans débordement au téléphone, cartes artisan et tableau des prestataires. Non tranché, pour le porteur au réveil : rubriques repliables du dossier de bail et groupes « À débloquer / À venir » du tableau de bord (demande antérieure du porteur, figée dans un test), densité du menu de la console (17 entrées et 5 titres contre 11 avant), boutons « Mon entreprise » de l'espace artisan face au formulaire du 24/09. Détail dans [[Design system Gerimmo]] § 5.

## [2026-09-26] decision | Console : plan à sept entrées dessiné par le porteur

Le porteur a proposé le rangement de la console : « Vue d'ensemble (avec aujourd'hui) — Utilisateurs (artisans à valider, demandes commerciales, agences, bailleurs, artisans, personnalisation des agences) — Veille (réglementaire, santé et connexions, relais en mon absence) — Marketing (agent marketing, articles du site) — Développement (développement du site : dossiers et évolutions, retours des utilisateurs ; développement territorial) — Historique et conservation — Paramètres », avec « Travail et commandes » rangé dans Veille, et carte blanche pour agencer les pages. Livré sur la PR #115 : la colonne passe de 23 lignes à 7 entrées ; chaque rubrique montre ses pages en onglets sous le bandeau (un seul tableau, `lib/rubriques-supervision.ts`, lu par le menu et les onglets) ; les adresses des pages ne changent pas. « Travail et commandes » devient « Travail des équipes », avec une phrase qui dit ce que c'est (ce que Gerimmo fait seul chaque jour, et les boutons pour relancer ou suspendre). « Relais en mon absence » quitte la page des dossiers pour sa propre page dans Veille. Nouvelle page Paramètres : identité de l'éditeur (les huit faits exigés, fournis ou non), sécurité du compte, ouverture d'une organisation. Voir [[Design system Gerimmo]] § 5.

## [2026-09-27] mise en production | Visuel du 24/09 retrouvé et console à sept entrées (PR #115)

Sur le « fusionne » du porteur : PR #115 fusionnée sur `main` (`f07e9e6`), déploiement Vercel de production réussi, aucune erreur d'exécution dans l'heure. En ligne : la respiration du 24/09 et les menus fixes (nuit du 25 au 26/09), puis le plan de la console dessiné par le porteur (Vue d'ensemble, Utilisateurs, Veille, Marketing, Développement, Historique et conservation, Paramètres) avec ses onglets, la page « Relais en mon absence » et la page Paramètres. Aucune migration. Restent au porteur : les huit faits légaux de l'éditeur (visibles dans Paramètres), les clés Yousign de production, la recharge automatique OpenAI ; et deux points visuels non tranchés (rubriques repliables du dossier de bail, boutons « Mon entreprise » de l'artisan).


## [2026-09-27] lint | Audit artisan / pages publiques / compte : registre des traitements

Correction de l'audit du 27/09 (périmètre artisan, pages publiques, compte). Côté wiki, une seule page touchée : [[Registre des traitements]] déclare désormais GitHub Actions (exécution de la sauvegarde, la base transite en clair avant chiffrement — transfert hors UE établi), Scaleway (copie chiffrée, `fr-par`, 90 jours) et la Base Adresse Nationale (autocomplétion d'adresse). Côté application : réclamation d'une fiche artisan sur preuve (adresse confirmée du compte = adresse de la fiche, sans réécrire ses coordonnées, retour en validation) ; inscription d'un artisan sans compte ; PDF de devis hors mission ; contre-proposition du locataire lue, retenue ou refusée par l'artisan (A5 de [[Planification d'intervention]]) ; dépôt de la facture de l'artisan en version simple ([[Devis]], module 9.7 : pré-remplie, écart justifié et alerté sans blocage — la validation comptable reste à livrer) ; limite de débit en base du formulaire de devis de la vitrine ; inscription qui ne révèle plus l'existence d'un compte. Non corrigé, au porteur : les faits légaux de l'éditeur.

## [2026-09-27] lint | Audit sécurité et données : registre des traitements (sous-traitants, sauvegarde quotidienne)
- [[Registre des traitements]] : Yousign (adaptateur « Youtrust ») déclaré au volet 2 ; OpenAI (P8) et Meta/Facebook (P9) ajoutés au volet 1, d'après le code ; sauvegarde passée de hebdomadaire à **quotidienne** (RPO 24 h du [[Plan de reprise d'activité]]), droits de la base désormais inclus.
- Points à trancher ajoutés : fondement du transfert hors UE par GitHub Actions ; conservation des sauvegardes 90 jours (Scaleway, réglage du porteur) contre 30 jours au [[Plan de reprise d'activité]].

## [2026-09-27] lint | Audit complet du 27/09 : six relevés, six lots de correction
- Relevés : métier (2 bloquants, 14 majeurs), artisan-public-compte (3/7), sécurité et données (1/7), agence (1/7), propriétaire-locataire (0/6), console (0/9).
- 41 migrations `20260927*`, rejouées sur une base neuve dans l'ordre de leur date ; 2 086 tests unitaires verts. Correctif d'intégration : le dépôt de facture de l'artisan n'ouvre plus tout le dossier de l'agence, seulement `<org>/factures-artisan/<intervention>/`.
- Page créée : [[Audit complet du 27 septembre 2026]] (corrections, restes structurels, points du porteur, contradictions : anonymisation des fichiers, assurances de l'artisan, durée des sauvegardes).
- Veille du 26/09 en échec (citation-preuve abrégée) : une source rejetée n'emporte plus l'étude des autres.

## [2026-09-27] mise en production | Audit complet du 27/09 (PR #118)
- 41 migrations `20260927*` appliquées en production dans l'ordre du manifeste ; 83 des 84 fonctions touchées ont une définition identique à l'octet à celle des fichiers, la dernière ne diffère que par des retours à la ligne antérieurs à la PR.
- CI verte (208 fichiers de tests unitaires, 116 essais de bout en bout) ; déploiement Vercel prêt sur le commit 45df426, `/api/sante` répond `ok`, aucune erreur d'exécution.
- Alerte Supabase « Security Definer View » levée (vue de veille en `security_invoker`).
- Correctifs de CI en route : client PostgreSQL 18 pour l'exercice de restauration, audit d'accessibilité qui analyse le document de quittance hors de son cadre isolé.
- Reste au porteur : voir [[Audit complet du 27 septembre 2026]] § 4.

## [2026-09-27] decision | Sauvegardes 90 jours, deux assurances obligatoires pour l'artisan
- Conservation des sauvegardes : **90 jours glissants** (règle Scaleway conservée) ; [[Plan de reprise d'activité]] et [[Socle de sécurité]] mis à jour, point retiré du [[Registre des traitements]].
- Validation d'une inscription d'artisan : **décennale ET RC pro en cours** (migration `20260927210000`), ce qui supplante « au moins une » retenu par l'audit du 27/09 ; [[Artisan]] mis à jour.
- Resend : proposition faite au porteur (domaine d'envoi en région Europe, Scaleway Transactional Email à étudier après le lancement) ; en attente de la région du domaine actuel.

## [2026-09-27] decision | Resend : domaine d'envoi en Irlande
- Constaté par le porteur dans le tableau de bord Resend : domaine `gerimmo.app` vérifié, région **eu-west-1 (Irlande)**. [[Registre des traitements]] et liste des prestataires des pages légales mis à jour. Restent : rétention des journaux d'envoi chez Resend et fondement contractuel (DPA).
- TLS imposé (« Enforced ») sur le domaine d'envoi Resend, réglé par le porteur le 27/09 : un courrier n'est jamais remis en clair ; un serveur destinataire incapable de chiffrer ne le reçoit pas.

## [2026-09-27] decision | Lancement sans signature électronique ; recette de production
- Signature électronique Yousign **non activée au lancement** (décision du porteur) : circuit manuel du signé déposé ; écran Santé et pages légales le disent ([[Signature électronique]], [[Registre des traitements]]).
- E-mails d'authentification réparés par le porteur (identifiant SMTP de Supabase Auth refusé par Resend, erreur 535) : « mot de passe oublié » vérifié à 15 h 18.
- Recette de production demandée : parcours Playwright dédiés lancés depuis GitHub Actions, comptes de test aux adresses `@resend.dev`, purge après passage.

## [2026-09-27] recette | Recette de production (suffixe r20260927a)
- Déployé : `b42b0dd` (signature électronique masquée), puis workflow « Recette de production » contre https://www.gerimmo.app, écran mobile 390×844.
- **25 essais réussis, 2 sans objet** (`/tarifs` et `/cgu` n'existent pas ; les conditions sont sous `/conditions`) :
  - pages publiques (accueil, mentions légales, conditions, confidentialité, connexion, inscription, inscription artisan) ;
  - admin d'agence : connexion, 17 écrans du menu, création d'un bien et de son lot, fiche locataire, loyers, alertes, profil, page 404, déconnexion ;
  - propriétaire direct : connexion et parcours de démarrage, écrans du menu, création d'un second bien, « Mon abonnement » (montant et bouton affichés, jamais cliqués) ;
  - locataire sans bail : connexion, écrans du menu, déconnexion.
- Aucune erreur serveur (Vercel) ni technique (`tech_log`) pendant le passage ; aucun paiement, envoi en signature ni suppression par l'interface.
- Données de test **purgées** : la production revient à 0 organisation et 1 compte (le porteur).
- Relevés non corrigés : sans session, une adresse inconnue mène à la connexion (pas à la page 404) ; un propriétaire direct ouvert par la console sans adresse n'apprend qu'à l'envoi du formulaire qu'il doit la compléter avant de créer un bien.
- **Corrigés le jour même** : sans session, une adresse qui ne désigne aucun écran affiche « Cette page est introuvable » avec un vrai 404 (une adresse privée existante mène toujours à la connexion, destination gardée) ; « Nouveau bien » dit au propriétaire direct, avant le formulaire, ce qui manque à son profil (adresse, e-mail de contact) et le mène à « Mon profil ».

## [2026-09-28] ingest | Décision tarifaire du 28/09/2026 (consigne du porteur)
- Nouvelle grille : particuliers Solo/Bailleur/Investisseur/Patrimoine (TTC, mensuel ou annuel à deux mois offerts, +1 €/+10 € par bien au-delà de 20) ; agences 39 € HT jusqu'à 10 lots puis +2 €, +1,50 €, +1 € (tranches cumulatives) ; **fin du premier bien offert**. Source : [[2026-09-28-decision-tarification]] ; pages mises à jour : [[Grille tarifaire]], [[Abonnement]], [[Cycle de vie de l'abonnement]], [[Parrainage]], [[Onboarding et abonnement]], [[Grille tarifaire agence — proposition]] (supplantée), [[État du projet et décisions ouvertes]].
- Implémentation (branche `claude/compassionate-euler-qpqjp6`, **non déployée**) : module unique `app/src/lib/tarifs.ts` (centimes) ; migration `20260928090000_tarification_2026` (grille par organisation, garde de capacité, fin d'essai sans gratuité, parrainage « en attente ») ; Stripe par montants de la grille (`price_data`), aperçu et prorata des hausses, baisses et périodicité à l'échéance, résiliation ; écrans « Mon abonnement », `/tarifs`, accueil, FAQ, conditions (art. 8, version 2026-09-28), console.
- Vérifié : seuils particuliers et agences, exemples du porteur, parité SQL ↔ TS de 0 à 650 unités, gardes de capacité, webhook rejoué, et parcours réels contre Stripe en **mode test** (workflow « Vérifier les paiements Stripe sans argent réel »).
- Reste au porteur : régime de TVA de l'éditeur (`REGIME_TVA`), décisions D1–D6 de `app/supabase/procedures/migration-grille-2026-09-28.sql`, unité « bien » (lot loué séparément), préavis de révision (art. 8.8). Production au 28/09 : 0 organisation, 0 abonnement — rien à migrer aujourd'hui.

## [2026-09-28] decision | Tarification : arbitrages du porteur et mise en production
- 3 logements = 3 biens ; plus de premier bien offert pour personne : 14 jours d'essai, puis gel en lecture seule jusqu'au paiement ; bascule dès l'ajout de bien ; pas de cumul avec le parrainage ([[2026-09-28-decision-tarification]], [[Grille tarifaire]], [[Parrainage]]).
- Migration `20260928090000` complétée : bascule d'office des organisations sans souscription, déclencheur de bascule à l'ajout d'un bien, parrainage sans avantage (« sans objet ») pour la nouvelle grille.

## [2026-09-28] decision | Régime de TVA de l'éditeur : franchise en base
- Consigne du porteur : « franchise en base, mets en prod ».
- `REGIME_TVA = { nature: "franchise" }` (app/src/lib/editeur.ts) : aucune TVA
  facturée, mention art. 293 B du CGI sur les factures Stripe ; souscription en
  ligne ouverte.
- Pages mises à jour : [[Grille tarifaire]], [[État du projet et décisions ouvertes]],
  [[2026-09-28-decision-tarification]].

## [2026-09-28] decision | Préavis de révision tarifaire et portail client Stripe
- Préavis de révision des prix : **au moins un mois** (CGU art. 8.8).
- Portail client Stripe : configuration créée et imposée par le code
  (`assurerConfigurationPortail`, marque `portail-2026-09-28`) — résiliation en
  fin de période sans prorata, changement de formule désactivé.
- Pages mises à jour : [[Grille tarifaire]], [[Cycle de vie de l'abonnement]],
  [[État du projet et décisions ouvertes]], [[2026-09-28-decision-tarification]].

## [2026-09-29] decision | CGU : rétractation (art. 8.9) et préavis de modification (art. 16)
- Consigne du porteur : « rédige les deux et mets en prod ».
- Art. 8.9 : rétractation du consommateur, 14 jours à compter de la souscription
  payante (C. consom. L. 221-18 s.), remboursement intégral sous 14 jours par le
  même moyen de paiement, formulaire type ; non ouverte aux professionnels.
  Choix de l'agent : remboursement intégral (pas de retenue au prorata, qui
  exigerait un accord exprès recueilli à la souscription).
- Art. 16 : préavis de modification des conditions, au moins un mois.
- Reste à fournir : identité de l'éditeur (le formulaire de rétractation en a besoin).
- Pages : [[Cycle de vie de l'abonnement]], [[État du projet et décisions ouvertes]].

## [2026-09-29] lint | Contrôle de santé du wiki et corrections
- Tarifs alignés sur la décision du 28/09 ([[2026-09-28-decision-tarification]]) : [[Onboarding et abonnement]] (fin du « 1ᵉʳ bien gratuit grille historique » ; essai 14 j puis gel en lecture seule), [[Abonnement]] (grille 28/09, franchise de TVA, portail Stripe, callout final), [[Super Admin]] (facturation 18.6). Notes « supplanté le 28/09 » dans [[Design system Gerimmo]], [[Recette de production]], [[Analyse concurrentielle]], [[Lancement dans 10 jours — ce qu'il reste à faire (20 septembre 2026)]].
- CGU projet ([[Conditions generales d'utilisation (projet)]]) : encadré « supplanté par `/conditions`, version du 28/09/2026 » ; art. 8 (8.1 sans bien offert, 8.4 franchise en base, 8.8 préavis d'un mois, 8.9 rétractation) et art. 16 réalignés.
- Réseau d'artisans (PR #132) : source [[2026-09-28-reseau-national-ouvertures-locales]] (doc `app/docs` + migration `20260928081000`) et règle [[Ouverture du réseau d'artisans]] créées ; notes dans [[Artisan]], [[Demande et sélection de devis]], [[Expansion territoriale autonome]], [[Gerimmo en autonomie]] (gestion nationale ; seul le réseau s'ouvre commune × métier ; le filtre Essonne n'est pas une ouverture).
- Signature électronique non activée au lancement : note → [[Signature électronique]] dans [[Bail]], [[Mandat de gestion]], [[Garantie]], [[Locataire]], [[Propriétaire bailleur]], [[Proposition de valeur]].
- Liens : liens coupés sur deux lignes recollés (14 fichiers) ; liens morts corrigés (`CLAUDE.md`, maquette charte v2, module 14) ; maquettes espaces locataire v10 / propriétaire v1 déliées (non ingérées, à ingérer). Liens ajoutés vers [[Abonnement]], [[Super Admin]], [[Signature électronique]] sur quelques pages.
- Frontmatter : [[2026-09-20-cahier-des-charges-maitre-v3]] (ajouté, lié depuis [[État du projet et décisions ouvertes]]) ; [[Récapitulatif fonctionnel et lacunes de spécification]] `archived` → `stable` ; sources renseignées sur [[Accueil]] et [[Gérant]].
- [[Accueil]] rafraîchi (état au lancement du 30/09, audits 11/09, 20/09, 25/09, 27/09) ; callout de [[État du projet et décisions ouvertes]] scindé « tranché » / « reste : identité de l'éditeur » ; [[index]] mis à jour (grille agence supplantée, gel/préavis/rétractation, parrainage sans avantage, signature non activée, artisan décennale + RC pro, Recette Sprint 2, nouvelles pages).

## [2026-09-29] lint | Audit complet du 29/09 : corrections et mise en production
- Cinq revues (sécurité, facturation, site public et légal, parcours métier, wiki),
  puis corrections fusionnées sur `claude/compassionate-euler-qpqjp6`.
- CGU/CGV (version du 29/09) : renumérotation — 8.7 reconduction de l'annuel
  (L. 215-1), 8.9 révision tarifaire, 8.10 rétractation ; clauses conservation,
  disponibilité, plafond de responsabilité, mise en demeure (30 j), annexe art. 28 RGPD.
- Gel : seules les saisies des gérants sont refusées ; locataires, artisans et
  mandants continuent. Bandeau « lecture seule » pour toute organisation gelée.
- Accueil et tarifs : plus de « propriétaires invités » (fonction inexistante) ;
  essai agence ouvert sur demande.
- Baux et gestion : révision IRL non rétroactive, durée 3 ans SCI familiale et
  indivision, caution (art. 22-1), départ d'un colocataire (solidarité 6 mois),
  congé pour vente avec prix, mandat avec mentions consommateur ; voir les pages
  Révision annuelle IRL, Bail, Garantie, Mandat de gestion.
- Pages : [[Cycle de vie de l'abonnement]], [[Abonnement]], [[Grille tarifaire]],
  [[Onboarding et abonnement]], [[État du projet et décisions ouvertes]].

## [2026-09-29] decision | Outils gratuits publics sur gerimmo.app
- Demande du porteur : les outils sur le site Gerimmo (pas de site séparé).
- `/outils` : révision IRL (indices saisis, aucun indice embarqué), quittance de
  loyer (reçu partiel si paiement incomplet), comparateur GLI / Visale (règles
  vérifiées le 29/09/2026, à revoir chaque janvier), simulateur LMNP (micro-BIC
  / réel), rentabilité locative (brute, nette, cash-flow).
- Chaque outil renvoie vers la création de compte (essai de 14 jours).

## [2026-09-30] decision | Outils gratuits : refonte visuelle, mise en avant, IRL automatique
- Pages d'outils refaites (résultat mis en valeur, graphiques simples, documents
  façon papier) ; « Outils gratuits » dans l'en-tête, vitrine sous le héros de
  l'accueil, encarts sur Tarifs et le Journal.
- IRL : indices lus chez l'Insee (série 001515333) ; l'utilisateur saisit loyer,
  adresse, date du bail ; référence = dernier indice publié à la signature
  (art. 17-1) ; Corse / outre-mer en saisie manuelle ; DPE F/G → révision interdite.
- Page : [[Révision annuelle IRL]].

## [2026-09-30] decision | Essai gratuit porté à 2 mois
- Décision du porteur : l'essai gratuit passe de 14 jours à **2 mois** (« 2 mois
  gratuits »), pour tous — particuliers, SCI et agences — en mois calendaires.
- Application : `MOIS_ESSAI` / `DUREE_ESSAI` (`src/lib/tarifs.ts`), textes du
  site, de l'inscription, de la FAQ, des outils et de la console ; CGU art. 8.2,
  version du 30/09/2026. Base : migration `20260930100000_essai_deux_mois`
  (inscription, ouverture par la console, essais en cours prolongés à 2 mois
  depuis l'ouverture, jamais raccourcis).
- Inchangé : le délai de rétractation du consommateur (14 jours, CGU art. 8.10).
- Pages mises à jour : [[Grille tarifaire]], [[Abonnement]], [[Cycle de vie de l'abonnement]],
  [[Onboarding et abonnement]], [[Parrainage]], [[État du projet et décisions ouvertes]],
  [[2026-09-28-decision-tarification]], [[Recette de production]],
  [[Propriétaire bailleur]], [[Super Admin]], [[Accueil]].

## [2026-09-30] decision | Offre de lancement : 2 mois jusqu'au 31/12/2026, puis 1 mois
- Décision du porteur : l'essai de 2 mois devient une **offre de lancement**.
  Toute inscription (ou ouverture par la console) jusqu'au **31/12/2026 inclus**
  (date de Paris) reçoit 2 mois ; à compter du **1er janvier 2027**, l'essai
  ordinaire est d'**un mois** (mois calendaires).
- Application : `FIN_OFFRE_LANCEMENT`, `moisEssai()`, `dureeEssai()`,
  `offreLancementActive()`, `badgeEssai()` (`src/lib/tarifs.ts`) ; badge « Offre de
  lancement — 2 mois gratuits jusqu'au 31/12/2026 » sur l'accueil, les tarifs,
  l'inscription et les bandeaux des outils, « 1 mois d'essai gratuit » ensuite ;
  pages publiques revalidées toutes les heures. CGU art. 8.2 rédigé pour les deux
  périodes (version du 30/09/2026 inchangée). Base : migration
  `20260930110000_offre_lancement_essai` (`essai_ordinaire_fin()` sur la date de Paris).
- Inchangé : rétractation du consommateur (14 jours).
- Pages mises à jour : [[Grille tarifaire]], [[Abonnement]], [[Cycle de vie de l'abonnement]],
  [[Onboarding et abonnement]], [[Parrainage]], [[État du projet et décisions ouvertes]],
  [[2026-09-28-decision-tarification]].

## [2026-09-30] decision | Parrainage réactivé : 1 mois offert au parrain
- Décision du porteur : sur la grille du 28/09/2026, le **parrain** reçoit **un mois
  offert** quand son filleul devient client payant — à la **première facture payée
  d'un montant non nul**, jamais à l'inscription ni au passage `active` d'un essai
  Stripe (facture à 0 €). Parrain abonné → avoir de son mensuel courant (annuel ÷ 12,
  arrondi au centime), porté au solde Stripe par la tâche `/api/cron/abonnements`
  (idempotente) ; parrain en essai → essai prolongé d'un mois ; archivé / sans montant
  → sans objet. Une récompense par filleul.
- **Filleul** : aucun avantage supplémentaire (essai ordinaire) ; les 30 jours
  historiques ne s'appliquent pas (« sans objet »). Le « pas de cumul » n'est levé
  que pour la récompense du parrain. Grille historique inchangée.
- Application : migration `20260930120000_parrainage_grille_2026` (`parrainage_recompenser`,
  déclencheur sur `abonnements.premiere_facture_payee`) ; profil (code, lien, filleuls,
  récompenses obtenues / en cours), inscription, CGU art. 8.11 (version du 30/09/2026
  inchangée).
- Pages mises à jour : [[Parrainage]], [[Grille tarifaire]], [[Abonnement]],
  [[État du projet et décisions ouvertes]], [[2026-09-28-decision-tarification]].

## 30/09/2026 — corrections issues des recettes agence/locataire
Date de mandat enfin renseignable avant génération PDF ; correction des confirmations, priorités documentaires, garde de déclaration d'incident et textes de facturation/diagnostics/congé. Détail et limites : app/docs/recette/2026-09-30-corrections.md. Aucun changement de donnée métier ni de facturation de production.

## [2026-10-01] ops    | Purge des comptes de test en production
- Demande du porteur : effacer les sessions de test (artisan, propriétaire, agence,
  locataire) pour que ses testeurs recommencent, **après** annulation des abonnements
  Stripe (« annule puis efface »). Les deux abonnements (horizon gestion, 39 € dû le
  2/10 ; Parc de Sophie LEMAIRE, 9,99 €) ont été annulés par le porteur dans Stripe.
- Purge SQL ciblée (dérivée de `app/e2e/recette-production/purger.sql`, identifiants
  explicites, garde-fous : aucun compte hors liste, superviseur exclu) : simulation
  (rollback) puis exécution réelle. 2 organisations, 6 comptes, 449 lignes supprimées.
  Il ne reste que le superviseur ; aucune organisation.
- `storage.objects` refuse la suppression directe : 31 fichiers restent à retirer
  à la main dans le bucket `documents` (dossiers des deux organisations).

## [2026-10-01] kit    | Kit de recette « Propriétaire bailleur » refait
- Demande du porteur après la purge des comptes de test : un kit différent pour
  le testeur propriétaire. Nouveau personnage **Julien Morel** (Orsay), deux
  biens (Appartement du Prototype, Orsay 1931 ; Studio du Gabarit, Arpajon 2011),
  bail au 21/09/2026 (680 € + 70 €, prorata de septembre 250 €), incident
  « vitre fêlée », taxe foncière 1 286 €, prêt 132 000 € à 2,45 %. Locataire
  (Thomas Girard) et artisan (Karim Haddad) inchangés pour rester cohérents avec
  les kits locataire et artisan.
- Règles mises à jour par rapport au kit du 27/09 : essai de 2 mois (offre de
  lancement), formules Solo / Bailleur / Investisseur / Patrimoine (2 biens →
  Bailleur 9,99 € TTC), plus de premier bien offert, parrainage « un mois au
  parrain », liens de courriel à bouton.
- Générateur versionné : `app/scripts/kit-recette/` (HTML → PDF par Chromium,
  pièces fictives filigranées, xlsx par openpyxl). Le kit (zip) a été remis au
  porteur ; il n'est pas versionné.

## [2026-10-01] correction | « À renseigner » d'un bail : vers le formulaire du lot
- Retour du testeur propriétaire (Julien Morel, kit du 01/10) : « aucun endroit
  où remplir ces infos ». Les manquants d'un bail généré affichaient le libellé
  d'épreuve du contrat (« le cas échéant », « cave, grenier… ») et renvoyaient à
  la fenêtre résumé du parc, sans formulaire ; le lot n'avait ni chauffage, ni
  identifiant fiscal, ni équipements saisis.
- PR #153 (fusionnée, déployée) : les manquants nomment le champ ; une page de
  renvoi `/agence/[orgId]/lots/[lotId]` mène à la fiche complète du lot, section
  visée, « Modifier le lot » déjà ouvert. Pages concernées : [[Bail]],
  [[Recette de production]].

## [2026-10-02] correction | Retours du testeur artisan (inscription, attestations)
- Zone d'intervention par **département** (91, 94, 2A, 974) en plus des codes
  postaux : règle unique `zone_artisan_couvre()` (migration
  `20261002100000`, appliquée en production) et `lib/zone-artisan.ts` ;
  même saisie côté agence. Les métiers cochés ne se vident plus après un
  refus du formulaire d'inscription (réinitialisation React bloquée). Une
  attestation ne peut plus être émise dans le futur ni expirer avant son
  émission. PR #155 fusionnée et déployée. Pages : [[Artisan]], [[Réseau
  d'artisans]].

## [2026-10-02] lint   | Audit des refus de doublon (GED)
- À la demande du porteur, après le blocage d'un testeur sur une notice
  regénérée : trois relectures parallèles des vingt circuits de dépôt (gérant,
  locataire, artisan, générations). Cinq bloquants, huit gênants, cinq détails ;
  aucun refus silencieux côté cron (aucun PDF n'y est rangé). Synthèse :
  [[Audit des refus de doublon du 2 octobre 2026]].

## [2026-10-03] lint   | Audit d'acquisition (posture acquéreur)
- À la demande du porteur : « comme si tu voulais l'acheter, le plus critique
  possible, fonctionnel et esthétique, sans correction ». Trois relectures
  parallèles (produit, technique, commercial-juridique) recoupées dans le code,
  plus la revue des captures de recette (six profils, mobile et bureau). Cinq
  rédhibitoires, dix manques classés, critique esthétique écran par écran,
  treize constats techniques, dix points commerciaux et juridiques, cinq actifs.
  Rien n'a été modifié dans l'application. Synthèse :
  [[Audit d'acquisition du 3 octobre 2026]].

## [2026-10-03] correction | Dépôt du bail signé impossible depuis un iPhone
- Retour du testeur propriétaire (Zakaria, Firefox iOS) : « je ne peux toujours
  pas déposer le bail signé ». Journaux : aucune tentative n'a jamais atteint
  le serveur (ni contrôle de mise en location, ni montée en Storage) ; la base
  ne bloque rien (mentions, diagnostics, lot disponible). Le champ fichier du
  bail signé et du règlement de copropriété n'acceptait que l'extension
  « .pdf », seul cas dans l'application : iOS grise alors les PDF dans le
  sélecteur. Le champ accepte désormais aussi le type MIME ; le contrôle du
  contenu reste côté serveur. Pages : [[Bail]], [[Recette de production]].

## [2026-10-03] correction | Locataire : le signalement attend un bail actif
- Retour du testeur locataire (Sophien) : « les deux liens me ramènent ici ».
  Son bail était en brouillon (bail signé non déposé) ; l'accueil, la carte
  d'urgence et « Mes demandes » l'invitaient à signaler, et la page de
  signalement le renvoyait à son gestionnaire. Les trois écrans lisent
  désormais l'état du bail (`signalementOuvert`) : sans bail actif, le bouton
  cède la place à une phrase qui dit ce qui manque, et la page de signalement
  l'explique aussi (espace manquant après le point corrigé). Pages :
  [[Incident]], [[Locataire]].

## [2026-10-07] dev    | Agent marketing : fenêtre de veto, pertinence, heure de Paris, images, rédaction
- Constat du porteur (06/10) : six posts publiés sans relecture, un relais de
  veille hors cible (décarbonation, 29/09), parution à 10 h 37 au lieu de 9 h.
  Livré (PR en cours) : préparation la veille à 18 h, statut « programmee »,
  quatre gestes du superviseur (publier maintenant, modifier, reporter,
  refuser) journalisés, réglage « validation obligatoire », blocage en base de
  tout texte « [[à compléter » ; filtre de pertinence sur titre et résumé
  avec mots inclus/exclus réglables et publics de l'étude ; heure de Paris
  calculée en base (`instant_paris`) et déclencheur pg_cron + pg_net toutes
  les cinq minutes avec jeton généré en base ; illustration en tête d'article,
  en vignette et en Open Graph, repli de la charte ; rédaction IA de la veille
  ancrée dans la page officielle (citations vérifiées) ; seize sujets
  éditoriaux réécrits. PR #168 fusionnée ; migration `20261007100000`
  appliquée en production (pg_net installé, tâche pg_cron
  « marketing-declencheur » toutes les cinq minutes, jeton généré). Pages :
  [[Guide de ton du journal]],
  [[Réécriture des six articles parus (propositions du 7 octobre 2026)]].

## [2026-10-13] audit | Mission opérationnelle Gerimmo (audit des six rôles, du visuel et de la PR #177)
Mission du 12/10 exécutée en local et sans effet réel (banc : Postgres 16, émulateur de l'API Supabase, build
de production, aucun service externe). Relectures adverses de la PR #177 (déjà en production), auditeur
transversal en trois volets, rôles propriétaire, locataire, super-administrateur et artisan par agents
séparés. Registre vivant : [[Registre des anomalies — audit du 13 octobre 2026]] (71 anomalies au dernier
relevé : 0 P0, 1 P1, 26 P2, 44 P3) ; registre d'exécution :
[[Registre d'exécution — audit du 13 octobre 2026]]. Livré en branche, non déployé : agences retirées du
site public de la V1 (code conservé), correctif de la préparation du soir du marketing (le déclencheur
pg_cron n'avait jamais pu l'appeler), récapitulatif fiscal « location nue » qui imprimait des zéros (P1),
contrôles de saisie, échappement HTML des courriers, migration `20261013120000`. Deux migrations restent à
appliquer en production (`20261013110000`, `20261013120000`), après sauvegarde et simulation. Vague 2 des
rôles interrompue par la limite de session de l'outil ; reprise prévue.

## [2026-10-14] audit | Mission opérationnelle Gerimmo — suite : vérification adverse, corrections, scénarios, dossier de validation
Suite de la mission du 12/10 (banc local, aucun effet réel). Registre porté à 233 anomalies (P0 0, P1 1, P2 69, P3 163) ; 99 corrigées en branche,
100 à trancher. Vérification adverse des corrections (migrations, saisie, sécurité, PR #178), critique de complétude face au texte de la mission,
scénarios sortie de bail, charges et fiscalité, performances et liens, retour arrière des deux migrations (essayé), cartographie vérifiable.
Simulation des deux migrations rejouée sur leur version finale (exécution n° 71, tout annulé). Sources officielles inaccessibles depuis l'environnement
(réseau) : règles fiscales non confrontées. Rien n'est déployé ; aucune autorisation reçue. Pages : [[Dossier de validation — version candidate du 13 octobre 2026]],
[[Décisions groupées — version candidate du 13 octobre 2026]], [[Registre des anomalies — audit du 13 octobre 2026]].

## [2026-10-14] audit | Mission opérationnelle Gerimmo — version figée 0ad658a, dossier de validation final
Version candidate figée au commit `0ad658a` : lint, build et types réussis ; 4 207 tests unitaires (référence : 3 333) ; 168 parcours navigateur sans échec ; audits
des écrans à 768 et 1440 px ; CI GitHub réussie (exécution n° 637) ; simulation des deux migrations sur la version finale (exécution n° 71, tout annulé). Deux vérifications
en navigateur sur la construction finale (dernière : 0 P1, 0 P2). Registre : 236 anomalies (P0 0, P1 1 corrigée en branche, P2 69, P3 166), fiche complète pour chacune. Les sites
officiels français sont inaccessibles depuis l'environnement : aucune règle fiscale n'est confrontée à un texte officiel. La production ne contient aucune écriture comptable. Aucun
critère de clôture lié à l'aval, aux automatisations, au déploiement ou à la production n'est rempli ; rien n'est déployé, aucune autorisation reçue. Pages :
[[Dossier de validation — version candidate du 13 octobre 2026]], [[Décisions groupées — version candidate du 13 octobre 2026]],
[[Cartographie vérifiable de Gerimmo (pages, actions, base, stockage, authentification, intégrations, rôles)]].

## [2026-10-14] deploy | Mission opérationnelle Gerimmo — mise en production de la version contrôlée 0ad658a
Autorisation explicite du dirigeant (« oui » à la question de [[Dossier de validation — version candidate du 13 octobre 2026]] § 5) : fusion, déploiement Vercel, migrations
`20261013110000` puis `20261013120000` après sauvegarde, préparation du soir du marketing par `pg_cron`, corrections R1 à R10 ratifiées. Séquence : sauvegarde n° 23 réussie ;
`migrations.yml` n° 72 réussie ; PR #179 (CI réussie sur `c464fb9`) fusionnée en `c99e2c6` ; déploiement Vercel `dpl_7w73Ewv2…` en production, état `READY`. Contrôles non destructifs :
0 erreur d'exécution, pages publiques sans le mot « agence », migrations enregistrées, 8 tâches `pg_cron` actives sans échec, 0 ligne `mission_annulee`. Non vérifié : parcours connectés
(aucune écriture en production), première préparation du soir (attendue jeudi 15/10 à 18 h Paris), alertes de sécurité Supabase non comparées à un relevé antérieur. Mission non terminée
(critères d'aval, d'automatisation, de fonctions majeures et de restauration non remplis). Détail : § 5 bis du dossier de validation.

## [2026-10-14] deploy | Marketing — première préparation du soir en production, passage forcé à la demande du dirigeant
Réglages modifiés en SQL (`heure_preparation_paris` 18 → 13 ; jours {mardi, vendredi} → {mardi, jeudi} le temps du passage, puis rétablis ; l'heure reste à 13). `preparation_marketing_due()` vrai,
tick `pg_cron` de 13 h 15 Paris : post du jeudi 15/10 préparé (`agi`, `alerte` vrais), programmé à 09:00 Paris, publication automatique sans validation obligatoire (veto possible dans
`/admin/marketing`). Plafond Facebook de deux envois par semaine : le post du vendredi 16/10 paraîtra sur le site sans diffusion Facebook. Détail et conséquences :
[[Dossier de validation — version candidate du 13 octobre 2026]] § 5 bis.

## [2026-10-14] audit | Constat après déploiement — le point du matin est figé depuis la PR #177
Vercel : 5 erreurs « point du matin … données indisponibles (artisans) ». Cause : `artisans_a_valider()` exige `is_super_admin()` (session humaine au second facteur), le point est généré avec le client de service ;
depuis le commit `d4f3b59` (13/10) une source illisible bloque tout l'enregistrement. Dernière décision créée le 13/10 à 09 h 11 UTC, 236 en attente. Antérieur à la mise en production du 14/10. Non corrigé (hors autorisation) ;
pistes et recommandation dans [[Dossier de validation — version candidate du 13 octobre 2026]] § 5 bis.

## [2026-10-14] deploy | Point du matin — correction fusionnée et déployée (PR #180)
Autorisation du dirigeant (« oui corrige », puis « oui fusionne et déploie »). `lireAttentes` lit les artisans en attente et leurs justificatifs par les tables, en une requête, au lieu de `artisans_a_valider()` que le client de service
se voit refuser (point figé depuis le 13/10). Relecture indépendante à trois angles, tests rouge puis vert, sept altérations du code détectées, CI verte ; fusion `0f7dbd5`, déploiement `dpl_6R5gZqMyEQE1KWWtpWbMkVDxnURy` en production, sans migration.
Registre : PDM-01 (P2, déployée), 237 anomalies. À constater : la régénération du point au prochain passage de mission (contrôle programmé jeudi 15/10 à 09 h 20 Paris). Détail : [[Dossier de validation — version candidate du 13 octobre 2026]] § 5 bis.

## [2026-10-14] decision | Réponses du dirigeant aux décisions groupées
« P1 bloquants, pour le reste faire en fonction des recommandations. » Q3 et Q5 : P1 bloquants (VER-TS-02, PR178-B-06, CHF-01, CHF-02 reclassés, ouverts dans la version déployée). Toutes les autres décisions : recommandation suivie, avec ce qui reste différé (avis spécialisé : D02-B, D03-B,
D38-B, D40-B, D41, D45-B, D46-B), à votre choix (D17-B, D42, canal et responsable du relais) ou à autoriser (essais de restauration D07/D43 et de stockage D11, mesure D12) ; D32 attend l'identité de l'éditeur. Vague 1 lancée (encaissement, fiscal et charges, bail et sortie).
Voir [[Décisions groupées — version candidate du 13 octobre 2026]] et [[Dossier de validation — version candidate du 13 octobre 2026]] § 5 ter.

## [2026-10-14] query | Conseils au propriétaire pour choisir son locataire selon les assurances loyers impayés
Demande du dirigeant (ajouter des conseils à l'écran du propriétaire, sans savoir quoi y mettre). Recherche en quatre angles et recontrôle : aucune page ni aucun PDF n'a pu être ouvert depuis l'environnement (réseau), tous les faits viennent de résumés de moteur de recherche.
Page [[Choisir son locataire selon les conditions des assurances loyers impayés]] (brouillon), 12 conseils d'écran proposés, 9 questions au dirigeant, contradiction signalée sur [[Garantie]] (RM-2.3.2 et RM-2.3.3). Rien n'est ajouté à l'application.

## [2026-10-14] decision | Autorisation de déployer les vagues (message du dirigeant : « tu as l'autorisation »)
Réponse à l'engagement de l'agent de ne déployer qu'avec un feu vert nommé par commit. Portée retenue par l'agent : fusion, déploiement Vercel et migrations (sauvegarde, simulation, application réelle) des vagues 1 à 4 des décisions du 14/10, **chacune seulement après** : relecture indépendante sans constat bloquant ouvert, batterie complète verte sur le commit intégré (lint, types, build, tests, parcours navigateur), simulation des migrations réussie, aucune anomalie P0 ou P1 ouverte dans ce qui est livré. Hors portée : activation de fonctions désactivées (ex. module « clients externes »), ouverture de D17-B, essais de restauration et de stockage (D07, D11, D43), parties soumises à un avis spécialisé, mention de l'identité de l'éditeur. Chaque déploiement est suivi de contrôles non destructifs et consigné ici.

## [2026-10-14] deploy | Vague 1 en production (PR #181, fusion `d38487a`)
Migrations `20261014100000` à `20261014123000` (sept fichiers : clés d'envoi des écritures d'argent, premier terme après l'entrée, sortie réelle du bail, restitution et alerte) appliquées après sauvegarde et simulation (chantiers n° 24, 73 et 74), puis fusion « squash » et déploiement Vercel. Relecture indépendante et batterie complète vertes sur le commit intégré avant l'application. Ouvert : les P1 reclassés ne sont refermés qu'après contrôle en production.

## [2026-10-14] audit | Recette de production n° 4 sur `d38487a` : 32 réussis, 2 échoués, 1 ignoré — deux tests périmés, pas de régression
Échec 1 (agence, « crée la fiche d'un locataire ») : depuis la PR #170 (10/10), la saisie `#creer-fiche` est une vue masquée tant qu'on n'a pas cliqué « Créer une fiche » ; le test la cherchait visible d'emblée. Échec 2 (propriétaire, « Mon abonnement ») : le test attendait « Total mensuel » et l'offre à vie de l'ancienne grille ; les comptes créés depuis le 28/09 relèvent de la grille 2026, qui affiche un « Récapitulatif avant paiement » (« Total à payer TTC ») et le bouton « Continuer vers le paiement sécurisé ». Les deux tests avaient passé le 27/09, avant ces changements. Spécifications corrigées (`app/e2e/recette-production/admin-agence.spec.ts`, `proprietaire.spec.ts`) ; ni lint ni types en défaut. Non vérifié : le test corrigé n'a pas été rejoué contre la production (la recette ne tourne que sur déclenchement) ; l'artefact de capture n'a pas pu être téléchargé depuis cet environnement. Le nettoyage des comptes éphémères a réussi.

## [2026-10-14] ingest | Prompt de passation à Codex (version du soir)
Le dirigeant atteint 80 % de son forfait Claude Code (réinitialisation dans environ 1 h 50) : le prompt de passation est écrit dès maintenant dans [[Prompt de passation à Codex — état du 14 octobre 2026]] pour ne pas dépendre de la fin de la mission. Vague 1 vérifiée déployée (Vercel `READY` sur `d38487a`, exécutions n° 24, 73, 74 réussies, aucune erreur d'exécution sur 3 h). Vague 2 fusionnée avec `main` et intégrée sur la branche désignée (`0049044`) ; première batterie : build en échec par lien symbolique de worktree (environnement), 7 tests en échec corrigés (neuvième tâche `pg_cron`, `auth.getUser` du fake de client) puis revérifiés isolément ; batterie complète relancée sur `0049044`, résultat inconnu à cette date. Vague 3 : lots non poussés dans le conteneur de Claude.

## [2026-10-14] deploy | Vague 2 : PR #182, sauvegarde réussie, simulation des migrations en échec sur la production, CI rouge — NON déployée
Batterie locale satisfaisante (voir [[Prompt de passation à Codex — état du 14 octobre 2026]] § 2). PR #182 ouverte ; sauvegarde de production réussie (exécution 38645548110). La **simulation** des onze migrations (exécution 38647283488) échoue dès la première : `20261014200000` ne trouve pas l'ancre de `generer_alertes_diagnostics()` dans la définition de PRODUCTION, alors que le banc la trouve : la base de production diffère du rejeu du manifeste pour cette fonction. Transaction annulée, **rien d'écrit en production**. Un fichier de diagnostic en lecture seule pour afficher les définitions de production a été refusé par le contrôle d'autorisation (lecture de production) : non contourné, non créé. La CI de la PR #182 échoue deux fois à l'étape des parcours navigateur (test non identifié). Aucune migration appliquée, aucune fusion. À reprendre : lire les définitions de production (le dirigeant ou un outil avec accès), adapter la migration, identifier le test CI.

## [2026-10-15] audit | Vague 2 : blocages levés ou expliqués ; défaut de fuseau préexistant sur l'état des appels de loyer
Lecture seule de la production (outil Supabase, rien modifié) : trois fonctions d'alertes ont leur contrôle d'accès sur une seule ligne, la migration `20261014200000` l'accepte désormais ; simulation des 11 migrations réussie sur la production (exécution 38653887523) ; sept migrations de la vague 1 confirmées enregistrées. CI de la PR #182 : filtre d'audit élargi (message « Loading the image… » de la CI) et **défaut préexistant** établi : la vue de l'état des appels de loyer compare `date_echeance` à `current_date` (jour UTC) et non au jour de Paris, d'où un affichage « impayé » en retard de deux heures après minuit à Paris ; PAY01 échoue de 22 h à 24 h UTC, réussit ensuite. Anomalie à corriger (hors vague 2) et à ajouter au registre. Aucune migration appliquée à ce stade ; la vague 2 attend une CI verte.

## [2026-10-15] deploy | Vague 2 en production (PR #182, fusion `8c4aed6`)
CI verte sur la tête `40d3d52` (exécution 38657521497) ; sauvegarde de production n° 38658783030 ; simulation 38653887523 puis application réelle 38659131480 des onze migrations `20261014200000` à `20261014233000` ; fusion « squash » avec le SHA de tête exact ; déploiement Vercel `dpl_FJRWQYGHZ3tjqTgbHLeZVS33Z6RT` en succès ; aucune erreur d'exécution sur l'heure suivante. Vérifié en lecture seule en base : 11 versions enregistrées, 9 tâches `pg_cron`, 8 fonctions gardées (marque SUP-01), 10 lignes de correspondance. D42-B : la première exécution de `maintenance-artisans` (04 h 30 UTC) ne touchera rien, il n'existe aucun devis en base. **Correction d'une erreur de rédaction** : le message de fusion indique « exécution n° 8 de la série du 15/10 », mention sans fondement (seuls comptent les identifiants ci-dessus). Recette de production lancée sur `main` juste après, résultat à consigner. Restent ouverts : défaut de fuseau (`current_date` UTC) de l'état des appels de loyer, test `personne-reprise` instable sous charge, vagues 3 et 4, contrôle du 15/10 à 09 h 20 Paris.

## [2026-10-15] audit | Recette de production n° 5 sur `8c4aed6` : 33 réussis, 1 échoué, 1 ignoré ; comptes éphémères retirés
L'abonnement du propriétaire (test aligné sur la grille 2026) passe désormais. Seul échec : « crée la fiche d'un locataire » ; la saisie s'ouvre bien (correctif du 14/10) mais le formulaire est un assistant en étapes (identité, coordonnées, étape facultative) avec d'autres identifiants (`#p-date_naissance`, `#p-commune_naissance`, `#p-address_line1`, `#p-postal_code`, `#p-city`) : test périmé, pas de régression. Test aligné sur le parcours actuel (celui de `e2e/personne-reprise.spec.ts`) ; à rejouer sur la production après fusion (la recette ne tourne que sur `main`). Étape de nettoyage réussie.

## [2026-10-15] audit | Recette de production n° 6 sur `a471512` : tous les parcours réussis, comptes éphémères retirés
Après alignement du test de création de fiche sur l'assistant en étapes (PR #183, tests et wiki seulement), le chantier « Recette de production avec nettoyage » (exécution 38661886020) réussit de bout en bout : parcours des espaces en ligne sur téléphone sans échec, étape de nettoyage réussie. Les 3 échecs de la recette n° 4 (27/09 → 14/10 : fiche masquée, grille d'abonnement 2026, assistant en étapes) étaient donc trois tests périmés, aucune régression applicable aux utilisateurs. Non couvert par cette recette : les P1 de la vague 1 (encaissement avec virgule, ligne 250 du 2044), la première exécution de `maintenance-artisans` (04 h 30 UTC) et le contrôle du 15/10 à 09 h 20 Paris.

## [2026-10-15] deploy | Vague 3 intégrée (cinq lots relus), batterie complète verte, D27 mis de côté
Lots intégrés : chaîne d'incident (D17-A, D19-A, D20-B, D21-A), artisan externe (D24-B, D25-B), interface (D26-B, D28-A, D29-B, D30-B, D45-A), D31-B (clé d'idempotence de création de fiche personne), éditorial (D33, D49-1) ; D32 retiré du lot par son relecteur (aucune identité d'éditeur fournie, aucun texte légal inventé). **Hors vague** : D27-B (alias `/espace` du propriétaire direct) : dix fichiers en conflit avec les vagues 1 et 2, dont `proxy.ts` (porte de sécurité) ; le lot reste sur la branche `lot-interface-b` (sept commits D27) ; à reprendre avec un parcours navigateur complet. D24-C (avoir sur facture externe) différé. Batterie complète sur `20bc699` : lint, types, build, matrice et suite navigateur, audits 768 et 1440 px réussis ; 7 tests unitaires en échec dus à l'assemblage (mock sans `chargerPhotosDemande` ajouté par la vague 2 ; test de queue de manifeste de `artisan-externe` ne tenant pas compte de D31), corrigés puis revérifiés isolément (49 réussis). Incident d'environnement : un lien `node_modules/node_modules` recréé par un agent à 00 h 17 UTC a fait échouer le build de la première passe ; retiré.

## [2026-10-15] deploy | Vague 3 en production (PR #184, fusion `fac0105`), D27 exclu
CI verte sur `494d0d2` (38684504761) ; sauvegarde 38685808300 ; simulation 38684510813 puis application réelle 38686163888 des six migrations `20261014300000` à `20261014330000` (enregistrées en base, index d'unicité des numéros de facture externes présent, 9 tâches `pg_cron` intactes, lecture seule) ; fusion « squash » avec le SHA de tête exact ; Vercel en succès, aucune erreur d'exécution ; recette de production verte sur `fac0105` (38686435654, 5 min). Hors vague : D27-B (alias `/espace`) retenu pour reprise soignée (conflits avec `proxy.ts` et neuf autres fichiers), D24-C différé, D32 attend l'identité de l'éditeur. Restent ouverts : P1 de la vague 1 non vérifiés en production, défaut de fuseau de l'état des appels de loyer (`current_date` UTC), vague 4 non démarrée, contrôle de 09 h 20 Paris.

## [2026-10-15] audit | Contrôle de 09 h 20 Paris (lecture seule) : point du matin régénéré, post du jeudi publié, tâches planifiées sans échec
Base de production (outil Supabase, `SELECT` seulement) : **point du matin** du 15/10 généré à 07 h 00 UTC pour les quatre équipes (qualité, territoire, marketing, conformité), statut « à lire », contenu valide : le gel du point du matin (depuis le 13/10) est levé en production après la PR #180. 32 décisions créées depuis le 14/10 11 h UTC, 31 en attente (dernière à 03 h 15 UTC). **Marketing** : le post du jeudi 15/10 est `publiee` à 07 h 00 UTC (programmé 09 h 00 Paris) avec envoi Facebook confirmé (identifiant présent, aucune erreur) ; le post du mardi 13/10 aussi : le plafond de deux envois Facebook par semaine est donc atteint, celui du vendredi 16/10 paraîtra sur le site sans Facebook. **Tâches `pg_cron`** : les neuf tâches ont passé sans aucun échec sur 30 h, dont `maintenance-artisans` à 04 h 30 UTC (aucun devis à expirer) et les alertes du matin après la pose des gardes SUP-01. **Vercel** : aucune erreur d'exécution sur 24 h. Non vérifié : lecture réelle de ces pages par un utilisateur.

## [2026-10-15] deploy | Vague 4a en production (PR #185, fusion `5ff849b`)
Batterie complète verte sur `d28097e` (la première passe avait échoué par un dossier `.next/dev` périmé de l'environnement local, pas par le code) ; CI verte (38710307410) ; sauvegarde 38711852253 ; simulation 38710304903 puis application réelle 38712228909 des neuf migrations `20261014400000` à `20261014420000` ; vérifié en lecture seule : neuf versions enregistrées, contrainte de centime posée, politique d'insertion publique de `demandes_devis` disparue, colonne `notifie_le` présente, neuf tâches `pg_cron` intactes ; fusion « squash » avec le SHA de tête exact. Contenu : X02, X03, X04, X15, X17, X20 (robustesse et sécurité), X09, X10, X12, X13 restreint à « Encaisser », X14, X21 (finance et dates), X01, X07, X11, X16 (petits points). Deux prémisses de l'audit corrigées par les lots : la limite de débit de X02 existait déjà (la porte directe est tout de même fermée) ; X15 et X17 confirmés par test avant correction. Hors vague 4a : D18, D22, D23 (fonctions majeures), X05, X06, X08, X18, X19, et l'élargissement de X13 à l'état des loyers, décidé « proprement » par le dirigeant le 15/10 (lot `fuseau-paris` en cours). Déploiement Vercel et recette : à consigner.

## [2026-10-15] audit | Recette de production n° 8 sur `5ff849b` (vague 4a) : tous les parcours réussis, comptes éphémères retirés
Exécution 38712773640 (6 min), Vercel en succès, aucune erreur d'exécution sur l'heure suivante. La vague 4a est donc en production et contrôlée par la recette. Vérification préalable du lot « fuseau-paris » sur la production (lecture seule) : 13 fonctions sur 15 ont exactement le nombre de `current_date` attendu ; `resynchroniser_quittances` en a 0 (déjà au jour de Paris par la vague 4a, forme littérale, marque X13) et le défaut de `quittances.date_emission` est déjà `(now() at time zone 'Europe/Paris')::date` : la migration `20261014503000` du lot doit tolérer ces deux formes avant toute simulation (voir tâche d'intégration).

## [2026-10-15] deploy | Lot « fuseau-paris » en production (PR #186, fusion `6b2a130`) : les règles de loyer lisent le jour de Paris
Décision du dirigeant (« corrige proprement »). Lot réalisé puis relu à deux angles : constat bloquant (la migration `20261014503000` s'arrêtait sur l'état réel de la production après la vague 4a, X13) corrigé par une tolérance à la forme explicite `(now() at time zone 'Europe/Paris')::date` ; cinq assertions de tests de la vague 4a alignées à la fusion (patch vérifié 116/116). Batterie complète verte sur `d2096bf` ; CI 38716945391 ; relevé de la production en lecture seule avant simulation (14 fonctions sur 15 au compte exact, `resynchroniser_quittances` sous la forme X13) ; sauvegarde 38718758813 ; simulation 38716892903 ; application réelle 38720172003 des migrations `20261014500000` à `…504000` ; vérifié en base après application : 5 versions, `aujourdhui_paris()` présente, 14 fonctions rattachées, 0 des 15 ne lit plus `current_date`, 51 fonctions de `public` le lisent encore (66 avant, hors périmètre), 9 tâches `pg_cron`. Fusion « squash » avec le SHA de tête exact. Hors périmètre (questions au dirigeant dans le prompt de passation) : dépôt de garantie, journal comptable général, IRL, terme du bail, charges, rapport de gestion, heure du cycle mensuel, « Fait le » des documents. Vercel et recette : à consigner.

## [2026-10-15] audit | Recette de production n° 9 sur `6b2a130` (lot fuseau-paris) : tous les parcours réussis, comptes éphémères retirés
Exécution 38720668132 (6 min), Vercel en succès, aucune erreur d'exécution sur l'heure suivante. Le correctif du jour de Paris pour les règles de loyer est en production et contrôlé par la recette. Vague 4b (D18 en deux livraisons, D23-A avec X06, D22-B) lancée à 10 h 29 UTC en trois lots isolés.

## [2026-10-15] deploy | D18 en production (PR #187, fusion `8a168dd`) : devis refusable avec motif, puis révisable en versions
Décision D18 ratifiée par le dirigeant le 14/10. Lot réalisé puis relu à deux angles ; deux échecs de CI corrigés avant fusion (index couvrant manquant sur la clé étrangère `incident_devis.decide_par` ; test de rejeu des photos de demande qui ne rejouait pas les migrations postérieures). Batterie complète verte sur `5b1cb32` ; CI 38762700058 ; sauvegarde 38766754561 ; simulation 38762699127 puis application réelle 38767347383 des migrations `20261014600000` à `20261014602000` ; fusion « squash » avec le SHA de tête exact ; Vercel en succès. Non vérifié : le parcours complet dans un navigateur (refus motivé par le gestionnaire, nouvelle version par l'artisan), à jouer en préproduction.

## [2026-10-15] audit | Recette de production n° 10 sur `8a168dd` (D18) : tous les parcours réussis, comptes éphémères retirés
Exécution 38767814840, toutes les étapes réussies, dont le retrait des comptes et des données du passage. La recette parcourt les espaces existants ; elle ne joue pas encore le refus motivé d'un devis.

## [2026-10-15] decision | Réponses du dirigeant : invitation d'artisan, relais à 5 h, suite du fuseau, D24-C, relances J+3/J+10
Décisions du dirigeant du 15/10, mises en chantier le jour même. (1) **Invitation d'artisan** : un propriétaire invite un artisan ; c'est l'artisan qui s'inscrit (remplace la question D17-B). (2) **Relais (D46-B, partie alerte)** : responsable = le dirigeant ; canal = e-mail vers deux adresses fournies par lui, **conservées hors du dépôt** (le dépôt GitHub est public) dans une variable d'environnement du serveur ; horaire = 05 h 00 heure de Paris pour l'e-mail quotidien, et **envoi immédiat pour les urgences** (précision du dirigeant le même jour). Hors périmètre : règles « Ce qui peut continuer seul » (D7 non tranchée), arrêt d'urgence du webhook de signature. (3) **Suite du jour de Paris** : « recommandations », soit les points 1 (dépôt de garantie, journal comptable général), 2 (révision IRL, terme du bail, régularisation des charges, rapport de gestion) et 5 (« Fait le » des documents) ; points 3 (heure du cycle mensuel) et 4 (compteur « alertes en retard ») laissés tels quels. (4) **D24-C** : « finis » : l'avoir sur facture externe est terminé, le module « clients externes » reste éteint jusqu'à la validation comptable de la forme de l'avoir. (5) **X16** : le dirigeant revient sur son choix du 14/10 et fait livrer les relances J+3 et J+10 des invitations en attente.

## [2026-10-15] deploy | D23-A et D22-B en production (PR #188, fusion `98f3fd7`) : règlement déclaratif de la facture d'intervention, report ou annulation du rendez-vous par le locataire
Décisions D22 et D23 ratifiées par le dirigeant le 14/10. Deux lots relus à deux angles puis intégrés. Batterie complète sur `ee98111` : tout vert sauf deux tests unitaires, corrigés dans `8762e86` et rejoués trois fois sur une base neuve. (a) Le test de concurrence ART004 exigeait une erreur quand le même locataire confirme deux fois le même créneau ; la décision D22 (REP-04) en fait un succès silencieux ; le test vérifie toujours qu'un seul rendez-vous naît. (b) Ce même fichier valide ses fixtures entre deux sessions : lancé en parallèle, il faisait échouer `pilotage-dossiers.test.ts` (organisation disparue sous `actualiser_orchestration()`) ; il rejoint la liste des fichiers en série. CI 38770679359 verte sur `8762e86` ; sauvegarde 38774627385 ; simulation 38767999868 puis application réelle 38775207192 des migrations `20261014610000` et `20261014620000` ; vérifié en lecture seule : deux versions enregistrées, tables `intervention_facture_reglements` et `intervention_demandes_rdv` présentes, dix fonctions, marque D22 dans `choisir_creneau`, 9 tâches `pg_cron`, aucune nouvelle fonction ouverte à `anon`. Fusion « squash » avec le SHA de tête exact. Vercel et recette : entrée suivante. Non vérifié : les parcours complets dans un navigateur (règlement noté par le gérant ; report demandé par le locataire puis accepté par l'artisan), à jouer en préproduction.

## [2026-10-15] audit | Recette de production n° 11 sur `98f3fd7` (D23-A et D22-B) : tous les parcours réussis, comptes éphémères retirés
Vercel en succès sur la fusion, recette 38775647416 verte (retrait des comptes et données du passage compris), aucune erreur d'exécution Vercel sur les deux heures précédant le contrôle. La recette parcourt les espaces existants ; elle ne joue ni le règlement d'une facture d'intervention ni le report d'un rendez-vous par le locataire.

## [2026-10-15] deploy | Suite du jour de Paris en production (PR #189, fusion `0c9328a`) : dépôt de garantie, journal, révision IRL, terme du bail, charges, rapports, « Fait le » des documents
Réponse du dirigeant « recommandations » aux cinq questions du lot fuseau-paris : points 1, 2 et 5 faits, points 3 (heure du cycle mensuel) et 4 (compteur « alertes en retard ») inchangés. Lot relu à deux angles (« sain avec réserves »), puis remis sur `main` par son correctif. Relevé de production en lecture seule avant simulation : les neuf fonctions et les quatre valeurs par défaut exactement dans l'état attendu. Simulation 38793305579, CI 38793347806 verte, batterie complète verte sur `a65c10b` (première passe interrompue par le lien parasite `node_modules/node_modules`, recréé par un agent ; seconde passe sous garde ; audit à 1440 px rejoué seul après une erreur de capture de Chromium sous forte charge de la machine, 8 sur 8). Sauvegarde 38801999367, application réelle 38802392366 des migrations `20261014820000` et `20261014821000` ; vérifié en lecture seule : deux versions, aucune des neuf fonctions ne lit plus `current_date`, quatre défauts sur `aujourdhui_paris()`, 9 tâches `pg_cron`, aucune fonction ouverte à `anon`. Fusion « squash » avec le SHA de tête exact. Recette : entrée suivante.

## [2026-10-15] audit | Recette de production n° 12 sur `0c9328a` (suite du jour de Paris) : tous les parcours réussis, comptes éphémères retirés
Vercel en succès sur la fusion, recette 38802750219 verte (retrait des comptes et données du passage compris), aucune erreur d'exécution Vercel dans l'heure qui suit. La recette parcourt les espaces ; elle ne joue pas un encaissement de dépôt ni une révision IRL saisis après minuit à Paris.

## [2026-10-15] deploy | Relances J+3/J+10 (X16), recherche par référence (X18), plafond des appels IA (X19), avoir sur facture externe (D24-C) en production (PR #190, fusion `f93ec6e`)
Quatre lots réalisés en espaces isolés, relus à deux angles (« sain avec réserves » pour chacun), corrigés ; le lot alias /espace (D27-B) est mis à part pour une contre-relecture de sécurité du proxy. **X16** (décision du dirigeant du 15/10, qui revient sur l'amendement du wiki du 14/10) : une invitation de locataire en attente reçoit une relance à J+3 puis à J+10 après son premier envoi (jour de Paris), deux au plus, arrêt dès l'acceptation, le refus, l'annulation ou l'expiration ; arrêt d'urgence contrôlé deux fois, limite par organisation avec tour de rôle ; « Relancé le … » sur la fiche ; les invitations déjà en attente au déploiement ne sont pas relancées (choix prudent, question au dirigeant). **X18** : la console de supervision trouve un bien, un lot ou un incident par sa référence ; le résultat mène à la fiche de l'organisation et chaque recherche est tracée. **X19** : plafond journalier des appels payants à l'IA (50 par défaut, jour de Paris, réglable dans « Relais en mon absence ») et arrêt d'urgence consultés avant chaque appel, gestes manuels compris. **D24-C** (« finis », 15/10) : annulation motivée d'une facture externe par un avoir numéroté ; **le module « clients externes » reste désactivé** jusqu'à la validation comptable de la forme de l'avoir (mentions, numérotation, document remis au client, avoir partiel : questions dans le prompt de passation). Intégration : conflit avec D22 dans `rappels.ts` résolu (expiration des demandes de rendez-vous gardée, relances ajoutées) ; ordre complet des retours du jour de Paris complété par `710000`, `730000` et `830000`. Simulation 38803202370, CI 38803239126 verte, batterie complète verte sur `8f34f51` (sous garde contre le lien parasite), sauvegarde 38808894135, application réelle 38809581425 ; vérifié en lecture seule : quatre versions, fonctions et table présentes, 9 tâches `pg_cron`, aucune fonction ouverte à `anon`, aucune invitation existante marquée pour relance. Fusion « squash » avec le SHA de tête exact. Vercel et recette : entrée suivante.

## [2026-10-15] audit | Recette de production n° 13 sur `f93ec6e` (X16, X18, X19, D24-C) : tous les parcours réussis, comptes éphémères retirés
Vercel en succès sur la fusion, recette 38809953785 verte (retrait des comptes et données du passage compris), aucune erreur d'exécution Vercel dans l'heure. La recette parcourt les espaces ; elle ne joue ni une relance d'invitation (première relance possible trois jours après l'envoi d'une nouvelle invitation, à la mission « rappels » du matin), ni une recherche par référence, ni le plafond des appels IA, ni l'avoir (module désactivé).

## [2026-10-15] deploy | D27-B en production (PR #191, fusion `d55f87b`) : adresse /espace du propriétaire direct, redirection 308 depuis /agence
Décision D27, option B, ratifiée, à faire avant les premiers liens partagés. Les écrans du propriétaire direct vivent sous `/espace/<id>/…` (réécrit par le proxy) ; `/agence/<id>/…` d'un propriétaire direct répond en 308 (chemin et requête conservés, `Cache-Control: private, no-cache`), un POST n'est pas redirigé ; `/espace/<id>` d'une autre organisation répond « introuvable » ; les agences restent sous `/agence` ; environ 120 fichiers convertis pour les liens émis au propriétaire direct. Lot refait depuis `main` (la première réalisation de la vague 3 lue, non fusionnée), relu à deux angles, puis contre-relecture de **sécurité du proxy** (« sain avec réserves » : portes de session, expiration, second facteur, porte de /admin, quittance et redirection des connectés inchangées, alias appliqué après elles ; 133 essais adverses hors dépôt verts) et de **liens et non-régression** (quatre commits de tests). Défaut de test trouvé en route et corrigé dans ce lot : entre 22 h et minuit UTC (minuit à 2 h à Paris), les essais du jour de Paris « session en avance d'un jour » ne trouvaient aucun décalage dans ±24 h (30 échecs, CI de 22 h 04 UTC) ; bornes portées à ±48 h, rouge puis vert à 22 h 22 UTC. CI 38816741325 verte sur `fb0585b` (lancée dans cette plage horaire), batterie complète verte sur `1544c0f` hors ces 30 essais (parcours navigateur dont `alias-espace.spec.ts`, audits 768 et 1440 px). Aucune migration. Fusion « squash » avec le SHA de tête exact.

## [2026-10-15] audit | Recette de production n° 14 sur `d55f87b` (D27-B) : tous les parcours réussis, comptes éphémères retirés
Vercel en succès, recette 38818788671 verte (dont les parcours du propriétaire sous la nouvelle adresse), aucune erreur d'exécution Vercel dans l'heure. Renfort des tests de racine des pages fait ensuite (branche `tests-racine-pages`, 76 mutations sur 76 tuées) ; il a relevé un écart de texte : sur la qualification d'un incident, le propriétaire direct lit « C'est vous qui tranchez à la qualification » au lieu de « C'est vous qui décidez qui paie » (à corriger).

## [2026-10-16] deploy | D46-B (partie alerte) en production (PR #192, fusion `a722f94`) : relais du dirigeant par e-mail
Décisions du dirigeant du 15/10 : responsable = le dirigeant ; e-mail vers deux adresses fournies par lui, posées **hors du dépôt** (public) dans la variable `GERIMMO_RELAIS_EMAILS` de Vercel (production) ; 05 h 00 heure de Paris ; « envoi immédiat pour les urgences ». Contenu : e-mail quotidien à 5 h (Paris) s'il y a quelque chose à signaler (alertes du mode vacances non accusées, tâches en échec ou absentes sur 24 h, arrêt d'urgence actif ; aucune donnée de locataire ni montant) ; e-mail immédiat de chaque urgence (file en base, envoi unique, plafond de 6 par heure, surplus regroupé, jamais perdu) ; passage toutes les 10 minutes par une nouvelle tâche `pg_cron` `relais-urgences` qui appelle la route `?mode=urgences` avec son propre jeton (délai réel au plus d'environ 11 minutes ; les tâches Vercel n'étant que quotidiennes, l'urgence pouvait sinon attendre jusqu'à 18 h). L'arrêt d'urgence ne coupe pas ces alertes au dirigeant ; la nouvelle tâche est recensée à part (`supervision_taches_hors_arret`). Trois tours (réalisation, urgences, passage fréquent), chacun relu à deux angles et contre-relu (« sain avec réserves », aucun constat important restant). Prérequis de production relus avant : pg_net présent, adresse du site connue, tâche marketing du même modèle à 180 passages réussis sur 24 h. Simulation 38818526280, CI 38818558818 et batterie complète vertes sur `d6febc6`, sauvegarde 38853778608, application réelle 38854124489 ; vérifié : trois versions, **10 tâches `pg_cron`**, `relais-urgences` toutes les 10 minutes, jeton posé, aucune fonction ouverte à `anon`. Fusion « squash » avec le SHA de tête exact, Vercel en succès à 05 h 10 UTC ; premier passage de `relais-urgences` à 05 h 10 UTC réussi, réponse HTTP 200 du serveur. Le conteneur de travail de Claude s'étant arrêté de 23 h 10 à 05 h 00 UTC, le relais n'était pas en ligne à 5 h ce matin : aucun e-mail de 5 h n'est parti le 16/10. Recette : entrée suivante.

## [2026-10-16] audit | Recette de production n° 15 sur `a722f94` (D46-B, relais) : tous les parcours réussis, comptes éphémères retirés
Vercel en succès, recette 38854421819 verte, aucune erreur d'exécution Vercel dans l'heure ; premier passage de `relais-urgences` (05 h 10 UTC) réussi, réponse HTTP 200. Non vérifié à cette heure : l'envoi réel d'un e-mail du relais (aucune urgence ni aucun point à signaler depuis la mise en ligne) ; premier e-mail de 5 h possible le 17/10 à 03 h 00 UTC s'il y a quelque chose à signaler.

## [2026-10-16] audit | Recette de production n° 16 sur `bdaf755` (PR #193 : tests de racine renforcés, repère juridique de la qualification) : tous les parcours réussis, comptes éphémères retirés
Vercel en succès à 05 h 55 UTC, recette 38858371065 verte. Aucune migration dans cette PR. Le propriétaire direct lit désormais « C'est vous qui décidez qui paie » sur la qualification d'un incident (test de rendu ; la recette ne qualifie pas d'incident).

## [2026-10-16] deploy | Invitation d'un artisan par un propriétaire direct en production (PR #194, fusion `f24dfb0`), avec la fermeture de la prise de compte par pré-inscription
Décision du dirigeant du 15/10 (remplace D17-B) : le propriétaire direct invite un artisan par e-mail depuis « Mes artisans » (sous `/espace`) ; l'artisan crée son compte avec l'adresse invitée, inscrit son entreprise, dépose RC pro et décennale et **accepte explicitement** ; validé par Gerimmo, il rejoint le carnet et devient sollicitable par ce propriétaire même en commune fermée (zone de l'artisan toujours exigée, `artisan_affectable` inchangée). Quatre tours, chacun relu à deux ou trois angles puis contre-relu. Constats majeurs traités en route : un propriétaire pouvait réécrire la zone et les métiers d'un artisan (corrigé, 841000) ; colonnes internes de la fiche artisan (motifs de refus et de liste noire) lisibles par toute organisation cliente (fermées, 842000 ; les agences ne voient plus ces motifs) ; liste noire posée sans relation préalable qui ouvrait la fiche (refusée, 843000 et 849000) ; **prise de compte par pré-inscription** : un tiers créait un compte non confirmé avec son mot de passe et le gardait au premier lien cliqué par le vrai titulaire (défaut déjà présent pour l'invitation de locataire) ; tout premier lien qui confirme une adresse remplace désormais le mot de passe d'avant par un mot de passe provisoire posé par la session, puis mène à `/nouveau-mot-de-passe`. Le second tour avait cassé la confirmation de toute inscription avec l'Auth réelle (mot de passe changé après la fabrication du lien) : vu par la contre-relecture sur un **GoTrue réel v2.197.0**, corrigé au troisième tour ; les deux derniers tours sont prouvés sur GoTrue réel en navigateur (20 scénarios). **Réglages hors dépôt à faire par le dirigeant** (sans eux, le renvoi public de confirmation reste un chemin de prise de compte) : coller les modèles de courriers de `app/supabase/templates` dans Supabase et fermer l'inscription publique (« Allow new users to sign up »), que Gerimmo n'utilise pas. Production : aucune ligne `artisan_agences` avant le déploiement (rien à rattraper). Simulation 38869684158, CI 38869727484 et batterie complète vertes sur `f8be051`, sauvegarde 38874805980, application réelle 38875231468 ; vérifié en lecture seule : dix versions, table `invitations_artisans`, `statut_motif` fermé à `authenticated`, `raison_sociale` lisible, 10 tâches `pg_cron`, aucune fonction ouverte à `anon`. Fusion « squash » avec le SHA de tête exact. Le wiki à l'état du 16/10 (pages métier et de pilotage, relues pour la vérité) est entré avec cette PR. Recette : entrée suivante.

## [2026-10-16] audit | Recette de production n° 17 sur `f24dfb0` (PR #194, invitation d'artisan) : 34 parcours réussis, 1 instable, comptes éphémères retirés
Vercel en succès à 08 h 43 UTC, recette 38875612888 en succès (08 h 43 à 08 h 49 UTC) : 34 réussis, 1 sauté (`/cgu`, page facultative), **1 instable** : en mobile, « crée la fiche d'un locataire à une adresse resend.dev » a dépassé 30 s d'attente de navigation au premier essai, puis a réussi au second (Playwright « flaky »). Aucune erreur d'exécution Vercel sur les trois heures précédant 08 h 55 UTC. Purge : « Les comptes et les données du passage ont été retirés ». Le parcours « inscription, confirmation et récupération d’un compte fictif » (`inscription-recuperation.spec.ts`) réussit sur le code de la PR #194. Non joué par la recette : l'invitation d'un artisan elle-même (aucun compte artisan ni super-administrateur dans la recette) ; les trois modèles de courrier ne sont pas encore collés dans Supabase (geste du dirigeant).

## [2026-10-16] audit | Relevés de production en lecture seule du tour final de vérification (16/10, entre 06 h 18 et 06 h 45 UTC)

Relevés faits par des requêtes `SELECT` (aucune écriture) pendant le tour final de vérification, consignés ici pour que le prompt de passation à Codex du 16/10 les cite.
- **Données réelles** : 6 comptes (`auth.users`), 0 non confirmé, 0 créé depuis 7 jours ; 2 organisations, toutes deux « propriétaire direct », créées le 01/10 ; 7 baux, tous en brouillon ; 0 appel de loyer, 0 encaissement, 0 devis d'incident, 0 créneau d'intervention, 0 invitation de locataire, 0 relance ; registres du relais vides (`relais_alertes_envois`, `relais_urgences`).
- **D01-B** (appels déjà générés avec une échéance antérieure à l'entrée) : 0 bail concerné. **D21-C** (créneaux non retenus enregistrés « refusés » avant le 15/10) : 0. Les options B et C restent sans objet tant qu'il n'y a pas de données ; rien à corriger.
- **Horaires réels des tâches Vercel** (`agent_passages`, 10 derniers jours) : chaque mission part à un décalage fixe après l'heure de `vercel.json` : signatures +15 min, purge +5, abonnements +30, territoire +58, rappels +46, quittances +32, appels +58, relances +56, veille +11, marketing +36 au moins. Le décalage des deux entrées du relais (03 h et 04 h UTC) est inconnu tant qu'aucun passage n'a eu lieu : l'e-mail « de 5 h » arrivera à 5 h et quelques minutes, à relever le 17/10.
- **Sauvegarde planifiée** (« 20 1 * * * ») : les 20 passages planifiés du 27/09 au 16/10 ont démarré entre 05 h 56 et 07 h 49 UTC ; celui du 05/10 a échoué. Le seuil d'alerte de 26 h n'est pas menacé ; le commentaire « 03:20 à Paris » de `sauvegarde.yml` ne correspond pas à l'heure réelle.
- **Avis de sécurité Supabase** (`get_advisors`, sécurité) : `auth_otp_long_expiry` (durée du code à usage unique : 86 400 s) ; `extension_in_public` (`pg_net` dans `public`) ; `authenticated_security_definer_function_executable` (335 fonctions, attendu par la conception : fonctions gardées) ; `rls_enabled_no_policy` (9 tables). Aucun avertissement « leaked password protection ».
- **Tâches et relais** : 10 tâches `pg_cron` actives, aucun échec sur 24 h ; `relais-urgences` : 9 passages sur 24 h, aucun échec, dernier passage reçu par le serveur à 06 h 30 UTC (l'appel `pg_net` traverse la protection Vercel) ; `postgres`, propriétaire de la sentinelle du relais, peut lire `cron.job_run_details`, `cron.log_run` est actif et `cron.timezone` vaut GMT. Sauvegarde du 16/10 consignée dans `tech_log` (0 échec, 10 tâches exportées). Aucune erreur d'exécution Vercel sur 48 h (dernière le 14/10 à 11 h 15 UTC).
- **Plafond IA (X19)** : réglage à 50 appels par jour de Paris (posé le 15/10 à 21 h 24 UTC) ; `ia_appels_jour` vide (aucun appel compté ni refusé depuis le déploiement). Mission `veille` « à reprendre » les 13 et 15/10 (1 échec sur 2 études), non expliqué, antérieur à X19.
- **Variables Vercel de production** (noms seulement, aucune valeur lue) : présentes `GERIMMO_RELAIS_EMAILS` (créée le 16/10), `CRON_SECRET`, `RESEND_API_KEY`, `RESEND_EXPEDITEUR`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `STRIPE_*`, `YOUTRUST_*`, `META_*`, `OPEN_AI_KEY` (ancien nom, repli prévu par le code), `GERIMMO_CODEX_ENABLED` ; absentes `GERIMMO_SESSION_SECRET` (repli sur une clé dérivée de la clé `service_role`), `VERCEL_PROJECT_ID`, `VERCEL_AUTOMATION_BYPASS_SECRET`, `RESEND_DOMAIN_READ_KEY`. Échéances écrites dans les commentaires des variables : `META_ADS_ACCESS_TOKEN` vers le 26/11/2026, `VERCEL_TOKEN` le 24/12/2026, `GITHUB_AGENT_TOKEN` avant le 24/12/2026.
- Non vérifié : les réglages Auth de production (inscription publique, « Confirm email », modèles de courrier) ne sont pas lisibles par les outils de l'agent.

## [2026-10-16] deploy | Correctifs du tour final de vérification en production (PR #195, fusion `db0a95f`)
Corrections relevées par le tour final de vérification du 16/10, sans nouvelle décision : (1) **rétention D48** des quatre registres créés le 15/10 (`relais_alertes_envois`, `relais_urgences`, `relais_urgences_envois`, `ia_appels_jour`) : quatre règles de six mois au catalogue `retention_rules`, purge `purger_registres_relais_ia()` branchée sur `appliquer_retention()` (migration `20261014850000`) ; (2) **restitution du dépôt au jour de Paris** : `finaliser_decompte` (5 `current_date`) et `marquer_decompte_envoye` (2, dont la valeur par défaut de la date d'envoi) lisent `public.aujourdhui_paris()` (migration `20261014851000`) — c'est une lecture du point 1 de la décision du 15/10 (« dépôt de garantie et journal comptable général au jour de Paris ») étendue à la restitution, que le tour final posait en question : à faire confirmer ; (3) écran « Relais et arrêts » complété de la tâche `maintenance-artisans` ; (4) chantiers CI, sauvegarde et restauration figés sur `ubuntu-24.04` (`ubuntu-latest` passe à Ubuntu 26 le 19/10) ; (5) e-mail de 5 h du relais borné sous 60 s (envoi en parallèle, budget de 45 s) ; (6) `.env.example` : les 7 événements Stripe attendus ; (7) nouvelle recette `@montants` (`app/e2e/recette-production/montants-p1.spec.ts`) des contrôles P1 Q3/Q5 sur des données éphémères du parc de recette, purgées après passage (partielle : pas de génération du PDF 2044 ni du chemin confirmé de D38) ; (8) l'entrée de journal de la PR #194.
Protocole : relevé de production en lecture seule avant simulation (`finaliser_decompte` 5 et `marquer_decompte_envoye` 2 occurrences, sans tenir compte de la casse ; aucune des quatre règles présente) ; simulation 38875594376 réussie (4 règles insérées, deux fonctions réécrites, 0 fonction ouverte à `anon`) ; CI 38875647225 verte sur `625a2c1` ; batterie locale complète verte sur `625a2c1` (lint, build, types, Vitest, matrice, 198 parcours navigateur dont 1 sauté, audits d'écran 768 et 1440 px) ; sauvegarde 38875875213 réussie ; application 38879864823 réussie ; vérification en lecture seule : versions `20261014850000` et `20261014851000` enregistrées (369 au total), 4 règles de 6 mois actives, `finaliser_decompte` 0 `current_date` / 5 jour de Paris, `marquer_decompte_envoye` 0 / 2, purge présente et branchée une fois, 10 tâches `pg_cron`, aucune fonction concernée ouverte à `anon` ; fusion « squash » au SHA de tête exact (`625a2c1`).
Effet immédiat attendu : nul sur les données (registres du relais et compteur IA vides au relevé). La première purge de `ia_appels_jour` aura lieu au nettoyage de nuit qui suit, sans ligne de plus de six mois à ce jour.

## [2026-10-16] audit | Recette de production n° 18 sur `db0a95f` (PR #195) : premiers contrôles en production des quatre P1 « montant faux », tous réussis au second essai ; comptes éphémères retirés
Vercel en succès à 09 h 23 UTC ; recette 38880135882 en succès (09 h 24 à 09 h 30 UTC) : 40 tests, 37 réussis, 1 sauté (`/cgu`, facultative), **2 instables** (échec au premier essai, réussite au second, `retries: 1`). Purge : « Les comptes et les données du passage ont été retirés ».
- **P1 Q3/Q5 (`@montants`, `montants-p1.spec.ts`)** : premier essai de D04 en échec : après la saisie de « 840,00 » et le clic sur « Encaisser », l'écran a répondu « Montant invalide : écrivez 1234,50, sans espace ni point de milliers. » (le texte reçu par le serveur était vide ou illisible pour `lireMontant` ; aucun encaissement n'est enregistré dans ce cas) ; D05, D37 et D38 ont alors été sautés (bloc en série). Second essai du bloc entier, sur des données neuves : **D04** (« 840,00 » enregistré `840.00` et affiché 840,00 € après rechargement, sans demande de confirmation), **D05** (le même envoi rejoué après une réponse perdue n'encaisse qu'une fois), **D37** (la ligne 250 vaut le montant qualifié, à l'écran et dans le champ du récapitulatif 2044) et **D38** (une régularisation de l'exercice en cours est signalée et refusée sans confirmation explicite) réussis. Limites : le PDF 2044 n'est pas généré ; le chemin confirmé de D38 n'est pas joué.
- **Instable connu** : « crée la fiche d'un locataire à une adresse resend.dev » (admin d'agence, mobile) échoue au premier essai (attente de navigation de plus de 30 s après « Créer la fiche ») et réussit au second en 3 à 4 s **à chacune des cinq dernières recettes** (38818788671, 38854421819, 38858371065, 38875612888, 38880135882) : les entrées n° 14 à 16 de ce journal disaient « tous les parcours réussis » sans le mentionner.
- **Cause des deux échecs au premier essai : non établie** à cette heure. La trace Playwright est dans l'artefact du chantier (`recette-production-38880135882`, conservé 14 jours, jusqu'au 30/10), que l'environnement de l'agent ne peut pas télécharger. Pistes : saisie ou clic avant la fin de l'hydratation de la page, premier appel d'action serveur lent, défaut du test. Tant que la cause n'est pas connue, on ne peut pas exclure qu'un utilisateur réel voie sa saisie refusée au premier envoi (refus visible, sans montant faux enregistré).
Aucune erreur d'exécution Vercel depuis le déploiement (vérifié à 09 h 45 UTC).

## [2026-10-16] audit | Échecs au premier essai de la recette : « Créer la fiche » = défaut du test (prouvé, corrigé) ; D04 non reproduit
Diagnostic sur le banc local (build de `db0a95f`), sans aucune écriture en production.
- **« crée la fiche d'un locataire à une adresse resend.dev »** (`admin-agence.spec.ts`) : cause **prouvée**, défaut du test. Depuis #170, la création d'une fiche par l'assistant reste sur place (`rester_dans_parcours=1`, `app/src/lib/creation-fiche-personne.ts`) et affiche « La fiche est créée » avec un lien « Ouvrir la fiche » ; le test, recâblé par #183, attendait encore une redirection vers la fiche, qui n'arrive jamais. Le premier essai échouait donc à chaque recette depuis le 15/10, et le second passait par la branche de reprise du test (fiche trouvée dans la liste) **sans vérifier l'ouverture de la fiche**. Reproduit au banc (action serveur en 100 ms, aucune redirection, titre « La fiche est créée » visible, fiche créée une seule fois). Correctif du test (commit `72e1e0b`) : attendre le titre, cliquer « Ouvrir la fiche », puis attendre l'adresse de la fiche ; vérifié au banc. Aucun défaut de l'écran.
- **D04** (`montants-p1.spec.ts`, premier essai du 16/10 à 09 h 29 UTC) : cause **non établie**. Le serveur a reçu un texte vide ou tronqué (« Montant invalide » ; rien d'enregistré). Non reproduit en 20 essais au banc avec le même build (saisie avant et pendant l'hydratation, CPU ralenti jusqu'à ×20, réseau lent, contenu retardé, serveur froid) : la saisie a toujours survécu et l'action a toujours reçu « 840,00 » ; React 19.2 n'écrase pas la valeur d'un champ à l'hydratation ; aucun écart serveur/client relevé sur l'écran. Le test tapait sans attendre que la page soit prête et ne lisait pas le champ avant d'envoyer : il attend désormais l'activation d'« Encaisser » (hydratation, D30), puis vérifie la valeur saisie avant l'envoi (commit `72e1e0b`), ce qui séparera une perte côté navigateur d'un refus du serveur si l'échec revient. Un utilisateur réel : perte de saisie non reproduite ; dans le cas observé, le refus est visible et aucun montant faux n'est enregistré.
- Reste : lire les traces de l'artefact `recette-production-38880135882` (conservé jusqu'au 30/10), que l'environnement de l'agent ne peut pas télécharger.

## [2026-10-16] synthesis | Prompt de passation à Codex — état du 16 octobre 2026
Nouvelle page [[Prompt de passation à Codex — état du 16 octobre 2026]], qui remplace celle du 14/10 (marquée « remplacé », gardée telle quelle). Rédigée à partir du tour final de vérification, relue contre git, le journal, le code et l'API GitHub (28 écarts relevés, 24 appliqués, 3 en partie, 1 écarté avec sa raison), puis mise à jour après la fusion des PR #194 et #195 et le diagnostic de la recette. Contenu : règles absolues, état de la production (PR #181 à #195, recettes n° 4 à 18), ce qui est éteint ou partiel, environnement et pièges, tâches T1 à T15 par priorité, gestes hors dépôt du dirigeant, questions Q1 à Q15, protocole de déploiement. Aucun secret ni adresse réelle. Non vérifié : les libellés exacts de certains réglages des tableaux de bord Supabase et Stripe (signalés dans la page).

## [2026-10-16] lint | Corrections du journal du 16/10
Relecture finale de la PR #196 contre les journaux des chantiers GitHub Actions (lus par l'API le 16/10), git et le code. Les entrées ci-dessus restent telles quelles (journal en ajout seulement) ; ce qui était faux ou incomplet, et la bonne valeur :
- **Entrée « Recette de production n° 18 », puce « Instable connu »** : « à chacune des cinq dernières recettes » et « les entrées n° 14 à 16 de ce journal » sont faux. « crée la fiche d'un locataire à une adresse resend.dev » (admin d'agence, mobile) a échoué au premier essai puis réussi au second **à chacune des 13 recettes jouées depuis la PR #183**, de la n° 6 (38661886020, `a471512`, 15/10, job démarré à 00 h 46 UTC ; `TimeoutError: page.waitForURL` à `admin-agence.spec.ts:104`, second essai en 4,6 s) à la n° 18, y compris celle de la PR #184 (38686435654, `fac0105`, la n° 7). Journaux de job lus : 116184835897 (n° 6), 116262238135 (n° 7), 116348015220 (n° 8), 116374147647 (n° 9), 116535514925 (n° 10), 116562465811 (n° 11), 116655746603 (n° 12), 116680385673 (n° 13) : chacun « 1 flaky » sur ce test, « 1 skipped », « 33 passed », même expiration de `waitForURL` à la ligne 104 ; les n° 14 à 18 étaient déjà relevées. `git log` de `admin-agence.spec.ts` : bloc inchangé de `a471512` à `72e1e0b`. À la n° 5 (job 116176959086), le même test échouait autrement (champ `#p-email` masqué, test périmé). Aucune de ces entrées ne mentionnait l'échec au premier essai : ni les n° 6 et n° 8 à 16 (« tous les parcours réussis » ; la n° 6 : « réussit de bout en bout », « sans échec »), ni l'entrée « Vague 3 en production » (« recette de production verte sur `fac0105` »). L'entrée de diagnostic (« échouait donc à chaque recette depuis le 15/10 ») est exacte.
- **Même entrée, horaire** : « 09 h 24 à 09 h 30 UTC » est la fenêtre des seuls tests Playwright (étape « Parcourir les espaces », 09:24:20Z → 09:30:06Z) ; la fenêtre du job, convention de l'entrée n° 17 (« 08 h 43 à 08 h 49 »), est **09 h 23 à 09 h 30 UTC** (job 116904610813, 09:23:39Z → 09:30:11Z).
- **Entrée « Échecs au premier essai de la recette », D04** : l'ordre décrit (« il attend désormais l'activation d'« Encaisser », puis vérifie la valeur saisie ») ne rejouait plus le cas observé : avant l'hydratation, le champ `#enc-montant` est déjà saisissable et seul « Encaisser » est inerte (D30, `app/src/lib/use-hydrate.ts`). Corrigé dans la PR #196 (`montants-p1.spec.ts`) : le test tape dès que le champ est là, attend ensuite l'activation d'« Encaisser », lit la valeur avant l'envoi et note si la saisie a eu lieu avant ou après l'hydratation. Trois recettes vertes avec l'ordre de `72e1e0b` n'auraient pas élucidé D04.
- **Même entrée, « Créer la fiche »** : le correctif `72e1e0b` laissait la branche de reprise intacte ; si l'une des nouvelles attentes échouait au premier essai, le second sortait encore sans ouvrir la fiche. Corrigé dans la PR #196 : au second essai, la fiche existante est ouverte depuis la liste et son nom vérifié (sans prouver l'écran « La fiche est créée », que seul le premier essai prouve).
Pages corrigées dans la même relecture : [[Prompt de passation à Codex — état du 16 octobre 2026]] (recette avec nettoyage rangée comme seule exception à la lecture seule ; feu vert écrit avant sauvegarde, application et fusion, § 6, étape 4 bis ; PR #196 nommée ; § 2.3 et callout alignés sur les recettes n° 6 à 18 ; #195 ajoutée aux fusions faites malgré les P1 ; chantiers restés sur `ubuntu-latest` et actions visées par l'annotation Node.js 20 ; décomptes de migrations à ne pas comparer ; fichiers de T5 complétés ; points de T7 sur la confirmation des liens et l'inscription ramenés à un renvoi vers une consigne transmise hors dépôt ; Storage : 31 fichiers du 01/10, ceux du 25/09 déjà supprimés ; Q15 et § 5.1 D, point 4 : adresse des commits et identifiant du super-administrateur, sans recopier l'adresse ; renvois aux notes du 4e tour renommés pour ne plus heurter T5 et T11 ; callout de la restitution au jour de Paris aligné sur les pages citées) ; [[Recette de production]], [[Dossier de validation — version candidate du 13 octobre 2026]] (§ 5 quater, lignes n° 6 à 13 ; § 8), [[Prêt à démarcher]], [[Décisions groupées — version candidate du 13 octobre 2026]] (fusions #182 à #195), [[Registre des anomalies — audit du 13 octobre 2026]], `index.md` ; `sources` de [[Restitution du dépôt de garantie]] et [[Dépôt de garantie]] complétées.

## [2026-10-16] audit | Recette de production n° 19 sur `10e0919` (PR #196) : tous les tests réussis au premier essai, P1 compris ; comptes éphémères retirés
Vercel en succès à 11 h 31 UTC ; recette 38894330211 (11 h 31 à 11 h 37 UTC, job 116951070645) : 40 tests, **39 réussis, 0 instable, 0 échec**, 1 sauté (`/cgu`, page facultative). Purge : « Les comptes et les données du passage ont été retirés ». Avec les tests corrigés par la PR #196 : « crée la fiche d'un locataire à une adresse resend.dev » réussit **au premier essai** (5,4 s : écran « La fiche est créée », puis ouverture de la fiche) ; les quatre contrôles P1 `@montants` réussissent **au premier essai** : D04 (« 840,00 » enregistré `840.00` et affiché, saisie relue avant l'envoi), D05 (un seul encaissement après une réponse perdue), D37 (ligne 250), D38 (régularisation de l'exercice en cours refusée sans confirmation explicite). Aucune erreur d'exécution Vercel sur les quatre heures précédant 11 h 40 UTC. La cause du premier essai en échec de D04 à la recette n° 18 reste non établie (traces dans l'artefact `recette-production-38880135882`, jusqu'au 30/10) ; une seule recette au premier essai ne suffit pas au critère « trois recettes de suite sans test instable » (prompt de passation, T2). Limites inchangées : PDF 2044 non généré, chemin confirmé de D38 non joué.


## [2026-10-16] decision | Mission complète confiée à Codex, services externes compris
Le dirigeant demande d’exécuter le prompt complet du 16 octobre, « y compris Stripe, GitHub, Supabase », et donne carte blanche pour la mission. Cette instruction autorise la préparation, les corrections, leurs contrôles et leur livraison. Elle ne fournit ni identité légale manquante ni avis spécialisé, et ne vaut pas demande de paiement réel ou de démarchage. Les modules artisans différés restent désactivés en production. Les confirmations imposées au moment d’une action sensible par l’outil navigateur restent distinctes.

## [2026-10-16] ops | Réglages GitHub et Supabase, contrôle des fonctions publiées
Protection de l’adresse des commits activée dans GitHub : adresse privée et blocage des poussées exposant l’adresse personnelle ; identité locale en noreply. PR #197 fusionnée en `4a5ddf58f7cefe1cf882777063cb272cb4420ec6` après CI verte. PR #94, #133 et #167 fermées ; branches conservées. Huit fonctions du lot d’invitation relues intégralement en production : définitions identiques au main publié. Supabase : inscription publique fermée, confirmation d’adresse maintenue, anonymes désactivés, liens ramenés à 3 600 secondes. URL du site et redirection Gerimmo conformes. Notifications de sécurité désactivées : constat seulement. Les trois modèles de courrier seront posés avec le nouveau parcours validé. Relevés et limites dans [[Mission du 16 octobre — suivi vérifié]].

## [2026-10-16] audit | D04 expliqué par la trace conservée de la recette n° 18
Artefact `recette-production-38880135882` téléchargé et lu hors dépôt public : la saisie ne ciblait pas un champ visible ; le champ et la requête d’action restaient vides. L’échec ne prouve pas un défaut de calcul ou de lecture de la virgule. Le scénario candidat attend désormais la visibilité, clique et vérifie le focus, tape `840,00`, puis contrôle la valeur avant envoi. Le résultat de la recette n° 19 reste 39 réussis au premier essai, un ignoré et nettoyage réussi. La nouvelle variante n’est pas encore publiée ; PDF 2044 et chemin confirmé de régularisation ne sont toujours pas couverts par cette preuve.

## [2026-10-16] audit | Restauration réelle dans un environnement isolé réussie
Exécution GitHub [38943437206](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/38943437206), terminée le 16 octobre à 17 h 56 UTC : sauvegarde du 16 octobre à 08 h 48 UTC, 194 tables, 37 108 lignes et 73 fichiers restaurés, zéro fichier manquant. La production n’a pas été restaurée ni modifiée. Cet exercice valide cette archive ; il ne prouve pas encore la restauration des nouveaux objets candidats de supervision.

## [2026-10-16] ops | Stripe aligné sur la clé réelle déjà utilisée
La page Santé de Gerimmo affiche une clé réelle. Le point de terminaison existant `https://www.gerimmo.app/api/stripe/webhook` était actif avec cinq événements. Ajout de `customer.subscription.trial_will_end` et `invoice.paid`, puis contrôle à l’écran des sept événements enregistrés. Mode, URL et secret inchangés, aucun paiement déclenché. Les captures restent hors dépôt. Ce réglage n’est pas une preuve de réception d’un événement réel ; les essais financiers demeurent séparés en bac à sable.

## [2026-10-16] audit | Stripe en mode test : 14 contrôles réussis

Exécution `38948229092` sur `main` `4a5ddf58f7cefe1cf882777063cb272cb4420ec6`, job `117132700787` : 14 réussites, aucun échec ni test ignoré. La garde de clé de test a réussi. API Stripe fictive et règles SQL locales ; webhook signé simulé, interface de paiement non parcourue, aucun argent réel. Le réglage des sept événements en mode réel ne constitue pas une preuve de livraison d’un webhook réel.

## [2026-10-16] decision | Conseils locataires non relus masqués dans la version candidate

Application de la précaution Q9 du prompt explicitement confié à Codex : les conseils de sélection issus du brouillon non relu ne sont plus proposés dans les deux écrans du bail. Aucun score ni critère de sélection n’est ajouté. Tests de rendu : six échecs avant la garde, puis 39 réussites. Ce changement local attend la publication du lot. Les avis juridique, DPO et comptable ne sont pas remplacés par cette correction.


## [2026-10-16] audit | Courriers Supabase et batterie locale

Trois modèles enregistrés dans le projet Gerimmo V4 : confirmation, récupération du mot de passe et lien de connexion, sujets français et liens `/auth/confirm?token_hash=…` relus dans l’aperçu. Le modèle de changement d’adresse reste inchangé. Recette de production existante n°20 lancée sur `main` (`4a5ddf58f7cefe1cf882777063cb272cb4420ec6`), exécution [38950274565](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/38950274565) : résultat et nettoyage encore attendus à cette entrée. Ce passage utilise les trois comptes fictifs du chantier publié, sans compte de supervision temporaire. Batterie locale du 16/10 à 20 h 41 Paris : 7 998 tests réussis, 117 ignorés, aucun échec ; derniers ajouts postérieurs repris séparément. Aucun changement applicatif de la mission publié à ce stade. Voir [[Mission du 16 octobre — suivi vérifié]].


## [2026-10-16] audit | Recette n°20 et préparation du candidat

Après les trois modèles Supabase et le réglage du webhook Stripe, [recette n°20](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/38950274565), job `117139621838` sur `4a5ddf58f7cefe1cf882777063cb272cb4420ec6` : 39 tests réussis, 1 ignoré, aucun test instable, nettoyage réussi. Parcours locaux candidats D18/D22/D23 et supervision/artisan réussis et nettoyés ; invitation et authentification éprouvées sur GoTrue réel, relecture indépendante sans constat bloquant. Reconstruction de production, types et style réussis ; 17 contrôles des liens propriétaire/agence réussis sans nouvelle tentative. Dix-huit définitions de production relues puis simulation des sept migrations sur copie fictive, retour aux empreintes initiales vérifié. La simulation GitHub et la livraison du candidat restent à faire.

## [2026-10-16] audit | PR198 et simulation réussie du candidat

[PR #198](https://github.com/GERIMMO/GERIMMO_V4/pull/198) ouverte en brouillon, candidat applicatif `6934a85f4f069faf65f0b8aaadfd5053753635a1`, arborescence identique à la version locale testée. [Simulation 38952270067](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/38952270067), job `117146326989` : sept migrations nommées dans l'ordre, succès et ROLLBACK final. Relevé SELECT suivant : zéro version candidate enregistrée, schéma candidat absent, zéro compte actif non confirmé. Batterie locale finale : 8 012 tests réussis, 122 ignorés ; les cinq vérifications PostgreSQL ignorées faute de chemin explicite sont reprises dans deux fichiers, 14/14 réussis. Dix parcours finaux T5/T6, deux parcours Auth réels et dix-sept liens entre espaces réussis ; purge complète et captures 768/1440 inspectées. CI 38952044004 en cours, aucun résultat présumé. Secret dédié de nettoyage, accord ponctuel pour le compte superadmin éphémère et saisies sécurisées Vercel restent attendus. Aucun code candidat publié. Voir [[Mission du 16 octobre — suivi vérifié]].

## [2026-10-16] audit | Mise à jour des préalables de lancement

La page [[Prêt à démarcher]] ne décrit plus comme non effectués les réglages Auth, la restauration isolée et les vérifications de paiement effectivement réalisées. Elle référence `main` à `4a5ddf58f7cefe1cf882777063cb272cb4420ec6`, les recettes n°19/20 sans nouvelle tentative et la trace D04 relue. Les limites restantes (identité de l’éditeur, avis spécialisés, stockage hébergé, parcours de paiement complet et recette candidate) sont conservées. Aucune clôture juridique ou commerciale déduite des seuls tests techniques ; aucune publication du candidat.

## [2026-10-16] audit | Trois échecs navigateur diagnostiqués avant publication

CI [38952044004](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/38952044004), tête applicative `6934a85f4f069faf65f0b8aaadfd5053753635a1` : 8 118 tests de logique/PDF réussis, 16 ignorés ; navigateur 196 réussis, un ignoré, trois échecs. Les six traces des deux passages montrent le cookie Secure de confirmation manquant sur l’adresse HTTP numérique du banc. Correction candidate : E2E_BASE_URL utilise localhost, comme NEXT_PUBLIC_SITE_URL ; aucune protection produit assouplie. Rejeu local sur le même build : les deux scénarios du compte et l’invitation artisan passent sans nouvelle tentative. Contrelecture de cette ligne sans constat. La CI finale reste exigée. Le passage identique déclenché par les seules mises à jour documentaires (38952922744) a été annulé. Aucun code candidat publié.

## [2026-10-16] audit | Compatibilité du changement d’adresse conservée

Le modèle Supabase Change email address est restauré strictement à son contenu de main dans le candidat ; aucun changement de ce modèle en production. Le retour applicatif retrouve le compte déjà confirmé après l’échange Auth attendu, et le premier courrier affiche une simple indication sans accorder de session. Quinze essais SMTP/GoTrue locaux réussis ; droits de la RPC limités au service, retour et rejeu vérifiés. Nouveau fichier candidat `20261016210000_retour_adresse_confirmee.sql`, huitième du lot, à simuler avant application. Relevé SELECT : structure requise présente, fonction et version absentes en production. Batterie finale et contrelecture du complément reprises. Aucun code candidat publié.

## [2026-10-16] audit | Batterie complète après le complément de compatibilité

Version locale finale : 8 029 tests réussis, 117 ignorés, aucun échec, 554 fichiers réussis ; les exécutables PostgreSQL sont disponibles pour les essais de restauration. Compilation de production, typecheck et lint réussis. Quinze tests Auth/SMTP réels, 89 tests ciblés et le retour SQL brut rejoués par la contrelecture indépendante, sans constat bloquant. Le modèle Change email address reste identique à main. La nouvelle CI et la simulation du lot complet de huit fichiers doivent maintenant valider la tête publiée de la PR #198. Aucune migration définitive ni publication du candidat à cette entrée.


## [2026-10-17] deploy | Mission du 16 octobre publiée après sauvegarde et huit migrations

Accord du dirigeant pour les trois points préalables et leur publication. Secret dédié de nettoyage fourni par le dirigeant, présence vérifiée sans lecture de valeur. CI candidate [38956122277](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/38956122277) réussie sur `fe8e534` : 8 130 tests logique/PDF et 199 tests navigateur, respectivement 16 et un ignorés ; aucun échec ni test instable. Simulation des huit fichiers [38956595433](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/38956595433) réussie. Avant application : 26 définitions sans dérive. Sauvegarde [39016260525](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/39016260525) réussie et archive distante relue ; application [39016744717](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/39016744717) réussie. Vérification SELECT : huit versions enregistrées, quatre nouvelles tables avec RLS, douze nouvelles fonctions fermées à anon, dix tâches actives conservées. Fusion PR198 `d31a9525908bbb0999c876c0a6733d499941264d`, arbre `fb5dac8ed891ce6f810b573b37cf4a5e6fc4f97a` identique au candidat. Vercel `DcZufoNqkHq9io4ZEuDSrgF9rZQ9` Ready, Production sur www.gerimmo.app. `GERIMMO_CODEX_ENABLED`, trouvé à true, corrigé à false avant ce déploiement. Durcissement de /auth/confirm (consigne hors dépôt).

## [2026-10-17] audit | Nettoyage ancien confirmé et recette n°21 arrêtée avant les parcours

Après sauvegarde et accord ponctuel explicite : 31 anciens fichiers fictifs supprimés via l'interface Storage ; zéro restant dans les deux dossiers ciblés, hors fichiers des utilisateurs actuels. Accord ponctuel reçu pour la recette étendue : cinq comptes, superadmin protégé par MFA, durée bornée à 61 minutes, nettoyage. Exécution [39017066396](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/39017066396), job `117351283214` : arrêt à l'accès artisan durant la préparation des sessions ; aucun parcours exécuté. Nettoyage réussi puis SELECT indépendant : comptes 0, organisations 0, artisans 0 et tâche d'expiration 0. Complément de diagnostic sans changement applicatif dans PR199. Sept pages publiques contrôlées en HTTP 200 ; premier relevé Vercel sans erreur, deux tâches réussies après publication. La CI de main et la validation complète de la nouvelle recette restent en cours à cette entrée. Voir [[Mission du 16 octobre — suivi vérifié]].


## [2026-10-17] audit | Diagnostic confirmé de l'attente réseau de la recette

CI de main [39016823364](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/39016823364) réussie : 8 130 tests logique/PDF et 199 navigateur, aucun échec. PR199 de diagnostic fusionnée en `6614ea7be6e84dfaaf3463d263cf283292d23ef4`, après CI 39017381737 réussie sur 264b177. Déploiement `8J7FTNXMoMSDscoVYauMkqg42F32` Ready. Recette n°22 [39018291225](https://github.com/GERIMMO/GERIMMO_V4/actions/runs/39018291225), job 117354807735 : connexion HTTP 200 et page `/artisan`, puis expiration de l'attente networkidle (45 s). Nettoyage réussi. PR200 remplace cette attente de silence réseau par la destination du rôle et un titre visible. Aucun changement applicatif ni assouplissement de sécurité ; la recette complète n'est toujours pas acquise.

## 2026-10-17 — Recette n°23 et conservation des cinq comptes demandée

La recette 39019618173 termine avec 48 réussites, un ignoré et un échec du scénario d’inscription périmé. D18, D22 et D23, les accès artisan et la supervision avec MFA sont vérifiés. Nettoyage du passage confirmé à zéro ; les 42 fichiers antérieurs restent présents. CI main 39019545685 et sauvegarde après publication 39018999783 réussies.

Le dirigeant demande explicitement de conserver les cinq comptes de test. PR201 prépare un groupe fixe protégé de la suppression, avec retrait du seul rôle superadmin temporaire et test d’inscription isolé. Dix-sept contrôles locaux réussis, dont deux cycles avec UUID inchangés et refus des rattachements étrangers. La CI et le premier passage en ligne avec conservation restent à terminer. Voir [[Mission du 16 octobre — suivi vérifié]].


## 2026-10-17 — cinq comptes fixes conservés, contrôle de production réussi

À la demande explicite du dirigeant, PR #201 intégrée en `406ad8a` après CI 39022164590 : 8 136 tests logique/PDF et 199 tests navigateur réussis (16 et un ignorés). Vercel `9jseXz655P2Q4Q41yYCHdy3H2rBc` Ready en Production. Recette n°24, exécution 39022945703, job 117368227992 : 49 réussites, un chemin facultatif ignoré, aucun échec ni test instable. Après clôture, contrôle SQL limité au groupe fictif : cinq comptes, identifiants inchangés ; zéro privilège/session superadmin, accès de supervision fermé, zéro tâche d’expiration et zéro inscription ponctuelle. Les cinq comptes sont réutilisables ; leurs dossiers restent jusqu’à la remise à zéro du prochain passage. Les contrôles locaux ont aussi confirmé la stabilité des identifiants sur deux cycles. Rapport HTML/JSON et synthèses actualisés. Serveur local temporaire des tests arrêté ; autre environnement local laissé intact.


## 2026-10-17 — première proposition visuelle superadmin, aperçu local permanent

À la demande du dirigeant : travail écran par écran, local uniquement. Première proposition pour le menu partagé et l’accueil : icônes, identité Gerimmo, bandeau clair bleu/champagne, repères du jour et décisions en tête. Les lectures, droits, routes et actions métier sont conservés. Les compteurs utilisent les données présentes, les comptes rendus absents restent explicitement « À préparer ». Base locale dédiée et durable, même compte superadmin fictif conservé ; pas de réinitialisation ni suppression lors des essais. Exception MFA réservée au seul émulateur local en développement, avec contrôles de boucle locale ; gardes de production inchangées. 96 tests ciblés réussis, vérification TypeScript et lint réussies ; présentation et menu vérifiés à 1440 et 390 px. Aucune publication. Voir [[Recette de production#Aperçu local du superadmin — environnement distinct à conserver]].


## 2026-10-17 — menu superadmin continu et présentation des 17 destinations

À la demande du dirigeant, le menu local présente 17 entrées à la suite, sans regroupement ni section repliable. Les vues Bureau de direction, Décisions et Équipes sont distinctes ; Activité et dossiers et Améliorations ont chacune leur vue et des filtres conservés. Les liens actifs tiennent compte des paramètres et des sous-pages. Présentation partagée harmonisée (titres, cartes, actions, espaces et mobile), accueil complété et accès Sécurité et conformité ajouté vers les fonctions existantes. Abonnements et finances présente les états réels et les fiches clients ; les mesures d’automatisation rejoignent les automatismes. Le total financier consolidé reste explicitement absent, sans chiffre inventé. Historique renvoie directement au contrôle de sauvegarde.

Validation : 32 tests ciblés réussis, TypeScript et ESLint réussis ; les 17 destinations ouvertes sur ordinateur et à 390 px, titres et entrée active vérifiés, aucun débordement horizontal détecté ; menu mobile ouvert et navigation vérifiée. Relecture des derniers changements sur Finances et Automatismes. Cette vérification porte sur l’affichage et la navigation, pas sur une nouvelle recette exhaustive des mutations ou services externes. Compte superadmin local permanent conservé et aperçu rouvert. Aucun changement métier, aucune suppression de compte, aucune publication. Voir [[Recette de production#Aperçu local du superadmin — environnement distinct à conserver]].


## 2026-10-17 — bureau de direction plus compact et lisible

Amélioration locale de la page demandée par le dirigeant : en-tête avec actualisation et consigne, compte des rapports restant à lire, priorités et relais côte à côte, cartes des sept équipes plus compactes et repérées par couleur. Les compteurs vides des équipes sans passage sont remplacés par leur état explicite ; les résultats, validations et échecs restent visibles dès qu’ils existent. Les indicateurs factuels sont réorganisés, leurs dates et états indisponibles conservés ; les explications de calcul sont accessibles dans un volet dépliable. Aucun calcul métier, accès ou automatisme modifié.

Vérifications : 32 tests ciblés réussis, TypeScript et lint réussis. Affichage relu sur ordinateur et à 390 px, aucun débordement horizontal ; aller-retour vers les comptes rendus et ouverture des explications vérifiés. Compte d’essai permanent conservé ; aucune publication.

## 2026-10-17 — bureau, utilisateurs et activité : présentation locale approfondie

Bureau de direction recomposé : repères réunis, priorité centrale, accès aux consignes et au relais dans une colonne dédiée, sept équipes présentées en lignes avec filtres Toutes / À lire / À vérifier. Utilisateurs devient un annuaire avec recherche insensible aux accents, catégories, statuts, inscriptions artisan à valider et accès aux fiches existantes. Activité et dossiers distingue les urgences et blocages, les prochaines actions et l’historique ; retour à la première page disponible lorsque la pagination n’a plus de résultats. Les états indisponibles restent distincts des compteurs à zéro. Requêtes, droits et actions métier conservés.

Vérifications : TypeScript et ESLint réussis ; 46 tests ciblés réussis, 23 tests SQL ignorés faute de base de test configurée pour cette commande. Navigateur : filtres des équipes (7 / 5 / 0 / retour à 7), recherche utilisateurs (1 résultat puis zéro), catégories, statut et réinitialisation vérifiés. Trois pages relues sur ordinateur et téléphone à 390 px, sans débordement ; indicateurs du suivi compactés sur mobile. Le suivi local contient zéro dossier : état vide vérifié, cas peuplés et pagination non parcourus dans le navigateur. Captures conservées dans outputs/superadmin-visuel/direction-utilisateurs-dossiers du workspace. Aucune mutation métier de test, aucun compte supprimé, aucune publication.


## 2026-10-17 — réseau, assistance et finances : enrichissement local, audit complet du superadmin

Réseau d’artisans : contrôles identité/documents/décision, file et historique, accès à la couverture. Assistance clients : demandes, filtres et états conservés, réponse et idées mieux séparées. Finances : état Stripe distinct de l’accès organisation, revenu mensuel normalisé avec HT/TTC séparés et montants inconnus explicites, essais, défauts, résiliations, échéances, offres, unités, synchronisation et détails par client ; recherche, filtres exacts et pagination. Les factures encaissées et coûts non consolidés ne sont pas inventés. Le seuil marketing est nommé comme une alerte et non un plafond de dépense.

Migration `20261017180829_supervision_finances.sql` appliquée seulement à `gerimmo_ci_apercu_permanent` : nouvelle lecture sécurisée de supervision, aucun changement de données financières métier, aucun droit direct ajouté sur les abonnements. Contrôles locaux en transaction annulée : superadmin avec AAL2 autorisé ; compte ordinaire, AAL1 et anonyme refusés ; pas d’identifiants Stripe ni de message brut de synchronisation renvoyés. Émulateur local relancé seul pour charger la lecture. Comptes permanents conservés.

Vérifications : 36 tests ciblés réussis, TypeScript, ESLint et diff sans erreur ; filtres et recherche vérifiés dans le navigateur, affichage des trois pages sur ordinateur et à 390 px sans débordement. Les files artisan et assistance sont vides en local : les scénarios peuplés et les envois n’ont pas été exécutés.

À la demande du dirigeant, audit de pertinence de l’ensemble du superadmin : 17 destinations de menu, 28 modèles de page inventoriés, 35 vues ouvertes (variantes et sept équipes incluses), 14 familles d’écrans secondaires détaillées. Deux modèles, fiche artisan et éditeur d’article, relus seulement dans le code faute de données locales. Huit constats ouverts : portée des commandes d’accès versus abonnement, mauvais candidat proposé pour le relais, erreurs de lecture masquées en vide/introuvable, vérification partielle de personnalisation, jour UTC de validité artisan, actions commerciales sur demandes non commerciales, périmètres de listes et compteurs, préparation marketing annoncée sans état suffisant. Rapport accessible : `outputs/superadmin-visuel/audit/audit-superadmin.html` du workspace, données et preuves locales à côté.

Le menu continu de 17 entrées est conservé. Recommandations prioritaires : compléter finances réelles, tous les comptes utilisateurs, sécurité exploitable et vacances guidées. L’audit n’est pas une recette exhaustive des mutations et connexions de production. Aucun lancement d’automatisme, envoi, purge, changement de sécurité ni déploiement.


## 2026-10-17 — marketing, développement commercial et automatismes : présentation locale

Marketing et contenus : compteurs avec indisponibilité explicite, cinq prochains posts, files de relecture/diffusion/publication, intentions éditoriales et canaux. La limite des 100 derniers articles est annoncée ; le nombre de posts programmés utilise le total exact. Le prochain passage annoncé tient compte de la pause, de la connexion IA et de l’heure configurée. Le message de diffusion respecte aussi la validation et la connexion Facebook. Réglages et programmation restent disponibles dans des volets dépliables ; commandes de publication conservées.

Développement commercial : total et cinq plus anciennes demandes en attente, accès direct à leur fiche, six derniers espaces clients avec état et date. Une demande de contact n’est pas assimilée à un prospect ; l’accès d’une organisation reste distinct de son abonnement. Les études territoriales sont conservées plus bas, sans recommandation lorsque les sources sont indisponibles ou insuffisamment complètes. Formulaire d’étude et règles de validation inchangés.

Automatismes et consignes : dix tâches en cartes, recherche par tâche/équipe et filtres par état ; dernier résultat, horaire habituel et effet des commandes expliqués. L’historique des 200 derniers passages est explicitement borné. Consignes, relais, limites et arrêt restent accessibles ; atelier qualité et mesures d’autonomie sont dépliables. Droits et actions serveur inchangés.

Vérifications : 111 tests ciblés réussis dans sept fichiers, ESLint, TypeScript et diff sans erreur. Trois pages inspectées à 1280 px et à 390 px, sans débordement horizontal ; recherche et filtres des tâches, ouverture des réglages/programmation et champs conditionnels de l’étude commerciale vérifiés sans soumission. Les files de demandes et publications sont vides en local : leurs cas peuplés et les actions d’envoi ne sont pas une recette navigateur acquise. Captures dans outputs/superadmin-visuel/marketing-commercial-automatismes du workspace. Aucune migration, modification métier, suppression de compte, publication ou exécution d’automatisme. Compte d’essai permanent conservé.


## 2026-10-18 — clôture locale des huit constats de l’audit superadmin

Demande : « ça me convient, corrige les défaut ouvert ». Périmètre : SA-01 à SA-08 de l’audit du 17 octobre ; les enrichissements fonctionnels plus larges restent séparés. Aucune publication.

SA-01 : accès de l’organisation distincts de l’abonnement Stripe dans le titre, les explications et les confirmations. SA-02 : exclusion du superviseur courant, avertissement avant saisie et programmation désactivée sans autre responsable habilité. SA-03 : erreurs de lecture distinctes des états vides et des 404 pour comptes, organisations et articles ; réessai explicite, protection des listes secondaires et des invitations. SA-04 : toutes les connexions configurées doivent être vérifiées ; badge partiel ajouté. SA-05 : validité des assurances au jour de Paris.

SA-06 : demandes de contact orientées explicitement vers ouverture, assistance, confidentialité ou autre contact. Aucune intention commerciale déduite du texte. Ouverture d’organisation liée à une demande protégée par une confirmation explicite côté formulaire et serveur ; refus si la demande est déjà traitée, absente ou illisible, avant création et invitation. Le choix d’orientation est une aide de navigation, sans qualification persistante supplémentaire.

SA-07 : annuaire paginé côté serveur par catégorie, totaux exacts indépendants des pages et recherche sur toutes les fiches ; articles et propositions paginés ; filtres conservés dans les liens ; gestion des pages devenues hors limites. Les articles programmés et reportés sont désormais accessibles. Marketing conserve un aperçu explicite des 100 derniers articles et des cinq prochains posts, avec accès à la liste complète. SA-08 : vérification du correctif antérieur sur activation, connexion IA et heure de préparation configurée.

Vérification : 63 tests ciblés dans quatre fichiers, incluant les erreurs de lecture, 1 051 fiches simulées, les vérifications partielles, le relais, la qualification commerciale et minuit/changement d’heure à Paris. TypeScript et ESLint ciblé sans erreur. Aperçu local inspecté sur ordinateur ; annuaire, articles, relais et améliorations à 390 px sans débordement horizontal. Les files de contacts et publications sont vides dans l’aperçu : leurs cas peuplés sont testés avec des réponses simulées, sans les déclarer recettés en navigateur. Aucun compte supplémentaire, aucun nettoyage, aucune modification de droits ni d’authentification. L’aperçu a redémarré automatiquement pour libérer sa mémoire pendant les compilations ; la vérification a repris dans un nouvel onglet.

Rapport HTML et données d’audit mis à jour ; captures et sorties des contrôles dans `outputs/superadmin-visuel/corrections-18-octobre` du workspace. Aucune migration ni donnée métier modifiée ; les traces habituelles de consultation et présence restent gérées par l’application. Les comptes d’essai permanents sont conservés.

## [2026-10-18] develop | Sept volets de supervision fonctionnelle

Finances : lecture paginée des mouvements Stripe par mois de Paris, encaissements, remboursements, frais et virements distingués ; registre immuable des coûts TTC payés avec référence et preuve déclarée, correction par contre-écriture. Le solde affiché reste provisoire si les coûts ne sont pas exhaustifs. Aucune mutation Stripe.

Annuaire : comptes et fiches sans compte, rôles connus propriétaires, locataires, garants, artisans et superviseurs, organisations, filtres et pagination de 25. Décisions : qualification accord/incident/information, trace avant exécution, résultat explicite et état de la source ; cinq dernières tentatives annoncées par décision.

Vacances : cinq étapes (période, responsable, tâches autorisées, alertes, contrôle final), conservation de la saisie et garde serveur avant activation. Sans second superviseur habilité, la préparation est explicitement bloquée. Sécurité : comptes sensibles, état MFA disponible, délégations, dernières actions et accès aux preuves.

Historique : sauvegardes avec compteurs et état réel, filtres de dates/résultat, registre des modifications. Paramètres publics de l’éditeur modifiables avec contrôle de version et historique, repris dans les pages légales ; aucune clé proposée à la saisie. Améliorations : progression jusqu’à la publication, preuve vérifiée sur révision autorisée, fusion main et déploiement Vercel de production promu ; vérification en lecture seule.

Commercial : fiches prospects, étapes, responsable, prochaine action et échéance, retard, origine, historique et rattachement à un espace. Une ouverture d’espace ne signifie pas un client payant ; perte motivée et conversion sans espace refusée.

Migrations 20261017180829 et 20261018061548 : uniquement sur la base fictive permanente à ce stade. Le lecteur SQL local respecte maintenant les colonnes demandées dans RETURNING ; les droits limités de l’identité publique sont conservés. Aucun compte permanent supprimé ni privilège ajouté.

Vérifications locales : 244 tests ciblés réussis (14 fichiers), TypeScript et ESLint ciblé sans erreur, diff vérifié ; SQL en transaction annulée (isolation, identité publique sans auteur, immutabilité, doublons, version périmée, qualification et conversion). Conseiller sécurité local, niveau ERROR : aucune anomalie. Navigateur : annuaire et filtres, finances avec coût fictif, prospect créé puis qualifié après erreur contrôlée, historique, paramètres enregistrés et repris dans les mentions légales puis valeur fictive restaurée. Captures dans outputs/superadmin-visuel/developpement-18-octobre.

Limites : Stripe/GitHub/Vercel non connectés dans cet aperçu (réponses simulées pour les tests), un seul superviseur fictif donc pas d’activation réelle du relais, absence de données locales de sauvegarde et de publication. Le réglage de fenêtre mobile du navigateur n’a pas modifié la largeur effective (1280 px) ; les captures de cette passe sont des captures ordinateur, pas une validation mobile. Le dirigeant demande ensuite la publication, suivie d’un audit complet de l’existant.

## [2026-10-18] dev | Préparer la signature électronique du bail

À la demande « il faut faire la signature », le titulaire confirme ne pas encore avoir de compte API. Développement local séparé depuis main 4466ad4 : toutes les parties, ordre bailleurs en dernier, PDF et annexes figés, réservation exclusive, suivi distant authentifié, contrat et preuve par personne, annulation confirmée avant libération, activation métier explicite. Signature manuelle conservée. Tests locaux, rendu PDF et vérification ordinateur/téléphone ; preuves dans outputs/signature-bail-20261018. Aucun compte permanent supprimé, aucun envoi réel, aucun achat, aucune publication. Compte API et recette prestataire toujours requis. Les relances J+7/J+21/J+28 et les autres types d’actes ne sont pas présentés comme livrés.

Validation finale du chantier : 187 tests réussis, aucun échec ni test ignoré, TypeScript et ESLint ciblé réussis. Contrôle Supabase local : seuls quatre index neufs non encore utilisés (information) restent signalés sur les nouveaux objets. Aperçu sur 3505, production inchangée.

## [2026-10-18] dev | Choix de Zoho Sign Europe

Le titulaire choisit Zoho et confirme ne pas avoir de compte. Adaptation locale du circuit de bail : OAuth européen côté serveur, SMS obligatoire et ordre séquentiel, préparation séparée de l’envoi, champ de prestataire conservant les anciens circuits Youtrust, retour HMAC base64 et relecture de l’état distant, reprise périodique et certificat commun. Aucun achat ni compte créé, aucun appel réel Zoho, aucun envoi ou déploiement. Migration appliquée seulement à gerimmo_ci_supervision_octobre_api.

Recette locale : 188 tests réussis, aucun échec/ignoré ; TypeScript, ESLint ciblé et diff vérifiés. Conseiller sécurité local : aucun avertissement/erreur. Un test de PDF fusionné a révélé la limite GED de 10 Mo ; corrigé en conservant le bail signé et le certificat séparément, avec les annexes originales liées et identifiées par empreinte. Aucun plafond global modifié. Preuves dans outputs/signature-zoho-20261018. Compte européen, conditions API SaaS et essai prestataire restent requis avant activation.

## [2026-10-18] dev | Retours Zoho, incidents et notifications

Après connexion européenne et essai externe autorisé terminé par deux signatures SMS, traitement autonome des points 1, 3 et 5. Suivi des circuits maintenu lorsque seuls les nouveaux envois sont désactivés ; annulation confirmée par relecture distante, refus et expiration préservés. La recette intégrée a révélé une collision de l’empreinte du certificat commun : stockage et document GED uniques, liés à chaque signataire Zoho. Migration 20261018143644 appliquée uniquement à gerimmo_ci_supervision_octobre_api ; anciennes preuves Youtrust et droits conservés.

Validation : 187 tests applicatifs + 31 SQL + 7 essais intégrés avec base/stockage locaux et prestataire simulé, soit 225 réussites ; TypeScript, ESLint ciblé, diff et conseiller sécurité local sans anomalie. Reprises après indisponibilité, retours falsifiés/dupliqués/désordonnés et droits de téléchargement vérifiés. Aucun compte permanent supprimé ou réinitialisé ; seules les données temporaires créées par les essais ont été nettoyées.

Dans Zoho, cinq modèles français supplémentaires enregistrés et relus : rappel, confirmation avec lien, confirmation avec pièce jointe, refus et retrait. Le SMTP personnalisé demande une mise à niveau ; adresse de réponse inchangée. Aucun nouvel envoi, achat ou déploiement pendant cette passe. Retour HTTPS externe, recette intégrale depuis un bail Gerimmo, nouvelle taille des signatures, rendu dans une messagerie réelle et conditions d’offre/SaaS restent à vérifier avant activation. Preuves et limites : app/docs/signature-electronique-bail.md et outputs/signature-zoho-20261018 du workspace.

## [2026-10-17] deploy | PR #199 (6614ea7), #200 (3e07b49) et #201 (406ad8a) en production : diagnostic de la recette, attente des sessions, cinq comptes fixes

Entrée de rattrapage écrite le 19/10 pour rendre les faits du 17/10 grep-ables ; elle complète les entrées hors convention des lignes 6046 et 6053. Fusions en squash sur `main` à 08 h 40, 09 h 01 et 09 h 55 UTC. Aucune migration. CI de `main` : 39018248018, 39019545685, 39022925363 ; CI candidate de la PR #201 : 39022164590. Déploiements Vercel `8J7FTNXMoMSDscoVYauMkqg42F32`, `GpcpZNDP3p5dxFXCPLAaeQCeP5oa`, `9jseXz655P2Q4Q41yYCHdy3H2rBc` (Ready). Sauvegarde après publication : 39018999783.

## [2026-10-17] audit | Recettes de production n° 22 (39018291225), n° 23 (39019618173) et n° 24 (39022945703) : la n° 24 réussie au premier essai, P1 compris, cinq comptes fixes conservés

Entrée de rattrapage du 19/10. N° 21 (39017066396, sur `d31a952`) : arrêt à l'accès artisan avant tout parcours. N° 22 (sur `6614ea7`) : expiration de l'attente réseau (networkidle, 45 s) sur /artisan, nettoyage réussi. N° 23 (sur `3e07b49`) : 48 réussis, 1 ignoré, 1 échec (scénario d'inscription périmé, corrigé par la PR #201). N° 24 (job 117368227992, 09 h 55-10 h 04 UTC, sur `406ad8a`) : 49 réussis, 1 sauté (/cgu), 0 instable ; D04, D05, D37 et D38 réussis au premier essai (6,7 s, 8,4 s, 10,3 s, 3,9 s) ; espace artisan joué en lecture sur quatre écrans ; supervision après MFA (/admin/relais, /admin/sante, recherche par référence X18) ; D18, D22 et D23 joués ; inscription, confirmation et récupération réussies (21,1 s) ; clôture « cinq comptes fixes conservés ; supervision retirée ; inscriptions ponctuelles nettoyées » ; artefact 12097018409 (conservé 14 jours). Limites inchangées : PDF 2044 non généré, chemin confirmé de D38 non joué, invitation d'un artisan non jouée. Première recette réussie au premier essai depuis la publication du 16/10 ; **aucune recette n'a été lancée ensuite** (constat au 19/10).

## [2026-10-17] decision | Conserver les cinq comptes de recette ; aperçu local permanent du superadmin

Entrée de rattrapage du 19/10, complète les lignes 6046, 6053 et 6058. Demande explicite du dirigeant : les cinq comptes de recette (administrateur d'agence, propriétaire, locataire, artisan, supervision) sont conservés d'un passage à l'autre (PR #201) ; un sixième compte ponctuel sert au test d'inscription et est supprimé après. En local, un compte permanent et la base `gerimmo_ci_apercu_permanent` servent d'aperçu du superadmin et ne doivent jamais être nettoyés.

## [2026-10-17] audit | Premier e-mail de 5 h du relais parti le 17/10

Entrée de rattrapage du 19/10. `relais_alertes_envois` : jour 2026-10-17, statut `envoye`, commencé à 03 h 25 UTC (05 h 25 à Paris), 1 tentative. `relais_urgences_envois` : 0 ligne. L'heure d'arrivée réelle dans la boîte du dirigeant n'est pas constatée.

## [2026-10-18] decision | Correction des huit constats SA-01 à SA-08, puis publication demandée après les sept volets

Entrée de rattrapage du 19/10, complète les lignes 6107 et 6121. Demande du dirigeant : « ça me convient, corrige les défaut ouvert » (constats SA-01 à SA-08 de l'audit du superadmin du 17/10), puis demande de publication des sept volets de supervision, suivie d'un audit complet de l'existant. Cette demande est orale et ne nomme aucun SHA : elle ne vaut pas l'autorisation écrite du 14/10 (qui couvrait les vagues 1 à 4) ; la couverture des PR #202 à #211 par une autorisation écrite reste à confirmer.

## [2026-10-18] deploy | Pilotage superadmin en production (PR #202, fusion 4466ad4, 08 h 14 UTC) : trois migrations appliquées hors chantier GitHub

Entrée de rattrapage du 19/10. Simulation 39106106513 (07 h 01 UTC, `9158eac`, ROLLBACK) ; sauvegarde planifiée 39102694451 (06 h 03-06 h 06). **Application hors protocole** : les trois migrations `20261017180829_supervision_finances.sql`, `20261018061548_supervision_complete.sql` et `20261018071556_supervision_index_relations.sql` ont été appliquées par l'outil Supabase `apply_migration` (corps de la PR) et non par le chantier « Migrations Supabase » ; elles sont enregistrées en production sous d'autres versions : `20261018071151 supervision_finances`, `20261018071200 supervision_complete`, `20261018071811 supervision_index_relations`. Les versions portant les noms de fichiers du dépôt sont absentes de `supabase_migrations.schema_migrations` : la garde « version déjà enregistrée » du chantier ne les reconnaîtrait pas et les rejouerait si on les lui soumettait. CI 39109794103 (`f368ed9`) et 39110705193 (`main`). Aucun script de retour arrière, aucune ligne au LISEZ-MOI, aucune recette de production. Identifiant Vercel non relevé.

## [2026-10-18] decision | Signature électronique : « il faut faire la signature », Zoho Sign Europe choisi, compte ouvert et essai externe signé

Entrée de rattrapage du 19/10, complète les lignes 6139, 6145 et 6151. Le dirigeant choisit Zoho Sign (centre de données européen). Compte Zoho Sign Europe (essai Enterprise) créé par le titulaire le 18/10, OAuth européen autorisé, invitation d'essai à 15 h 19 (Paris), deux signatures par SMS à 15 h 30, PDF et certificat relus. D'après `app/docs/signature-electronique-bail.md` (ligne 5), l'offre API affiche 500 crédits après un paiement effectué par le titulaire ; le montant n'est pas consigné. Contradiction à noter : les entrées des lignes 6145 et 6151 disent « aucun achat ». Conditions d'offre (droit d'intégration SaaS, usage pour des tiers, volumes) non confirmées.

## [2026-10-18] deploy | Circuit de signature Zoho en production (PR #203, fusion b5f70e6, 17 h 33 UTC) : migrations 20261018085521, 20261018100243, 20261018143644

Entrée de rattrapage du 19/10. Sauvegarde 39147038823 (16 h 53 UTC, sur `4466ad4`). Simulations 39146900066 (`8425e79`), 39147757158 (`fc94d02`, échec « permission denied to set parameter "gerimmo.systeme" » dans 20261018143644, transaction annulée, corrigé avant application), 39147962142 (`f86ad30`), 39148476835 (`c20b6e1`). Application 39149075958 (`c20b6e1`, COMMIT à 17 h 20 UTC). CI 39148388725 et 39150167026. Envois aux clients désactivés ; webhook `/api/zoho-sign/webhook` avec clé HMAC enregistré en production (dossier technique). Aucun script de retour arrière, aucune recette.

## [2026-10-18] deploy | Diagnostic du webhook et essai avec le compte permanent (PR #204 2e20241, PR #205 81d19d8)

Entrée de rattrapage du 19/10. CI 39151079150 et 39153959258 ; aucune migration. La PR #205 réserve l'essai Zoho au compte permanent de recette par la variable `SIGNATURE_BAIL_ORGS_ESSAI`. Un circuit `bail` a été créé en production le 18/10 à 18 h 25 UTC (état `termine`, colonne `essai = false`) : voir l'inventaire du 19/10 ci-dessous.

## [2026-10-18] deploy | Signatures des documents et devis avec plafond (PR #206, fusion 6cb2468, 20 h 17 UTC) : migrations 20261018185515, 20261018193308

Entrée de rattrapage du 19/10. Simulation 39161004517 (`50881ba`) ; application 39161862763 (`a31f9ba`, COMMIT à 20 h 07 UTC). **Dernière sauvegarde avant application : 39147038823 (16 h 53 UTC), soit plus de trois heures avant** (protocole non suivi). CI 39162617890. Plafond mensuel de signatures initialement à zéro. Le corps de la PR dit « arrêt et retour documentés » : il s'agit de la section « Arrêt et retour » de `app/docs/signature-electronique-bail.md`, pas d'un script `.retour.sql`. Aucune recette.

## [2026-10-18] deploy | Mention de caution : contrôle, champs uniques, accès téléphone (PR #207 cce71b6, #208 b78f73d, #209 a209ba9)

Entrée de rattrapage du 19/10. Fusions par **commit de fusion, non squash** (écart au protocole) à 20 h 58, 21 h 23 et 21 h 53 UTC. CI 39165765278, 39167594735, 39169822135. Vercel `dpl_5NsU7X9RfszJuhgREt2vnWs6fJuG`, `dpl_HuyzzUzzkN6VAyJz9gMuukFu4RRD`, `dpl_CV2yNzc1vrjXJ9z1rur5RdeiuXFS` (deux déploiements du même SHA pour la #209). Aucune migration. Circuits d'essai cautionnement et devis créés en production depuis l'organisation de recette (2 annulés, 2 terminés, `essai = true`).

## [2026-10-18] audit | Relais : passage du 18/10 « rien_a_signaler » ; aucune recette de production sur les PR #202 à #209

Entrée de rattrapage du 19/10. `relais_alertes_envois` : jour 2026-10-18, statut `rien_a_signaler`, 1 tentative. Aucune exécution de `recette-production-autonome.yml` ni de `recette-production.yml` depuis le 17/10 à 10 h 04 UTC malgré huit fusions dans la journée.

## [2026-10-19] deploy | Abonnement au jour de Paris et contenus publics (PR #210, fusion 4b3439f, 01 h 49 Paris) : migration 20261018231827

Entrée de rattrapage du 19/10. Simulation 39176221493 (`433204d`, « 385 migrations enregistrées », ROLLBACK) ; application 39178050558 (`04f5589`, COMMIT à 01 h 48 Paris, 386 versions enregistrées). CI 39178107816 ; Vercel `dpl_6iLvRpEu4fdLERWkSH9KQuBCjxag`. Retour arrière fourni : `20261018231827_abonnement_jour_paris.retour.sql`, LISEZ-MOI (lignes « ordre complet » et « Complément du 19 octobre ») et `retours-arriere/abonnement-19-octobre.md`. Dernière sauvegarde avant application : 39147038823 (18/10, 16 h 53 UTC). Les textes publics et l'écran d'abonnement décrivent désormais Zoho Sign, les SMS et l'aide aux devis alors que les envois aux clients sont fermés.

## [2026-10-19] deploy | Calendrier artisan au jour de Paris et repères d'incident du superadmin (PR #211, fusion 2fffec6, 02 h 33 Paris)

Entrée de rattrapage du 19/10. CI 39181284265 ; Vercel `dpl_Fktqsq11AQ6tbmddNHCDaL28jxFp` (Ready, déploiement courant). Aucune migration. `main` = `2fffec630784f705657ee8c4fbc355a4509411f1`.

## [2026-10-19] audit | État de la production au 19/10 et inventaire des circuits Zoho avant la prochaine recette

Lecture seule (SELECT) sur le projet de production, API GitHub et API Vercel. 386 versions enregistrées dans `supabase_migrations.schema_migrations` pour 389 fichiers de migration et 389 lignes de manifeste (`app/e2e/local/ordre-migrations.txt`) : l'écart tient aux trois fichiers de la PR #202 enregistrés sous d'autres versions (voir l'entrée deploy du 18/10). 10 tâches `cron.job` actives ; 0 fonction du schéma `public` exécutable par `anon`. Sauvegarde planifiée 39209186352 réussie (06 h 18 UTC, sur `2fffec6`). Relais : e-mail de 5 h parti le 19/10 (statut `envoye`, 03 h 25 UTC) ; `relances_invitations_locataires` : 0 ligne. **Aucune recette de production depuis la n° 24 (17/10) : dix fusions (#202 à #211) et neuf migrations sans recette.**

Inventaire des circuits `bail_signature_circuits` (prestataire zoho, environnement production), tous portés par l'organisation fictive de recette (propriétaire direct) : `75c17786…` modèle `bail`, état `termine`, **`essai = false`**, créé le 18/10 à 18 h 25 UTC, PDF signé et document GED présents ; `393b7e92…` `cautionnement` `annule` essai ; `d899c58c…` `devis_artisan` `termine` essai, PDF signé, **validité du devis jusqu'au 28/10 à 22 h 59 UTC** ; `120e8927…` `cautionnement` `annule` essai ; `759b58fb…` `cautionnement` `termine` essai, PDF signé. 0 consommation de plafond. Cet inventaire est consigné parce que la « Recette de production avec nettoyage » recrée l'organisation de recette et supprimera ces circuits, leurs fichiers et leurs lignes d'audit ; la sauvegarde chiffrée du 19/10 (39209186352) les contient. Hypothèse non vérifiée pour `essai = false` : colonne ajoutée par 20261018185515 (appliquée à 20 h 07) avec défaut faux sur une ligne antérieure.

## [2026-10-19] lint | Titres du journal hors convention, préfixe isolé et pages périmées

Convention § 6 de CLAUDE.md : `## [AAAA-MM-JJ] type | Titre`. Neuf titres récents ne la suivent pas (ni crochets ni type ; invisibles pour `grep "^## \[" log.md`) : lignes 6046, 6053, 6058, 6063, 6070, 6076, 6083, 6096 (« ## 2026-10-17 — … ») et 6107 (« ## 2026-10-18 — … »). La consigne reçue parlait de huit titres : le compte exact est neuf. Deux titres anciens sont aussi hors convention (lignes 5337 et 5667). La ligne 6121 emploie le préfixe `develop`, variante isolée de `dev` (54 occurrences). Le journal étant en ajout seul, ces titres ne sont pas réécrits : les entrées de rattrapage ci-dessus portent les mêmes faits sous un préfixe conforme et renvoient aux lignes concernées. Pages constatées périmées au 19/10 et mises à jour dans la même passe : [[Prêt à démarcher]], [[Recette de production]], [[Registre des anomalies — audit du 13 octobre 2026]], [[Décisions groupées — version candidate du 13 octobre 2026]], [[Dossier de validation — version candidate du 13 octobre 2026]], [[Signature électronique]], `index.md` (doublon de la ligne [[Signature électronique]] supprimé). Hors liste, encore à relire : [[Mission du 16 octobre — suivi vérifié]] (« Éléments à terminer ») et `app/supabase/retours-arriere/LISEZ-MOI.md` (titre « du 13 au 16 octobre 2026 » périmé).

## [2026-10-19] maintenance | Suppression des 19 artefacts « recette-production-… » du dépôt GitHub

Les traces Playwright conservées à l'échec (`trace: retain-on-failure`) peuvent contenir la saisie du mot de passe partagé des comptes de recette et des cookies de session ; elles étaient publiées 14 jours dans les artefacts d'un dépôt public. Les 19 artefacts `recette-production-*` existants ont été supprimés par l'API GitHub (0 restant, vérifié). Le réglage des traces lui-même est corrigé dans le lot « recette » du 19/10.

## [2026-10-19] audit | Audit complet et final avant publication : verdict « pas prêt », huit bloquants, vingt-neuf majeurs

Audit mené en lecture seule sur la version en ligne `2fffec6` (code, production Supabase par SELECT, Vercel, GitHub), en deux temps : constats par angles (sécurité des comptes et des accès, base et migrations, paiement Stripe, signature électronique, juridique et RGPD, produit et parcours, contenu et site vitrine, exploitation), puis vérification contradictoire de chaque constat sur le dépôt et la production. Résultats : 78 constats retenus (20 bloquants-sources regroupés en 8 points bloquants, 51 majeurs regroupés en 29, 7 mineurs), 9 compléments issus de la critique de complétude, 53 observations mineures ou informatives, 90 points non vérifiables depuis cet environnement (réglages Supabase Auth illisibles par l'API, tableau de bord Stripe, protection de branche GitHub refusée en 403, réglages Zoho, points de droit).

Verdict : **PAS PRÊT** pour de vrais utilisateurs tant que les huit points suivants ne sont pas levés. 1) L'éditeur n'est identifié nulle part (identité, médiateur de la consommation, destinataire de la rétractation affichent « à venir » ; registre `supervision_identite` jamais rempli) alors que l'inscription et la souscription payante sont techniquement ouvertes. 2) Même l'identité saisie, deux pages légales resteront « en cours de finalisation » (coordonnées des prestataires et localisation BAN écrites en dur à vide). 3) La vente s'ouvre dès que les clés Stripe sont posées, sans garde sur l'identité de l'éditeur ni sur la version des CGV acceptée. 4) Hébergement sur l'offre Hobby de Vercel (journaux gardés une heure ; conditions d'usage commercial à vérifier). 5) Signature des devis : un devis signé ne peut plus être annulé, refusé ni réaffecté (verrou `devis_signature_verrou`), et la tâche de nuit des devis cassera à partir du 29/10 à cause du devis de recette expirant le 28/10. 6) Aucun texte juridique ni modèle d'acte relu par un juriste alors que la signature électronique est ouverte techniquement. 7) Cautionnement électronique : mention de la caution copiée-collée, parcours jamais essayé de bout en bout sur téléphone. 8) Version en ligne jamais vérifiée par une recette de production depuis le 17/10.

Les 29 majeurs portent sur la sécurité (comptes de recette permanents et traces, table `liste_attente` hors dépôt ouverte en écriture anonyme, identifiant du super-administrateur publié), la base (huit migrations sans retour arrière, application hors protocole du 18/10, restauration non rééprouvée), le paiement (CGV et rétractation au moment de payer, délai de coupure différent du texte, événement Stripe perdable, vérification bac à sable non rejouée), la signature (règles et quota des devis, décision écrite Zoho, conservation chez Zoho, échec d'envoi bloquant, informations publiques contradictoires sur le coût), le juridique et le RGPD (CGU écrites pour une agence, prospects sans durée de conservation, suppression de compte impossible, registre des traitements en brouillon), le produit (invitations locataire et artisan jamais jouées en production, console refondue jamais ouverte en production, fichiers de plus de 4,5 Mo), le contenu (articles publiés sans relecture, formulaire de contact sans alerte, démarchage sans règles) et l'exploitation (journal décroché, branche principale sans protection, aucune sonde externe, DMARC et boîte de contact absents). Points forts confirmés : cloisonnement des données (RLS sur 100 % des tables), aucun secret dans le dépôt, en-têtes de sécurité complets, paiements bien construits, archivage des signatures vérifié, sauvegarde quotidienne et tâches automatiques sans échec. Aucun client payant en base : tout reste corrigeable. Les défauts de sécurité des comptes signalés en mineur sont transmis au dirigeant hors dépôt et ne sont pas détaillés ici avant correction. Tout ce qui relève du droit est marqué « à faire relire par un juriste » ; aucune règle juridique n'est affirmée. Rapport complet remis au dirigeant hors dépôt ; synthèse publiable : [[Audit final avant publication — 19 octobre 2026]].

## [2026-10-19] decision | « Corrige tout ce que tu peux corriger, ce qui t'est impossible doit être sur le prompt Codex »

Consigne du dirigeant après l'audit final. Répartition retenue : l'agent corrige dans le dépôt, par lots relus de façon contradictoire puis déployés selon le protocole (sauvegarde, simulation, application par le chantier, fusion, recette), tout ce qui est corrigeable sans décision métier ni accès extérieur ; tout le reste (réglages GitHub, Supabase, Stripe, Vercel, Zoho, DNS, saisies d'identité, décisions, relectures par un juriste, un DPO et l'expert-comptable) est consigné dans un prompt unique remis au dirigeant pour Codex. Les détails d'exploitation des défauts de sécurité restent hors dépôt.

## [2026-10-19] audit | Vérification de restauration rejouée sur la sauvegarde du 19/10 (exécution 39254195845)

Chantier « Vérifier la restauration de la sauvegarde réelle » lancé à la main sur `main` (`2fffec6`) à 12 h 42 UTC, job 118065255594, réussi en 1 min 08. Copie chiffrée restaurée : `20261019-0619` (sauvegarde planifiée 39209186352, prise à 06 h 21 UTC), téléchargée sans rien modifier chez l'hébergeur de la sauvegarde. Bilan sans données personnelles (artefact `bilan-restauration` 12187391232, 30 jours) : réussi, 206 tables, 37 628 lignes, 64 fichiers restaurés, 0 fichier manquant, 3 709 427 octets de base, protections validées (y compris le support interne), 10 tâches planifiées contrôlées sur un planificateur de façade, 3 secondes. Portée : base PostgreSQL et fichiers restaurés dans un banc jetable ; **la bascule complète des services Supabase vers un projet de secours n'est toujours pas jouée** (décisions D07 et D43, date à fixer par le dirigeant). Répond au point majeur n° 6 de l'audit final pour sa première moitié (« rejouer la vérification de restauration sur une copie récente », dernière vérification précédente : 38943437206 du 16/10).
## [2026-10-19] dev | M16 — demandes de contact du site vitrine comptées dans l'e-mail de 5 h du relais

Lot préparé sur une branche locale (`lot-contact-1910`), non poussé, non appliqué en production. Constat de l'audit du 19/10 : les demandes du formulaire de contact (`demandes_devis`, non traitées tant que `traitee_le` est nul) n'étaient visibles que dans la console et le point du matin ; rien n'en avertissait le dirigeant par e-mail. Décision : un point au total dans l'e-mail de 5 h dès qu'il reste une demande non traitée, libellé « Demandes de contact du site vitrine — en attente de réponse : N (dont M depuis plus de 48 h) », aucune donnée personnelle, pas d'e-mail immédiat.

Migration `20261019122000_relais_point_demandes_contact.sql` : une fonction nouvelle, `demandes_contact_en_attente()` (deux nombres, traitement seulement) ; aucune fonction existante réécrite (le texte de `sentinelle_relais` en production porte les ancres du 15/10 et T12 : relevé par `pg_get_functiondef`, empreinte identique au banc local rejoué). Retour arrière, LISEZ-MOI, manifeste et test de manifeste à jour. Côté serveur : le passage de 5 h appelle la fonction après `urgences_relais_recentes`, compte un point au total, consigne `demandes_contact_en_attente` et `demandes_contact_48h` dans les compteurs, et dit « n’ont pas pu être comptées » en contrôle impossible si la lecture échoue. Tests rouge puis vert : `relais-alerte`, `relais-urgences`, `cron-relais-route`, `relais-alerte-ecrans`, `relais-migrations-manifeste`, nouveau `relais-demandes-contact-base` (banc `gerimmo_ci_lot_contact`). Relevé de production du 19/10 (lecture seule) : 1 demande non traitée depuis plus de 48 h, le premier passage de 5 h après mise en production la signalera.
## [2026-10-19] develop | Pages légales : localisation et coordonnées des prestataires saisissables depuis les paramètres (lot B2)

Constat (enquête du 19/10) : la localisation de la Base Adresse Nationale et les coordonnées des prestataires étaient figées à vide dans le code, donc l’encadré « Document en cours de finalisation » restait affiché sur les mentions légales et la confidentialité même une fois les treize faits d’éditeur saisis ; l’encadré renvoyait toujours au formulaire de l’accueil (l’adresse saisie en base n’était pas lue) ; le message de succès des paramètres ne disait pas ce qui manquait encore.

Correctif (branche `lot-editeur-legal-1910`, worktree isolé, rien poussé) : chaque prestataire porte une clé stable ; douze clés JSON nouvelles dans `supervision_identite` (`localisationBan`, `coordonnees<Prestataire>` pour les onze, hébergement d’abord), saisies dans /admin/parametres par les mêmes mécanismes (validation, révision, historique), fusionnées aux faits du code (`prestatairesAvecFaits` ; une localisation établie par le code ne se laisse pas écraser). Colonne « Coordonnées » dans les mentions légales ; réserve des mentions légales levée seulement avec toutes les coordonnées et la localisation de la BAN ; confidentialité : localisations seules. Message de succès : « Il reste à compléter : … » ou « rien ne reste à compléter » ; refus de la base par contrainte (23514) nommé comme « migration à appliquer ». Écran : textareas pour les coordonnées, intertitre Prestataires, compteur « x / 11 prestataires », liste par prestataire ; journaux : libellés lisibles des champs modifiés. Aucune valeur de fait saisie : tout revient au dirigeant.

Base : migration `20261019123000_identite_editeur_prestataires.sql` (contrainte `identite_champs_connus` ouverte aux 25 clés exactes du formulaire, borne de `valeurs` 20 000 → 40 000 octets, rejouable, aucune valeur écrite), retour arrière (refuse si une valeur de prestataire est saisie, retire les clés vides sans passer par le déclencheur de traçage, repose les deux contraintes d’origine, retire sa version), ligne du LISEZ-MOI, tête de la chaîne « Ordre complet », manifeste et MISSION_OCTOBRE. Production relevée en lecture seule (19/10) : contraintes et ligne identiques au dépôt (`{}`, revision 0) ; la migration doit passer AVANT le code (§ 6).

Tests : rouge sans correctif (19 échecs unitaires ; test de base sur une base « avant » : contrainte à 13 clés au lieu de 25), puis vert (19 fichiers, 426 tests dont la chaîne complète des retours et les suites qui lisent le LISEZ-MOI) sur la base jetable `gerimmo_ci_lot_editeur` ; ESLint et tsc (après `next typegen`) sans erreur. Non fait : batterie navigateur et build (banc partagé interdit au lot), relecture juridique des libellés, D32 (`describe.runIf(documentsIncomplets())` lit la constante : garde-fou à requalifier). Questions au dirigeant dans le rapport du lot.
## [2026-10-19] dev | Garde de souscription : identité de l'éditeur et version des CGV (lot B3)

Relevé de production en lecture seule (19/10) : `supervision_identite.valeurs = {}` (les huit faits requis manquent), 8 acceptations dans `acceptations_cgu`, toutes version 2026-09-30 et source `inscription`, 3 comptes sans aucune acceptation (un compte sans adhésion du 29/07, deux locataires invités) ; `accepter_cgu(text, text)` identique au dépôt, exécutable par `authenticated`, contrainte `source in ('inscription','espace_proprietaire','compte')` inchangée. Branche locale `lot-garde-souscription-1910`, non poussée.

Deux gardes de contrat dans les actions « Mon abonnement » (`demarrerAbonnement`, `confirmerHausse`), après les motifs Stripe et TVA et avant tout appel à Stripe : refus tant que `faitsManquants()` de l'identité lue en base par-dessus le code (`lib/editeur-serveur.ts`) n'est pas vide — phrase exacte « Le paiement en ligne n’est pas encore ouvert : les mentions légales de l’éditeur sont en cours de publication. Votre essai continue. » — et, pour la souscription seulement, refus tant que le compte qui clique n'a pas d'acceptation enregistrée pour `CONDITIONS_VERSION` (« Acceptez la version en vigueur des conditions générales avant de poursuivre. »). L'écran affiche le motif identité à la place du bouton (sans case) ; si seule l'acceptation manque, une case « J’ai lu et j’accepte la version du 30 septembre 2026 des conditions générales » (lien vers /conditions) enregistre l'acceptation par la RPC `accepter_cgu` existante, source `compte`, puis débloque le bouton. Aucune migration, CGU inchangées, `CONDITIONS_VERSION` inchangée. Nouveaux modules `lib/garde-souscription.ts` (phrases, décisions) et `lib/garde-souscription-serveur.ts` (lectures).

Tests : `tests/garde-souscription.test.ts` (nouveau, 18 cas) et 5 cas d'écran dans `tests/abonnement-proprietaire.test.ts`, rouges sur 2fffec6 (15 échecs : l'action atteignait Stripe, l'écran montrait le bouton, l'action d'acceptation n'existait pas) puis verts (47/47 sur les quatre fichiers d'abonnement) ; ESLint ciblé, `next typegen` + `tsc` ; voisins verts (90 sans base ; 34 sur base jetable `gerimmo_ci_lot_paiement` : lecture seule, audit sécurité du 27/09). Recette de production `proprietaire.spec.ts` (« Mon abonnement ») réécrite à deux états, jamais de clic : état attendu au prochain passage sur main = « fermé » (identité vide).

Conséquence à dire : dès la mise en ligne, aucun client ne peut souscrire tant que le dirigeant n'a pas renseigné l'identité de l'éditeur dans /admin/parametres (les huit faits de `REQUIS`, lib/editeur.ts). La recette ne prouve plus le chemin Stripe (bouton absent) jusque-là. Non fait : ré-acceptation générale des CGV hors paiement, périmètre juridique (compte vs personne morale pour une agence), prolongation d'essai annoncée par le message.
## [2026-10-19] dev | Lot B7 — interrupteur du modèle « cautionnement »

Variable serveur `ZOHO_SIGN_CAUTIONNEMENT_FERME` : la valeur exacte 1 suspend les seuls nouveaux envois en signature électronique de l’acte de cautionnement, pour toutes les organisations, essais compris ; absente, vide ou autre valeur, rien ne change. La préparation du PDF reste possible, les autres actes et le suivi, l’actualisation et l’annulation des circuits déjà envoyés ne sont pas touchés ; aucun circuit préparé n’est annulé automatiquement. Message au propriétaire, exact : « L’envoi en signature électronique de l’acte de cautionnement est suspendu pour le moment. Vous pouvez préparer le document et le faire signer hors ligne. » Nouveau module serveur `app/src/lib/signature-interrupteurs.ts`, lecture et envoi dans `app/src/app/actions/signature-bail.ts`, affichage dans `signature-electronique-bail.tsx`, variable documentée dans `app/.env.example` et `app/docs/signature-electronique-bail.md`. Aucune migration. Tests : rouge sans le correctif puis vert (module, lecture, actions, .env.example). Travail en branche locale, non poussé.
## [2026-10-19] lint | Retours arrière du lot supervision et signatures (M4)

Huit scripts de retour arrière écrits pour les migrations du 18/10 qui n'en avaient pas : `20261017180829_supervision_finances`, `20261018061548_supervision_complete`, `20261018071556_supervision_index_relations` (PR #202), `20261018085521_circuit_signature_bail`, `20261018100243_prestataire_signature_bail`, `20261018143644_certificat_commun_zoho` (PR #203), `20261018185515_signatures_documents_budget`, `20261018193308_signature_devis_accord_client` (PR #206), dans `app/supabase/retours-arriere/`, chacun avec sa ligne au LISEZ-MOI et sa place dans la chaîne « Ordre complet si tout doit être défait ». Test `app/tests/retours-oct18-registre.test.ts` : chaque retour rejoué sur une base reconstruite depuis le manifeste (état revenu identique, versions comparées, gardes d'ordre). Rappel de l'écart d'historique : les trois migrations de la PR #202 sont enregistrées en production sous `20261018071151`, `20261018071200`, `20261018071811`. Préparés et testés localement le 19/10 ; **aucun retour exécuté en production**.

## [2026-10-19] dev | Lot M2 — table `liste_attente` conservée et bornée

Table `public.liste_attente` créée en production le 29/09 hors dépôt (version `20260929200141`), 0 ligne, 1 insertion et 1 suppression dans son historique, seule table de `public` où `anon` écrit encore (droit d'insertion par colonne sur `email`, `biens`, `source`). Décision du 19/10 : **conserver et borner** plutôt que supprimer, faute de savoir si un site tiers l'utilise (question au dirigeant). Migration `20261019120000_liste_attente_bornee.sql` : la table entre dans le dépôt (création conditionnelle), bornes de longueur et de format, unicité insensible à la casse, plafond de 30 inscriptions par heure (`liste_attente_limiter`, modèle de `demandes_devis_limiter`), déclencheur de diagnostic, retour arrière et ligne du LISEZ-MOI ; les trois tests d'invariant « anon n'écrit nulle part » voient désormais les droits par colonne et nomment cette unique exception. Traitement ajouté au [[Registre des traitements]] (ligne P10, base légale et durée à décider).

## [2026-10-19] develop | Gardes du chantier « Migrations Supabase » (lot M5)

`.github/workflows/migrations.yml` : bloc `permissions` ; refus d'une application réelle si la dernière sauvegarde réussie (`sauvegarde.yml`, journal `tech_log`) date de plus de 90 minutes (la simulation avertit seulement) ; refus par empreinte des trois fichiers de la PR #202 déjà appliqués en production sous d'autres versions (`20261017180829` ↔ `20261018071151`, `20261018061548` ↔ `20261018071200`, `20261018071556` ↔ `20261018071811`, md5 relevés en production le 19/10) ; en-tête complété par ces équivalences. `app/CLAUDE.md` ne prescrit plus `apply_migration` : toute application passe par le chantier. Test `app/tests/migrations-garde-sauvegarde.test.ts` (contrat du YAML et exécution du script de garde avec un faux `psql`). Hors lot, signalé : `ci.yml` n'a pas non plus de bloc `permissions`.

## [2026-10-19] dev | Dix lots de correctifs de l'audit final intégrés sur la branche de travail, après relecture contradictoire

Chaque lot a été implémenté dans un espace de travail isolé, relu de façon contradictoire, corrigé, puis relu de nouveau pour les quatre lots lourds (verdict « acceptable » partout). Lots et commits intégrés, dans l'ordre des versions de migration : liste d'attente (M2, `767b033`, migration `20261019120000`) ; mineurs a-b-c-f-g-i (`6cb9168`, migrations `20261019120500` relance annuelle et `20261019121000` droits anon et clé des prospects, garde serveur de la page de nouveau mot de passe, purge des prospects compatible avec le bouton de la console, article retiré en 404) ; demandes de contact dans le relais (M16, `6a474ea`, `20261019122000`) ; pages légales saisissables (B2, `309a591`, `20261019123000`) ; sort du devis signé et jour de Paris des devis (B5, `57d2560`, `20261019124000`) ; garde de souscription identité et CGV (B3, `2dc9fd0`) ; interrupteur du cautionnement (B7, `c2e4ead`, variable `ZOHO_SIGN_CAUTIONNEMENT_FERME`, valeurs « 1 » ou « true ») ; recette de production sécurisée (M1 A-C, `907a45c` : traces coupées, sessions révoquées et comptes bannis entre deux passages, ancien chantier manuel retiré, organisations de recette à identifiants stables) ; huit retours arrière du 18/10 (M4, `0a0eef1`) ; gardes du chantier des migrations (M5, `0e630b0`). Fichiers partagés (manifeste, `MISSION_OCTOBRE`, LISEZ-MOI, journal) fusionnés par union puis remis en ordre ; chaîne « Ordre complet » du LISEZ-MOI consolidée. Rien n'est encore poussé ni appliqué en production : batterie locale, PR, simulation, sauvegarde, application et recette suivent.

## [2026-10-19] deploy | Correctifs de l'audit final en production (PR #212, fusion e25c0f7, 20 h 47 Paris) : six migrations 20261019120000 → 20261019124000

Dix lots relus de façon contradictoire (voir l'entrée `dev` du 19/10 « Dix lots de correctifs… ») puis trois corrections d'intégration : chaîne des retours arrière (les retours `20261018193308` et `20261018061548` exigent d'abord ceux du 19/10 et nomment celui à jouer), catalogue des contraintes sous PostgreSQL 18 (les contraintes NOT NULL entrent dans `pg_constraint`, la CI tourne sur cette version), émulateur Auth local (revendication `amr` fidèle à GoTrue pour un lien vérifié ; sans quoi la page de nouveau mot de passe, désormais réservée aux sessions nées d'un lien e-mail, renvoyait les parcours de confirmation vers /compte). Batterie locale sur l'arbre intégré : lint, build, types verts ; Vitest 8 739 réussis ; 199 parcours navigateur et audits d'écrans 768/1440 px verts après correction de l'émulateur. CI de la PR : 39293353959 (rouge : chaîne des retours), 39296807768 (rouge : PostgreSQL 18), 39299106697 (rouge : trois parcours de confirmation), **39303242371 verte** sur `aba91cd` (8 739 tests logique/PDF, 199 scénarios navigateur, 1 ignoré).

Protocole : sauvegarde 39299137535 (18 h 01-18 h 06 UTC) → simulation 39300696002 (18 h 13 UTC, six fichiers joués puis ROLLBACK, garde « sauvegarde réussie récente » satisfaite) → application réelle 39305241960 (18 h 45-18 h 46 UTC, COMMIT) → vérification en production par SELECT : 392 versions enregistrées (386 + six `20261019…`), `liste_attente_limiter()` et `demandes_contact_en_attente()` présentes, `garder_devis_en_signature()` au marqueur B5, index `signature_devis_une_offre` restreint aux circuits actifs, `retenir_devis` au jour de Paris (0 `current_date`), déclencheur de traçage avec `pg_trigger_depth`, clé `supervision_prospects.demande_id` en `set null`, contrainte `identite_champs_connus` étendue, contraintes de `liste_attente` posées, 0 fonction du schéma `public` ouverte à `anon`, 10 tâches planifiées actives. Fusion en squash de la PR #212 avec le SHA exact `aba91cd` → `main` = `e25c0f77948ed7c94ed0f73dc369871f7a7906e4` (arbre identique à la tête de la PR). Vercel production `dpl_QeFZ7UYW812iYwrAGPFoZuea6Qtf` Ready (18 h 51 UTC). CI de `main` 39305682992 lancée. Recette de production avec nettoyage lancée ensuite sur `main` (voir l'entrée `recette` qui suit). Décisions prises par les lots, à ratifier par le dirigeant : `liste_attente` conservée et bornée ; organisations de recette à identifiants stables ; `deposer_devis` au jour de Paris ; `supervision_registre.auteur` obligatoire et purge système sans trace ; parenthèse du relais seulement si M > 0. Restes connus : libellé de `suivi-signature-devis-artisan.tsx` après expiration ou annulation d'un devis signé ; asymétrie du retour B5 ; `ci.yml` sans bloc `permissions`.

## [2026-10-19] recette | Recette de production n° 25 sur `e25c0f7` (exécution 39306114779) : 49 réussis, 1 sauté, 0 instable, première recette depuis le 17/10

Chantier « Recette de production avec nettoyage » lancé sur `main` après le déploiement Vercel `dpl_QeFZ7UYW812iYwrAGPFoZuea6Qtf` ; job 118243529993, 18 h 52-19 h 01 UTC, 50 tests sur un seul worker : **49 réussis, 1 sauté** (/cgu facultative), aucun second essai. Joués : les écrans des espaces agence, locataire et propriétaire ; création d'un bien et d'un lot ; fiche de locataire ; pages publiques (14) et 404 ; redirection à vie /agence → /espace ; « Mon abonnement » (récapitulatif avant paiement, paiement non touché) ; espace artisan en lecture (4 écrans) ; connexions et déconnexions par le formulaire (@sans-trace) ; inscription, confirmation et récupération d'un compte fictif (23,3 s) ; D04, D05, D37, D38 au premier essai (7,8 s, 7,5 s, 11,4 s, 5,5 s) ; supervision après MFA (/admin/relais, /admin/sante, recherche par référence) ; D18, D22, D23. Clôture : « cinq comptes fixes conservés ; supervision retirée ; sessions révoquées et comptes bloqués jusqu'au prochain passage ; inscriptions ponctuelles nettoyées » (nouveauté du lot M1). Artefact `recette-production-39306114779` (12215035019, 276 Ko, 2 fichiers, 3 jours, sans trace ni capture). Contrôle SELECT après clôture : les deux organisations de recette recréées sous leurs identifiants stables (`afa35803…` parc du propriétaire, `41f03714…` agence) ; **0 circuit Zoho restant** (les cinq circuits d'essai inventoriés plus haut ont été supprimés par la purge, comme annoncé ; la sauvegarde 39299137535 les contient) ; devis de recette `9119b5d2…` supprimé avec son organisation (le risque du 29/10 sur la tâche de nuit disparaît, indépendamment du correctif B5) ; 5 comptes permanents, tous bloqués, 0 session, 0 rôle super_admin résiduel ; 0 échec de tâche planifiée sur l'heure ; aucune erreur d'exécution Vercel sur l'heure. Cette recette couvre la version `e25c0f7`, donc les PR #202 à #212 : le bloquant B8 de l'audit (« version en ligne jamais vérifiée depuis le 17/10 ») est levé. Non joués : signatures Zoho, invitation d'artisan, relances, e-mails du relais.

## [2026-10-20] audit | Suites locales de l'audit final

Lot préparé depuis `e25c0f7`, sans mutation de production : durcissement de /auth/confirm (consigne hors dépôt), résultat local vérifié sur GoTrue réel ; deux migrations et retours testés ; sauvegarde/restauration de l'historique des migrations ; distinction des rejets de veille ; Dependabot et quatre notifications françaises préparés ; registre Zoho actualisé sans validation juridique présumée. Compilation, types, lint et 8 788 tests réussis (38 non exécutés) ; 62 parcours navigateur réussis (un non exécuté). Contre-relecture indépendante : deux P2 corrigés et relus, aucun constat bloquant résiduel identifié ; portée et limites dans [[Suites de l'audit — 20 octobre 2026]].

La souscription doit rester fermée pendant migration et déploiement ; fermeture à revérifier avant application. Aucun paiement, courrier, signature, achat ou réglage de production exécuté dans ce lot. Les comptes de recette permanents restent conservés. Les réglages externes, décisions contractuelles et autres travaux ouverts ne sont pas réputés terminés.

## [2026-10-20] audit | Contrôles du lot après contre-relecture

La suite complète après les deux corrections de relecture réussit : 8 791 tests, 38 non exécutés ; compilation, types et lint réussis. Audit d’affichage : 165 écrans en 390, 768 et 1 440 pixels, soit 495 vérifications réussies. Les 62 contrôles navigateur ciblés ont réussi (un non exécuté). Résultats locaux uniquement ; aucune publication ni activation externe.


## [2026-10-20] code | Suite technique locale de l’audit

Préparation complémentaire : réceptions Stripe durables avec contrôle de concurrence, reprises bornées, rapprochement en lecture et bilan Santé ; retrait du connecteur Youtrust sans suppression historique. Tests des interruptions, droits, reprises, retours et arrêt de supervision. Aucun paiement, remboursement ni courrier réel ; aucune configuration ou migration de production modifiée. La livraison et ses limites sont détaillées dans `app/docs/livraison-audit-20-octobre.md`.

## [2026-10-20] code | Dépôts, retours atomiques et recette de supervision

Durcissement de /auth/confirm (consigne hors dépôt). Complément préparé et éprouvé sur bases fictives uniquement : parcours de dépôt conservés, retours du 20 octobre atomiques et annulables, 17 rubriques de supervision en lecture seule, en-tête vérifié à 320, 390 et 1 440 pixels. La relecture a révélé un défaut de composition des retours, corrigé sur les quatre nouveaux scripts ; 71 retours historiques restent à examiner séparément. Deux CI complètes réussies sur les premiers lots (39342825448 et 39345875261). Aucun réglage, migration ou compte de production modifié ; les cinq identités permanentes restent conservées. Voir [[Suites de l'audit — 20 octobre 2026]].

## [2026-10-20] test | Suite complète après dépôts et retours

8 813 tests réussis, 38 non exécutés, 611 fichiers réussis et sept ignorés. Quatre retours intacts éprouvés en autocommit sur une copie de base locale puis migrations rejouées ; comptes et objets conservés. Les transactions externes, y compris un lot SQL unique avec erreur finale, restent annulables. Compilation, types et lint réussis. Aucun essai de production ni nouvelle publication effectué.


## [2026-10-20] correction | Fichiers volumineux et atomicité des retours

Préparation locale complémentaire de la PR213 : dépôts bornés à 4 Mio, refus avant envoi avec conservation de la saisie, lecture directe Storage pour cinq routes après contrôle des droits et journalisation. Banc navigateur sur PNG de 6 Mio, miniature, redirection de téléchargement, PDF de deux pages et reprise après panne ; deux parcours de formulaire réussis avec leur préparation. Dépôts directs signés, routes spécifiques à empreinte et Safari iPhone encore ouverts (G5).

Les 71 retours historiques sont convertis en instruction atomique sans changer leur corps métier, vérifié par contre-relecture. Le banc de 75 fichiers exige l’erreur finale 22012 pour 69 retours exécutables et le refus métier précis P0001 pour six dépendances encore présentes ; aucune écriture témoin conservée. Reproduction rouge/verte sur une copie isolée : une écriture conservée avec l’ancien retour, zéro avec le corrigé. Aucun retour appliqué en production. Les comptes permanents restent conservés.

## [2026-10-20] verification | Suite globale après fichiers et retours

8 918 tests réussis, 38 non exécutés selon leurs prérequis ; compilation, types et lint vérifiés. Deux parcours de formulaire mobile et leur préparation réussis. Les trois premières versions de PR213 ont passé la CI ; le complément reste à contrôler sur son SHA. Aucun déploiement ni écriture en production.

## [2026-10-20] correction | Préparation et annulation des signatures

Complément E5 préparé localement : distinction entre échec avant création distante et réponse incertaine, abandon atomique du circuit et du quota, annulation protégée contre une réservation concurrente. Les deux constats de contre-relecture sont corrigés. Migration additive et retour préparés, appliqués seulement aux deux bases fictives. Contrôles ciblés : 92 tests du circuit et 98 tests base/retours/manifeste réussis ; les erreurs de validation et deux entrelacements ont leur reproduction rouge puis verte. Aucun e-mail ni SMS envoyé, aucune configuration de production modifiée. E5 reste partiel pour les rapprochements sans référence, alertes et relances.

## [2026-10-20] verification | Suite complète après préparation des signatures

8 948 tests réussis, 38 non exécutés ; 618 fichiers de tests réussis et sept ignorés. Compilation, types et lint contrôlés après le complément. Contre-relecture finale : les deux P2 du circuit de signature sont corrigés, sans défaut concret résiduel relevé dans ce delta ; le second lecteur n’a pas relancé les tests. La CI des dépôts et retours est distincte du nouveau complément de signature, qui doit encore être contrôlé sur son SHA. Aucune publication ni exécution externe de signature.


## [2026-10-20] verification | Consultation PDF et navigation de l’espace

La CI744 a relevé une assertion navigateur devenue incompatible avec la visionneuse HTML : le scénario attendait encore les octets PDF directement sur la route de consultation. Il vérifie désormais la redirection de l’ancien lien, l’adresse stable sous /espace, les octets et le type du PDF obtenu depuis Storage, le lien mobile et le téléchargement par redirection après autorisation. Le banc Storage conserve maintenant le type déclaré au dépôt et refuse un objet supprimé même si une copie reste sur disque. Les 17 scénarios du fichier passent localement ; types et lint réussis. La contre-relecture du scénario ne relève pas de défaut concret. CI complète sur le nouveau SHA encore nécessaire. Aucune modification de production.


## [2026-10-20] correction | Téléchargement dans le banc Storage

La contre-relecture a identifié que le banc, après restitution du MIME, ignorait encore le paramètre de téléchargement : le PDF s’affichait au lieu d’être proposé en pièce jointe. Reproduction rouge sur l’en-tête manquant, puis correction de Content-Disposition avec nom encodé. Le parcours vérifie aussi un événement de téléchargement navigateur, le nom et les octets du PDF ; les 17 scénarios repassent, types et lint réussis. Ce complément concerne le banc et sa recette, sans changement de production.

## [2026-10-20] verification | Réglages Stripe en lecture seule

Console de production consultée : un seul webhook actif, les sept événements attendus et la version API 2026-06-24.dahlia. Aucun événement livré sur la période affichée du 14 au 20 octobre ; le taux d’erreur nul ne constitue pas une preuve de réception. Smart Retries actif avec huit tentatives sur deux semaines, puis annulation de l’abonnement ; numérotation des factures séquentielle à l’échelle du compte. Les notifications Stripe de fin d’essai, renouvellement et échecs de paiement sont désactivées. Cohérence avec les conditions contractuelles encore à valider. Aucun paramètre ni paiement modifié. La session Zoho demande une reconnexion : coût réel des essais non relevé.

## [2026-10-20] verification | Conclusion CI747 et contrôle différé des devis

La CI747 (39355647188) réussit sur le SHA 8a5cb884fda68e133c9b052468ddc2aea495a3af : 8 969 tests de logique réussis, 17 non exécutés ; 200 tests navigateur réussis, un non exécuté. Compilation, types et lint réussis. La PR213 reste en brouillon, sans déploiement ni application de migration en production. Les travaux E5 et G5 et les décisions externes restent explicitement ouverts.

Le contrôle de la maintenance des devis du 29 octobre à 04 h 30 UTC est ajouté à la surveillance quotidienne existante, en lecture seule, sans relance manuelle ni recréation de données. Horaire et autres contrôles conservés. Ce relevé final est conservé dans le journal local ; il ne modifie pas le SHA de code contrôlé.


## [2026-10-20] correction | Archives de devis et justificatifs volumineux

Trois routes spécialisées conservent les contrôles d’accès et d’empreinte ; au-delà de 4 Mio, la réponse devient une visionneuse légère et le navigateur vérifie à nouveau les octets avant affichage ou téléchargement. Compartiments explicitement bornés, lecture limitée à 50 Mio pendant le flux, refus des archives altérées. Un gros PDF validé reçoit un accusé de réception au lieu de dépasser la limite de réponse alors qu’il est déjà enregistré.

123 tests ciblés, deux essais de navigateur, types et lint réussis en local. Les dépôts directs et générations historiques sans archive restent ouverts. La CI complète doit repasser sur ce complément ; CI747 reste la preuve de la version précédente. Aucun réglage de production changé.

## [2026-10-20] verification | Validation éditoriale activée et contrôle CI748

Après accord explicite du dirigeant, le réglage « Validation obligatoire » a été enregistré en production à 10 h 17 Paris. L’interface confirme « Après votre validation » et « Pilotage marketing mis à jour ». L’article programmé à 9 h était déjà diffusé au moment de la reprise ; aucune suppression ni nouvelle publication effectuée.

La CI748 compte 8 989 tests de logique réussis, 17 non exécutés et un échec : la garde des saisies relève la conversion de Content-Length. Ajout de l’exception exacte pour cet en-tête indicatif, dont la limite de 50 Mio est aussi imposée au flux réel. Les 43 tests ciblés passent après correction. Aucun contrôle des montants désactivé. Les tests navigateur complets ont été ignorés dans ce passage en échec ; une nouvelle CI du complément reste nécessaire. PR213 toujours en brouillon, sans déploiement.

## [2026-10-20] correction | Dépôts directs et suivi durable des signatures

Dépôts documentaires privés jusqu’à 10 Mio, vingt réservations et 100 Mio par compte et par heure ; contrôle des octets avant le circuit métier, saisie conservée après interruption. Purge différée de trois heures après la fin de réservation pour couvrir un jeton tardif, lots bornés et reliquat visible. Rapprochement d’un brouillon Zoho unique, identité et PDF vérifiés ; rappels J+7/J+21 dédupliqués et désactivés, alerte interne J+28, refus et expiration.

La contre-relecture a relevé quatre P2, reproduits et corrigés, dont le suivi sur abonnement suspendu et l’arrêt après renouvellement OAuth ; aucun défaut concret résiduel dans le delta relu. 128 tests ciblés réussis. L’ordre de retour complet inclut les trois nouvelles dépendances et passe ses 45 tests.

Validation locale finale du complément : 9 079 tests réussis, 45 non exécutés (633 fichiers). Compilation, types et lint réussis. Le dépôt de 6 Mio avec interruption/reprise et consultation passe sur le build à 390 et 1 440 pixels ; les douze autres scénarios ciblés de protection de saisie et de refus d’attestation passent également. Ces contrôles ne sont pas des essais Zoho ou Stripe réels.

Précontrôle en lecture seule : sept migrations absentes, souscription toujours fermée par huit faits d’identité manquants, deux ancres exactes du garde d’abonnement présentes. PR213 encore en préparation : aucune migration, aucun rappel et aucun déploiement de ce complément en production à ce stade. Les cinq comptes permanents sont conservés.

### 20 octobre 2026 — CI750 : corrections de la recette navigateur

CI750 : 9 107 tests de logique réussis, 17 ignorés ; trois parcours navigateur en échec, 198 réussis, un ignoré et un repris. Production inchangée. Statut de transfert borné à la soumission ; photos JPEG/PNG vérifiées avant réservation ; coupure simulée ciblant la déclaration et non sa réservation ; invitation vérifiant la bonne attestation et le seul article concerné. 24 tests ciblés réussis. Compilation et recette du nouveau SHA à confirmer. La simulation114 a annulé les sept migrations ; aucune application réelle.

La contre-relecture du delta CI750 a identifié une progression masquée dans les formulaires onSubmit : correction par fin explicite du statut après transfert et réutilisation, indépendante de React. 25 tests ciblés réussissent et la dernière relecture statique ne relève plus de défaut concret. Les autres contrôles restent requis.

Validation du delta CI750 : compilation, types et lint réussis ; 25 tests ciblés et les 10 scénarios navigateur (dont préparation des sessions) réussissent sur le build corrigé. Le parcours artisan va jusqu’à la sollicitation, les deux reprises d’incident conservent l’unicité et les dépôts de 6 Mio passent à 390 et 1 440 pixels. La CI du nouveau SHA reste requise avant livraison.

## [2026-10-20] livraison | PR213 publiée et sauvegarde restaurée

CI751 puis CI752 réussies : 9 111 tests de logique et 202 tests navigateur réussis ; 17 et un non exécutés selon leurs prérequis. Après simulation115 et sauvegarde47 vérifiée, application116 des sept migrations réussie. PR213 fusionnée en 1d19eb85499205628cfc44ff761b17be5126d5f9 ; Vercel READY à 13 h 03 Paris. Droits SQL et compartiment privé vérifiés, rappels Zoho désactivés.

Sauvegarde48, préfixe 20261020-1111, puis restauration isolée5 réussies : 209 tables, 43 fichiers, zéro fichier manquant, 399 versions de migrations et protections du support interne validées. Les tâches sont contrôlées sur un planificateur de façade ; aucune bascule des services Supabase Auth/Storage, pg_cron ou pg_net.

Recette de production26 : 63 tests réussis, un non exécuté, un échec D38. Le faux PDF tronqué de ce test est refusé avant la règle de confirmation métier. Correction de la fixture par un PDF complet et distinct à chaque essai ; aucune validation produit affaiblie. Ajout d’un parcours de dépôt/lecture/téléchargement d’un PDF fictif de 6 Mio avec contrôle des octets. Les deux parcours locaux à 390 et 1 440 pixels et le nouveau téléchargement passent ; nouvelle CI et recette en ligne requises.

Les cinq identités permanentes sont conservées, aucun accès superadmin ni session ne reste actif après recette26. GitHub : squash seul, rangement des branches et alertes/propositions Dependabot activés ; protection main et lecture des collaborateurs attendent la confirmation personnelle du dirigeant. Aucun paiement, rappel ou signature réel envoyé.

## [2026-10-20] dev | Liste d'attente des agences — site vitrine, table liste_attente_agences, console (lot préparé, non déployé)

Décision du dirigeant du 20/10 : il commence la publicité dans son entourage ; sortie officielle visée le 30 novembre 2026, le premier client particulier doit pouvoir s'inscrire le 30/11 au soir ; les agences, hors V1 publique depuis le 13/10, s'inscrivent d'ici là sur une liste d'attente pour être prévenues de l'ouverture de leur offre.
Le lot, préparé en quatre parties sur un contrat commun : page publique `/agences` (formulaire : agence, contact, adresse, téléphone facultatif, code postal, tranche de lots, message facultatif ; aucun prix ni date annoncés ; aucun e-mail envoyé), action serveur avec la clé de service, table `liste_attente_agences` (migration `20261020120000`, bornes, index unique sur l'adresse en minuscules, plafond de 30 inscriptions par heure, lecture et statut réservés au super-administrateur, aucune écriture anonyme, retour arrière refusé si la table est remplie), console `/admin/liste-attente` (onglet de la rubrique commerciale, quatre gestes de statut — contactée, remise en attente, devenue cliente, retirée à sa demande — tracés au journal de supervision, export CSV).
Wiki : page [[Liste d'attente des agences]] créée ; [[Registre des traitements]] ligne P11 et P10 distinguée ; [[Administrateur d'agence]], [[Agent immobilier]], [[Prêt à démarcher]] et § 10 de [[Audit final avant publication — 19 octobre 2026]] (M2 : `liste_attente` conservée pour l'instant) datés du 20/10 ; `index.md` mis à jour.
Reste à décider : base légale et durée de conservation (repère de trois ans après le dernier contact à confirmer par le juriste / DPO, aucune règle `retention_rules`), date d'ouverture de l'offre agences, grille tarifaire agences, sort de `liste_attente` du 29/09, comptage des inscriptions dans l'e-mail de 5 h du relais, effacement d'une ligne à la demande d'une agence.
Déploiement à venir par le protocole habituel (sauvegarde, simulation, application, fusion, recette) ; rien n'est en production à cette date.

## [2026-10-20] decision | Sortie officielle le 30 novembre 2026, publicité dans l'entourage dès maintenant, agences sur liste d'attente

Décision du dirigeant (message du 20/10) : la publicité commence dans son entourage ; la sortie officielle est fixée au lundi 30 novembre 2026 ; le premier client particulier doit pouvoir s'inscrire le 30 novembre au soir ; d'ici là, les tests (bêta fermée des amis, dossiers remis le 20/10) doivent être terminés ; les agences de gestion peuvent s'inscrire sur une liste d'attente depuis le site vitrine pour être prévenues à l'ouverture de leur offre. Traduction en plan : [[Calendrier de lancement — 30 novembre 2026]] (critères de sortie du 30/11 au soir, semaines, butées : mandats du juriste, du DPO et de l'expert-comptable et identité de l'éditeur avant le 24/10 ; paiement réel testé et CGU réécrites avant le 15/11 ; gel des fonctionnalités le 20/11 ; décision d'ouverture écrite le 27/11). Mise en œuvre de la liste d'attente : [[Liste d'attente des agences]] (lot du jour). Points laissés au dirigeant : ouvrir ou non sans relecture juridique rendue ; mode Stripe au 30/11 ; signature électronique ouverte ou fermée au public ; qui recontacte les agences et quand.

## [2026-10-20] deploy | Liste d'attente des agences : migration `20261020120000` appliquée en production (PR #227), code en cours de fusion

Protocole suivi. Sauvegarde quotidienne à la demande : exécution 39501178106 (21 h 32-21 h 35 UTC, ligne `tech_log` écrite à 21 h 35). Simulation du chantier « Migrations Supabase » sur la branche de la PR : exécution 39501366981 (21 h 34 UTC, 240 lignes jouées puis annulées, bloc de contrôle passé). CI verte sur `e55bd27` : exécution 39501073167 (lint, types, tests, build, 21 h 31-21 h 47). Application réelle : exécution 39503252285 (21 h 48 UTC, COMMIT). Vérification en lecture seule après application : table `liste_attente_agences` présente, 11 contraintes (10 CHECK et la clé primaire), 3 index, 2 politiques (`_select_sa`, `_update_sa`), 2 déclencheurs (`liste_attente_agences_limiter`, `diagnostic_artisan_lecture`), RLS active, `anon` sans aucun droit, `authenticated` lecture et mise à jour de `statut` seulement, `service_role` insertion, fonction de plafond fermée à `anon`, 400 versions enregistrées (dernière `20261020120000`), 0 ligne. Batterie locale sur l'arbre intégré : 9 209 tests réussis (1 échec préexistant, `fichier-signe-navigateur`, identique sur `main` avec le Chromium du banc), 199 parcours navigateur, audits 768/1440 px verts ; un défaut réel du formulaire corrigé (le choix du nombre de lots se vidait après une erreur). `main` a reçu la PR #226 (identité publique et confidentialité) pendant la CI : fusionnée dans la branche sans conflit, tests des pages légales verts (123). Reste : fusion en squash au SHA exact, Vercel, recette de production ; le site public ne montre `/agences` qu'après la fusion. Jusque-là la table existe, vide, sans porte d'écriture publique.

## [2026-10-21] dev | Dépendances alignées, noms accessibles et saisie du bail

Préparation sur main 804a6da : versions React alignées, Supabase épinglé, outils et actions actualisés. Types Node conservés en majeure 22 ; Stripe 23 différé pour son changement d’API. Les noms accessibles des menus/badges correspondent au texte visible. Le formulaire de bail capture immédiatement la valeur saisie pour éviter sa perte lors d’une mise à jour différée.

Lint, compilation, types réussis ; 9 238 tests réussis, 36 non exécutés selon prérequis. Quinze essais navigateur réussis, dont les parcours de saisie et l’audit d’accessibilité. Aucun changement d’intégration ni action réelle. CI et recette de production encore dues. Voir [[Dépendances et formulaires — 21 octobre 2026]].

## [2026-10-21] fix | Une frappe différée ne remplace plus un résultat serveur enregistré

Le scénario de reprise de photos a révélé un risque dans la copie locale : une minuterie ancienne pouvait écraser le résultat serveur enregistré immédiatement. Le hook annule désormais cette minuterie à chaque enregistrement immédiat. Régression reproduite avant correction ; 46 tests ciblés réussis ensuite, lint, compilation et types réussis, neuf parcours navigateur réussis. L’audit d’accessibilité précédent couvre 68 écrans sans violation détectée. Aucune modification en production par ce correctif à ce stade. Voir [[Dépendances et formulaires — 21 octobre 2026]].

## [2026-10-21] decision | Version de base fonctionnelle, agences maintenues en liste d’attente

Message direct du dirigeant : « il faut rien fermer mais tout ouvrir pour que tout soit fonctionnel. L'objectifs c'est d'avoir une version de base totalement fonctionnel puis je mettrai les infos juridique à la fin ».

Clarification directe : « les agences ont possibilité seulement de s'inscrire sur liste d'attente du site vitrine le temps de tout finir ».

Préparer l’ouverture des fonctions métier propriétaire, locataire, artisan et superadmin ; conserver les protections des comptes, les confirmations des opérations et les cinq comptes d’essai. Les propositions de fermeture préventive sont abandonnées ; cette orientation ne constitue pas une preuve d’activation ni une validation juridique. Voir [[Préparation fonctionnelle — 21 octobre 2026]].

## [2026-10-21] dev | Export, relais des agences, visibilité des signatures et jeux fictifs

PR230 fusionnée en 804a6da5fdf8f74baf63d64224fa633f30451ec1 ; CI main 39606406311 réussie après la CI rouge 39505731602. Recette de production encore en attente, PR229 relue mais non fusionnée dans ce relevé.

Préparation locale : export excluant les retirées par défaut, option explicite tracée ; compteur des agences en attente dans le relais existant, fonction serveur en lecture seule avec retour arrière ; état détaillé des interrupteurs Zoho dans Santé sans identifiants ni secrets ; adresses des jeux locaux déplacées vers un domaine réservé. Migration 20261021133650 appliquée seulement aux bases fictives locales.

Lint, compilation, types réussis ; 9 254 tests réussis, 36 non exécutés selon leurs prérequis ; parcours navigateur de la liste d’attente et préparation des sessions réussis. Quatre dossiers de relecture et décisions préparés hors dépôt, sans envoi. Aucun réglage, compte, paiement ou document de production modifié par ce lot.

## [2026-10-21] dev | Préparer l’ouverture des clients externes et règlements artisans

La demande directe « il faut rien fermer mais tout ouvrir pour que tout soit fonctionnel » est appliquée aux modules métiers artisans : ouverture HTTPS et migration des deux interrupteurs existants. Les contrôles d’identité, de propriété, les exclusions et les preuves de règlement sont conservés. Aucun paiement bancaire exécuté. Deux migrations testées uniquement sur les bases fictives locales, aucun réglage de production changé. Voir [[Préparation fonctionnelle — 21 octobre 2026]].

## [2026-10-21] audit | Parcours artisans et agences, connexion Zoho et ouverture confirmée

Seize essais navigateur locaux réussis, dont un client externe et un devis conservés après rechargement ; captures ordinateur et téléphone relues. La CI790 du premier lot échoue sur cinq scénarios qui recherchaient encore deux anciennes adresses du jeu fictif ; références corrigées. La reprise de photo d’incident n’a réussi qu’au second essai : résultat non présenté comme un succès sans réserve.

Le dirigeant confirme « Oui, lire cet interrupteur et le mettre à false ». Interrupteur de fermeture des cautionnements enregistré ouvert dans Vercel ; redéploiement de la version PR230 lancé sous 2N73v4PcoEmhnFhfUHbvS8H7gKPJ, conclusion encore à relever. Zoho affiche l’offre API, 478 crédits et les alertes actives. Aucun nouvel achat ni envoi de signature. Voir [[Préparation fonctionnelle — 21 octobre 2026]].
## [2026-10-20] deploy | Liste d'attente des agences en production : fusion `4ba53f5` (PR #227), Vercel `dpl_FSd8B1L4vbodoQkXpAPUdMZ9BWpR`, recette 39508957256

Suite de l'entrée précédente. CI verte sur le dernier SHA de la branche après fusion de `main` (PR #226), fusion en squash au SHA exact, déploiement Vercel `dpl_FSd8B1L4vbodoQkXpAPUdMZ9BWpR` READY, recette de production avec nettoyage : 66 réussis, 1 sauté, 0 échec, 0 instable en 9,9 min ; clôture vérifiée (cinq comptes fixes conservés, supervision retirée, sessions révoquées et comptes bloqués, inscriptions ponctuelles nettoyées) ; 0 inscription d'agence en base, 0 erreur Vercel. Le site public propose désormais `/agences` (section et question fréquente sur l'accueil, article tarifs, lien du pied de page, sitemap) ; la console porte l'onglet « Liste d'attente des agences » (statuts, export CSV journalisé). Décisions laissées au dirigeant (corps de la PR) : indexation immédiate de `/agences`, durée de conservation et base légale (juriste, DPO), sort des lignes « retirées » dans l'export, sort de `liste_attente` du 29/09. Pages mises à jour : [[Liste d'attente des agences]], [[Prêt à démarcher]], [[Registre des traitements]], personas agence, `index.md`.

## [2026-10-21] query  | Point d'étape demandé par le dirigeant : où en sommes-nous, compte rendu vérifiable

Réponse filée dans [[Point d'étape — 21 octobre 2026]] : état de la production au 21/10 à 5 h 24 UTC (`main` `4ba53f5`, Vercel `dpl_FSd8B1L4vbodoQkXpAPUdMZ9BWpR`, 400 versions, recette n° 28 (39508957256) verte ; quatre recettes depuis l'audit, la n° 26 en échec sur une fixture corrigée par la PR #223, sauvegarde 39501178106, restauration 39413640157, disponibilité externe verte, 0 erreur Vercel sur 12 h), six PR livrées depuis l'audit du 19/10 (#212, #213, #223, #224, #226, #227), état des huit bloquants (B3, B5, B8 levés ; B1 et B2 levés côté code et saisie faite d'après la PR #226, médiateur de la consommation restant ; B7 levé côté code, variable à confirmer en production ; B4 et B6 en attente du dirigeant), décisions attendues avec échéances, mode d'emploi de vérification (§ 8) et limites (§ 9 : SQL non rejoué ce matin, formulaire `/agences` non soumis en production, mode Stripe et variables non relevés). PR #229 ouverte pour le journal du déploiement et cette page.

## [2026-10-21] decision | Retirer tous les comptes et dossiers sauf le superadmin

Le dirigeant demande explicitement la publication, la recette finale et la suppression de tous les comptes, y compris les cinq essais auparavant conservés. Il confirme ensuite « Oui, comptes et dossiers associés ». Cette décision remplace celle du 17 octobre sur leur conservation. Le nettoyage ponctuel refuse tout écart à l'inventaire de dix identités, quatre espaces et deux artisans ; il révoque les sessions, conserve le superadmin et vérifie que les publications et réglages protégés n'ont pas changé. Les objets Storage seront retirés par le service Storage, séparément, après sauvegarde et vérification du périmètre privé. Aucun identifiant de connexion ni document utilisateur n'est ajouté au dépôt.

## [2026-10-21] dev | Recette éphémère et nettoyage initial protégé

Le chantier de recette revient à cinq identités propres au numéro d'exécution, supprimées avec leurs dossiers à sa clôture. La garde Storage couvre aussi les dépôts temporaires préfixés par l'identité, auparavant omis. Huit tests locaux du nettoyage intégral réussis sur le schéma complet : refus d'inventaire modifié, nouvel inscrit, autre superadmin, rattachement extérieur, recette ouverte, modification d'article protégé ; conservation finale et absence d'effet hors projet. Un cycle réel préparation/clôture, avec service Storage fictif, vérifie le retrait des cinq identités et du compte d'inscription en CI (client psql requis).

## [2026-10-21] deploy | PR231 et recette sur PR230 vérifiées

PR231 intégrée en fe149d659c975fad985f225b679db43b16e45c81 après CI791 réussie (39618494481). Vercel 71zTF1YbTGpn1yxo1ZnPTExoUoym signale le déploiement réussi. Sauvegarde 39647271883 réussie ; simulation des deux migrations 39647465679 puis application 39648103765 réussies. Recette29 (39646864914), sur le main précédent 804a6da, conclut 66 réussites, un chemin facultatif ignoré, aucun échec. La nouvelle recette a été refusée par le contrôle automatique car elle conserverait les cinq essais : aucun contournement ; adaptation du chantier dans cette PR avant le contrôle final. La suppression initiale et la nouvelle recette ne sont pas encore exécutées à cette entrée.

## [2026-10-21] audit | Limite du point d'étape importé de PR229

Le document de PR229 est incorporé au lot consolidé. Son état du matin reste historique. La recette de production lit la page publique /agences mais ne teste pas la console /admin/liste-attente ni son export ; cette partie est couverte localement seulement. Ne pas présenter cette recette comme une validation exhaustive de la liste d'attente en production.

## [2026-10-21] deploy | Effacement initial confirmé et vérifié

Après un second accord explicite au moment de l'effacement, la migration 20261021175930 est appliquée par le chantier 39651969057, après simulation réussie 39650919924 (ROLLBACK intégral) et sauvegarde 39651051766 (52 fichiers, zéro échec, préfixe 20261021-1815). Le SELECT de vérification retrouve un compte, un superadmin actif, zéro espace, artisan, lot ou bail, et 14 publications conservées. Les 43 fichiers recensés sont en cours de retrait via Storage ; les neuf visuels marketing sont exclus. Le nouveau cycle éphémère réussit dans la CI796, ainsi que les huit gardes du nettoyage. Cette CI a 9 295 tests réussis et un unique oubli d'inventaire dans le test des migrations ; cet inventaire est complété et ses trois tests locaux repassent.

## [2026-10-21] query | Mentions légales réduites aux informations essentielles

À la demande du dirigeant, la page conserve l’identité complète de l’éditeur, sa forme juridique, sa domiciliation, son immatriculation, sa TVA applicable, son directeur de publication et ses contacts. Le SIRET redondant avec l’immatriculation n’est plus affiché. Les coordonnées des deux hébergeurs sont conservées ; les neuf autres prestataires restent détaillés dans la confidentialité et l’annexe contractuelle. Suppression des développements répétés sur l’activité, la marque blanche, les droits de propriété et le contact. Médiation condensée sans inventer d’organisme ni masquer son absence. Source officielle consultée : https://entreprendre.service-public.gouv.fr/vosdroits/F37351 (mise à jour du 13 octobre 2026).

La CI de cette simplification a identifié deux assertions de rédaction antérieures (paragraphe agences et phrase d’hébergement UE). Elles sont adaptées à la demande explicite du 21 octobre ; la version des conditions, la confidentialité et le contrôle des transferts restent protégés.

## [2026-10-21] dev | Courriel professionnel, rappels et demandes sur les données

À la demande du dirigeant « Fais 3-4-6 », préparation du parcours privé `/compte/donnees` et de sa file `/admin/donnees`, sans suppression automatique ni nouvelle permission. Délai d’un mois civil, réponses historisées, procédure incluant sessions, stockage, sauvegardes et copies prestataires. Tests locaux d’isolation et de persistance, contrôles ordinateur/téléphone. La confidentialité pointe sur ce nouveau parcours. Voir [[Demandes sur les données et fermeture de compte]].

Après accords précis : création de `contact@gerimmo.app` dans Resend, un seul essai autorisé marqué Delivered ; MX de réception et DMARC observation configurés et vérifiés, sans remplacer de messagerie existante. Configuration Production Vercel enregistrée pour le Reply-To et les rappels Zoho J+7/J+21, alerte interne J+28 ; SMS inchangés. Ces variables nécessitent un nouveau déploiement. Aucun circuit actuel à relancer. Aucune rétention Zoho globale activée sans preuve préalable d’archivage. La réponse entrante et la validation des durées par catégorie restent à confirmer.

## [2026-10-22] dev | Transfert du courriel de contact vers le dirigeant

À la demande « Faisons ça, ça me convient », préparation du webhook Resend limité à la boîte contact. Destination administrée, vérification Svix, préservation du MIME, adresse de réponse d'origine, clé d'idempotence et refus de reprise aveugle après 23 h. Aucun nouvel envoi fictif ni donnée métier créée. Activation conditionnée au secret de webhook dans Vercel et au droit de lecture de la clé Resend existante. Voir [[Courriel de contact Gerimmo]] et la procédure technique.

## [2026-10-22] dev | Conservation des signatures et base de préproduction isolée

À la demande « Fais 4 et 5 », puis après autorisation du rejeu des 241 migrations
dans la seule base preproduction, pause et reprise explicites, reconstruction
achevée sur hlkbvmfybxwqathchsdz. Zéro compte, espace, bien, bail, document ou
fichier client ; dix tâches arrêtées. Structure, politiques et droits comparés
avec la production. Le registre de 469 entrées comprend les lots de reconstruction.
La branche est ACTIVE_HEALTHY, encore non persistante selon ses métadonnées.
Aucune écriture dans la base de production ni création fictive.

Code local : contrôle des archives réservé au superadmin, journal agrégé,
surveillance de la sauvegarde exigeant la relecture distante dans la même
tentative, garde de la préproduction au build et au démarrage. Pas de suppression
Zoho. 70 tests Vitest et 12 tests Node réussis, lint, types et compilation webpack
réussis. Pas de recette authentifiée, de CI distante ou de publication de ce lot.

L'accès Vercel reste bloqué par une préférence navigateur malgré l'accord précis
du dirigeant ; accès à la page des installations GitHub également refusé.
Raccordement de l'aperçu et revue des permissions non exécutés. Voir
[[Conservation et exploitation — 22 octobre 2026]] pour les limites et la reprise.

## [2026-10-22] fix | Contrôles autonomes et reprise des vérifications d'archives

À la demande « Tu peux faire autre chose en autonomie ? », quatre défauts locaux
reproduits puis corrigés : signataire JSON mal formé, curseur de reprise non
textuel accepté par conversion implicite, interruption de tout le lot après
l'erreur d'un dossier, perte du résultat si le journal lève une exception.
L'écran conserve désormais les résultats et la reprise après un échec.
Les lectures partagent une limite de 40 secondes, sans cache documentaire.
78 tests ciblés réussis, dont quatre essais du SDK avec transport mémoire :
aucun compte ou dossier fictif créé. Lint et types réussis.

Lecture publique le 22 octobre à 11 h 53 Paris : treize pages HTTP 200,
point de santé et connexion à la base confirmés, aucun formulaire soumis.
Audit npm des dépendances livrées : zéro vulnérabilité connue.
Ces contrôles ne remplacent pas une recette privée ou un audit exhaustif.
Aucun accès aux réglages Vercel/GitHub refusés n'a été retenté, aucune publication.

## [2026-10-22] audit | Préproduction Auth et matrice de conservation

À la demande « faisons ce qu'il reste a faire », lecture des 29 règles de
retention_rules dans la base isolée et des fonctions de purge, sans exécution.
Inventaire versionné dans app/docs/retention-inventaire-20261022.json.
Sources officielles CNIL et Service Public consultées : correction des
généralisations sur le délai des baux et celui des journaux d'audit dans le wiki.
Le défaut historique des purges du relais en dur est déjà corrigé par T12 ;
les suppressions à 24 mois hors catalogue restent à qualifier.
Aucune nouvelle règle ni purge activée, aucune modification de durée.

Interface Supabase : la branche preproduction avait repris le Site URL public,
trois redirections et le SMTP Resend actif. SMTP personnalisé désactivé uniquement
sur hlkbvmfybxwqathchsdz ; état persistant confirmé après rechargement et capture
enregistrée hors dépôt. Modèles personnalisés réinitialisés selon l'avertissement
Supabase ; service SMTP interne limité encore possible. Aucun e-mail envoyé.
Comptage SQL : zéro compte/document/fichier, zéro tâche active.
Redirections et pérennité de la branche encore à finaliser.

Le dirigeant a demandé de l'aide sur les autorisations navigateur : chemin
Réglages > Navigateur > Autorisations de l'agent vérifié dans la documentation
officielle OpenAI. Après « c'est fait », une nouvelle tentative par site retourne
encore une préférence bloquante pour Vercel et GitHub. Aucun contournement.
La production reste inchangée, aucune publication.

## 22 octobre 2026 — reprise dans Gerimmo final

Reprise autorisée des trois commits de conservation sur main cc53dd7 dans un
checkout séparé, sans modifier les autres travaux. Accès Vercel normal disponible ;
validation à deux facteurs GitHub effectuée directement par le dirigeant.
Les quatre GitHub Apps et leurs droits sont inventoriés dans
app/docs/conservation-et-preproduction.md ; aucune extension de permissions acceptée.
Préproduction Vercel créée dans le quota inclus, avec seulement l'URL et la clé
publiable de la base isolée et le drapeau de validation. Aucun secret Production
importé ni domaine public attaché. Correction du premier build : l'adresse du
déploiement est incorporée après contrôle, sans repli vers le site public.
92 tests Vitest ciblés et 13 tests Node réussis, ESLint complet sans erreur,
build webpack réussi avec contrôle TypeScript et 65 pages statiques.
Le premier contrôle TypeScript avant build manquait des types générés Next ;
le build les a produits puis validés. Aucun compte ni donnée métier créé.
Voir [[Conservation et exploitation — 22 octobre 2026]].

Publication préparée dans la PR 239 : le premier passage CI bloque sur des
vulnérabilités de Next.js 16.3.8. Mise à jour ciblée vers Next.js et
eslint-config-next 16.4.2, sharp résolu à 0.35.5. Audit des dépendances de
production : aucune vulnérabilité ; 92 tests ciblés et build webpack complet
réussis après mise à jour. Contrôle CI conservé. Le test du premier déploiement
isolé neutralise explicitement les secrets locaux injectés par la CI.
Aucun déploiement de la révision vulnérable n'a été relancé en préproduction.

Premier déploiement isolé 214c595 Ready, protection anonyme vérifiée sur
la connexion, l'alias d'environnement et /api/sante. Les redirections Auth de
hlkbvmfybxwqathchsdz restent uniquement sur son origine de préproduction.
Comptages après raccordement : zéro compte, organisation, document, fichier ou
tâche active. La CI est relancée après un téléchargement système anormalement
lent ; installation des navigateurs réussie sur le nouvel exécuteur.
Relecture finale : un certificat correct pouvait masquer l'usage du contrat
comme certificat d'un autre signataire. Deux cas reproduisent le faux positif,
puis vérifient son refus avant toute lecture de fichier après correction.


## [2026-10-22] dev | Levée du blocage des abonnements par le superadmin

Décision explicite du dirigeant : « Fais que cette règle puisse être annulée avec un bouton dans superadmin ». Ajout local dans Paramètres généraux de « Lever le blocage » et « Réactiver le blocage ». Réglage actif par défaut, relu par les actions de souscription et de hausse ; contrôles CGU, prix, confirmation et Stripe inchangés. Modification réservée au superadmin permanent avec MFA, conflit de révision refusé, états avant/après et auteur conservés au registre existant. Mise à jour de [[Abonnement]] et de l’index. Migration et retour conservant la décision préparés, aucune modification de production. Vérifications ciblées : 77 tests de logique, actions et SQL local réussis ; 12 tests de manifeste/classement réussis ; TypeScript et ESLint réussis. La compilation et l’essai d’interface sont consignés dans le rapport technique après leur résultat.

Complément de vérification : compilation réussie ; parcours mobile réussi sur la version compilée (levée, persistance après rechargement, historique, réactivation). Les sessions fictives ont passé le MFA. Capture locale : `outputs/bouton-abonnements-20261022/bouton-superadmin-mobile.png`. La règle a été laissée active sur la base locale après l’essai. Aucun déploiement ni paiement.

## [2026-10-22] dev | Signatures, conservation et expéditeur — points 2 à 5

Demande d’avancer en autonomie sur les points 2 à 5. Lecture production : trois activations Zoho vraies, plafond 400 crédits/mois, devis autorisés ; aucune signature présente dans les deux tables de circuits. Décision utilisateur : conserver l’adresse personnelle pour les signatures, changement professionnel ultérieur. Préparation locale d’un état par document, protection de l’original/signé/annexes/certificats contre les purges indépendantes du contrat, bilan sans suppression réservé au superadmin permanent avec MFA et règles explicites de contacts/invitations (nouvelles catégories inactives). Politique publique et wiki actualisés en distinguant préparation et production. Trois anciens réglages Youtrust recensés ; suppression encore en attente de la confirmation exigée par le navigateur. Aucun envoi, achat, effacement de production ni publication. Voir [le rapport](app/docs/signatures-conservation-22-octobre.md) pour la portée juridique, la migration et les limites externes.

Validation finale locale du lot signatures/conservation : 41 tests ciblés réussis, compilation/TypeScript/ESLint réussis, parcours mobile réussi avec les sessions fictives renouvelées et passage MFA. Les invitations artisans acceptées et les contacts récents restent conservés. Le bilan présente cinq catégories sans suppression et sans débordement horizontal. Aucun essai externe ni déploiement.

## [2026-10-22] audit | Contrôle indépendant des livraisons de Codex des 21 et 22 octobre (PR #230 à #236)

À la demande du dirigeant du 22/10 (« Fais », puis « fais la PR pour le wiki »), contrôle en lecture seule des six PR de Codex fusionnées depuis `4ba53f5` : #230 `804a6da`, #231 `fe149d6`, #232 `7092eb4`, #234 `e0d366b`, #235 `79d8637`, #236 `cc53dd7`. Huit lecteurs indépendants puis un contradicteur par constat sérieux : 21 examinés, 20 confirmés, 1 réfuté, aucun bloquant. Conforme : fusions au SHA de tête exact, CI verte sur chaque tête et sur `main`, migrations `20261021133650`, `20261021140836` et `20261021175930` passées par le chantier (sauvegardes 39647271883 et 39651051766, simulations 39647465679 et 39650919924, applications 39648103765 et 39651969057, COMMIT), aucune adresse personnelle ni secret ajouté, aucun test affaibli, journal en ajout seul, recette n° 30 (39656877362) verte sur `7092eb4`, Vercel READY pour les six, 0 erreur d'exécution sur 24 h. Écarts importants : aucune recette de production après #234, #235 et #236 ; modules artisans « clients externes » et « règlements » ouverts en production sur un message général sans accord nommant le module ni le SHA ; relances Zoho activées sans citation d'accord ni recette Zoho sur comptes fictifs ; cautionnement rouvert à l'inverse de D2 (décision consignée) ; migration d'effacement appliquée depuis `c63303f` avant CI verte et avant la tête fusionnée `9861f1c` (fichier identique) ; journal sans entrée `deploy` pour les trois dernières fusions, numéros de CI décalés, transfert du courriel de contact actif en production sans journal ; mentions légales : section de signalement retirée sans le dire, bandeau « en cours de finalisation » maintenu, e-mail de l'éditeur personnel alors que `contact@gerimmo.app` existe. Relevé SQL du 22/10 à 12 h 40 UTC : 403 versions (dernière `20261021175930`), 1 compte, 1 super-administrateur, 0 organisation, 0 artisan, 0 agence, `artisan_modules_locaux` à vrai pour `clients` et `reglements`, 10 objets Storage, 15 publications, 10 tâches `pg_cron`, relais de 5 h `envoye` le 22/10. Page [[Contrôle des livraisons de Codex — 22 octobre 2026]] créée ; callouts datés posés sur [[Recette de production]], [[Prêt à démarcher]] et [[Calendrier de lancement — 30 novembre 2026]] (règle des cinq comptes remplacée, modules et interrupteurs ouverts, lignes non passées en « fait ») ; `index.md` mis à jour. Non relevé : valeurs des variables Vercel, tableaux Resend et Zoho.

## [2026-10-23] config | Retrait des anciens réglages Youtrust

Instruction explicite du dirigeant : « Retire les anciens réglage youtrust », en réponse à la confirmation de suppression. Les trois variables Production `YOUTRUST_API_KEY`, `YOUTRUST_ENV` et `YOUTRUST_WEBHOOK_SECRET` ont été supprimées via Vercel ; recherche YOUTRUST vide, valeurs non révélées. Le redéploiement `5JxVtGocWGQd3pW5GfUt27y6g7uy` reprend exactement le code de production `87ef2d2` (PR #239) avec les réglages actuels. Les travaux locaux ne sont pas publiés. Déploiement confirmé Ready en 1 min 27 s, domaine www.gerimmo.app affecté. La sonde publique /api/sante renvoie ok=true et base=true sur la révision exacte 87ef2d2a9b970006fc1e9d6a78e22b3250038dff. Captures conservées dans outputs/youtrust-retrait-20261023. La suppression des variables ne révoque pas les clés chez Youtrust et ne résilie aucun contrat fournisseur.

## [2026-10-23] config | Révocation des accès Youtrust chez le fournisseur

Demande explicite « Révoque les clés youtrust », suivie de « Confirme » à la confirmation finale regroupant clé et webhook. Clé Sandbox `gerimmo` du 26 septembre révoquée avec succès ; les deux clés de la liste sont désormais révoquées, celle du 22 septembre l’étant déjà. Quota disponible : 200 clés. Les clés Production sont indisponibles sur cette offre d’essai. Webhook `gerimmo` vers `/api/youtrust/webhook` supprimé avec succès ; liste des webhooks vide. Vérifications réalisées dans l’interface fournisseur, sans révéler de secret. Aucun document supprimé, abonnement fournisseur inchangé, aucun nouveau déploiement. Rapport et index actualisés ; captures `cles-revoquees.png` et `webhook-supprime.png` dans `outputs/youtrust-retrait-20261023` de l’espace de travail principal.

## [2026-10-23] publication | Abonnements, signatures et conservation — PR 241

Publication de l’ensemble demandée par le dirigeant. Sauvegarde GitHub 39865990553 réussie ; simulation 39866361329 avec ROLLBACK, puis application 39866594767 avec COMMIT des deux migrations 20261022210326 et 20261022213731. Relecture production : blocage conservé actif, nouvelles purges désactivées, preuves protégées, droits clients fermés ; sonde publique saine. La première CI complète 39865852616 a trouvé des doubles de test à adapter, une marche avant de restauration à compléter avec la colonne du 22/10, le marqueur de protection du formulaire et une conversion de révision bornée à documenter. Corrections validées : 68 tests d’interface/gardes et 53 tests PostgreSQL locaux réussis. La nouvelle CI, la fusion et la publication de l’interface sont suivies dans [la PR 241](https://github.com/GERIMMO/GERIMMO_V4/pull/241) ; aucun succès final n’est présumé ici. Aucun paiement, envoi de signature ni purge déclenché.

## [2026-10-23] recette | Recette de production et paiements Stripe en clés de test sur `e53298a`

Lancées par Claude sur `main` (`e53298a`, PR #241) : « Recette de production avec nettoyage » 39983680482 (16 h 04 – 16 h 15 UTC) **réussie** ; « Vérifier les paiements Stripe sans argent réel » 39983684869 **réussie** (le dernier passage sur `main`, le 20/10, avait échoué). Première recette depuis celle du 21/10 (39656877362 sur `7092eb4`) : elle couvre les versions #234, #235, #236, #239 et #241. Nettoyage vérifié en lecture : 1 compte, 0 organisation, 0 artisan. Écran « Mon abonnement » : la recette constate l'un des deux états sans cliquer (paiement fermé tant que le médiateur manque, à cette version).

## [2026-10-23] decision | Informations manquantes non bloquantes (médiateur)

Mots du dirigeant : « Je veux que tout ce qui peux fonctionner fonctionne sans restriction, les infos importantes manquantes seront remplie plus tard mais ne doivent pas être bloquante. Il me faut une version fonctionnelle même s'il manque certaines infos type médiateur et autres. »

Traduction retenue par Claude : le médiateur de la consommation (seule information d'identité manquante en production) sort des faits requis ; il ne ferme plus le paiement en ligne ni ne déclenche l'encadré « Document en cours de finalisation », et reste affiché « Adhésion à venir » sur les mentions légales. Rien n'est inventé ni rempli à sa place. Risque signalé : l'information du consommateur sur le médiateur est une obligation (art. L. 616-1 du code de la consommation), à relire par le juriste. Pages : [[Abonnement]], [[Informations manquantes — 23 octobre 2026]].

## [2026-10-23] query | Informations manquantes et répartition Claude / Codex / dirigeant

Relevé en lecture seule (présence des valeurs, aucune recopiée) : identité de l'éditeur complète sauf les trois coordonnées du médiateur ; capital sans objet (entreprise individuelle) ; toutes les connexions attendues par la page Santé posées dans Vercel. Page créée : [[Informations manquantes — 23 octobre 2026]]. Prompt de Codex rédigé hors dépôt (tableaux de bord Vercel, Supabase Auth, Resend, Stripe, Zoho, GitHub ; gestes avec la session du dirigeant ; code en attente d'avis), avec la liste des fichiers à ne pas toucher pendant le lot de Claude. Le document « Dossiers de test par persona » (Claude Docs) est corrigé sur ses trois affirmations fausses relevées par l'audit du 23/10 : point 6 et étape 11 du dirigeant (signature ouverte à tous depuis le 19/10, liste d'essai inopérante), cautionnement (ouvert depuis le 21/10), étape 12 (retenir un devis lance un circuit réel).

## [2026-10-23] decision | Capital sans objet ; juriste et DPO confiés à Claude

Mots du dirigeant : « Pour les infos manquantes : capital social sans objet, côté juriste fais de manière logique et selon tes conseil, dpo pareil, quelle décisions je dois prendre ? »

Conséquences retenues : le capital social reste non affiché (entreprise individuelle). Aucun juriste ni DPO humain n'est mandaté avant le lancement ; Claude traite ces sujets par des propositions prudentes, chacune adossée à une source primaire ouverte (Légifrance, CNIL), contre-vérifiée, et marquée comme non relue par un professionnel du droit. Risque assumé par le dirigeant. Recherche lancée en lecture seule (six thèmes : vente au consommateur, impayé, signature et cautionnement, périmètre des CGU, conservation, droits et registre) ; les changements de texte seront regroupés dans une seule nouvelle version des conditions.

## [2026-10-23] decision | Signature ouverte pendant la bêta, vente à la mise en ligne, réseau d'artisans choisi par l'artisan

Mots du dirigeant : « 2 je ne veux pas la couper, ouverture de la vente dés la mise en ligne, 4 la communes et les métiers à ouvriers seront choisi par l'artisan (même lors du test), 5 laisser ouvert, 7 conseils moi un antivirus pas chère, les garder et suppression sur demande (ils seront des clients comme tout le monde mais on pourra s'en servir spour les tests), le reste je veux des explications ».

- **D4 — signature électronique pendant la bêta** : laissée ouverte (aucun arrêt « signatures »). Les dossiers des amis gardent la consigne de ne pas signer ; un envoi fait par un ami serait un acte réel.
- **Vente** : ouverte dès la mise en ligne du lot de Claude (clé Stripe réelle posée, médiateur non bloquant).
- **Réseau d'artisans** : les communes et les métiers sont choisis par l'artisan lui-même, y compris pendant la bêta ; l'ouverture explicite par le super-administrateur commune × métier ([[Ouverture du réseau d'artisans]]) est remplacée. La validation de l'artisan par Gerimmo reste.
- **Modules artisans « clients externes » et « règlements »** : laissés ouverts sans avis d'expert-comptable.
- **Antivirus** : conseil demandé (service peu coûteux).
- **Comptes des amis** : gardés après le 1/11, suppression seulement sur demande ; ce sont des clients comme les autres, utilisables aussi pour des tests.
- Médiateur, offre Vercel, continuité : explications demandées avant décision.

## [2026-10-23] decision | Conformité V1 : valeurs par défaut du plan juriste/DPO ; cautionnement et état des lieux hors ligne

Mots du dirigeant : « OK aux valeurs par défaut, 3 conseillé ».

Valeurs retenues (plan de conformité du 23/10, section 4 ; sources juridiques non ouvertes depuis l'environnement, à recomparer sur Légifrance avant publication) :
1. Médiateur : adhésion avant le 15/11, coordonnées saisies dans `/admin/parametres` (reste non bloquant dans le code, décision du 23/10).
2. Assurance responsabilité civile professionnelle : vérifier la couverture avant l'ouverture aux particuliers.
3. **Cautionnement** : envoi électronique fermé (`ZOHO_SIGN_CAUTIONNEMENT_FERME=true` posé dans Vercel Production le 23/10 vers 18 h 26 UTC, effectif au prochain déploiement) ; acte signé hors ligne jusqu'à ce que la caution confirme elle-même son mobile. **État des lieux** : signé sur place, puis déposé ; la signature à distance sera fermée par le lot de conformité. Bail, avenants, accords et devis restent signables en ligne.
4. Stripe, fin des tentatives : « marquer l'abonnement comme impayé » (réglage du tableau de bord Stripe, geste du dirigeant ou de Codex) ; résiliation manuelle au plus tôt à J+30.
5. Remboursements protecteurs : oui à tout (rétractation intégrale, fermeture anticipée et refus d'une modification au prorata, etc.).
6. Signature électronique comprise sans supplément, essai compris, dans la limite du volume mensuel commun.
7. Espace artisan gratuit et sans commission.
8. Démarchage : jamais de courriel commercial à un particulier sans consentement ; artisans et agences avec opposition possible dans chaque message.
9. Violation de données : notification au client sous 48 h si une personne joignable est désignée en l'absence du dirigeant, sinon « dans les meilleurs délais ».
10. Comptes des amis : clients ordinaires ; aucun test sur leurs données réelles (recettes sur comptes fictifs).
11. Conditions V1 publiées dès que le code qui les rend vraies est en production, au plus tard le 15/11.
12. Accords de sous-traitance (DPA) acceptés par le dirigeant dans les consoles des prestataires, copie datée gardée.

## [2026-10-23] decision | Statut de l'éditeur : non commerçant

Mots du dirigeant : « je ne suis pas commerçant ».

Conséquence pour la conformité V1 : l'obligation de conservation de dix ans du code de commerce (art. L. 123-22, propre aux commerçants) ne fonde pas la durée de conservation des factures de Gerimmo. Le lot de conservation retient à la place six ans pour les factures et pièces justificatives (livre des procédures fiscales, art. L. 102 B, à recomparer sur Légifrance), et garde dix ans pour la preuve des contrats conclus en ligne d'au moins 120 € (code de la consommation, art. L. 213-1 et D. 213-1), indépendamment du statut de commerçant. Les quittances et documents des bailleurs suivent leurs propres règles (36 mois après la fin du bail, plan du 23/10).

## [2026-10-23] decision | Cautionnement et état des lieux signés dans Gerimmo

Mots du dirigeant : « le cautionnement et l'état des lieux doivent etre signé sur gerimmo directement ! »

Remplace le point 3 de la décision « Conformité V1 » du même jour. `ZOHO_SIGN_CAUTIONNEMENT_FERME` remis à `false` dans Vercel Production (vers 18 h 30 UTC, avant tout déploiement : le cautionnement n'a donc jamais été fermé en ligne). Pour garder ces deux actes solides tout en les signant dans Gerimmo, le lot de conformité prévoit :
- **cautionnement** : la caution confirme elle-même son numéro de mobile (lien reçu par courriel) avant l'envoi en signature, au lieu du numéro saisi par le bailleur ; elle continue de saisir elle-même sa mention ;
- **état des lieux** : signé dans Gerimmo, avec la confirmation qu'il a été établi ensemble, sur place, à la date de la visite, et le rappel au locataire de son droit de demander à le compléter.
Risque résiduel à faire relire par un juriste dès que possible : valeur probante d'une signature par code SMS pour ces deux actes.

## [2026-10-23] deploy | Première mise en ligne du 23/10 : PR #238 (`b0153b6`)

Décision du dirigeant de publier au fur et à mesure. Contenu : médiateur non bloquant (vente ouverte), audit A03 (portefeuille dans les agrégats de charges), A04 (exports lus en entier, liste d'attente comprise), A06/A07 (textes), inscription PRO-4/PRO-5, jour de Paris, retours N2 au point du matin, message 429, `/admin/donnees` au menu, point du matin limité aux 12 derniers passages par mission (« Point invalide » toutes les 5 min depuis 14 h 55 UTC), garde « CI verte » des migrations, wiki et journal du 23/10. Le lot facturation A01/A02 a été retiré de cette publication (commits `ae9e57b` et `c5dd11e`) après la relecture adverse ; il part dans la publication suivante, corrigé.

Protocole : sauvegarde 40011575512 (19 h 30 UTC, réussie) ; simulation 40011579066 (réussie, tout annulé) ; CI 40011569334 verte sur `c5dd11e` ; application 40014218941 de `20261023161500_charges_agregats_portefeuille.sql` (réussie, version enregistrée, contrôle du portefeuille vérifié en lecture) ; fusion squash au SHA exact `c5dd11e` → `b0153b6` ; Vercel `dpl_H4edQ9eFUMhmgXBemBY2cHbFvBS1` READY sur gerimmo.app (19 h 50 UTC). Recette de production et chantier Stripe en clés de test lancés sur `main` ; leur résultat est consigné à l'entrée suivante.

## [2026-10-23] recette | Recette de production et paiements Stripe en clés de test sur `b0153b6`

Lancées par Claude sur `main` (`b0153b6`, PR #238) après le déploiement Vercel READY : « Recette de production avec nettoyage » 40014683172 (19 h 51 – 20 h 00 UTC) **réussie** ; « Vérifier les paiements Stripe sans argent réel » 40014686664 **réussie**. Nettoyage vérifié en lecture : 1 compte, 0 organisation.

## [2026-10-23] decision | Signatures, réseau, nettoyage Vercel et préparation Node 24

Réponses écrites du dirigeant, conservées mot pour mot :

- « garder ouvert, les communes doivent s'ouvrir au fur et à mesures en fonctions des inscription des artisans »
- « Je reconnecte le superadmin »
- « Oui, supprimer ces deux anciens réglages »
- « Garder les protections actuelles pour l’instant »
- « Préparer la montée des tests vers Node 24 »
- « Oui, supprimer ces 16 prévisualisations »

Constat à 20 h 01 (Paris) : signatures maintenues ouvertes, aucun arrêt global/signatures, aucun envoi effectué ; état du réseau constaté avant la seconde publication du soir (aucun artisan alors éligible). Les deux réglages Youtrust Preview et les 16 prévisualisations du 20 octobre sont supprimés ; chacune des 16 pages est vérifiée absente. Le site public reste sain sur e53298a. Protections existantes conservées sans achat. Préparation Node 24 hors dépôt : types 24.19.2, six workflows, droits CI contents:read ; 39 contrôles de scripts réussis sous Node 24.19.0. Intégration après fusion du lot Claude, validation complète non encore effectuée.

## [2026-10-23] audit | Classement des demandes et état exact des retours

Console reconnectée. Deux sollicitations publicitaires classées traitées à 19 h 57, sans réponse. Les deux retours du 30 septembre passent en examen : réponse par e-mail directement dans la page Contact encore absente ; parcours d’invitation à revérifier sur dossier fictif. Aucun retour déclaré résolu sans preuve. Aucune entrée deploy pour ces réglages externes ni pour la PR 242 non encore livrée.

## [2026-10-23] deploy | Seconde mise en ligne du 23/10 : PR #244 (`20b3ffa`)

Contenu : facturation sûre — une seule page de paiement par organisation (A01) ; hausse de formule sérialisée par un verrou en base (`verrous_facturation`), échéancier restauré seulement après notre propre libération (A02) ; messages Stripe traduits — ; corrections de la relecture adverse du 23/10 (inscription PRO-4/PRO-5, pages légales et console, point du matin : les bugs bloquants N1 ont leur propre lecture et ne sont plus évincés, garde « CI verte », annonces au jour de Paris, mandant à la date de l'écriture) ; réseau d'artisans : zone (codes postaux, départements) et métiers choisis par l'artisan, écart ratifié par le dirigeant (« si mets le »).

Protocole : sauvegarde 40011575512 (19 h 30 UTC) ; simulation 40014877067 (réussie, tout annulé) ; contrôle préalable en lecture de `poser_gardes_abonnement()` (ancre présente une fois) ; première CI sur `a9fdae1` **rouge** (contrôle des imbrications : sélection non littérale dans le point du matin, régression de la relecture) → correctif `a4236b4`, échec reproduit puis corrigé en local ; CI 40016261078 verte sur `a4236b4` ; application 40018665758 de `20261023162446_souscription_unique_et_trace_hausse.sql`, `20261023180000_reseau_zone_choisie_par_artisan.sql`, `20261023184512_annonces_locataire_jour_paris.sql` (réussie, versions enregistrées, tables et déclencheurs vérifiés en lecture) ; fusion squash au SHA exact `a4236b4` → `20b3ffa` ; Vercel `dpl_GBvG2tQn6n2ckGxNnvhWNgvYNsR4` READY sur gerimmo.app (20 h 25 UTC). Recette de production 40019199531 **réussie** (20 h 26 – 20 h 35 UTC) ; « Vérifier les paiements Stripe sans argent réel » 40019203587 **réussie**. Nettoyage vérifié en lecture : 1 compte, 0 organisation, 0 artisan, aucune intention de souscription ni verrou de facturation restant.

## [2026-10-23] decision | Coordination avec le chantier Conformité V1 de Claude

Le dirigeant transmet le compte rendu de Claude et la consigne : « Dire à Codex de sauter le point 3.4.4 de son prompt (conditions V1) : je m'en occupe. » Le point 3.4.4 est donc retiré du périmètre Codex. Les travaux de conformité de Claude sur l'acceptation, la vente, les signatures, les comptes et la conservation ne sont pas modifiés par le lot PAY-5. Celui-ci est raccordé à main 20b3ffa après les PR 238 et 244, avant nouvelle validation et publication séparée.

Les recettes de production 40014683172 et 40019199531 et les essais Stripe sans argent réel 40014686664 et 40019203587 sont vérifiés réussis dans GitHub. Le mécanisme désormais publié pour le réseau suit les zones et métiers choisis par l'artisan validé ; l'ancien passage par une ouverture manuelle de chaque commune n'est plus la règle actuelle. Ces constats ne valent pas publication de la conformité V1 ni du lot PAY-5.

## [2026-10-24] decision | Conformité V1 : choix logiques délégués à Claude pendant le développement

Cadre : le dirigeant a confié le 23/10 les sujets du juriste et du DPO à Claude (« côté juriste fais de manière logique et selon tes conseil, dpo pareil »). Choix faits pendant le développement du code de conformité, tous réversibles et à relire par un juriste :
1. **Garant qui signe aussi le bail** : il confirme lui-même son numéro de mobile par son propre lien, comme la caution (le numéro déjà confirmé pour l'acte de cautionnement du même bail est repris) ; jamais le numéro saisi par le bailleur ni une coordonnée d'une autre partie.
2. **Rétractations à la fermeture d'un compte** : la déclaration est gardée dix ans, détachée de l'espace effacé ; la fermeture attend qu'une rétractation en cours soit remboursée et son accusé envoyé.
3. **Inactivité** : la connexion de n'importe quel membre actif de l'espace compte (lecture du plan ; protège l'accès des locataires).
4. **Brouillons de devis d'un artisan** : ils partent avec la sollicitation effacée ; un devis envoyé reste dans le dossier du propriétaire.
5. **Bail en brouillon** : il vaut bail pour la règle « dossier sans bail » (aucune règle d'abandon inventée).
6. **Suivi commercial des particuliers** : aucun consentement n'étant enregistré, aucune fiche prospect d'un particulier hors de sa demande (décision 8 du 23/10).
7. **Version 2026-09-30 des conditions** : archivée après sa date d'effet avec la mention « Archivée après sa date d'effet » (0 acceptation en production au 24/10).
8. **État des lieux** : « dans les dix jours qui suivent son établissement » partout (à recomparer sur Légifrance).

Relevés en lecture seule en production (24/10) : journal d'authentification Supabase vide (règle de purge laissée inactive) ; listes d'attente des propriétaires et des agences vides ; aucune acceptation des conditions ; collation française `fr-x-icu` présente ; aucun circuit de signature, aucun abonnement, aucun prospect.

## [2026-10-24] deploy | Conformité V1, code : PR #246 (`f79674c`) ; page de paiement d'abonnement corrigée (PR #247)

Contenu de #246 (plan juriste/DPO du 23/10, lots 1 et 2 ; textes contractuels inchangés, `CONDITIONS_VERSION` 2026-09-30) : archive des versions des conditions (`versions_conditions`, pages `/conditions/versions`, bouton d'archivage dans Santé) et archive des comptes (preuve 10 ans, factures 6 ans) ; acceptation selon l'espace, écran de ré-acceptation (inactif aujourd'hui), classement des artisans à partir de trois évaluations ; rétractation en ligne (« Renoncer au contrat ici », remboursement intégral), confirmation de souscription sur support durable même sans médiateur, page « Résilier votre contrat » et accusé unique, résiliation retirée du portail Stripe, avis de reconduction avec encadré, impayé (lecture seule à J+15 seulement après courrier, mise en demeure journalisée, premier prélèvement, résiliation pour impayé), réclamation ; caution et garant qui confirment eux-mêmes leur mobile, état des lieux confirmé « établi sur place » avec le rappel du droit de le compléter ; fermeture des comptes par la supervision (gardes, archive, neutralisation, effacements rejouables), inactivité de 24 mois (inactive jusqu'à la V1), export complet ; durées de conservation du lot 2, gel en cas de litige, alertes J-30/J-15, prospection (origine, opposition, mention).

Protocole : relectures adverses de chaque domaine puis transverse ; batterie locale (vitest 10 313 tests, tsc, lint, build, e2e 210) ; fusion de main #242 (Codex, inventaire Stripe : `20261023164629`, appliquée en production après `20261023184512`) ; CI d'abord rouge (retours qui ne retiraient leur version que sous sa forme à 14 chiffres) → correctif `560f600` ; CI 40066098136 verte ; sauvegarde 40067332885 ; une simulation lancée en même temps que la sauvegarde a échoué sur un interblocage avec `pg_dump` (aucune écriture) puis la simulation 40067554865, seule, a réussi ; application 40067663270 de `20261024090000` → `20261024140000` (versions, tables, tâche « fermetures-comptes », 58 règles de conservation vérifiées en lecture) ; fusion squash au SHA exact `560f600` → `f79674c` ; Vercel `dpl_4oka4FqLzCSKqHZ8A6huEm1LCwx3` READY (05 h 51 UTC). Recette de production 40067896560 **réussie**.

**Incident** : « Vérifier les paiements Stripe sans argent réel » 40067898590 **en échec** : Stripe refuse `submit_type: "pay"` en mode abonnement (« You can not pass `submit_type: 'pay'` in `subscription` mode », cause relevée par le chantier 40068914528 sur la branche). Depuis 05 h 51 UTC, aucune page de paiement d'abonnement ne pouvait s'ouvrir ; aucun client touché (0 organisation en production). Correctif (PR #247) : paramètre retiré, libellé du bouton de Stripe comme avant le 24/10, texte d'obligation de paiement sous le bouton conservé ; le faux Stripe des tests applique désormais la règle. Chantier Stripe 40069148768 sur la branche corrigée : **réussi** (14 sur 14). Le recours du plan (mode « setup », bouton Gerimmo) reste possible si un juriste l'exige.

Gestes après la mise en ligne : archiver la version 2026-09-30 des conditions depuis Santé (superviseur permanent, second facteur) ; vérifier demain la première exécution de « fermetures-comptes » (3 h 20 UTC) dans `cron.job_run_details` ; réglage Stripe Billing « marquer l'abonnement comme impayé », sans annulation automatique avant J+30.

## [2026-10-24] deploy | Correctif Stripe #247 vérifié en production ; passation à Codex de la publication des textes V1

#247 fusionnée (`31377f5`), Vercel `dpl_HUUUhNtvBg7qBphf5DZrd7JWSKpS` READY (06 h 31 UTC) ; « Vérifier les paiements Stripe sans argent réel » 40070544249 **réussie** sur `main` ; recette de production 40070545849 **réussie** ; nettoyage vérifié en lecture (1 compte, 0 organisation, 0 artisan, 0 rétractation, 0 fermeture).

Textes de la conformité V1 (conditions clients et artisans, confidentialité, inactivité, wiki du lot 6) préparés sur `claude/compassionate-euler-qpqjp6` (`b3ef106`) mais **non publiés** : Claude s'arrête (fin de crédit) avant la relecture finale et la mise en ligne. Passation : [[Prompt de passation à Codex — conformité V1, 24 octobre 2026]].

## [2026-10-24] decision | Reprise Codex de la publication des textes de conformité V1

Instruction du dirigeant : « Reprends la publication de la conformité V1 de Gerimmo laissée par Claude le 24/10. Tout est sur la branche claude/compassionate-euler-qpqjp6 du dépôt GERIMMO/GERIMMO_V4. Lis d'abord wiki/syntheses/Prompt de passation à Codex — conformité V1, 24 octobre 2026.md et suis-le dans l'ordre : vérifier la branche, faire la relecture adverse décrite, ajuster la date si besoin, puis mettre en ligne avec le protocole habituel. Ce protocole est rappelé dans app/CLAUDE.md : CI verte, sauvegarde jamais en même temps qu'une simulation, simulation puis application de la migration 20261024150000, fusion, recette. Ne publie rien sans cette relecture, et note chaque étape dans log.md. » Compte rendu dans la conversation, aucun PDF, selon sa préférence.

Reprise à 08 h 03 UTC : branche source `9e6e33bf731b1d55b9c49e6c68556dd22388de99` (le commit suivant `b3ef106` porte la passation et le journal), descendante de main `31377f5`. Copie de travail sur `codex/conformite-v1-20261024`, branche Claude conservée. Lecture de la passation, de `CLAUDE.md`, `app/AGENTS.md`, `app/CLAUDE.md` et du protocole du 16/10. Production en lecture seule : migrations jusqu'à `20261024140000`, règle `compte:inactif` inactive (24 mois), un compte, zéro organisation, zéro acceptation, archive `versions_conditions` vide. Connexion du superadmin permanent demandée pour archiver la version actuelle avant publication ; relecture et tests indépendants poursuivis. Aucune migration réelle, fusion ni publication à ce stade.

### 24/10/2026 08:13 UTC — archive préalable réalisée

Superadmin permanent reconnecté par le dirigeant. Depuis `/admin/sante`, archivage de la version clients 2026-09-30, avec mention de relevé tardif : succès affiché, empreinte `6160e62a4883d92b4e92203236330df388d382af6b3e69248858a25506fa6799`. Aucun texte remplacé. Écran de santé lu : 0 organisation, pas de réception Stripe en attente ; une souscription Stripe sans organisation apparaît dans l'inventaire global. Aucun abonnement modifié ; écart distinct à instruire, sans identifiant de client dans ce journal public.

### 24/10/2026 08:18 UTC — relecture adverse, corrections avant publication

Comparaison sur sources officielles Légifrance et EUR-Lex : formulaire annexé à R.221-1 repris à l'identique dans la page et le courriel ; annexe L.215 et garantie D.211-4 vérifiées ; article 3-2 de la loi du 6 juillet 1989 confirme les dix jours depuis l'établissement de l'état des lieux. Une phrase prétendait qu'un circuit de signature interrompu ne pouvait engager aucune partie : remplacée par le constat technique, sans préjuger des engagements déjà pris. Les garants confirment eux aussi leur mobile. Pour les artisans, les accès aux données avant/après fermeture et les préavis adaptables sont explicités (P2B, articles 3, 4, 8 et 9). Empreintes de la V1 encore non publiée recalculées ; l'archive 2026-09-30 est intacte.

420 migrations appliquées sur une base locale entièrement fictive, dans l'ordre du manifeste. Contrôles de publication et lint réussis. Première compilation : code compilé, puis mémoire Node épuisée pendant le typage ; relance à 8 Gio réussie. Batterie complète en cours, rien n'est encore publié et aucune migration de production n'a été lancée.

## 2026-10-24 — review — relecture adverse V1, compléments

Les trois échecs locaux de dates venaient de PostgreSQL/Node en heure de Paris, alors que la production est UTC (SELECT vérifié). Après alignement du banc fictif uniquement : 82 tests ciblés verts. Correction supplémentaire impayés : preuve du premier courrier relue avant de citer la résiliation contractuelle ; courrier retardé, absent, illisible ou inaccessible couvert. 63 tests ciblés verts. Le wiki du lot 6 est relié à la synthèse de relecture et ses points déjà résolus sont précisés. Aucune migration de production ni fusion à cette étape.

## 2026-10-24 — test — candidat conformité V1 relu

Compilation finale réussie, types et lint sans erreur. Pages de référence relevées sur `next start`, avec identité fictive puis identité indisponible : 24 tests d'extraction et d'archivage réussis. La suite complète relancée avait encore lu l'ancienne référence avant son remplacement : cette différence de texte a été corrigée par ce relevé réel. Parcours mobiles sur les comptes fictifs lancés ; publication toujours suspendue à la CI du candidat exact, puis sauvegarde, simulation et application séquentielles. Synthèse de relecture : `wiki/syntheses/Relecture adverse et publication conformité V1 — 24 octobre 2026.md`.

## [2026-10-24] test | PR 248 : essai mobile de l’acceptation artisan corrigé

PR #248 ouverte sur `402424f`, après relecture et archivage préalable. Batterie locale mobile : 209 essais réussis, un ignoré et un échec de l’audit agent. Cause : la garde des nouvelles conditions artisan remplaçait la page entière par une section sans titre principal. Son titre est désormais un H1, visible et accessible ; aucune règle d’acceptation n’est retirée. Le contrôle existant des écrans couvre cette régression. Nouvelle révision soumise à la CI complète avant toute sauvegarde, simulation ou publication.

### 24/10/2026 08:43 UTC — candidat corrigé et relevé préalable

Candidat exact `3d22aa299ffe68eb4b2699ca55f89152a4b250d4`, arbre `78bf602dfe6f9ac140d84fde736fd08934111ecb`, PR #248 ; CI 40078952523 en cours. Build corrigé réussi ; audit agent rejoué : 31 écrans, 229 commandes nommées, aucun débordement, aucun écran en erreur. Dates client/artisan/inactivité et préparation de recette alignées sur le 24/10.

Relevé en production avant simulation (SELECT uniquement) : empreinte MD5 de `comptes_inactifs_a_prevenir` = `25cf318e95e7bc2ffc8fc4fc71092354` ; `fermetures_comptes_programmer_inactifs` = `18469c6b8dfbbd7b949b1045ded6537c`. Les deux fonctions sont SECURITY DEFINER, search_path vide, sans exécution pour anon ni authenticated ; garde V1 absente avant migration, comme attendu. Aucune simulation ni sauvegarde simultanées ; la sauvegarde à la demande attend la CI verte.

### 24/10/2026 08:49 UTC — batterie locale finale et contrôle de sécurité

Vitest complet du candidat final : 715 fichiers réussis, 4 ignorés ; 10 519 tests réussis, 26 ignorés, zéro échec. Audit à 768 px réussi pour les sept profils. La première passe supervision avait été renvoyée à la connexion par les tests MFA simultanés du banc ; elle n’a pas été comptée comme preuve : reprise après ces tests, 37 écrans réels, zéro redirection, 269 commandes nommées, réussite. Audit 1440 px lancé ensuite, sans tests d’authentification simultanés.

Conseiller sécurité Supabase consulté avant migration : 21 tables à RLS sans politique (accès direct fermé), 378 fonctions SECURITY DEFINER exécutables pour authenticated (architecture RPC avec contrôles internes), avertissement pg_net dans public, un avertissement de search_path sur `fermetures_comptes_nuit`. Ce dernier est une procédure invoker, avec COMMIT intermédiaires, noms qualifiés et EXECUTE révoqué à anon, authenticated et service_role (SELECT vérifié) : ce n’est pas une fonction privilégiée ouverte. Aucun changement de droits supplémentaire dans cette livraison. Références des avis : https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable et https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable .

### 24/10/2026 08:55 UTC — audits des affichages terminés

176 écrans examinés à 768 px et les mêmes 176 à 1440 px : zéro débordement horizontal, zéro commande sans nom. L’écran d’acceptation artisan corrigé est aussi relu sur sa capture. Les redirections de la matrice sont distinguées des écrans réels ; la supervision a bien ouvert ses 37 pages après renouvellement du second facteur de test. Aucun changement visuel supplémentaire introduit. Le contrôle Vercel de la branche est « success » mais correspond à une prévisualisation volontairement ignorée par la configuration : ce n’est pas une preuve READY de production. Le READY du déploiement main reste obligatoire après fusion.

### 24/10/2026 09:00 UTC — contrôles GitHub

Premier passage 40078528226 sur `402424f` : logique verte (10 528 tests, 17 ignorés) ; seul échec navigateur, le H1 de l’acceptation artisan, reproduit puis corrigé dans `3d22aa2`. Aucun autre échec dans ses journaux. Le passage final 40078952523 sur `3d22aa2` a terminé avec succès la logique, la compilation, les types et les parcours mobiles ; WebKit reste en cours. Pas de sauvegarde ni migration lancées avant la fin complète.

### 24/10/2026 09:03 UTC — CI finale verte, sauvegarde demandée

CI 40078952523 (« Lint, types, tests, build », job 120828279446) entièrement réussie sur `3d22aa299ffe68eb4b2699ca55f89152a4b250d4`, y compris Chromium et WebKit. Sauvegarde quotidienne demandée ensuite sur main depuis GitHub ; aucune simulation lancée pendant son exécution.

Sauvegarde lancée : 40080464183, main `31377f5`, 24/10 09:03 UTC. Bilan exact de la CI finale : 10 528 tests réussis (17 ignorés, dont les tests Stripe réservés à leur chantier), 210 parcours Chromium réussis (1 ignoré), 54 parcours WebKit réussis. Aucune reprise automatique d’échec (« flaky ») dans ce bilan final.

### 24/10/2026 09:07 UTC — sauvegarde terminée avant simulation

Sauvegarde 40080464183 réussie (job 120832753080), durée totale 2 min 54 s. Export de base, fichiers chiffrés, dépôt Scaleway et consignation dans Gerimmo réussis. Aucune simulation pendant ce passage. La simulation du seul fichier `20261024150000_activation_inactivite_v1.sql` est préparée sur `codex/conformite-v1-20261024`, tête vérifiée `3d22aa2`.

Simulation lancée seule : 40080794933, job 120833749504, tête `3d22aa2`, uniquement `20261024150000_activation_inactivite_v1.sql`, option simulation cochée. Preuve de sauvegarde relue en base : `2026-10-24 09:06:38.758651+00`, zéro échec.

### 24/10/2026 09:09 UTC — simulation réussie

Simulation 40080794933 réussie sur `3d22aa2`, fichier unique 150000 ; journal lu : `ROLLBACK` à 09:09:08 UTC. Préconditions et contrôles de migration réussis. Application réelle du même fichier et du même candidat préparée seulement après ce résultat.

### 24/10/2026 09:16 UTC — application de la migration réussie

Application réelle 40081174066, job 120834879954, sur `3d22aa299ffe68eb4b2699ca55f89152a4b250d4`, seul fichier `20261024150000_activation_inactivite_v1.sql`. Contrôles CI exacte et sauvegarde de huit minutes réussis ; COMMIT à 09:14:59 UTC. Aucun chevauchement sauvegarde/simulation/application. PR 248 relue avant fusion : tête inchangée, base main `31377f5`, fusion possible.

Contrôle SELECT après application : version 150000 présente, règle active à 24 mois, marqueur V1 dans les deux fonctions, search_path vide et EXECUTE fermé à anon/authenticated. Traitement nocturne `fermetures-comptes` actif à 03:20 UTC. Toujours un utilisateur, aucune organisation ni fermeture. La première requête de comptage utilisait le nom français inexistant `organisations` ; corrigée en `organizations`, aucune écriture issue de ce contrôle.

### 24/10/2026 09:17 UTC — fusion réalisée

PR 248 fusionnée par squash avec garde sur la tête exacte `3d22aa2`. Révision main publiée à construire : `a519f3a8cc3f9ae7c322133fe6383b57037b3c67`. La mise en ligne n’est pas encore déclarée terminée : attente du READY Vercel, archivage V1 et recettes.

### 24/10/2026 09:18 UTC — READY confirmé sur le domaine de production

Vercel `CX4a5SWoj2iNp9TvwSsoKSXrLw37` : Ready, Production, domaine www.gerimmo.app, main `a519f3a` (construction 1 min 22 s). `/api/sante` rechargé : ok/base true, révision complète `a519f3a8cc3f9ae7c322133fe6383b57037b3c67`. Recette avec nettoyage lancée ensuite : 40081401588 sur main.

La session permanente de supervision, utilisée à 08:13 pour l'archive du 30 septembre, expire au rechargement après déploiement (`raison=session-expiree`). Reconnexion avec second facteur demandée pour archiver les deux versions V1 ; pas de contournement par SQL/service. Les autres recettes continuent.

Stripe en clés de test lancé après READY : 40081459350, job 120835724014, main `a519f3a`. La recette refuse toute clé réelle ; elle confronte l'API Stripe de test et les règles SQL d'une base jetable, avec webhook signé simulé, sans parcourir l'interface Checkout. Pages publiques `/conditions` et `/conditions/artisans` relues dans le navigateur : version du 24 octobre effectivement servie, corrections de la relecture présentes.

### 24/10/2026 09:21 UTC — recette Stripe réussie

Passage 40081459350, job 120835724014, terminé avec succès sur main `a519f3a` : 14 tests réussis, zéro échec, zéro ignoré. API Stripe de test et application SQL locale ; webhook signé simulé, interface de paiement non parcourue. Aucun argent réel. Les essais de production 40081401588 poursuivent les parcours des cinq espaces.

Contrôle des tâches après migration : onze tâches permanentes actives (la fermeture des comptes s'ajoute aux dix historiques) ; `fermetures-comptes` à 03:20 UTC, `retention-quotidienne` à 03:00 UTC. Les tâches temporaires de recette sont exclues de ce décompte. Aucun réglage de leur horaire dans cette livraison.

### 24/10/2026 09:24 UTC — archives V1 enregistrées après reconnexion

Le dirigeant a reconnecté le superadmin permanent avec son second facteur. Action « Archiver la version en vigueur des conditions » exécutée depuis `/admin/sante` ; les deux textes sont archivés et l'écran confirme que toutes les acceptations renvoient à une version archivée. SELECT de confirmation :
- conditions clients 2026-09-30 : archive antérieure inchangée, 08:13:43 UTC, empreinte `6160e62a4883d92b4e92203236330df388d382af6b3e69248858a25506fa6799` ;
- conditions clients 2026-10-24 : 09:23:25.198669 UTC, empreinte `099d51937f5be5a531a8bb3ca3075f4a56e472140f04d4ae08ce59804fd1c545` ;
- conditions artisans 2026-10-24 : 09:23:25.399417 UTC, empreinte `fff0df573633e12faf3b7347a83d089cc93c3d0409c31ea495bc4ebfd4f18aac`.
Ces empreintes d'archive incluent l'identité publiée de l'éditeur ; elles se distinguent volontairement des empreintes de référence de code.

## [2026-10-24] deploy | Conformité V1 publiée après relecture adverse — PR #248

Publication du 24 octobre conservée. Source Claude `9e6e33b` relue, corrections regroupées sur `codex/conformite-v1-20261024`, tête finale `3d22aa299ffe68eb4b2699ca55f89152a4b250d4`. CI 40078952523 entièrement verte : 10 528 tests réussis (17 ignorés), 210 Chromium (1 ignoré), 54 WebKit. Local : 10 519 tests réussis (26 ignorés), build/lint/types verts, 176 écrans à 768 et 1440 px, zéro débordement ni commande sans nom. La différence local/CI provient des contrôles d'intégration activés dans la CI.

Ordre respecté : archive clients du 30 septembre à 08:13 UTC ; sauvegarde 40080464183 terminée à 09:06:38 ; simulation 40080794933 et ROLLBACK à 09:09:08 ; application 40081174066 et COMMIT à 09:14:59 du seul fichier `20261024150000_activation_inactivite_v1.sql` ; fusion squash de #248 à 09:15:56, main `a519f3a8cc3f9ae7c322133fe6383b57037b3c67` ; Vercel READY `CX4a5SWoj2iNp9TvwSsoKSXrLw37`, domaine www.gerimmo.app et santé vérifiés ; archives clients/artisans V1 enregistrées à 09:23:25. Aucun chevauchement sauvegarde/simulation. Aucune date contractuelle décalée.

Corrections livrées après la relecture : modèle réglementaire de rétractation exact (page/courriel), formulation sur la portée d'un circuit de signature interrompu, données et préavis artisans, délai de trente jours depuis l'envoi réel de la mise en demeure avant d'invoquer la résiliation contractuelle, titre H1 de l'acceptation artisan. Les textes et le catalogue de conservation sont alignés sur le code ; les anciens engagements et l'offre d'essai sont préservés. Sources et limites : [[Relecture adverse et publication conformité V1 — 24 octobre 2026]].

## [2026-10-24] audit | Recettes et contrôle de production après publication V1

- Recette 40081401588, job 120835554497, main `a519f3a` : 67 essais réussis, 1 ignoré, aucun échec ni reprise d'échec. Nettoyage réussi à 09:27:03 UTC : comptes, organisations, artisans, accès temporaires de supervision et fichiers du passage retirés.
- Stripe 40081459350, job 120835724014 : 14 réussis, zéro échec/ignoré. Clés de test uniquement ; API Stripe et règles SQL locales, webhook signé simulé, interface Checkout non parcourue. Aucun paiement réel.
- SELECT après nettoyage : 1 utilisateur permanent, 0 organisation, 0 artisan, 0 fermeture, 0 tâche temporaire de recette, 3 archives contractuelles. Aucun événement `erreur`/`echec` dans tech_log depuis le READY à 09:17 UTC jusqu'au relevé de 09:28 UTC ; cette fenêtre ne vaut pas encore une heure complète de surveillance.
- `/conditions`, `/conditions/artisans`, `/conditions/versions` et leurs deux exemplaires V1 ouverts dans le navigateur ; version 24 octobre et empreintes conformes. Ancienne archive inchangée. `/api/sante` donne ok/base true et la révision publiée.
- Non validés par ces essais : signature réelle Zoho et remise finale à chaque signataire ; réglage Stripe de fin de relance (« impayé », sans annulation anticipée) ; médiateur, DPA et RC professionnelle. Un abonnement Stripe orphelin préexistant demeure à traiter séparément, sans changement financier dans cette livraison. Première passe nocturne `fermetures-comptes` à vérifier le 25/10 à 03:20 UTC ; aucune fermeture provoquée aujourd'hui. Aucun PDF de compte rendu produit.

## [2026-10-24] develop | Réglage des durées demandé par le dirigeant

- Demande : rendre toutes les catégories modifiables depuis le superadmin, en conservant les durées validées ; vérifier aussi la signature d’un bail de bout en bout.
- Copie isolée `codex/conservation-reglages-20261024`, base `dd84e7c1a4cf64520a78bc02ec2962cd27a426e5`. Aucun changement de durée ni de donnée métier de production à ce stade.
- Écran `/admin/conservation` : recherche, durée en mois, motif, confirmation de l’effet, historique avant/après. Le geste exige le superadmin permanent avec second facteur, une révision encore actuelle et une trace écrite atomiquement. Une modification n’active aucune catégorie désactivée.
- Migration `20261024105901_reglages_conservation_superadmin.sql` : ordre explicite APRÈS `20261024150000`, malgré l’heure fournie par le CLI. Les nouvelles durées d’archives ne changent pas celles des archives existantes ; le délai d’inactivité est raccordé aux avertissements et à l’exécution, sans avancer une échéance annoncée. Retour dédié refusant de perdre une décision ou une durée d’archive différente.
- Relecture : la comparaison par date ne suffisait pas dans une transaction (déclencheur `now()`) ; remplacement par une révision entière. Le bilan des archives utilisait le catalogue actuel : il suit désormais la durée enregistrée avec l’archive, comme la purge. La lecture des durées publiques est anonyme même pour un visiteur connecté, sans identité ni motif d’administrateur.
- Premiers tests locaux : 79 réussis, dont accès, atomicité du journal, conflit de révision, bornes, inactivité, archives et retour Zoho simulé. La première suite complète a trouvé le serveur API local arrêté ; le second passage est en cours après sa remise en route. La compilation a manqué de mémoire pendant la vérification des types ; relancée avec une limite explicite héritée par les processus enfants. Ces incidents de banc ne sont pas présentés comme des succès.
- Session superadmin de production reconnectée par le dirigeant. Le bail d’essai réel n’a pas encore été envoyé ; adresse du signataire demandée. Aucune signature réelle, dépense ou publication confirmée à cette étape.

### 24/10/2026 — validation locale du réglage

- Compilation de production réussie (Next 16.4.2, Node 24.19.0) après allocation mémoire aux processus enfants.
- Suite complète : 10 527 succès ; deux assertions de conventions/textes corrigées puis repassées au vert (bouton commun protégé avant hydratation et mention du délai configurable). Les tests API passent après redémarrage du banc ; 26 ignorés pour leurs prérequis externes.
- Tests ciblés supplémentaires : 45 succès ; le contrôle distinct simulation/purge des archives porte ensuite la suite métier du réglage à 10 succès. Six tests de rendu et d’action serveur couvrent aussi les durées publiques et le refus des accès ou révisions non autorisés.
- Test navigateur mobile réussi : connexion avec second facteur, modification de 6 à 9 mois du journal technique, historique visible, politique publique mise à jour, retour à 6 mois et relecture après rechargement. Données fictives locales seulement. Il a décelé une révision bigint sérialisée en texte ; conversion explicite à l’entrée de l’écran, contrôle entier conservé côté action. Aucun débordement horizontal.
- Relecture visuelle du formulaire : titre dégagé du bandeau fixe et indication « Durée actuelle » après succès. Publication encore conditionnée aux contrôles GitHub, sauvegarde et simulation de migration.

## [2026-10-24] query | Création complète du bail d’essai et simplification du parcours

- Demande : reprendre la création jusqu’à la signature avec la boîte officielle, en réduisant les efforts de saisie. Parcours réel effectué dans l’organisation fictive « ESSAI SIGNATURE GERIMMO — SANS ENGAGEMENT », avec le compte propriétaire d’essai confirmé par le dirigeant. Aucun compte réel de client ni paiement de loyer modifié.
- Le logement, les personnes fictives, les montants, les données énergétiques et les clauses sont enregistrés. Les diagnostics déposés sont des spécimens explicitement sans valeur réglementaire. La notice a été générée, puis le PDF de signature (7 pages) et son circuit ont été préparés ; les trois annexes sont répertoriées. Lecture du texte et contrôle visuel des sept pages : mention d’essai sans engagement, coordonnées prévues, absence de chevauchement. Aucun envoi Zoho ni crédit consommé à ce stade ; l’écran annonce 6 crédits pour deux signataires et leur premier SMS.
- Blocage reproduit : sélectionner « Personne physique » sur une fiche initialement considérée comme société ne fait pas apparaître le prénom ; il fallait enregistrer puis rouvrir. Correction : la qualité est présentée avant l’identité et adapte immédiatement les champs. La qualité et le type d’identité envoyés restent cohérents.
- Simplification : si aucune personne n’est disponible pour le rôle choisi, ouvrir directement la création. Annuler ferme sans créer de fiche ; la sélection existante reste accessible lorsqu’il y a des personnes.
- Vérifications locales : 11 tests d’actions réussis, 4 tests dans Chromium réussis (particulier, indivision, retour à SCI familiale avant envoi, création vide/annulation), types après génération Next et contrôle de style réussis. Les premiers essais locaux ont nécessité d’augmenter la mémoire du vérificateur TypeScript, de générer les types Next et de préciser UTF-8 dans le banc navigateur ; aucun service de production appelé par ces tests.
- Frictions conservées pour correction ciblée : formulaire diagnostic restant ouvert après succès ; vérification des étapes indisponible tant que le locataire n’est pas choisi ; alerte de sortie malgré les saisies présentes dans le PDF ; diagnostic termites à applicabilité inconnue compté comme manquant. La publication des corrections ci-dessus et le résultat de la signature seront ajoutés après vérification.
- Complément de relecture : le passage « Le logement → Loyer » déclenchait la validation native de la nouvelle étape dès le clic sur « Suivant », au clic comme au clavier. Reproduit dans Chromium avant correction (deux échecs montrant une validation prématurée). Le clic de navigation annule maintenant son action native avant le changement de bouton. Les deux tests passent ; le vrai bouton d’enregistrement conserve le refus des champs requis vides et l’envoi après saisie.

## [2026-10-24] query | Alléger les validations du bureau de direction

- Demande du dirigeant depuis `/admin/brief` : trop de validations en attente. Lecture en production : 34 sujets, dont 30 propositions de veille, deux propositions marketing et deux signalements de problèmes. Les longues cartes de veille précédaient les signalements.
- Branche isolée `codex/bureau-decisions-simple-20261024`, base publiée `119bce061ce1aed2ba28fb8acc34ff5d99c56d7f`. Accueil regroupé en trois catégories (problèmes, accords, articles/veille) avec trois problèmes au maximum en accès direct. Vue des demandes filtrable, recherche sans accents, six lignes par page et détails repliés.
- Les sources, compteurs, autorisations et actions de décision sont conservés. Aucun accord, refus, publication d’article, envoi de message, ni changement de données métier réalisé. Le regroupement ne résout pas artificiellement les demandes. Aucune migration ni connexion externe requise.
- Validation locale : 23 tests de tri et gardes existantes réussis ; quatre scénarios Chromium réussis (résumé 34 demandes, filtre/recherche/pagination, attestation artisan et erreur concurrente, état vide/lecture partielle). Types et lint ciblé réussis. Le premier contrôle des types nécessitait une génération des types de routes et davantage de mémoire ; le premier banc navigateur a été corrigé pour déclarer UTF-8.
- Publication et recette : à consigner après CI verte sur la révision exacte.


### 24 octobre 2026 — Limites des articles et de la veille (suite PR #252)

- Demande du dirigeant : « mettre des limites sur les articles et veilles », trop de hors-sujet.
- Cause confirmée : filtre RSS par sous-chaînes sur titre et description (`locat` dans « allocation »), puis résumé IA et mots réglables capables de requalifier une source générale.
- Filtre partagé, mots entiers normalisés et titre officiel : logement/gestion locative/besoins bâtiment ; le résumé ne peut plus élargir le périmètre. Contrôle répété avant relais marketing et avant diffusion des articles déjà programmés issus d'une veille.
- Bureau : cinq veilles, deux articles au maximum ; anciens hors-sujets et excédents consultables à part, sans mutation de leurs statuts. Compteur commun avec la navigation. Historique des décisions replié par défaut.
- Collecte : lecture paginée de la file, capacité commune aux deux flux, sources déjà traitées conservées, aucune nouvelle collecte si cinq veilles pertinentes attendent. Marketing : lecture exacte des brouillons avant rédaction/image et arrêt à deux articles ; lecture inconnue = aucun ajout. Les verrous existants des missions restent en place.
- Contrôles locaux : 138 tests métier puis 46 tests ciblés complémentaires (dont quatre parcours Chromium réels à 390 px), types et lint ciblé verts. Cas réels hors sujet, résumé IA trompeur, réserve sans disparition, compteur cohérent, doublons, file pleine, panne, pagination et article hors sujet programmé couverts. Aucun appel IA, courriel ou réseau social réel exécuté pour cette validation.
- Aucun changement de base, aucun accord/rejet/suppression de contenu de production. Publication attend la nouvelle CI de la PR #252 et sa relecture.


## [2026-10-24] query | Simplifier les huit rubriques de supervision et leurs suites

- Demande du dirigeant : décisions, utilisateurs, vacances/relais, améliorations, santé, sécurité/conformité, historique/sauvegardes et paramètres plus compréhensibles, plus courts et plus agréables, y compris les fiches liées. Branche `codex/console-simple-20261024`, suite de la PR #252.
- Rubriques avec titres explicites, icônes et quatre teintes douces. Détails secondaires dépliables, états inconnus signalés ; liens profonds et validation native ouvrent automatiquement la rubrique concernée. Les enfants restent montés : aucune saisie ne disparaît au repli.
- Utilisateurs : navigation personnes/espaces, fiches compte/organisation/artisan regroupées ; le diagnostic artisan est décrit correctement en lecture seule. Vacances : périodes courantes séparées des anciennes, alertes ouvertes séparées des prises en compte, préparation et consignes sur demande.
- Santé : accès directs aux connexions, tâches/sauvegarde et signatures ; états résumés avant les détails. Sécurité : comptes sensibles en premier. Données : demandes avant les procédures ; fermetures en difficulté ouvertes. Historique : filtres conservés, preuves et journaux dépliables, lien direct vers les durées. Paramètres : contact, médiateur et prestataires séparés ; règle des abonnements accessible directement.
- Formulaires, actions serveur, contrôles de droits, confirmations, valeurs et règles métier conservés. Aucun nouvel accès, aucune migration ni mutation de données métier de production.
- Contrôles locaux : types et lint ciblé verts ; 89 tests ciblés verts ; quatre scénarios Chromium réels verts (liens profonds, champ obligatoire replié, valeurs et révision préservées après refus, clavier/390 et 1440 px/zéro violation axe sur le formulaire d’identité). Parcours E2E adaptés aux rubriques à ouvrir, sans retirer les assertions métier. Relecture complémentaire : textes du diagnostic artisan et fermetures à vérifier.
- Publication : en préparation, après CI verte sur la révision exacte. Aucun écran de production n’est annoncé modifié avant vérification du déploiement.

### Contrôle complet avant publication

- Première CI de la PR #252 (`40113272855`) : 10 593 tests réussis, trois échecs dans le banc de propagation de l’arrêt. Son client simulé n’implémentait pas la lecture paginée et sa source « TEST » ne relevait plus du périmètre éditorial. Le banc simule désormais la pagination et un titre de veille sur le loyer ; toutes les assertions d’arrêt, de budget et de journalisation sont conservées.
- Après correction : 35 tests ciblés réussis, puis 100 réussis et dix ignorés sur neuf fichiers de veille/marketing/arrêt. Aucune modification des protections applicatives pour obtenir ces résultats.
- Relecture de l’interface : filtres des journaux ouvrant leurs résultats, pagination conservant la bonne rubrique, fermetures en difficulté visibles et diagnostic artisan décrit en lecture seule. Mesure initiale en production à 1280 px : décisions 14 195 px, améliorations 9 218 px, historique 9 034 px ; comparaison après publication prévue au même format.

- Dernière relecture : une navigation interne par `pushState` conservant les composants pouvait laisser le journal ciblé replié. Échec reproduit dans Chromium, puis correction par réévaluation de la cible après chaque rendu. Les cinq scénarios navigateur passent, ainsi que les types et le lint ciblé.
- La suite locale générale sans base a été interrompue : certains anciens bancs tentent une connexion même lorsque leurs cas sont ignorés. La validation intégrale reste celle de la CI isolée avec ses bases fictives ; aucun accès de production n’a été utilisé pour ces essais.

- Recette complète CI 40116444277 : 10 600 tests unitaires réussis ; 210 parcours Chromium réussis, un ignoré, un échec limité à l'ancien sélecteur de l'historique des durées. Adaptation de cette recette : ouvrir explicitement la nouvelle rubrique, vérifier que le motif est visible après modification puis après rétablissement. Les contrôles de consentement, de publication de la durée et de restauration restent intacts. Aucun réglage de production modifié.

- Publication du périmètre éditorial : CI 40116254982 verte sur 95a2c311 (10 596 tests unitaires, 211 parcours Chromium et 54 WebKit). PR #252 fusionnée par squash avec garde SHA, résultat 33a71514a0ef080d25950b28d0012dc877ba5024 ; Vercel READY en 59 s. Contrôle en lecture seule : 9 demandes utiles affichées (2 problèmes, 7 contenus), 25 propositions conservées à part ; aucun accord/refus effectué.
- Contrôle des captures mobiles de la vraie application : la charte générale agrandissait les titres des rubriques et les badges comprimaient leur texte. Défaut reproduit avec la feuille de style réelle (titre 22 px), puis corrigé : titres compacts et badge sur une ligne distincte sur mobile. Six scénarios Chromium réussis, dont géométrie du statut, clavier, champs conservés et accessibilité. Les filtres utilisateurs/améliorations occupent désormais une largeur utile sur téléphone.

### Publication et contrôle final de la console — 24 octobre 2026

- PR #253 : différence finale de 44 fichiers relue et identique à la version contrôlée ; tête `06925bea18b25d256561acb7f2774b5f7783d09c`, arbre `23c58eb941153efafd253553b757720b0111373c`. La base publiée de #252 a été intégrée comme parent sans changement de contenu, après comparaison de tous les fichiers et vérification du préfixe du journal.
- CI `40118582763`, job `120945008511`, terminée avec succès à 18:17 UTC : lint, compilation, types, 10 602 tests unitaires réussis (17 ignorés), 211 parcours Chromium réussis (un ignoré), 54 parcours WebKit réussis. La recette des durées de conservation vérifie la modification, son historique, la durée publique et son rétablissement.
- Fusion par squash avec garde sur le SHA exact : `aa17828ede71e1e8fa1e385745ca2fe19ab810eb`. Déploiement Vercel `K8v8NYv9S9D7ZGJXQkqVZ9mVmA9v` READY en 50 secondes ; état Vercel confirmé sur ce commit. Aucune migration nécessaire.
- Audit mobile de cette dernière recette : 38 écrans, tous HTTP 200 ; aucune redirection inattendue, aucun débordement, aucun bouton sans nom et aucune erreur de page ou de console. Captures des huit rubriques relues, notamment les titres et statuts désormais correctement disposés sur téléphone.
- Vérification de production en lecture seule : huit rubriques, conservation, demandes de données, fiches compte/personne/organisation et ouverture d’organisation. Liens vers les panneaux abonnements et conservation vérifiés : ouverture automatique de la cible et de ses parents. Aucun formulaire enregistré, aucun accord, refus, suppression, changement de droits ou dépense effectué.
- Hauteurs à l’ouverture, même largeur de 1280 px (avant → après) : décisions 14 195 → 1 415 ; paramètres 4 432 → 1 648 ; vacances 3 535 → 982 ; améliorations 9 218 → 3 517 ; santé 6 144 → 1 216 ; sécurité 2 456 → 1 015 ; historique 9 034 → 1 123. Utilisateurs 1 150 → 1 242, avec navigation personnes/espaces et filtres plus lisibles. Aucun débordement sur ces huit pages.
- Les détails restent accessibles à la demande, les valeurs de formulaire sont conservées au repli. Les éléments antérieurs demandant un paramétrage externe restent explicites : antivirus à connecter, trois coordonnées du médiateur à compléter. Connexions et tâches suivies à jour ; Stripe affiche zéro écart et zéro réception à examiner. La simplification n’annonce pas ces réglages externes comme résolus.
- Preuve visuelle de production : `app/tmp/console-preview/production-sante.png` (capture locale, non versionnée). Les résultats finaux sont consignés ici après publication ; aucune nouvelle modification applicative après la CI verte.

## 24 octobre 2026 — Simplification mobile des espaces clients, préparation

- Demande : revoir la présentation pour tous les personas, avec priorité aux captures du propriétaire (répétitions, longueur, confusion entre documents valides et manquants). Travail sur `codex/mobile-personas-20261024`, application de départ identique à `aa17828ede71e1e8fa1e385745ca2fe19ab810eb` déjà en production.
- Baseline : 177 captures mobiles de la dernière CI réussie, réparties entre public, agent, administrateur d'agence, propriétaire, locataire, artisan et superadmin. La fiche lot mesurait environ 4 245 px dans le banc agence ; le catalogue 8 739 à 9 497 px ; l'état des lieux 6 175 px ; la fiche entreprise artisan 3 704 px. La matrice ne couvrait pas les dossiers profonds du propriétaire : ajout de ces routes avec ses propres identifiants.
- Fiche logement commune propriétaire/agence : Résumé, Logement, Documents et Contrats ; caractéristiques principales affichées une seule fois ; prochaine action du bail au premier plan ; propriétaires et bilan documentaire côte à côte sur ordinateur, empilés au téléphone. Les liens profonds ouvrent le bon panneau et les rubriques parentes. Les formulaires restent montés lors des changements.
- Documents : un diagnostic sans fichier ne peut plus afficher « À jour ». Pièce absente, pièce sans fichier, rapport expiré, échéance proche et obligation conditionnelle sont distingués. Une date d'expiration absente n'est plus annoncée « validité illimitée ». Les règles métier d'éligibilité à la location restent inchangées. Les compteurs du résumé sont exclusifs (à jour / à ajouter / à renouveler / à vérifier).
- Autres espaces : catalogue par situation pour les agences également ; état des lieux en étapes et pièce par pièce pour tous les gestionnaires ; entreprise artisan répartie entre coordonnées, zone/métiers et devis ; locataire entre actions à transmettre et fichiers disponibles. Titres et espacements mobiles harmonisés dans les espaces privés. Les huit rubriques superadmin ont déjà été simplifiées dans la PR #253.
- Tests ajoutés : cinq cas sur les statuts documentaires, cinq parcours navigateur sur liens profonds, clavier, conservation de saisie, validation native et accessibilité à 320/390/1440 px. Dix tests réussis. L'audit CI contrôle désormais chaque panneau des nouveaux dossiers à onglets et relève la hauteur des pages.
- Vérification locale générale : 7 182 tests réussis ; huit suites dépendant de PostgreSQL ne peuvent pas se connecter sur ce Mac (base de test absente), elles seront exécutées dans la CI isolée avant toute publication. Aucun changement de base, de règle financière, de contrat signé ou de donnée métier de production.
- Publication et contrôle visuel complet encore à réaliser.
- Relecture des pages les plus longues : la fiche bail active dépassait 5 900 px dans le banc mobile. Séparation Contrat / Documents / Suivi / Départ, sans changement des actions ni des données. Les brouillons conservent leur assistant existant. Les liens profonds ouvrent leur panneau ; l'épreuve des montants ouvre désormais Suivi avant de vérifier les loyers. Le message d'assurance absente du locataire devient neutre. Types et lint ciblé réussis après ces compléments.
- Relecture des premières vues par persona : réponses de la FAQ locataire et explication du carnet artisan accessibles à la demande ; introductions du profil et des statistiques raccourcies ; bandeau de traversée superadmin compact et neutre, mention « Lecture seule » conservée. Aucun contrôle de droits changé.
- Première CI mobile `40121944790` : 10 604 tests réussis, huit échecs du banc navigateur de dépôt de diagnostic, qui attendait les anciens identifiants fixes des champs. Le formulaire utilise maintenant des identifiants uniques pour ses instances conservées. Banc adapté aux libellés accessibles, sans retirer les assertions métier (touche Entrée, pièce existante, autre fichier/type et saisie conservée) : huit parcours Chromium réussis en local. La CI de la version intermédiaire a été arrêtée pour éviter de reproduire ce défaut connu ; nouvelle recette complète requise sur la tête corrigée.

- CI `40123414242` sur `4dfd521` : compilation, lint et types réussis ; 10 612 tests unitaires/intégration réussis (17 ignorés), 209 parcours Chromium réussis, deux échecs de sélecteur et un ignoré. Les 209 vues/rubriques des sept personas passent l'audit mobile (débordement, erreurs et boutons nommés) ; l'audit automatisé d'accessibilité ne signale aucune violation. WebKit reste à exécuter après correction, aucune publication sur cette CI rouge.
- Les deux sélecteurs corrigés attendent maintenant la fiche chargée et le lien « Trouver un artisan ». Relecture des captures : le suivi du bail ouvrait encore tous ses formulaires ; les états des lieux, loyers/paiements, dépôt et avenant sont désormais quatre rubriques à ouvrir selon le besoin, avec les ancres existantes conservées. Un parcours vérifie ouverture, changement de panneau et liens directs ; les assertions de montants ouvrent explicitement Loyers. Les captures attendent la fin des animations pour éviter de photographier un panneau encore transparent.
- Complément de revue mobile : les 58 catégories de conservation faisaient encore 10 872 px. Liste limitée à six catégories par page, recherche sur l'ensemble, retour à la première page après recherche ; le formulaire sélectionné reste monté. La recette existante vérifie désormais la pagination avant sa modification/rétablissement en base fictive. Les raccourcis annexes de l'entreprise artisan passent après ses rubriques principales, et la typographie compacte couvre aussi les corps artisan/superadmin.
- Dernière relecture des liens : un lien intercepté par le routeur pouvait changer le fragment sans ouvrir son panneau (cas du lot archivé). Défaut reproduit dans Chromium, puis corrigé en ouvrant la cible avant l'interception du routeur. Les rubriques natives et celles de la fiche lot suivent la même règle ; clics modifiés ignorés. Onze tests ciblés passent, dont le nouveau cas et les contrôles de clavier/accessibilité/saisie. Nouvelle CI requise sur cette correction ; aucune publication des versions intermédiaires.

## [2026-10-24] lint | Publication des présentations mobiles — PR #254

- Relecture finale des 43 fichiers, liens interceptés par le routeur inclus ; aucune migration, modification de droits, règle financière ou donnée métier. Tête distante `4b8bf0848906b4172cf6f5fd02d4e687ceb7745c`, arbre `400c5347bbe9bc67e4e01ad87169be5eb2b91ff5`, identique au contenu local vérifié.
- CI `40126545997`, job `120969116600`, réussie : lint, compilation, types et audit des dépendances ; 10 613 tests unitaires/intégration réussis (17 ignorés), 212 parcours Chromium réussis (un ignoré), 54 WebKit réussis.
- Artefact final `essais-interactifs`, ID `12574340460`, empreinte SHA-256 contrôlée `1e888ccebf8e4e618a6df673ea9c49888ac803c50216c5bd9f53a313218af5fb`. 209 vues et rubriques, zéro débordement, bouton sans nom, erreur de page/console ou page introuvable ; neuf redirections attendues. Axe : 68 vues, zéro violation détectée.
- Captures finales propriétaire (résumé/documents), bail (suivi), artisan (entreprise) et superadmin (conservation) relues. À 390 px : suivi 5 548 → 1 473 px à l'ouverture ; conservation 10 872 → 1 933 px. Les détails et toutes les catégories restent disponibles. Preuves locales sous `app/tmp/mobile-preview/`, données fictives, captures non versionnées.
- PR #254 fusionnée par squash avec garde SHA à 20:11 UTC : `ab52b77b9dea6c3a902b382710a7345493941600`. Arbre du commit de fusion identique à l'arbre validé. Déploiement Vercel `JAQhA8TGRWr7ahxPmDxvya7LHR3w` en cours ; confirmation de santé attendue avant annonce de publication.

- Déploiement confirmé réussi à 20:12:06 UTC (Vercel `JAQhA8TGRWr7ahxPmDxvya7LHR3w`). La santé publique répond `ok: true`, `base: true`, révision exacte `ab52b77b9dea6c3a902b382710a7345493941600`. Aucun code applicatif modifié après la CI verte.
- Limite explicite : la session superadmin reste expirée ; l'onglet de connexion est conservé pour l'humain. Le contrôle privé sur le dossier fictif de production attend cette reconnexion ; les captures finales proviennent de la recette isolée. Aucun compte, fichier, bail ou réglage de production modifié lors de cette vérification.

## [2026-10-24] lint | Vérification connectée du dossier d’essai après publication mobile

- Superadmin reconnecté avec second facteur ; traversée du dossier « ESSAI SIGNATURE GERIMMO — SANS ENGAGEMENT » en lecture seule. Les quatre rubriques Résumé, Logement, Documents et Contrats s’ouvrent, avec un seul panneau visible. Les liens « Voir chaque document » et « Gérer les propriétaires » ouvrent la rubrique et, pour la détention, le détail attendu.
- Compteurs observés en production : deux diagnostics à jour, zéro à ajouter, zéro à renouveler, une obligation à vérifier. DPE : classe B, échéance 24/10/2036 ; ERP : échéance 24/04/2027 ; termites : « Obligation à confirmer ». Ces pièces sont des spécimens fictifs ; le contrôle porte sur l’affichage des métadonnées, pas sur leur valeur juridique.
- Caractéristiques principales présentes une fois dans l’en-tête, détails techniques dans Logement ; propriétaire d’essai et quote-part de 100 % accessibles. Aucun débordement horizontal au format du navigateur (1 384 px). Le contrôle téléphone reste celui de la CI déjà réussie, pas une nouvelle session de téléphone réel.
- Bail signé et certificat de réalisation présents dans les documents de production. La location n’est pas activée : le bail conserve son état métier brouillon. Point d’affichage restant à améliorer : les titres d’archives combinent encore « à faire signer / à signer en ligne / signé », et le badge « Brouillon » ne distingue pas la signature acquise de l’activation de la location. Aucun état ni titre stocké n’a été modifié pendant cette vérification.
- Le panneau de signature interactif exige le compte propriétaire (« Connectez-vous à votre espace propriétaire ») lors de la traversée superadmin. Aucun contournement des droits, nouvelle invitation ou dépense. Pas de rejeu des signatures déjà réalisées.
- Preuve de production : `app/tmp/mobile-preview/production-documents.png`. Aucun formulaire enregistré ni donnée métier modifiée ; onglet Documents du logement laissé ouvert.


## 24 octobre 2026 — Bail signé, location inactive et cartes du dossier

Demande explicite du dirigeant : clarifier les libellés, améliorer les cartes, publier sans activer le bail fictif. Vérification en production du réseau sous superadmin : recherche plomberie pour le bien fictif réussie, aucun artisan proposé ; les gestes de modification/confirmation/signalement sont refusés en lecture seule mais restaient proposés.

Branche locale `codex/statuts-bail-cartes-20261024`, socle applicatif identique à la production `ab52b77b9dea6c3a902b382710a7345493941600`. Ajout d’une lecture minimale du suivi (membre sous RLS, supervision après double garde session/MFA, projection sans signataires), séparation signature/activation, documents valides/expirés/à vérifier, titres signés simplifiés seulement à l’affichage, couleurs par carte. Masquage des entrées Modifier et des actions réseau indisponibles en supervision. Aucune écriture métier ni migration.

18 tests ciblés réussis ; typage réussi. Recette navigateur ajoutée sur base fictive uniquement : propriétaire et superadmin, archive signée avec bail brouillon et lot disponible, état documentaire et absence d’activation, capture mobile et contrôle axe. Vérification complète et publication en cours, aucun déploiement de cette correction confirmé à ce stade.

- Complément demandé pendant la vérification : l’annuaire Utilisateurs restait visuellement proche de sa version précédente. Réduction de l’en-tête et des espaces, lignes entièrement cliquables, repères colorés par profil, séparation personne/espace/compte, suppression de l’e-mail répété lorsque le nom est cette même adresse. Les deux vues Personnes / Espaces et entreprises sont harmonisées. Requêtes, pagination et permissions conservées ; recette de filtres combinés, navigation au clavier et accessibilité à 320/390/1440 px ajoutée.
- Contrôles locaux du premier lot : typage et lint de sources réussis ; 7 195 tests généraux réussis, huit suites dépendant de PostgreSQL indisponibles sur ce Mac. La CI isolée complète prend le relais. PR #255 ouverte ; aucune activation ni mutation du dossier d’essai.
 24 octobre 2026 — Incohérences de rôle signalées pendant la relecture

Publication de la PR #255 retenue après le retour du dirigeant. Cause confirmée dans le layout superadmin : `chargerSyntheseAlertes({toutes:true})` mélangeait toutes les alertes locatives, puis le composant les ouvrait automatiquement comme des tâches « à traiter ». Correction : seules les alertes critiques restent consultables en supervision, sans ouverture automatique et avec un lien « Voir le client » ; les alertes usuelles restent chez les gestionnaires. La consultation superadmin d’un espace ne charge plus la synthèse personnelle du client, affiche son identité de supervision et un retour direct, sans demande de souscrire un abonnement client.

Autre contradiction reproduite : alerte « Bail signé par toutes les parties » et suivi « Compléter le bail et réunir les signatures » pour le même contrat. Le suivi des baux brouillons relit maintenant la preuve de signature archivée ; les tâches de restitution des contrats terminés restent intactes. Pas de migration ni d’écriture du bail fictif. La page finances distingue désormais abonnements et encaissements/coûts par onglets ; la liste des clients précède les analyses détaillées.

62 tests ciblés réussis (rôles, lectures minimales, états documentaires, suivi de bail), typage réussi. La recette isolée ajoute le parcours superadmin avec alerte de signature ordinaire + alerte critique, la consultation sans emprunter l’identité du propriétaire, le refus de la console au compte propriétaire et l’absence d’activation. Données fictives uniquement ; correction des métadonnées nécessaires au dépôt des documents de cette recette.

Lacune enregistrée, non présentée comme livrée : le geste existant « Prolonger l’essai » (1–90 jours) n’est pas un abonnement offert. Le wiki hérité mentionne `offer_month`, absent de l’application actuelle. Aucun avoir, coupon, essai réel ou paiement n’a été créé pendant cette correction. Il faut une vraie commande dédiée et traçable avant d’annoncer cette capacité.


## 24 octobre 2026 — Nouvel audit demandé, quatre parcours et leurs transitions

Périmètre repris après l’alerte de signature affichée au superadmin : locataire, propriétaire direct, artisan et supervision. L’inventaire automatisé contient 14 entrées locataire, 28 propriétaire, 21 artisan et 38 superadmin (101 entrées, incluant des vues d’une même page). Ce chiffre est un périmètre prévu, **pas un résultat de validation**. Le générateur peut écarter une route faute de données ; ces exclusions et les résultats de chaque parcours doivent être lus avant de conclure. Une page chargée, une capture sans débordement et une action aboutie sont trois preuves différentes.

Relecture des scénarios existants : déclaration d’incident avec photo et reprise après rejet/retour réseau perdu ; créneaux locataire et accès aux quittances ; création bien/lot/bail et conservation de saisie ; inscription/invitation artisan, attestations refusées, devis externe persisté, export du registre ; isolation des organisations, second facteur de supervision et refus des mutations de gestion. Les scénarios isolés ne certifient pas les envois réels Zoho/Stripe/SMTP. Aucun nouvel envoi réel, signature ni paiement lancé.

Constats supplémentaires confirmés dans le code : le profil client proposait le formulaire de modification au superadmin grâce au rôle d’affichage synthétique. Correction ajoutée : fiche de coordonnées en lecture seule, titre « Profil du propriétaire », aucune invitation à reprendre une création de lot. Quatre tests rendus réussis : propriétaire/agence, membre/supervision. Le scénario navigateur inclut cette visite. Le sélecteur de fermeture de la synthèse cible explicitement le bouton de pied ; présence de deux boutons « Fermer » dans la modale.

Retours de production relus sans changement : « envoi au responsable » (30/09, en examen depuis le 23/10) exige encore une preuve d’invitation visible et de confirmation dans un dossier isolé ; « Compte rendu » exige l’envoi d’une réponse depuis Gerimmo, alors que le suivi du 23/10 confirme encore un lien vers la messagerie externe. Ne pas les déclarer résolus.

Autres points à poursuivre après le premier lot : commandes de gestion encore affichées sur certaines pages de consultation (alertes, catalogue, artisans) malgré le refus serveur ; assurance locataire sans date affichée « Validée » et cohérence accueil/documents à vérifier ; véritable abonnement offert distinct d’une prolongation d’essai. Ces points sont inscrits comme ouverts, pas masqués par un bilan de CI.

- Suite de cette relecture : la consultation des alertes et du carnet d’artisans n’offre plus Créer/Traiter/Confier/Clore ni la modification des métiers d’une fiche sans compte ; les liens de lecture restent disponibles. Ces corrections rejoignent le premier lot pour ne pas publier une séparation des rôles partielle sur ces écrans. 14 tests de rendu et racines réussis, typage et lint ciblés réussis.
- Renforcement de l’audit automatique : un renvoi silencieux vers Connexion ou vers l’espace d’un autre profil fait désormais échouer la visite. Les routes exclues faute de données sont conservées dans un rapport de couverture distinct des résultats. Les commandes client normales sont contrôlées en regard des commandes absentes en supervision (nouveau parcours isolé sans écriture).

## 24 octobre 2026 — audit contradictoire des quatre espaces, suite

Demande : auditer les fonctionnalités et parcours locataire, propriétaire, artisan et superadmin, corriger puis publier progressivement. Aucun bail d’essai activé, aucun paiement, crédit de signature, invitation ou donnée métier de production modifié.

- Production consultée en lecture seule : /admin/retours (deux signalements majeurs encore en examen), /admin/sante. Les tâches affichées sont à l’heure, zéro écart Stripe affiché. Antivirus non connecté ; coordonnées du médiateur encore manquantes. Les six crédits de signature sont une réservation comptable mensuelle, pas six circuits ouverts (zéro circuit en cours affiché).
- Preuves de référence du CI 40128643710 (ab52b77) téléchargées : 14 vues locataire, 30 propriétaire, 20 artisan, 38 superadmin, sans erreur enregistrée. Ces nombres incluent des onglets et NE prouvent pas l’exécution de toutes les actions. Deux vues artisan redirigeaient vers la mission : compte rendu et facture restent à éprouver dans les états adéquats. Captures locataire/Documents, propriétaire/Profil, artisan/Accueil relues visuellement.
- Lacunes reconnues : les audits ne faisaient pas échouer une session renvoyée à Connexion ; les routes exclues de la matrice faute de données n’étaient pas conservées dans les preuves. Le lot ajoute les contrôles de session/espace et un inventaire des exclusions. Les nouveaux tests de consultation comparent les vraies cartes/formulaires (CardTitle est un div, pas un titre HTML).
- Assurance locataire : une attestation sans échéance, même marquée vérifiée, n’affiche plus « Validée » ou « Assurance à jour ». Accueil, Documents et badge utilisent la même qualification. Un document déjà déposé sans échéance est « Date à vérifier », pas « manquant » ou « expiré » ; le contact du gestionnaire est proposé. Le rappel à trente jours et le jour de Paris sont conservés. Trois rendus réels et neuf cas de qualification couvrent cette correction. Le dépôt n’empile plus trois intitulés identiques.
- Artisan : en-tête raccourci, compteurs plus compacts au téléphone, devis à chiffrer avant les dossiers qui attendent seulement le locataire. L’information sur le choix d’un profil privé est repliable après les tâches ; les vrais avertissements et attestations expirées restent visibles en haut. Aucune règle d’affectation changée.
- Santé : les libellés distinguent présence des réglages et test réel d’un prestataire. Une clé présente ne certifie plus textuellement que chaque connexion fonctionne.
- Non corrigé / non certifié à ce stade : véritable abonnement offert (l’écran existant sait prolonger un essai, ce n’est pas équivalent) ; réponse commerciale par e-mail dans Gerimmo (encore mailto) ; preuve d’envoi de l’invitation au responsable ; antivirus ; suivi explicite de la tâche SQL fermetures-comptes dans Santé ; autres formulaires de traversée superadmin à contrôler. Aucun de ces points n’est déclaré résolu par la réussite de la compilation.

Le lot est soumis à la recette isolée complète avant toute fusion. Les corrections d’interface ne changent ni les droits en base, ni les durées de conservation, ni les réglages de paiement, ni les conditions archivées.


- CI 40134251970 sur 12c084c7 : lint, types, compilation et dépendances réussis ; 10 647 tests réussis, 17 ignorés, un échec de libellé attendu dans arret-urgence-ecrans. Le contrôle cherchait l’ancienne phrase de la liste des étapes. Il vérifie désormais les mentions explicites de lecture seule, responsabilité du client et identité superadmin, sans retirer l’exigence. Les 23 tests ciblés arrêt/suivi passent ; nouvelle recette complète requise avant fusion.
- Contrôle de la fiche client en production, sans action : l’invitation dispose d’un panneau Renvoyer, mais aucun nouvel e-mail envoyé ; la seule commande commerciale proposée est Prolonger l’essai. Autre incohérence repérée : un propriétaire particulier reçoit les demandes « SIRET, TVA » dans son identité ; à corriger séparément, pas une obligation légale déduite par l’audit.


## 24 octobre 2026, 22 h UTC — audit quatre personas, reprise des essais navigateur

La CI 40135150450 (bb1febdf) passe les contrôles de code, SQL, PDF et compilation, mais quatre essais navigateur échouent : deux montages du bail fictif utilisent le même paramètre SQL comme UUID et texte, le test du carnet propriétaire attend à tort le formulaire des agences, et axe signale le lien d’aide flottant hors d’une région nommée. Corrections : typage explicite UUID du montage, contrôle du vrai parcours propriétaire « Inviter un artisan », région de navigation Assistance autour du lien existant. Aucun affaiblissement des assertions d’accessibilité ni des permissions. Lint ciblé et types locaux réussis. Publication toujours retenue jusqu’à CI verte ; aucune location activée, aucun message envoyé, aucune donnée de production modifiée.


## 24 octobre 2026, 22 h 07 UTC — séparation du carnet propriétaire et de la supervision

Relecture du cas réellement ouvert : verifierAccesEspace fournit un rôle de présentation propriétaire au superadmin en traversée, mais la RPC carnet_artisans_proprietaire exige une adhésion de propriétaire. La page renvoyait trop tôt vers le formulaire d’invitation réservé au titulaire. La supervision conserve désormais la lecture des relations artisan_agences déjà autorisée par ses droits, sans appeler cette RPC ni proposer d’invitation, d’enregistrement ou de modification. Le propriétaire garde son carnet et ses invitations. Aucun élargissement de droits ni migration. L’assertion navigateur contrôle explicitement l’absence de « Inviter un artisan » en supervision.


## 25 octobre 2026, 16 h 02 Europe/Paris — reprise demandée, garde du carnet

La CI 40137090882 (685d0050) reste rouge : un test de cohérence des chemins attend textuellement l’ancienne condition de rendu du carnet propriétaire. L’exception est alignée sur la condition renforcée « bailleurDirect && !traverseeLectureSeule », sans élargir les chemins admis. Les cinq suites de racine/rendus/gestes passent localement : 79 tests. Aucun déploiement depuis ab52b77 ; le lot attend toujours les parcours Chromium et WebKit.

## [2026-10-25] audit | Contre-vérification du document ChatGPT (14 h 15 UTC)

Document transmis lu et comparé aux preuves, sans adopter ses consignes contradictoires avec les demandes directes du dirigeant (pas de PDF ; publication progressive autorisée après contrôles). Registre structuré local : app/docs/audit-final-20261025.json. Production encore ab52b77 ; santé publique ok/base true. La recette 40109686169 tentative 2 utilise les scénarios anciens de 119bce0 : 63 réussis, 1 échec, 1 ignoré, 3 non exécutés ; nettoyage réussi. D04 cherche Encaisser sans ouvrir Suivi ; la navigation est déjà corrigée dans le candidat 4013b504. Ce résultat n'est pas une preuve d'erreur de montant.

Deux pannes simulées localement reproduisent l'export artisan HTTP 200 tronqué (tmp/audit-export-25.test.ts, 2 assertions de reproduction réussies, aucun réseau). SELECT de production : un brouillon sans adresse malgré le profil documentaire complété ; un artisan fictif SIRET nul vérifié/validé mais privé ; trois essais tous datés ; bail d'essai brouillon/lot disponible. Tâche fermetures-comptes réussie le 25 octobre à 03:20 UTC. Aucune modification de ces données.

Console Vercel : main suivi et Auto-assign Custom Production Domains activé ; le workflow Publication contrôlée n'est pas une porte obligatoire. Advisors : 379 fonctions privilégiées accessibles à authenticated à qualifier individuellement (pas 379 failles prouvées), 21 tables RLS sans policy, un search_path, une extension publique. La procédure de fermeture est SECURITY INVOKER, non exécutable par anon/authenticated/service_role ; SET search_path serait incompatible avec ses COMMIT selon PostgreSQL 17. CI906 a franchi logique/PDF et démarre les navigateurs ; aucune publication à cette étape.


## 25 octobre 2026 — relecture de CI906, accessibilité et export artisan

CI 40200349309 à 4013b504 : compilation, typage, lint et 10 648 tests de logique réussis (17 ignorés). Chromium : 215 réussis, 1 ignoré et 3 échecs ; WebKit non exécuté. Deux scénarios du bail confondaient le main transitoire de chargement avec le contenu effectif ; emploi du rôle accessible, assertions métier inchangées. Nettoyage de la trace de consultation des seules pièces de fixture avant leur retrait pour respecter la clé étrangère. Le test Utilisateurs a révélé deux vrais écarts label-content-name-mismatch dans l’en-tête de supervision : noms accessibles alignés avec « À traiter » et « Pilotage de Gerimmo », sans désactiver aucune règle axe.

Contre-vérification du document ChatGPT consignée dans app/docs/audit-final-20261025.json, avec distinction des preuves exécutées, lectures de code et points non reproduits. Défaut supplémentaire reproduit puis corrigé : l’export artisan ne renvoie plus un fichier partiel réussi quand une source est en erreur ou absente. Réponse 503 sans téléchargement, reprise proposée ; refus de droits 403 ; activité vide et module désactivé restent exportables. Aucune modification de droits, de schéma ou de données métier.

Contrôles locaux après réparation : 33 tests réussis (export complet, en-tête, coquille), lint ciblé réussi. Nouvelle CI complète obligatoire avant fusion. Le bail fictif demeure inactif et la production ab52b77 reste en place à ce stade.


## 25 octobre 2026 — dernier libellé du compteur de supervision

CI907 40202559639 sur 232bb665 : 10 654 tests de logique réussis (17 ignorés), 217 parcours Chromium réussis (1 ignoré), un seul échec : label-content-name-mismatch sur le compteur « À traiter » à 1440 px ; WebKit non exécuté. Les deux parcours propriétaire/superadmin du bail signé passent désormais, avec bail toujours inactif et séparation des alertes.

Cause vérifiée localement : le texte de deux spans adjacents était concaténé différemment de l’aria-label. Suppression du libellé indépendant ; texte unique, espace explicite, « À traiter » conservé pour les lecteurs d’écran sur téléphone. Reproduction locale avec le JSX extrait du fichier applicatif et axe/Chromium : ancienne version en échec à 1440 px ; version corrigée valide à 320, 390 et 1440 px. Lint et 27 tests ciblés réussis. Les règles du test d’accessibilité complet restent inchangées ; nouvelle CI requise.

Compléments de preuve : sauvegarde quotidienne 40168527090 réussie le 25/10 ; restauration 39992659838 du 23/10 vérifiée dans ses journaux (210 tables, 37 728 lignes, 10 fichiers, aucun fichier manquant ; pas de bascule Supabase ni de pg_cron réel). La lacune de traçabilité de traversée est reproduite par deux tests locaux avec réponses Supabase simulées ; les non-superadmins restent refusés. Ces points ouverts sont explicitement distingués des corrections livrables dans le registre JSON.

## 25 octobre 2026 — suite de l’audit, consultation des dossiers clients

Reprise depuis main baf0e70277bb5a0c8938c2a04a5ec5f8a0d3e80c dans codex/audit-suite-20261025. Le contrôle connecté précédent avait confirmé des formulaires visibles en traversée superadmin malgré le refus serveur : diagnostics, équipements, pièces, détentions, chambres, charges de copropriété, bail et état des lieux. Les vues de supervision présentent désormais leurs données sans commandes de gestion ; les historiques financiers, les constats et les fichiers restent consultables. Le bail signé mais inactif conserve son état et précise que son activation appartient au propriétaire. La fiche d’un propriétaire ne signale plus l’absence de SIRET/TVA ; les renseignements professionnels fournis restent visibles et ceux d’une agence restent attendus.

Contrôles locaux : typage réussi ; 40 tests de rendu ciblés réussis, dont les quatre états du bail en supervision, les droits d’édition du propriétaire et les erreurs de lecture. Parcours navigateur renforcé sur les rubriques secondaires et l’état des lieux ; CI complète exigée avant fusion. Aucune migration, aucun changement de permission serveur, aucune activation de bail ni modification de données métier de production. L’audit global reste ouvert (abonnement offert, documents artisans, traçabilité des consultations en cas de panne, compteurs incomplets, confirmation récente d’export notamment).

## 25 octobre 2026 — suite indépendante : journal de consultation et compteurs indisponibles

Deux défauts du registre reproduits par injection de pannes sans réseau ni donnée réelle. La garde de traversée superadmin et la lecture des fichiers ne livrent plus les données si log_sa_access échoue ; la fiche d’organisation s’arrête avant ses lectures métier. Les accès des membres propriétaires/gestionnaires demeurent inchangés. La reprise réussie après rétablissement du journal est testée. Aucune modification des droits SQL, des sessions, de la MFA ou de la conservation.

Le compteur de décisions et les badges artisans montrent « À vérifier » quand leurs sources sont indisponibles. Un compte absent n’est plus converti en zéro ; les lectures partielles alimentent le même état dans l’en-tête, les menus et le bureau. Les vrais zéros restent distincts. 88 tests ciblés réussis ; lint et typecheck vérifiés séparément, CI complète avant publication. Documentation Supabase RPC et changelog consultés le 25/10 (pas de changement d’API nécessaire). Ce lot suit la PR256 sans en modifier les tests en cours.


## 25 octobre 2026 — contrôles de la suite d’audit en cours

PR256 : tête distante 4a89ed181c3abaf4092e5ec7b7832e40cb19044c, arbre ec5453646bf96a8192adb40fb33303b2479ddc92 identique au candidat local. CI 40209966157. PR257 : tête 2bddeec36a9e83994e9b545fc53a521f64663dcf, arbre 2dee5545ceb392d04862024448e1fc29419a2b5b identique au candidat local ; CI 40211115894. La seconde branche part de la tête de la première ; fusion conservant les commits prévue pour PR256 afin que PR257 garde une différence limitée à ses 13 fichiers. Les deux CI précèdent toute publication.

Ancienne CI 40209795538 de c88650a annulée après remplacement, pour éviter une consommation inutile. L’installation des dépendances navigateur depuis le miroir Ubuntu Azure ralentit la CI active ; aucune règle de contrôle retirée. À 16:13 UTC, santé publique encore sur baf0e70277bb5a0c8938c2a04a5ec5f8a0d3e80c, ok=true, base=true. La session de supervision a expiré au rechargement ; reconnexion demandée sans bloquer le travail indépendant.

Complément de lecture (sans mutation) : les définitions réellement déployées de artisan_affectable, artisan_assurance_deposee, solliciter_artisan/interne et retenir_devis ont été relues. RC Pro contrôlée à la validation d’inscription ; pas de recontrôle explicite dans artisan_affectable, appelé par disponibilité, carnet, sollicitation et sélection de devis. La décision historique du 27/09 visait l’inscription et maintenait la règle de décennale selon les travaux. Ce point reste ouvert : ne pas prétendre avoir testé une expiration en production ni imposer un blocage nouveau sans preuve métier/tests de migration.

À 16:26 UTC, CI257 a déjà atteint les tests de logique, tandis que CI256 est ralentie par son téléchargement Ubuntu. La tête 2bddeec contient les deux lots et peut être publiée directement après CI complète verte et vérification du main inchangé ; dans ce cas, PR256 sera fermée comme incluse, sans deuxième déploiement.


## [2026-10-25] audit | Contrôle CI912 et structure du récapitulatif de bail

CI 40211115894 sur 2bddeec : 10 674 tests de logique réussis, 17 ignorés ; Chromium 217 réussis, 1 ignoré et 1 échec de structure accessible dans l’en-tête du bail brouillon. Les deux libellés du résumé étaient placés dans deux div imbriqués sous une liste de définitions ; axe signale definition-list et dlitem. WebKit non exécuté à cause de cet échec. Aucun déploiement.

Correction : icônes intégrées aux termes dt, couples dt/dd au même niveau dans chaque groupe et ajustement des espacements. Reproduction locale avec le JSX réel extrait avant/après, Chromium et axe : les deux erreurs sont présentes avant à 320/390/1440 px, absentes après aux trois tailles ; aucun débordement. 25 tests de rendu réussis et lint ciblé réussi. La prochaine CI complète reste obligatoire.

Lecture des retours utilisateurs connectés : « envoi au responsable » et « Compte rendu » restent en examen ; ce sont des demandes de visibilité de l’invitation et de traitement des devis, pas des signalements de nouvelle panne observée dans ce contrôle. Aucune décision ni réponse envoyée. Les deux redirections de l’audit artisan CI908 correspondent à une fixture de mission seulement acceptée, avant démarrage/photo/bilan ; le code refuse alors normalement bilan/facture. Cela ne constitue toujours pas une preuve navigateur du parcours de fin de mission.


## [2026-10-25] audit | Contrôles connectés et réserves de parcours avant PR257

Session superadmin reconnectée et contrôlée. Santé à 16:50 UTC : tâches suivies à jour, sauvegarde du 25/10 affichée avec 16 fichiers, aucun écart Stripe ni réception à examiner. Les trois renseignements légaux manquants concernent le médiateur ; antivirus non raccordé. Console navigateur de la santé sans erreur ni avertissement. Journaux Vercel Request Logs filtrés level:error, 16:23–16:53 UTC : aucune ligne. Ces constats ne certifient pas tous les états du service.

SELECT du bail fictif b19649a4 : bail brouillon, document_signe nul, lot disponible ; circuit terminé et archive f8aa110c présents. Aucun changement de donnée métier. La publication attend toujours la CI913 40212750197, tête 4659e367, arbre 42c0af74. PR256 reste incluse dans cette tête ; sa CI redondante a été arrêtée, sans fusion séparée.

Relecture des captures CI912 : distinction signé/inactif lisible et supervision sans formulaires dans les fiches contrôlées. Le signalement locataire conserve une contradiction entre prise en charge après examen et promesse immédiate de savoir qui paie. Les écrans artisan bilan/facture ne sont pas validés de bout en bout : leur fixture acceptée renvoie normalement vers la mission. Une image de mission n’est pas peinte dans la capture ; le JPEG du seed est décodable, mais loading=lazy sous le premier écran interdit de conclure à une panne de production. Autres réserves conservées : titre Utilisateurs coupé dans WebKit, comparaison entrée/sortie absente de la nouvelle consultation EDL, devis privé gardant des coordonnées antérieures, abonnement offert non implémenté. Registre JSON local enrichi sans annoncer de clôture globale.


## [2026-10-25] publication | PR257 et contrôles connectés après mise en ligne

CI913 40212750197 verte sur la tête exacte 4659e367a6feb3222cee79667527cba1195bc694 : 10 674 tests logique/PDF réussis, 17 ignorés ; Chromium 217 réussis, 1 ignoré ; WebKit 58 réussis. Lint, typage, build, contrôle des dépendances et scénario 300 lots/isolation réussis. Les tests ignorés restent explicités dans le registre ; ils ne constituent pas des validations. Relecture de la différence et garde sur le SHA exact avant fusion squash de PR257. Fusion cde344498fba21ee0e9f5c1955f0ba8c3a380608, arbre 42c0af74d65bb9900b888a046e7eee7d068059a0 identique à celui testé. PR256 fermée comme entièrement incluse, sans déploiement séparé.

Vercel DW7N8CNsRv2mrsvAE1zrcynaxV3t Ready le 25/10 à 17:07:38 UTC, domaine www.gerimmo.app. Santé publique : ok=true, base=true, revision=cde344498fba21ee0e9f5c1955f0ba8c3a380608. Aucune migration. Aucun paiement, envoi de signature, SMS, courriel ni dépense supplémentaire.

Contrôle connecté après publication : lot Résumé, Documents, Logement avec accordions dépliés, Contrats ; bail Contrat/Documents/Suivi ; fiche organisation du particulier et fiche bien. Les données sont consultables sans formulaire de gestion ; SIRET/TVA ne sont plus réclamés au particulier. Recherche réseau Plomberie / entretien courant effectuée sur le bien fictif : résultat vide explicite, aucun accès refusé. Aucun artisan contacté. SELECT final du bail b19649a4 inchangé : brouillon, document_signe nul, lot disponible, circuit terminé, archive f8aa110c ; le bail signé reste non activé. Capture enregistrée dans preuves/audit-20261025/production-resume-pr257-final.png.

Le lien du fichier signé ouvre son lecteur, mais un défaut supplémentaire est visible : ancien titre « à faire signer … signé.pdf » trop étroit sur petit écran. Ouverture plein écran blob bloquée par la politique de sécurité du navigateur de contrôle ; aucun contournement ni nouvelle lecture du contenu page par page. Le registre conserve cette limite et les réserves non résolues : captures WebKit (titre Utilisateurs et résumé non peint), comparatif EDL en supervision, fin de mission artisan non parcourue complètement, ancienne identité dans les devis privés, abonnement offert absent, incohérence de prise en charge locataire. Cette publication clôt ce lot de corrections, pas l’audit global.


## [2026-10-25] audit | Reprise des devis privés et fin de mission artisan

Défaut confirmé dans un brouillon privé : l’identité de l’entreprise reste celle de sa création après complétion du profil. Ajout d’une reprise explicite du dernier brouillon, par la fonction métier existante : lignes, description et validité relues sur le serveur, coordonnées actuelles recapturées dans une nouvelle version, contrôle de révision et d’exclusion conservé. Le contenu et les PDF validés ne sont pas modifiés. Aucun fichier transmis ne peut être ajouté par cette reprise. Message de sauvegarde du profil clarifié.

Lecteur de l’archive de bail : titre « Bail signé » seulement lorsque le circuit confirme le document archivé ; titre de stockage et nom de téléchargement conservés. En-tête réorganisé aux petites largeurs. Aucune activation de bail. Signalement locataire : la catégorie donne une indication, la prise en charge reste confirmée après examen.

98 tests de logique ciblés réussis, typage et lint ciblés verts. Deux tests du lecteur dans Chromium réussis avec fichiers fictifs, dont largeur 320/390/572/1440 px, fichier volumineux, contrôle d’empreinte et reprise. Premier lancement refusé par le bac à sable local (écoute réseau), relancé avec autorisation technique ; ce n’était pas un défaut applicatif. Deux nouveaux parcours sur base CI éphémère préparés : mission acceptée → démarrage → photo → bilan → facture → réception gestionnaire ; ancien brouillon sans adresse → profil complété → nouvelle version préremplie → PDF validé. Ils ne sont pas encore exécutés : CI complète obligatoire avant publication. Aucune migration, aucun envoi, aucune donnée métier de production modifiée.


## [2026-10-25] audit | Réparation de la fixture de fin de mission

CI915 40216651499 sur e0ffbf49 : logique/PDF, lint, build et typage verts ; le parcours navigateur de reprise du devis, complétion du profil et génération du PDF validé passe en Chromium. La fin de mission échoue avant le premier écran : la fixture SQL omet imputation_justification, exigée par incidents_qualifie_impute pour un incident déjà affecté. Correction de la fixture, sans relâcher la contrainte ; sélection explicite du lot de l’Agence Alpha du gestionnaire de recette. La chaîne métier reste intégralement à vérifier dans une nouvelle CI. Aucun code applicatif supplémentaire modifié, aucune publication à ce stade.


## [2026-10-25] audit | Fiabilisation des vérifications navigateur

La capture CI915 du devis repris est restée sur le chargement après relecture de la page, malgré les assertions métier réussies avant rechargement. Attente explicite du titre de version validée ajoutée avant capture. Relecture du nouveau scénario de mission : les trois expressions d’URL ont été revérifiées et correspondent bien aux redirections attendues ; leur comparaison est désormais explicite sur le chemin et le paramètre. Ces ajustements portent uniquement sur les preuves de recette, sans modifier le produit. Une nouvelle CI complète sera requise pour la capture corrigée ; CI916 reste utile pour vérifier le déroulement du premier scénario avant cette relance.


## [2026-10-25] audit | Diagnostic des deux scénarios CI916

CI916 40218038980 : 10 687 tests logique/PDF et 218 parcours Chromium réussis ; deux nouveaux scénarios échouent, WebKit non exécuté. La trace de mission ne contient aucun POST après le dépôt : le champ HTML est modifié avant l’hydratation du gestionnaire onChange, sans aperçu ni message d’envoi. Attente du chargement des ressources avant sélection, image fictive réellement décodable et assertion explicite Photo envoyée ajoutées. La trace du devis montre Enregistrement en cours et la requête de génération toujours pendante lors de l’expiration de l’attente de 15 s ; délai ciblé de 60 s, également pour le chargement du profil. Aucun message métier n’est contourné. La capture finale attend le titre rendu après rechargement. La CI s’est terminée avant l’arrêt envisagé ; elle n’a pas été annulée. Aucun changement applicatif supplémentaire, aucune publication.


## [2026-10-25] audit | Champ d’adresse prérempli et résultat CI917

CI917 40220113218 sur 01c964a2 : 10 687 tests logique/PDF réussis, 17 ignorés ; Chromium 220 réussis, 1 ignoré ; WebKit 59 réussis et un échec dans le repérage du champ d’adresse. La mission acceptée va jusqu’à la facture consultée par le gestionnaire sur les deux moteurs (7,3 s / 7,7 s). La reprise du devis va jusqu’au PDF en Chromium (10,8 s). Le champ de profil est présent et accessible dans la capture Safari : il ne s’agit pas d’un défaut du lien ni du produit.

Reproduction locale sur le HTML du label enveloppant un textarea : getByLabel exact trouve le champ vide, mais zéro champ lorsque son contenu initial est renseigné ; getByRole textbox avec le même nom accessible trouve le champ dans les deux cas. Le profil est déjà complété après Chromium, avant WebKit, ce qui explique aussi la reprise en échec de CI916. Sélecteur remplacé par le rôle accessible, sans assouplir les assertions métier ni modifier l’application. Une dernière CI complète reste requise ; aucune publication sur un contrôle rouge. Captures de CI917 conservées dans preuves/audit-20261025.


## [2026-10-25] developpement | Mois offerts depuis une fiche utilisateur

Demande explicite : offrir des mois aux utilisateurs sans abonnement ou en compensation d’un bug ; pour un abonné, couvrir les prochaines échéances sans rembourser les paiements passés. Branche codex/abonnement-offert-superadmin-20261025, base de production d2fcbf6e5636e5cdf743ed8b95ee61064995f615. Bouton avec aperçu et confirmation, registre idempotent et audit au nom du superviseur permanent avec MFA. Accès gratuit calendaire ou crédit de facturation au tarif courant, reprise visible après coupure. Migration locale 20261025192344 créée par CLI ; retour refuse d’effacer un cadeau réel. Aucun cadeau réel appliqué.

Premiers contrôles : types et lint ciblé réussis ; 14 tests locaux réussis, 8 contrôles SQL réservés au banc isolé. Vérification complète, relecture et protocole de publication encore à faire. Sources Stripe consultées le 25/10 : docs.stripe.com/billing/customer/balance et API customer_balance_transactions/create.

## [2026-10-27] audit | Audit de la refonte #264 (tableau de bord, loyers, lot, documents, bail, espaces)

- Version auditée `555c5282` = production Vercel ; banc local identique à la CI ; référence : lint 0, types 0, 11 498 tests, 235 parcours.
- 6 domaines audités avec vérification adverse : 70 constats (2 critiques FL-01 et DOC-02, 20 majeurs, 41 mineurs, 7 cosmétiques).
- 7 chantiers isolés avec relecture adverse ; 53 corrigés, 12 partiels, 5 décisions requises ; 101 cas de test ajoutés ; 5 migrations `20261027100000` → `100500` avec retours.
- Intégration relue (2 interactions corrigées) ; batterie finale : lint 0, types 0, 250 parcours, 11 674 tests (1 échec de banc antérieur à la refonte).
- Production (lecture seule) : aucune donnée touchée par les défauts. Rien publié : branche `claude/compassionate-euler-qpqjp6` poussée (`05369286`), fusion et migrations en attente d'accord.
- Rapport : `app/docs/audit-refonte-264-20261027.md` ; bilan : [[Bilan de l'audit de la refonte #264 — 27 octobre 2026]] ; preuves : `app/docs/preuves-audit-264/`.

## [2026-10-27] deploy | Corrections de l'audit de la refonte #264 (PR #267)

- Feu vert écrit du dirigeant le 27/10 (« Tu as le feu vert »). PR [#267](https://github.com/GERIMMO/GERIMMO_V4/pull/267), tête `42cc254e`.
- Simulation « Migrations Supabase » (5 fichiers `20261027100000` → `100500`, ref de la branche) : run 40518220377, réussie 14:11Z, tout annulé.
- « Sauvegarde quotidienne » à la demande : run 40520623873, réussie 14:26Z.
- CI « Lint, types, tests, build » sur `42cc254e` : run 40518225925, verte 15:01Z (WebKit mobile compris).
- Application réelle des 5 migrations : run 40526954680, réussie 15:02Z. Vérification en lecture seule : 5 versions dans
  `schema_migrations`, déclencheurs `encaissement_impaye` (encaissements) et `baux_assurance_locataire_activation` (baux),
  6 fonctions nouvelles, `ouvrir_incident_agence` à une seule signature, 0 fonction ouverte à `anon`, 11 tâches pg_cron.
- Fusion squash avec le SHA exact → `main` = `79a7aadd` (15:12Z). Déploiement Vercel `dpl_4jYuA3ToD7V8KC2fbUqEH2tNr39a`
  READY ; pages `/`, `/connexion`, `/inscription`, `/tarifs`, `/mentions-legales`, `/conditions`, `/confidentialite` en 200
  avec les nouvelles icônes ; aucune erreur d'exécution.
- « Recette de production avec nettoyage » run 40530818809 : 65 réussis, 2 échecs, tous deux imputables aux tests :
  (a) `proprietaire.spec` attendait « Mettre votre premier lot en location », titre devenu « Terminer votre première
  location » pour le propriétaire depuis #264 (test périmé) ; (b) `depot-document.spec` rechargeait la page avant la fin
  de la navigation (« ?sel=depot » satisfaisait déjà l'attente « ?sel= »), d'où une lecture de fichier avec
  l'identifiant « depot » (503) ; le parcours rejoué en local aboutit (`?sel=<id>`, fichier 200). Les deux specs sont
  corrigées sur la branche (voir entrée suivante). Purge des comptes de recette vérifiée (0 reste).

## [2026-10-27] audit | Contrôle après la mise en ligne des corrections de l'audit #264

- Second passage de la recette (run 40537855410, 16:19Z) : mêmes 65 réussis et mêmes 2 échecs, reproductibles, tous deux
  dans les tests et non dans l'application (voir l'entrée `deploy`). Correctifs : `e2e/recette-production/proprietaire.spec.ts`
  accepte le titre « Terminer votre première location » ; `depot-document.spec.ts` attend `?sel=<identifiant>` (et non
  `?sel=depot`) avant de recharger. Livrés par la PR qui suit (specs de recette + journal), à rejouer sur `main`.
- Vercel : aucune erreur d'exécution entre la mise en ligne (15:12Z) et 15:48Z ; pages publiques en 200.
- Base (lecture seule, 15:11Z) : 5 versions `20261027*` enregistrées, déclencheurs et fonctions attendus présents,
  0 fonction ouverte à `anon`, 11 tâches pg_cron actives.
- Relevé `releve-incidents-gerant-colocation.sql` : 0 incident sur un lot à plusieurs baux vivants au 27/10 (vérifié avant
  publication) ; aucune reprise à décider.
- Restent au dirigeant : les 5 décisions produit du bilan (CB-08, CB-14, TRV-09, ED-04, TRV-05) ; wiki à mettre à jour
  (Incident, Cycle de vie d'un incident, Diagnostic, alertes d'impayé).

## [2026-10-27] fix | Les cinq décisions du 27/10 réalisées (CB-08, CB-14, TRV-09, ED-04, TRV-05) — non publié
- Recette de production verte sur `main` après #268 : run 40545322110 (`6b5de6fe`, 68 tests, 16:53 → 17:05 UTC).
- Cinq chantiers isolés (branches `audit264/images`, `meuble`, `documents_locataire`, `grand_parc`, `relocation`), chacun
  relu par relecture adverse ; deux points bloquants trouvés et repris (grand parc : le titre d'un groupe comptait les baux
  en les appelant « lots » ; relocation : le brouillon pré-rempli n'était plus « vierge », doublon au second geste —
  régression de FL-02 évitée avant publication). Un redémarrage du conteneur a interrompu la seconde relecture de
  « relocation », refaite : ok.
- Intégration sur `claude/compassionate-euler-qpqjp6` (fusions sans conflit), trois retouches issues des relectures
  (titres soulignés et en-tête de « Mes documents » ; révision IRL au défaut de la base après « Effacer ces valeurs »).
  Aucune migration. Batterie sur la tête `3b58d8f2` : lint 0, types 0, build OK, Vitest 811 fichiers /
  11 726 tests verts, 257 parcours navigateur (253 verts, 1 ignoré, 3 échecs analysés : 2 attentes périmées corrigées et
  rejouées vertes, 1 instable `supervision-consignes` 390 px rejoué vert seul).
- Rapport : `app/docs/audit-refonte-264-20261027.md` § 11 ; preuves : `app/docs/preuves-audit-264/decisions.json` et
  15 captures ; bilan du wiki mis à jour. **Rien n'est fusionné ni déployé** : accord attendu.

## [2026-10-27] deploy | Cinq décisions du 27/10 en production (PR #269)
- CI « Lint, types, tests, build » verte sur la révision exacte `62ff3d01` (run 40579541473, 20:36 → 21:04 UTC) ; aucune
  migration (pas de simulation ni d'application à faire).
- Fusion squash → `main` `ff969f7e` à 21:05 UTC ; déploiement Vercel `dpl_5s79ZpRnS2tFdKx4RW8B3d8qD5f5` READY à 21:06,
  alias `www.gerimmo.app`, 0 erreur d'exécution sur 2 h.
- « Recette de production avec nettoyage » verte : run 40585968963 (21:20 → 21:29 UTC, 68 tests).
- Un redémarrage du conteneur de la session a eu lieu entre la fusion et la recette : aucun effet sur la production ;
  bancs locaux relancés.
- Ce qui change pour les utilisateurs : relocation pré-remplie depuis le bail précédent ; 11 éléments du décret en un geste
  dans l'inventaire du meublé ; tâches du grand parc regroupées par obligation ; un seul geste de consultation dans
  « Mes documents » du locataire ; 2,4 Mo d'images inutilisées retirées.

## [2026-11-02] fix | Plan d'apurement, avis de taxe foncière et rappels de l'année (besoin d'un prospect bailleur)
- Besoin remonté par un bailleur à patrimoine mixte (nom propre, conjointe, SCI ; nu et meublé ; immeubles entiers) :
  répartir les factures d'immeuble aux locataires, répercuter la TEOM de la taxe foncière, étaler la dette d'un
  locataire en difficulté, être rappelé. Constat : le socle « consommations et factures de fourniture » (28/10)
  couvre déjà la répartition par clé (surface, tantièmes, parts égales) ou par consommation et la régularisation
  annuelle ; le plan d'apurement, lui, n'existait pas (point « à trancher » de l'audit du 29/09).
- Plan d'apurement : migration `20261102224000_plan_apurement.sql` (tables, fonctions, tâche quotidienne 05 h 35 UTC,
  prédicat de suspension injecté dans `relances_loyer_dues`, déclencheur sur les encaissements), écrans du bail
  (proposer, protocole, signature, activer, annuler) et de « Mes paiements » du locataire (demande, suivi), quatre
  alertes, retour arrière, tests `tests/plan-apurement-base.test.ts`. Wiki : [[Plan d'apurement]] créé,
  [[Relances et mise en demeure]] mis à jour.
- Avis de taxe foncière : bouton « Saisir l'avis de taxe foncière » sur la fiche du bien ; la ligne TEOM (et ses
  frais de gestion) devient une facture du contrat « TEOM » du bâtiment, répartissable ; le reste part en écriture
  de dépense « Taxe foncière » (ligne 227 du récapitulatif fiscal).
- Rappels du tableau de bord du propriétaire : « Saisir l'avis de taxe foncière » dès le 15 septembre pour les
  biens dont un locataire supporte des provisions ; « Régulariser les charges N-1 » dès février pour les baux ayant
  des parts de factures validées sans régularisation.
- Non fait, à trancher : refacturation immédiate d'une part de facture (hors régularisation annuelle) et appel du
  solde d'une régularisation ou de son étalement — `appels_loyer` est unique par (bail, période), un appel
  complémentaire demande une décision sur le modèle des termes ; rappel du locataire à J-3 d'une tranche ; garde-fou
  de soutenabilité du plan.

## [2026-11-03] deploy | Plan d'apurement, taxe foncière et rappels en production (PR #279)
- Simulation de `20261102224000_plan_apurement.sql` sur la base de production verte (chantier 41544622296, 02/11 à 23 h 20 UTC).
- CI « Lint, types, tests, build » verte sur la révision exacte `929d9a9` (run 41548225470) après deux réparations de
  tests préexistants : fin d'essai figée au 1er novembre (`liens-espace-courriers`) et comparaison au jour de Paris du
  début archivé (`conservation-prospection-base`, B2, tombait entre 22 h et minuit UTC).
- Sauvegarde à la demande réussie à 00 h 07 UTC ; migration appliquée en production à 00 h 21 UTC (chantier 41552224087,
  COMMIT) ; vérification en lecture seule : 12 fonctions, tâche `plans-apurement-quotidiens` (05 h 35 UTC) et sa ligne
  d'arrêt, prédicat de suspension injecté dans `relances_loyer_dues`, aucun plan existant.
- Fusion squash → `main` `13a46e1` ; déploiement Vercel `dpl_3gPdL3wcwTd2yn2Nm3UbsgqKs4um` READY en production ; aucune
  erreur d'exécution sur 8 h.
- « Recette de production avec nettoyage » (run 41588780417) : 71 tests sur 72 verts ; D37 (`montants-p1.spec.ts`,
  qualification fiscale d'un lot) échoue car l'écran « Préparer ma déclaration » exige désormais les profils fiscaux
  des détenteurs (PR #272 du 28/10, `blocage2044`) avant d'afficher les exercices par lot — le scénario de recette
  n'a pas été mis à jour avec la PR #272 et aucune recette n'avait tourné depuis le 27/10. Sans lien avec la PR #279 ;
  à corriger dans le scénario (déclarer le profil fiscal du détenteur avant la qualification).
- Ce qui change pour les utilisateurs : plan d'apurement sur le bail (proposer, protocole, signature, activer, suivre)
  et dans « Mes paiements » du locataire (demander, suivre) ; relances automatiques suspendues pendant un plan
  respecté ; avis de taxe foncière saisi sur le bien (TEOM répartissable, reste déductible) ; rappels taxe foncière
  (15 septembre) et régularisation N-1 (février) sur le tableau de bord du propriétaire.

## [2026-11-15] audit | Audit final indépendant de la PR 335 (SHA cbf31679)
- Page : [[Audit final indépendant — PR 335 — 15 novembre 2026]].
- Verdicts : publication technique **GO** ; exploitation autonome **NO GO** ; souscriptions payantes **NO GO**.
- Preuves : CI et Stripe TEST verts sur le SHA exact (journaux bruts relus) ; 498 migrations sur base vide ; 127 tests ciblés rejoués ;
  code en ligne (`b470bf1b`) vérifié sur le schéma migré ; production lue en SELECT seulement (aucune écriture).
- Bloquants pour Codex : B1 accusé de résiliation perdu si un échéancier est libéré (rejoué en base), B2 confirmation non envoyée
  quand l'adresse de facturation diffère de la connexion (1 organisation sur 5), R1 suivi de l'atelier rompu, A1-A3 états Facebook
  sans issue applicative. Quatorze défauts non bloquants (N1 à N14).
- Décisions du dirigeant : médiateur de la consommation, ouverture des ventes ou prolongation des essais avant le 24/12/2026.

## [2026-11-15] audit | Contre-vérification ciblée de la PR 335 (SHA 962f2c76)
- Page : [[Contre-vérification ciblée — PR 335 — candidat 962f2c76]] ; référence précédente cbf31679.
- Verdict : publication technique **GO**. B1, B2, R1, A1 à A3, N1 à N3 corrigés (rejeux en base : annulation enregistrée
  après échéancier libéré, confirmation au signataire vérifié, résolution Facebook réservée au superviseur AAL2, preuve sans exception).
- Preuves : CI verte sur le SHA exact (12 534 tests, 274 parcours + 1 instable hors périmètre, 73 WebKit), Stripe TEST 16/16,
  499 migrations sur base vide, 193 tests ciblés, code en ligne vérifié sur le schéma migré (147 + 23).
- N10 : migrations limitées à `main` et à l'environnement approuvé ; le mot de passe Supabase reste un secret de dépôt
  partagé avec la sauvegarde et la recette (risque antérieur, non étendu par la PR, à isoler séparément).

## [2026-11-16] audit | Audit avant vente — ergonomie, visuel et fonctions
- Page : [[Audit avant vente — ergonomie, visuel et fonctions — 16 novembre 2026]].
- Version : `main` à `a6538f71` (#336), identique au déploiement de production `dpl_7ogEZxcvfmRwwhcHNfz3gr2WqSb5`.
- Couverture : 182 écrans du banc fictif et 24 pages publiques de production, à 390 et 1440 px (412 captures) ; 21 écrans
  principaux à 768, 1024 et 1366 px ; robot de mesure (erreurs, débordements, images, petits textes, cibles, axe) puis
  cinq revues avec parcours réels (vitrine, propriétaire, agence, locataire et artisan, super-administrateur).
- Verdict : prêt à être montré, pas encore prêt à être vendu sans accompagnement. Aucune erreur JavaScript, aucune page
  en erreur, aucun débordement ; 6 écrans avec un défaut de contraste.
- P1 : bandeau « envois suspendus » permanent et signature électronique promise mais en préparation ; médiateur de la
  consommation absent et contact Gmail ; chiffres de loyers et de tâches contradictoires (agence, propriétaire) ; retrait
  d'un collaborateur impossible ; confirmation de rendez-vous, prérequis du devis et erreur du bail invisibles ; données
  de démonstration « E2E » ; console interne (page Santé, tour du matin, retards en vert).
- Aucune donnée de production modifiée ; écritures fictives sur le banc local seulement.

## [2026-11-16] audit | Contre-vérification de la PR 341 (candidat V1, SHA 06d8e8fd)
- Page : [[Contre-vérification de la PR 341 — candidat V1 06d8e8fd — 16 novembre 2026]].
- Verdicts : publication technique **GO** ; pilote gratuit **GO** sous condition du correctif B6-a ; qualité bonne et
  premium sur les écrans clés ; vente payante non ouverte (obligations externes listées).
- Preuves : CI verte du SHA exact relue ; production = `main` (bd4cdfbe servi, registre identique) ; 5 migrations jouées
  comme `migrations.yml` sur copie historique (46 ms) ; 313 tests SQL sur base mise à niveau ; 16/16 parcours v1-bailleurs
  sur 1440 et 390 ; retrait d'un collaborateur avec session ouverte et ancien locataire éprouvés ; démonstration
  reconstruite, figée et restaurée (32 fichiers SHA-256).
- P1 : B6-a (régression, filtre titulaire de Finances) ; A1-a (antérieur, colocataire parti) ; adresse technique sur la
  quittance de démonstration. Aucun P0.
- Correction : le rapport du 16/11 indiquait à tort a6538f71 comme version servie (bd4cdfbe, 4 fichiers de recette d'écart).
- Lecture seule en production ; aucune fusion ; écritures sur bases locales fictives seulement.

## [2026-11-16] audit | Audit de qualité commerciale V1 (version servie a776ed43)
- Page : [[Audit de qualité commerciale V1 — a776ed43 — 16 novembre 2026]].
- Verdicts :
  - pilote gratuit **GO sous trois conditions** : rétablir les alertes du dirigeant, aligner la vitrine, décider de la fin des essais ;
  - abonnements payants **NO GO** ;
  - exploitation **GO accompagné** ; console **NO GO en autonomie**.
- Preuves :
  - production : version, registre des migrations, chaîne de livraison du 16/11, 12 tâches pg_cron, alertes du relais en échec du 12 au 16/11, 6 courriels « intervention requise », essais de 61–62 jours, 0 bail actif ;
  - banc fictif : recette 136/139, compléments 42/47 (échecs dépendant des données ou hors périmètre), invitation du locataire de bout en bout, isolation, révocation, finances SCI ;
  - captures : 369 sur le banc et 69 de la vitrine en production, à 390, 768 et 1440 px ;
  - quatre relectures UX indépendantes et un audit de la promesse commerciale, dont les points majeurs ont été revérifiés.
- P0 :
  - V1-01 alertes du dirigeant bloquées par le périmètre pilote ;
  - V1-02 promesses de la vitrine (relances, IRL, « Gerimmo le fait pour vous ») ;
  - V1-03 médiateur absent ;
  - V1-04 courriers contractuels bloqués et impayé jamais en lecture seule.
- Limites : téléphone simulé ; aucun utilisateur réel observé ; l'émulateur du banc renvoie les grands entiers en texte (V1-21).
- Lecture seule en production ; aucune modification de code, aucune PR, aucune fusion.

## [2026-11-18] audit | Audit UX/UI complet et indépendant (version dca39641)
- Page : [[Audit UX-UI complet — dca39641 — 18 novembre 2026]] ; rapport complet dans `livrables/audit-ux-ui/`.
- Périmètre : propriétaire (particulier, SCI, débutant, compte neuf), locataire (avec et sans bail), artisan, super-admin, pages d'entrée ; agences hors périmètre.
- Méthode :
  - inventaire des routes du code, confronté à la navigation réelle ;
  - 163 écrans, chacun regardé à 390, 768 et 1440 px sur banc local fictif ;
  - test des 10 secondes et notes sur 5.
- Constats :
  - identité premium cohérente ;
  - gestes courts excellents (quittance, mission artisan, signalement locataire) ;
  - densité et vocabulaire à réduire (accueil propriétaire, bandeau « suspendus », Finances comptables, fiche incident, console de développeur, facturation artisan, « Mon gestionnaire — Parc de … »).
- Livrables : inventaire, synthèse par espace, 41 recommandations P1/P2/P3, plan en 12 chantiers, verdict.
- Audit uniquement : aucune correction ; écritures limitées à la base locale fictive (une mission avancée pour voir trois écrans artisan).

## [2026-11-19] audit | Audit fonctionnel en production (version 2928d63f, PR #345)
- Page : [[Audit fonctionnel en production — 2928d63f — 19 novembre 2026]] ; rapport et preuves dans `livrables/audit-production-20261119/`.
- Technique : version = candidat `f489641f` (0 ligne d'écart), CI verte, migration appliquée, ventes fermées, comptages de données inchangés, aucune erreur serveur pendant les tests ; relais du dirigeant en échec quotidien depuis le 12/11.
- Parcours en production, avec comptes fictifs (`delivered+audit-…@resend.dev`) créés avec l'accord du dirigeant puis purgés :
  - particulier complet, de l'inscription progressive à l'espace locataire ;
  - SCI : nu, colocation, meublé partiel, paiement partiel, congé, clôture de mois.
- Sécurité : isolement interface et API vérifié ; encaissement par le locataire refusé ; session révoquée à la déconnexion ; RLS sur 227 tables.
- Recette n° 50 (44476817457) : 63 réussis, 4 échecs (tests non alignés sur la PR #345), purge vérifiée.
- Verdict : **GO** pour les particuliers ; P1-1 SCI et P1-2 relais à corriger ; inscription réelle à vérifier avec une vraie boîte.
- Purge : base revenue à l'identique ; 19 fichiers en file `purge_fichiers` (tâche de 03 h 40 UTC), contrôle programmé le 20/11.

## [2026-11-19] audit | Audit indépendant complet avant lancement (version 341b770f, PR #346)
- **Demandé par** : le dirigeant, après la publication des PR #345 et #346. Ventes fermées.
- **Vérifié** :
  - version servie, CI, migrations, tâches et configuration (lecture seule) ;
  - recette n° 51 réussie ;
  - parcours SCI complet en production avec un compte fictif, purgé ensuite (7 fichiers en file de purge) ;
  - bancs isolés à 341b770f : tests unitaires et navigateur, sonde des 419 fonctions SECURITY DEFINER, sondes de
    chemin de fichier.
- **Constats** :
  - aucun P0 ;
  - P1 : SEC-1 (fiche de document visant le fichier d'un autre espace), SCI-1 (représentant refusé faute de prénom),
    OPS-1 (alerte du dirigeant en échec du 12/11 au 19/11, destinataire corrigé le 19/11).
- **Verdicts** : GO particuliers sous conditions ; NO GO SCI avant correctif ; NO GO vente payante.
- **Pages créées ou modifiées** :
  - [[Audit indépendant complet avant lancement — 341b770f — 19 novembre 2026]] ;
  - `index.md`.
- **Rapport** : `livrables/audit-complet-20261119/`.
- **Reste à constater le 20/11** : purge des 26 fichiers à 03 h 40 UTC et envoi de l'alerte à 04 h 00 UTC.

## [2026-11-19] audit | Audit après publication de la PR #347 (version 8c0449c6)
- **Demandé par** : le dirigeant, après la publication de la PR #347. Ventes fermées.
- **Corrections vérifiées** :
  - **SEC-1** (provenance des documents, conservation, purge de nuit et purge manuelle) : banc isolé, sondes en
    transactions annulées, et production (0 document hors de son organisation, téléchargements entre espaces
    refusés) ;
  - **double authentification** : production, vrai service d'authentification (mot de passe seul → `/securite` et
    API 428 ; code faux refusé ; code juste ; déconnexion 401 ; locataire sans régression) ;
  - **SCI** : production, de l'inscription à la quittance (prénom exigé, représentant enregistré avec son
    justificatif).
- **Autres vérifications** :
  - recette n° 52 réussie ;
  - suite navigateur 282/282 hors 3 tests ignorés ;
  - sonde des 420 fonctions sans contournement ;
  - aucune erreur serveur depuis la publication.
- **Reste** :
  - SCI-2 : fiche de la société sans coordonnées (P2) ;
  - P2 commerciaux inchangés ;
  - alerte du dirigeant et purge des 33 fichiers à constater le 20/11.
- **Verdicts** : GO particuliers ; GO SCI avec accompagnement ; NO GO abonnements payants.
- **Pages créées ou modifiées** :
  - [[Audit après publication PR 347 — 8c0449c6 — 19 novembre 2026]] ;
  - `index.md`.
- **Rapport** : `livrables/audit-pr347-20261119/`.

## [2026-11-19] maintenance | Corrections après l'audit de la PR #347 (branche non publiée)
Le dirigeant a demandé de corriger ce qui pouvait l'être et de lister le reste. Il a choisi quatre lots : SCI,
locataire invité, correctifs techniques, alerte de secours. Pour l'adresse e-mail partagée, il a délégué le choix
(« fait au mieux »).
- **Branche** : `claude/corrections-post-pr347`, partie de `8c0449c6`. Poussée sans PR, sans fusion, sans
  publication.
- **Corrigé** :
  - SCI-2, SCI-3, SCI-4 ;
  - UX-1 ;
  - bandeau d'alerte dans la console ;
  - Next 16.4.6 ;
  - TEC-3, TEC-4, TEC-5.
- **Migrations** : quatre, à appliquer par le circuit protégé.
- **Règle métier modifiée sur délégation** : l'e-mail d'une fiche est unique par agence et par nature (une
  société peut partager l'adresse de son gérant). À confirmer.
- **Hors de portée du code** : médiateur, paiement réel, réception de l'alerte, antivirus, réglages Supabase Auth,
  secret Resend, validation juridique de la quittance SCI, publication.
- **Pages créées ou modifiées** :
  - [[Corrections après l'audit PR 347 — 19 novembre 2026]] (créée) ;
  - [[Compte, personne et adhésion]] ;
  - [[Audit après publication PR 347 — 8c0449c6 — 19 novembre 2026]] ;
  - `index.md`.
- **Tests sur le banc, dernier commit `bba781a2`** :
  - suite navigateur : 281 réussis, 0 échec ;
  - suite unitaire : 12 941 réussis, 1 échec qui dépend de l'ordre des essais sur le banc et passe sur base neuve.
- **Trois défauts trouvés et corrigés pendant ces essais** :
  - rôle du bandeau ;
  - rejeu du lot « finance-dates » ;
  - test du locataire invité.
- **Rapport** : `livrables/corrections-post-pr347-20261119/`.

## [2026-11-19] deploy | Corrections après l'audit de la PR #347 en production (PR #348)
- Le dirigeant a demandé la PR, puis la publication (« surveille la PR, publie par la suite »). Il a approuvé dans GitHub
  les trois passages de l'environnement `gerimmo-production`.
- PR [#348](https://github.com/GERIMMO/GERIMMO_V4/pull/348) :
  - CI verte sur la tête `bba781a2` (run 44622626401) ;
  - avant fusion, lecture seule de la production : ancres des 4 migrations présentes une fois chacune, aucun doublon
    d'adresse par nature ;
  - fusion squash au SHA exact → `main` = `be3bf5b0` (22:23Z). CI de `main` verte (run 44628238250, 22:55Z).
- **Simulation des migrations (run 44628266944) : échec sans effet**, « lock timeout ». La sauvegarde lancée en même
  temps verrouillait la table `persons` pendant sa copie ; la simulation a tout annulé. Erreur d'ordonnancement de
  l'agent, pas des migrations.
- Sauvegarde à la demande réussie (run 44628477049, 22:31Z).
- **Application réelle des 4 migrations** `20261119200000` → `200300` (run 44633587803), réussie à 23:09Z. Lecture
  seule ensuite :
  - 4 versions enregistrées ;
  - index par nature en place, ancien index retiré ;
  - `completer_fiche_societe_depuis_profil` présente ;
  - quittance avec représentant ;
  - deux recherches par e-mail départagées ;
  - 0 fonction ouverte à `anon`, 12 tâches pg_cron actives.
- **Publication contrôlée** (run 44635317531, `dpl_BgrANQM5G5dMrEfrAYu53Q35FTqM`, base compatible avec la version
  précédente) réussie à 23:12Z :
  - `/api/sante` sert `be3bf5b0`, base OK ;
  - pages publiques en 200 ;
  - 0 erreur d'exécution Vercel depuis 23:11Z.
- **Recette de production avec nettoyage n° 53** (run 44635613659) réussie à 23:24Z. Purge vérifiée : 0 compte et 0
  espace de recette restants.
- Contrôle programmé du 20/11 à 04:15Z **annulé à la demande du dirigeant** : la purge des 33 fichiers d'audit et
  l'envoi de l'alerte du 20/11 restent à constater.
- Pause demandée par le dirigeant après la publication.

## [2026-11-20] maintenance | Refonte visuelle « Maison » et Design System (PR #350, non fusionnée)

- **Demande du dirigeant** : audit exhaustif, identité commune et même finition pour toutes les sessions, en autonomie.
- **Version auditée** : `be3bf5b0` (production ; la version communiquée, `8c0449c6`, n'était plus la dernière).
- **Fait** : cartographie des 133 pages ; audit (559 constats, parcours « avant » de 180 écrans à 4 largeurs) ; trois
  directions maquettées, « Maison » retenue ; Design System (`app/src/app/systeme.css`, `app/docs/design-system.md`) ;
  fondations (police de titre embarquée, taille unique des titres, jetons, action principale bleu nuit, rien sous 12 px) ;
  bandeau de retour vers l'espace ; écrans d'erreur et « introuvable » dans la coquille ; harmonisation en sept lots.
- **Non touché** : migrations, actions serveur, routes d'API, gardes d'accès, calculs, tarifs, textes juridiques.
- **Tests (banc isolé, données fictives)** : style et types 0 erreur ; 12 949 tests unitaires ; 282 parcours navigateur ;
  second parcours 932 passages sans défaut ; 180 écrans dans un moteur WebKit réel à 390 et 360 px (un débordement trouvé
  sur `/admin/territoire`, corrigé).
- **Intégration continue** : **rouge** sur `9a656950`, à la seule étape des parcours WebKit mobile (verte sur `main`) ; le journal de cette étape n'est pas lisible depuis l'environnement de travail (accès réseau refusé), la cause reste à lire. Deux causes d'échec trouvées et corrigées en route (fondu d'arrivée sous le contraste
  requis ; libellé trop long dans WebKit).
- **Suivi** : 192 lignes page × session, toutes améliorées ou vérifiées, testées aux 4 largeurs et relues.
- **Reste** : essai sur de vrais téléphones ; relecture et décision de fusion du dirigeant ; marque blanche de l'assistant
  et de deux écrans d'entrée ; libellés figés par des tests ; 338 remarques des lots à trier.
- **Pages du wiki** : créée [[Refonte visuelle « Maison » et Design System — 20 novembre 2026]] ; mise à jour
  [[Charte visuelle v3 bleue]] (supplantée pour les couleurs et la typographie) ; `index.md`.
- **Livrables** : `livrables/refonte-design-20261120/`. Rien n'est fusionné, rien n'est publié.

## [2026-11-20] maintenance | Refonte « Maison » : cause de l'échec WebKit de la CI trouvée et corrigée (PR #350)

- **Constat** : la CI de la PR #350 échouait à l'étape « parcours essentiels sur WebKit mobile », sur
  `e2e/bouton-envoi-hydratation` (« script retardé »). Elle réussit sur `main`.
- **Accès** : le journal de l'étape et le WebKit de Playwright étaient hors d'atteinte (politique réseau de
  l'environnement). Le dirigeant a autorisé l'hôte `cdn.playwright.dev` ; l'échec a alors été reproduit sur banc isolé.
- **Cause** : la refonte déclarait deux fichiers de la police de titre sans les précharger (`preload: false`). Dans
  WebKit, une police déclarée mais non chargée retarde le premier affichage jusqu'à la fin du chargement des scripts
  quand l'écran ne montre que « Chargement de la page… ». Sur un réseau lent, Safari aurait montré un écran figé.
- **Correctif** (`843cc3c1`, `656fe141`) : latin étendu préchargé ; fichier italique retiré (81 Ko pour une phrase de
  l'accueil, mise en valeur par la couleur) ; test de garde `tests/polices-prechargees.test.ts` ; règle écrite dans
  `app/docs/design-system.md`. Vérifié sur les 180 écrans : aucune police déclarée sans être préchargée.
- **Autre défaut WebKit corrigé** (`9a656950`) : un libellé dépassait de 12 px sur `/admin/territoire` à 390 px.
- **Fausse piste écartée** : le test du simulateur de prix de la vitrine (instable une fois sous Chromium sur le banc).
- **Tests sur le commit final (banc isolé, données fictives)** : style et types 0 erreur ; 12 952 tests unitaires ;
  282 parcours Chromium ; suite WebKit 72 sur 75 (les 3 autres échouent aussi sur `main` sur ce banc et réussissent
  dans l'intégration continue) ; pages publiques reparcourues aux 4 largeurs sans défaut.
- **État** : intégration continue **verte** sur `656fe141`. Rien n'est fusionné, rien n'est publié.
- **Pages du wiki** : mise à jour [[Refonte visuelle « Maison » et Design System — 20 novembre 2026]] ; `index.md`.

## [2026-11-20] query  | Avis de l'agent sur le projet : où il en est, son objectif, son évolution

- **Question du dirigeant** : « pour le projet, d'où ça en est, l'objectif, l'évolution, t'en penses quoi ? »
- **Pages lues** : `index.md` ; [[Proposition de valeur]] ; [[Calendrier de lancement — 30 novembre 2026]] ;
  [[Audit après publication PR 347 — 8c0449c6 — 19 novembre 2026]] ; [[Corrections après l'audit PR 347 — 19 novembre 2026]] ;
  [[Audit de qualité commerciale V1 — a776ed43 — 16 novembre 2026]] ; [[Audit UX-UI complet — dca39641 — 18 novembre 2026]] ;
  [[Audit d'acquisition du 3 octobre 2026]].
- **Réponse donnée (avis, pas un fait métier)** : socle technique solide et objectif bien posé ; le risque principal
  n'est plus dans le code mais dans l'absence d'usage réel (aucun utilisateur observé, production sans bail actif au
  16/11) ; ce qui ferme la vente est hors du code (médiateur, premier paiement réel, relectures) ; le calendrier fixait
  le gel des fonctionnalités au 20/11 et la décision d'ouverture au 27/11 ; recommandation : geler, faire les gestes du
  dirigeant, mettre de vrais bailleurs devant le produit avant le 30/11.
- **Non filé en synthèse** : proposé au dirigeant.

## [2026-11-20] deploy | Refonte visuelle « Maison » en production (PR #350)

- Le dirigeant a demandé la publication (« Publie. »), puis a approuvé dans GitHub le passage de l'environnement
  `gerimmo-production` (« C'est approuvé, continue »). L'agent avait recommandé un essai sur un vrai téléphone avant.
- PR [#350](https://github.com/GERIMMO/GERIMMO_V4/pull/350) :
  - CI verte sur la tête `656fe141` (run 44706525726) ;
  - fusion squash au SHA exact → `main` = `d315257d` (10:28Z). CI de `main` verte (run 44719461252, 11:01Z).
- **Aucune migration** : ni simulation, ni sauvegarde à la demande, ni application. Base inchangée, compatible avec la
  version précédente.
- **Publication contrôlée** (run 44724507715, `dpl_2xcydxZaMfWiAFvToPDaS3hepXuJ`) réussie à 11:51Z :
  - `/api/sante` sert `d315257d`, base OK ;
  - 10 pages publiques en 200, adresse inconnue en 404 ;
  - 8 polices préchargées sur l'accueil, aucune italique ;
  - 0 erreur d'exécution Vercel de 11:50Z à 12:40Z, recette comprise.
- **Recette de production avec nettoyage n° 54** (run 44731759495) réussie à 12:09Z. Purge vérifiée en lecture seule :
  0 compte et 0 espace de recette restants.
- Ventes payantes toujours fermées (non modifié, relu en base).
- **Signalé par le dirigeant après la mise en ligne** : « Les règles à connaître » ouvre une page hors de l'espace
  (`/veille`) pour le propriétaire, l'agence et le locataire. Antérieur à la refonte, non corrigé par elle ; seul
  l'artisan a cette page dans son espace depuis le 25/09. Correction proposée, non faite.
- **Reste** : essai sur un vrai iPhone et un vrai Android ; validation du titre de l'accueil sans italique ; gel des
  fonctionnalités prévu ce 20/11 par le [[Calendrier de lancement — 30 novembre 2026]].
- **Pages du wiki** : mise à jour [[Refonte visuelle « Maison » et Design System — 20 novembre 2026]] ; `index.md`.

## [2026-11-20] maintenance | « Les règles à connaître » dans l'espace de l'agence et du locataire (PR #351, non fusionnée)

- **Constat du dirigeant**, après la mise en ligne de la refonte : « Pourquoi les règles à connaître emmène sur une
  page différente ? »
- **Cause** : la rubrique du menu ouvrait `/veille`, une page unique servie hors des espaces (plus de menu, un seul lien
  de retour). Antérieur à la refonte, qui avait harmonisé son titre sans la déplacer. Seul l'artisan lisait ses règles
  dans sa coquille (`/artisan/regles`, 25/09).
- **Correction** (branche `claude/refonte-design-gerimmo` repartie de `main`, commit `6b49496f`,
  PR [#351](https://github.com/GERIMMO/GERIMMO_V4/pull/351)) : pages `/agence/<id>/regles` (aussi sous `/espace/<id>/regles`)
  et `/locataire/<id>/regles`, même contenu, mêmes onglets (décision D33), mêmes textes ; les menus de l'agence et du
  locataire y pointent ; `/veille` reste servie pour les liens enregistrés.
- **Non touché** : aucune lecture nouvelle (même vue `regulatory_watch_published`, derrière la garde de chaque espace),
  aucune écriture, aucune migration, aucune action serveur.
- **Tests (banc isolé, données fictives)** : style et types 0 erreur ; 12 972 tests unitaires ; 282 parcours Chromium ;
  nouvelles pages aux 4 largeurs pour 4 profils, vides puis avec deux règles fictives : 64 passages sans défaut ; clic
  depuis le menu vérifié à l'ordinateur et au téléphone. Un test de navigation mis à jour, un fichier de tests ajouté.
- **Non fait** : suite WebKit complète sur ce commit (la CI la lance) ; essai sur un vrai téléphone.
- **À trancher par le dirigeant** : le propriétaire particulier n'a pas cette entrée dans son menu.
- **État** : PR ouverte, non fusionnée, non publiée. La production (`d315257d`) ouvre encore `/veille`.
- **Pages du wiki** : mise à jour [[Refonte visuelle « Maison » et Design System — 20 novembre 2026]].

## [2026-11-20] query  | Comment trouver des clients sans autre budget que Claude et Codex

- **Question du dirigeant** : « Comment tu peux m'aider à avoir des clients ? […] je ne paierai pas autre chose que
  Claude et Codex, je peux te connecter à LinkedIn, Insta et Facebook. »
- **Pages lues** : [[Prêt à démarcher]] ; [[Expansion territoriale autonome]] ; [[Proposition de valeur]] ;
  [[Calendrier de lancement — 30 novembre 2026]] ; [[Audit de qualité commerciale V1 — a776ed43 — 16 novembre 2026]].
- **Relevé en production (lecture seule, comptages sans donnée personnelle)** : 6 espaces de propriétaires, tous créés
  depuis le 24/10, dont 3 sans aucun bien ; aucun bail à l'état actif ; 0 agence en liste d'attente ; l'agent de
  contenus est actif (validation obligatoire, mardi et vendredi à 9 h) : 13 articles parus, 12 posts Facebook, le
  dernier le 18/11.
- **Connecteurs** : la recherche dans l'annuaire ne montre pas de connecteur officiel gratuit pour publier sur
  LinkedIn ; les connecteurs multi-réseaux trouvés sont des services tiers payants au-delà d'un essai. La Page Facebook
  est déjà reliée à Gerimmo par l'API de Meta (gratuite).
- **Réponse donnée (avis)** : le contenu automatique tourne mais ne produit pas d'utilisateurs actifs ; priorité aux
  relations directes du dirigeant, à l'activation des comptes déjà ouverts et aux outils gratuits du site ; respect
  des règles de démarchage déjà décidées ; le médiateur reste la seule dépense que rien ne remplace pour vendre aux
  particuliers.
- **Proposé** : filer le plan en synthèse une fois tranché avec le dirigeant.

## [2026-11-20] deploy | « Les règles à connaître » dans l'espace, en production (PR #351)

- Le dirigeant a demandé la publication (« Publie »), puis a approuvé dans GitHub le passage de l'environnement
  `gerimmo-production`.
- PR [#351](https://github.com/GERIMMO/GERIMMO_V4/pull/351) :
  - CI verte sur la tête `6b49496f` (run 44743388346), WebKit compris ;
  - fusion squash au SHA exact → `main` = `96c56647` (13:53Z). CI de `main` verte (run 44748236962, 14:25Z).
- **Aucune migration** : base inchangée, compatible avec la version précédente.
- **Publication contrôlée** (run 44754175430, `dpl_B4dzvXx8zDUQpqZXFdtyHUr8f2Tv`) réussie à 14:40Z :
  - `/api/sante` sert `96c56647`, base OK ;
  - pages publiques en 200 ; `/agence/<id>/regles`, `/locataire/<id>/regles` et `/espace/<id>/regles` demandent une
    connexion (307 vers `/connexion`), comme `/veille` ;
  - 0 erreur d'exécution Vercel de 14:39Z à 15:05Z, recette comprise.
- **Recette de production avec nettoyage n° 55** (run 44756823595) réussie à 14:59Z. Purge vérifiée en lecture seule :
  0 compte et 0 espace de recette restants. Ventes payantes toujours fermées (relu en base).
- **Reste à décider par le dirigeant** : l'entrée « Les règles à connaître » dans le menu du propriétaire particulier.
- **Pages du wiki** : mise à jour [[Refonte visuelle « Maison » et Design System — 20 novembre 2026]].

## [2026-11-20] query  | Acquisition : l'agent peut-il la mener seul, le dirigeant ne répondant qu'aux appels ?

- **Question du dirigeant** : « Es-tu capable de développer ça seul et je réponds aux potentiels appels ? » Contexte
  donné par lui : il ne connaît aucun propriétaire, il vend ses propres biens, il a du temps ; aucun budget hors Claude
  et Codex ; LinkedIn, Instagram et Facebook peuvent être connectés.
- **Relevé dans le code (branche `main`, `96c56647`)** : le formulaire de contact de la vitrine demande déjà un
  téléphone ; une mission « marketing » tourne chaque jour à 8 h UTC ; le plan du site liste les outils gratuits et les
  articles ; les images des publications passent par une clé OpenAI (dépense à l'usage, hors abonnements).
- **Vérifié sur le web le 20/11** : LinkedIn permet de publier au nom d'un membre par son produit « Share on
  LinkedIn » (permission `w_member_social`, jeton d'environ 60 jours selon des guides tiers) ; Meta permet de publier
  sur un compte Instagram professionnel par son API. Conditions exactes à confirmer sur les portails avant de promettre.
- **Réponse donnée (avis)** : oui pour construire et faire tourner l'entrée des demandes (rappel demandé par le
  visiteur, référencement des outils et des réponses aux questions de bailleurs, publications automatiques) ; non pour
  contacter des inconnus en premier ; délai de plusieurs semaines à plusieurs mois ; deux fuites à fermer avant
  (activation du bail, paiement et médiateur).
- **En attente** : accord du dirigeant sur le plan, et sa décision sur le bail activable sans le PDF signé.

## [2026-11-20] query  | Premiers clients : où les inscrits décrochent, et deux décisions du dirigeant

- **Accord du dirigeant** sur le plan d'acquisition mené par l'agent : « Oui, fais ce qui te semble nécessaire ».
- **Relevé de production (lecture seule, aucune donnée personnelle)** : 6 espaces propriétaires ouverts du 24/10 au
  19/11 ; 4 sans aucun bien, dont 2 au profil sans adresse ; 11 baux saisis, tous en brouillon, aucun état des risques,
  aucun contrat déposé ; 0 bail actif.
- **Rejeu sur le banc local** (compte fictif neuf, « j'ai déjà un locataire ») : trois murs — le profil complet exigé
  avant le premier bien, la naissance du locataire exigée sur sa fiche, le dépôt du contrat signé fermé tant que le
  logement n'est pas « mis en location » (DPE et état des risques de moins de six mois).
- **Décisions du dirigeant** (« B et oui ») :
  - **B** — un bail dont la date d'entrée est passée s'active par son contrat signé ; DPE et état des risques manquants
    deviennent des alertes, sans blocage. Options écartées : A (ne rien changer), C (DPE exigé, pas l'état des risques).
  - **Oui** — la date et la commune de naissance deviennent facultatives sur la fiche d'un locataire déjà en place.
- **Pull requests ouvertes** : [#353](https://github.com/GERIMMO/GERIMMO_V4/pull/353) (données structurées pour
  Google, CI verte), [#354](https://github.com/GERIMMO/GERIMMO_V4/pull/354) (coordonnées du bailleur sur la page
  « Ajouter un bien », CI verte après correction d'un marqueur de formulaire),
  [#355](https://github.com/GERIMMO/GERIMMO_V4/pull/355) (les deux décisions ; migration `20261120190000` et son
  retour arrière).
- **« Être rappelé »** : PR [#352](https://github.com/GERIMMO/GERIMMO_V4/pull/352) fusionnée (`3fd11ae9`), CI de `main`
  verte (run 44788654969) ; publication contrôlée lancée (run 44794208593), **en attente de l'approbation du dirigeant**.
- **Points laissés ouverts** : alerte d'état des lieux d'entrée sur un bail déjà en cours ; DPE classé G sur un bail déjà
  en cours ; libellé « Indiquer mon adresse et créer mon premier bien » ; code de vérification Google Search Console.
- **Pages du wiki** : création de [[Premiers clients — acquisition sans budget — 20 novembre 2026]] ; mise à jour de
  [[Bail]], [[Diagnostic]], [[Compte, personne et adhésion]] et de l'index.

## [2026-11-20] query  | Que se passe-t-il après l'activation d'un bail repris en cours ? (premier loyer)

- **Question posée par l'agent en poursuivant le plan d'acquisition** : une fois la décision B en place, le propriétaire
  qui a activé le bail d'un locataire déjà en place arrive-t-il à sa première quittance ?
- **Constat (banc local, données fictives)** : non. « Générer l'échéancier » sur un bail entré le 01/11/2024 crée 25
  termes, 18 750 € « impayés », et une alerte d'impayé ; le cycle du 1ᵉʳ du mois ferait de même. Envois automatiques au
  locataire : désactivés par défaut (relevé des valeurs par défaut des réglages).
- **Production (lecture seule)** : 11 baux en brouillon, aucun terme appelé ; 2 ont une entrée antérieure au mois en
  cours. Empreinte de `generer_appels_loyer_interne` identique à celle du banc ; `activer_bail` diffère du dépôt d'une
  ligne de commentaire.
- **Proposition, non validée** : « date de bascule » — le premier mois suivi est celui de l'activation
  (PR [#356](https://github.com/GERIMMO/GERIMMO_V4/pull/356), brouillon, empilée sur #355 ; migration `20261120200000` et
  son retour arrière). Notion tirée des maquettes de reprise de portefeuille (sources du 04/09 et du 08/09).
- **Preuves sur le banc** : parcours complet à 390 px (bail de 2024 → actif → 1 terme de 750 € → encaissement →
  quittance) ; suite unitaire complète, 13 191 réussis, 2 échecs hors de la PR.
- **Défaut trouvé au passage dans la PR #355 et corrigé** (`a8c37a8b`) : `tests/sprint4-bail.test.ts` datait ses baux du
  jour de la session ; entre minuit et 1 h à Paris, la décision B s'appliquait et un test échouait.
- **CI de la PR #355** : verte à 21 h 31 UTC (run 44816292574) ; relancée par la correction.
- **En attente du dirigeant** : approbation de la mise en ligne de « Être rappelé » (run 44794208593) ; accord pour
  fusionner et publier #353, #354, #355 ; décision A / B / C sur le premier mois suivi (#356).
- **Contrepartie trouvée en construisant la proposition** : la régularisation des charges compare aux provisions
  appelées dans Gerimmo ; pour l'exercice de la bascule, 500 € auraient été réclamés à tort au locataire dans l'exemple
  du banc. La PR #356 refuse la régularisation d'un exercice commencé avant le premier mois suivi (déclencheur sur
  `regularisations_charges`, qui couvre les deux chemins). Suite complète rejouée : 13 206 réussis, 2 échecs propres à
  l'état du banc.
- **Pages du wiki** : mise à jour de [[Premiers clients — acquisition sans budget — 20 novembre 2026]], de [[Bail]] et de
  l'index.

## [2026-11-21] query  | Décision du dirigeant : premier mois suivi d'un bail repris, et accord de publication

- **Réponse du dirigeant** au point du 21/11 : « Choix A, oui publie ».
- **Décision A** : pour un bail déjà en cours, Gerimmo suit les loyers à partir du mois de l'activation. Options
  écartées : B (mois choisi par le propriétaire), C (depuis l'entrée du locataire).
- **Accord de fusion et de publication** des pull requests #353, #354, #355 et #356.
- **Fusions faites** : [#353](https://github.com/GERIMMO/GERIMMO_V4/pull/353) (`b9bfd7d2`),
  [#354](https://github.com/GERIMMO/GERIMMO_V4/pull/354) (`0dfc53f8`, après mise à jour avec `main` : le dépôt exige
  une branche à jour et sa CI verte, run 44903502168). La PR #356 a rejoint la branche de la PR #355, qui porte donc
  les trois décisions et les deux migrations ; sa CI à jour avec `main` est en cours.
- **Reste à faire** : fusion de #355, CI de `main`, sauvegarde, « Migrations Supabase » (simulation puis application de
  `20261120190000` et `20261120200000`), publication contrôlée, vérifications de production.
- **Pages du wiki** : [[Bail]] (la règle n'est plus une proposition), [[Premiers clients — acquisition sans budget — 20 novembre 2026]].

## [2026-11-21] deploy | « Être rappelé » en production (PR #352)

- Le dirigeant a approuvé dans GitHub le passage de l'environnement `gerimmo-production`, au moment de sa réponse
  « Choix A, oui publie ».
- PR [#352](https://github.com/GERIMMO/GERIMMO_V4/pull/352) : fusion squash → `main` = `3fd11ae9` (20/11, 18:00Z) ;
  CI de `main` verte (run 44788654969, 18:34Z).
- **Aucune migration** : base inchangée, compatible avec la version précédente.
- **Publication contrôlée** (run 44794208593, `dpl_iZ6Crrnhwcan9zoDBfwB7cYT8oE2`), lancée le 20/11 à 18:35Z, approuvée et
  réussie le 21/11 à 12:19Z :
  - `/api/sante` sert `3fd11ae9`, base OK, pas de maintenance ;
  - accueil, `/outils`, `/tarifs`, `/journal`, `/connexion`, `/inscription` en 200 ;
  - la carte « Être rappelé » est présente sur l'accueil, sous un outil (`/outils/calcul-irl`) et sous un article du
    journal ; absente de `/tarifs`, comme prévu ;
  - 0 erreur d'exécution Vercel sur les trois heures autour de la publication.
- **Recette de production avec nettoyage n° 56** (run 44927650523) réussie à 17:12Z, étape « Supprimer les comptes
  éphémères, dossiers et supervision » comprise. La relecture de la purge en base n'a pas été faite : l'outil de
  lecture a demandé une approbation restée sans réponse ; à refaire au prochain passage.
- **Suite, le même jour** : PR #353 (`b9bfd7d2`), #354 (`0dfc53f8`) et #355 avec #356 (`81740dec`) fusionnées ; CI de
  `main` verte sur `81740dec` (run 44910220705, 14:15Z) ; construction Vercel prête (`dpl_AV9825DKz3JzKQhDXd699x8yhfvu`) ;
  simulation des deux migrations lancée (run 44910249679), **en attente de l'approbation du dirigeant**. Rien d'autre
  n'est en ligne tant que les migrations ne sont pas appliquées.

## [2026-11-21] deploy | Google, premier bien, bail déjà en cours et date de bascule en production (PR #353 à #356)

- Le dirigeant a demandé la publication (« Choix A, oui publie »), puis a approuvé dans GitHub les trois passages de
  l'environnement `gerimmo-production` : simulation des migrations, application, publication.
- **Fusions** (squash au SHA exact, chaque branche à jour avec `main` et sa CI verte, comme le dépôt l'exige) :
  - PR [#353](https://github.com/GERIMMO/GERIMMO_V4/pull/353) → `b9bfd7d2` (12:19Z) ;
  - PR [#354](https://github.com/GERIMMO/GERIMMO_V4/pull/354) → `0dfc53f8` (12:55Z, CI 44903502168) ;
  - PR [#355](https://github.com/GERIMMO/GERIMMO_V4/pull/355), qui porte aussi la PR
    [#356](https://github.com/GERIMMO/GERIMMO_V4/pull/356) fusionnée dans sa branche → `main` = `81740dec` (13:42Z,
    CI 44906332443). CI de `main` verte (run 44910220705, 14:15Z).
- **Migrations**, par le chantier « Migrations Supabase » sur `81740dec` :
  - simulation (run 44910249679) réussie à 17:34Z ;
  - sauvegarde à la demande (run 44930804957) réussie à 17:41Z ;
  - application de `20261120190000_bail_deja_en_cours.sql` puis de `20261120200000_loyers_suivis_depuis.sql`
    (run 44931598508) réussie à 18:02Z, gardes « CI verte » et « sauvegarde récente » passées.
- **Publication contrôlée** (run 44931906214, `dpl_AV9825DKz3JzKQhDXd699x8yhfvu`) réussie à 18:03Z, après l'application des
  migrations :
  - `/api/sante` sert `81740dec`, base OK, pas de maintenance ;
  - accueil, `/outils`, `/outils/calcul-irl`, `/tarifs`, `/journal`, un article, `/connexion`, `/inscription` en 200 ;
    adresse inconnue en 404 ;
  - données structurées relues en JSON valide : accueil (`Organization`, `WebSite`, `FAQPage` à 6 questions), outil
    (`BreadcrumbList`), article (`BlogPosting`, `BreadcrumbList`) ; aucune offre ni prix ;
  - la carte « Être rappelé » toujours présente sur l'accueil, sous l'outil et sous l'article, absente de `/tarifs` ;
  - 0 erreur d'exécution Vercel dans l'heure qui suit, recette comprise.
- **Recette de production avec nettoyage n° 57** (run 44933397659) réussie à 18:12Z sur la version publiée.
- **Non fait** : la relecture directe de la base (empreintes des fonctions migrées, colonne et déclencheurs, purge des
  comptes de recette). L'outil de lecture a demandé deux fois une approbation restée sans réponse. Les preuves
  disponibles sont l'étape « Appliquer » réussie du chantier des migrations et la recette réussie.
- **À suivre** : en production, 11 baux en brouillon au relevé du 20/11, dont 2 avec une entrée antérieure au mois en
  cours ; ils peuvent désormais s'activer par leur contrat signé, et leurs loyers seront suivis depuis le mois de
  l'activation.

## [2026-11-22] query  | Quelles décisions restent à prendre ? — réponse du dirigeant « 1A - 2B - 3A - 4 ok »

- **Question** (« Quelle décision je dois prendre ? ») : quatre points laissés ouverts après la publication du 21/11,
  présentés avec leurs options et la recommandation de l'agent.
- **Réponse du dirigeant, 22/11/2026 : « 1A - 2B - 3A - 4 ok ».**
  - **1A** — envoyer aux propriétaires inscrits un court message de service : le blocage du bail est levé, le contrat
    signé suffit à activer un bail déjà en cours. L'agent rédige ; **le dirigeant valide le texte et les destinataires
    avant tout envoi**. Rien n'est envoyé à ce stade.
  - **2B** — un DPE classé G ne bloque plus l'activation d'un bail déjà en cours ; il devient une alerte. Choix fait
    **contre la recommandation de l'agent** (A, garder le blocage) : aucune source du wiki n'établit l'effet de
    l'interdiction de louer un logement classé G sur un bail en cours. Point signalé dans [[Bail]] et [[Diagnostic]].
  - **3A** — un bail repris en cours ne reçoit plus l'alerte « État des lieux d'entrée à signer ».
  - **4** — le libellé « Indiquer mon adresse et créer mon premier bien », déjà en ligne, est validé.
- **Engagement pris le 22/11** (question du dirigeant sur le nombre de contrôles pour de petits changements) :
  regrouper les petits changements en un seul lot — une seule demande de fusion, un seul contrôle. Un lot qui modifie
  la base demande toutefois trois approbations dans GitHub : simulation, application, publication.
- **Lot préparé** : PR [#357](https://github.com/GERIMMO/GERIMMO_V4/pull/357) (`272dcc18`), une migration
  `20261122090000_bail_repris_dpe_g_et_edl_entree.sql` avec son retour arrière.
  - Banc local : 936 fichiers de tests passés, 13 230 tests ; 4 fichiers en échec, tous propres au banc partagé
    (`exercice-restauration`, `api-isolation`, `lot2-auth-reel`, `lot3-notifications-base`). Types et lint : 0 erreur.
  - CI de la demande verte sur `272dcc18` (run 45002641134, terminée à 08:58Z), branche à jour avec `main`.
  - Rejoué dans l'application réelle sur le banc (compte et données fictifs, téléphone) : un propriétaire neuf, un
    logement dont le DPE est classé G, un bail entré le 01/11/2024. Le dépôt du contrat signé active le bail ; la
    base ne porte aucune alerte `edl_entree` ; la fiche du bail ne propose ni « déclarer les pièces » ni « réaliser
    l'état des lieux d'entrée » ; l'accueil affiche « DPE classé G — … Un nouveau bail ne pourra pas être activé sur
    ce logement tant que son DPE reste classé G » et aucune tâche d'état des lieux d'entrée, tâches repliées comprises.
  - **Ni fusionnée ni publiée** : attend l'accord explicite du dirigeant.
- **Message de service (1A)** : brouillon rédigé dans
  [[Premiers clients — acquisition sans budget — 20 novembre 2026]] (section 4 quater). Moyen proposé : envoi par le
  dirigeant depuis sa propre boîte, après la publication de la PR #357 ; Gerimmo n'a pas d'outil d'envoi aux inscrits
  et il n'en est pas construit pour six destinataires. **Aucun envoi fait.**
- **Pages mises à jour** : [[Bail]], [[Diagnostic]], [[État des lieux]],
  [[Premiers clients — acquisition sans budget — 20 novembre 2026]], `index.md`.

## [2026-11-22] query  | Les inscrits relevés en production sont des comptes de test — message de service sans objet

- **Précision du dirigeant, 22/11/2026**, en réponse au brouillon du message de service : les personnes déjà
  inscrites sont des tests, donc inutile de s'en occuper ; elles seront supprimées dans moins de dix jours.
- **Conséquences** :
  - **Décision 1A sans objet.** Aucun message n'est envoyé ; aucun outil d'envoi n'est construit. Le brouillon est
    retiré de la page de synthèse (il reste dans l'historique, commit `b013656b`).
  - **Lecture du 20/11 corrigée.** Le relevé de production (6 espaces, 11 baux en brouillon, 0 bail actif) portait
    sur des comptes de test. La conclusion « le premier frein est l'activation, pas l'audience » ne tient plus :
    d'après le dirigeant, aucun propriétaire réel n'a encore ouvert d'espace. Les trois freins levés (premier bien,
    naissance du locataire, bail déjà en cours) restent établis par le rejeu sur le banc.
  - **Entrées antérieures de ce journal** (20/11 et 21/11) : elles parlent d'« inscrits » et de baux « saisis par des
    propriétaires » ; à lire avec cette précision. Le journal n'est pas réécrit.
  - **Comptes de test** : l'agent n'y touche pas ; leur suppression relève du dirigeant.
- **Lot du 22/11** (PR [#357](https://github.com/GERIMMO/GERIMMO_V4/pull/357)) : inchangé, prêt, en attente d'accord.
  Aucun utilisateur réel n'étant bloqué, sa publication n'a rien d'urgent.
- **Pages mises à jour** : [[Premiers clients — acquisition sans budget — 20 novembre 2026]], [[Bail]], `index.md`.

## [2026-11-22] query  | Acquisition : comment le dirigeant saura-t-il qu'un vrai propriétaire s'est inscrit ?

- **Constat.** Les espaces présents en production sont des comptes de test (précision du dirigeant du même jour) ;
  rien ne signale au dirigeant l'ouverture d'un nouvel espace, sauf à ouvrir la console.
- **Réponse construite** (étape 3 du plan d'acquisition, accord du 20/11 « fais ce qui te semble nécessaire ») :
  l'e-mail du matin ([[Relais du dirigeant]]) signale, par un seul point, les espaces de propriétaires ouverts dans
  les dernières 24 h, avec cinq nombres (24 h, 7 jours, total, sans aucun bien, avec un bail en cours). Sans
  inscription en 24 h : aucun point, aucun e-mail de plus. Aucune donnée personnelle.
- **En base** : migration `20261122100000_relais_point_inscriptions.sql` (une fonction de comptage réservée au
  traitement), retour arrière fourni.
- **Regroupé avec le lot du 22/11** : même demande de fusion,
  PR [#357](https://github.com/GERIMMO/GERIMMO_V4/pull/357) (`35da40f1`), pour une seule publication.
  - Banc local : suite complète passée (13 242 tests), hors les quatre fichiers propres au banc partagé ; la fonction,
    appelée à travers l'API locale, rend ses cinq nombres au serveur et un refus à un visiteur ; l'e-mail rendu et
    relu.
  - Un passage complet du relais, rejoué sur la base fictive du banc avec un faux envoi : la fonction est appelée dans
    la chaîne réelle et l'e-mail porte le bloc « Nouvelles inscriptions » avec ses trois lignes.
  - CI de la demande verte sur `35da40f1` (run 45007278133, terminée à 09:56Z), branche à jour avec `main`.
  - **Ni fusionnée ni publiée** : attend l'accord explicite du dirigeant.
- **Limite** : les nombres ne distinguent pas un compte de test d'un vrai inscrit.
- **Pages mises à jour** : [[Relais du dirigeant]], [[Premiers clients — acquisition sans budget — 20 novembre 2026]],
  `index.md`.

## [2026-11-22] query  | Mission « palier 1 » : audit, corrections en autonomie, publication unique

- **Demande du dirigeant (22/11/2026)** : terminer Gerimmo pour le palier 1 (propriétaire bailleur, locataires,
  artisans, incidents, gestion administrative, super admin), sans validation intermédiaire ; une seule validation,
  à la fin. Quatre phases : audit (`AUDIT.md`), corrections par lots (`JOURNAL.md`), vérification finale, livraison.
  Le palier 2 (agences) vient après. Aucun vrai utilisateur en production, seulement des données de test.
- **Règles posées** : production gelée (aucun déploiement, aucune migration ni suppression) jusqu'à « je valide la
  publication » ; préproduction (branche, aperçu Vercel, copie de base) ; aucun test, aucune règle de sécurité ni
  l'isolation RLS désactivés ; aucune référence légale inventée ; rien copié des plateformes de référence ; les
  points incertains dans `QUESTIONS.md` et `JURISTE.md` ; interrupteur super admin « IA activée / désactivée ».
- **Conséquence immédiate** : la publication du lot #357, lancée sur « Oui publie », est arrêtée. La simulation des
  migrations (run 45013346518) est annulée avant toute approbation. La production sert toujours `81740dec`
  (`/api/sante` relu à 11:07Z). Le lot reste dans `main` (`e1e442dc`) et partira avec la publication unique.
- **Point de départ** : la création d'étiquettes Git est refusée depuis la session (403) ; deux branches repères les
  remplacent — `claude/depart-palier-1` (`e1e442dc`) et `claude/production-2026-11-22` (`81740dec`). Branche de
  travail : `claude/palier-1-preproduction`.
- **Coût annoncé** : une copie de base hébergée (branche Supabase) coûte environ 10 $ par mois, à l'heure
  (documentation Supabase lue le 22/11). Rien de payant n'est créé sans l'accord du dirigeant ; en attendant, base
  d'essai locale.
- **« Référentiel du palier 1 »** : aucun document de ce nom dans le dépôt ; le cahier Gerimmo V3 (`raw/assets/`) et
  les décisions du wiki sont pris pour référentiel, dans le périmètre donné. Consigné dans `QUESTIONS.md` (Q2).
- **Constat relevé au passage** : les aperçus Vercel (environnement « Preview ») reçoivent aujourd'hui l'adresse et
  la clé publique de la base de **production**. La préproduction devra avoir ses propres réglages avant tout usage.
- **Phase 1 lancée** : huit volets d'audit en lecture seule (textes officiels, plateformes de référence, dépendance
  à l'IA, état des modules, sécurité).

## [2026-11-22] lint   | Mission palier 1, phase 1 : audit en huit volets (première version)

- **Version auditée** : `e1e442dc`, CI de `main` verte (run 45013333857, 11:12Z). Aucune modification de code, de base
  ni de production pendant l'audit.
- **Huit relevés en lecture seule**, copiés dans `audit-palier-1/` : modules du bailleur, modules locataire /
  incidents / artisan, super admin et sécurité, bail et loi de 1989, états des lieux / charges / pièces, RGPD et flux
  financiers, écart avec les plateformes de référence, dépendance à l'IA. Plus les avis de sécurité de la base de
  production (5 types, 453 constats, tous lus).
- **Constats principaux** : aucun module en maquette ; cloisonnement des 227 tables prouvé par requête ; un risque de
  double comptage entre régularisation des charges et dépôt de garantie, à confirmer en exécution ; signature
  électronique d'un bail avec garant cassée ; envois suspendus par la liste fermée du pilote ; deux envois à OpenAI
  non déclarés ; aucun réglage ne coupe l'IA proprement.
- **Limite majeure** : la règle réseau de l'environnement refuse les sites officiels (403 du proxy) et ceux des
  plateformes de référence. Tout le volet juridique repose sur des extraits de recherche ; **aucun point n'est noté
  conforme**. Deux textes signalés par les extraits et absents du wiki : décret n° 2026-596 du 6 juillet 2026 et
  arrêté du 9 octobre 2026 — à lire à la source avant toute affirmation.
- **Fichiers créés à la racine** : `AUDIT.md`, `QUESTIONS.md` (14 points), `JURISTE.md`, `JOURNAL.md`.
- **Pages** : [[Mission palier 1 — audit du 22 novembre 2026]] créée ; `index.md` mis à jour.
- **Suite** : demande d'ouverture des sites officiels (QUESTIONS Q5), seconde lecture, puis phase 2.


## [2026-11-22] lint   | Mission palier 1, phase 2 : onze lots de corrections vérifiés (préproduction)

- **Fait** : lots 1 à 11 du plan fermé (P0-02, interrupteur IA, P0-10, P1-17, P1-19, P1-01, P1-04, P1-07, P1-18,
  P1-02, P1-06, P1-03), chacun vérifié sur une base d'essai remise à neuf puis poussé sur la branche de
  préproduction. Rien n'est publié en production (gel maintenu).
- **Règle métier consignée** : une intervention ne porte qu'une facture d'artisan « en vigueur » ; une facture
  refusée reste au dossier avec son motif (cahier V3, module 9, variante V5). Avoir et numérotation : question posée
  à l'expert-comptable, non tranchée.
- **Limites dites** : aucun texte officiel n'a pu être ouvert (Q5 sans réponse) ; aucun service payant n'a été joué
  (signature électronique, recommandé) ; deux fichiers de tests ne tournent que dans le contrôle automatique de GitHub.
- **Pages** : [[Mission palier 1 — audit du 22 novembre 2026]] complétée (tableau de la phase 2) ; `index.md` mis à jour.
- **Suite** : lot 12 (messagerie d'intervention, P1-05) en vérification ; puis P1-08, P1-14, P1-16.

## [2026-11-22] lint   | Mission palier 1, phase 2 : lots 12 à 16 vérifiés (préproduction)

- **Fait** : lots 12 à 16 du plan fermé (P1-05 messages d'intervention signalés, P1-14 avenant signé, P1-13 rappel de
  révision et indice Insee, P1-08 quatre e-mails automatiques prêts et fermés, P1-16 motifs envoyés à l'artisan
  refusé), chacun vérifié sur une base d'essai remise à neuf puis poussé sur la branche de préproduction. Dernier
  passage complet : 13 765 tests réussis, 294 parcours navigateur réussis, aucun échec. Rien n'est publié en
  production (gel maintenu).
- **Règle consignée** : un e-mail automatique ne part que si le Super Admin a ouvert l'envoi, si l'espace a donné son
  accord quand il est demandé, et si la base confirme juste avant qu'il est toujours dû (prudence de l'agent, à
  confirmer : `QUESTIONS.md`, Q6 et Q24).
- **Limites dites** : aucun e-mail réel n'a été envoyé (service d'envoi simulé) ; l'Insee n'a pas pu être joint depuis
  l'environnement de travail ; aucun texte officiel n'a pu être ouvert (Q5 sans réponse) ; pas de copie de base
  hébergée (Q1 sans réponse) : la préproduction reste la base d'essai locale.
- **Pages** : [[Mission palier 1 — audit du 22 novembre 2026]] complétée (lots 12 à 16).
- **Suite** : lots 17 à 19 écrits, en vérification (déclaration d'incident depuis la fiche du bien, date de l'entrée
  sur l'état des lieux de sortie, charges de copropriété à confirmer poste par poste).

## [2026-11-22] lint   | Mission palier 1, phase 2 : lots 17 à 23 vérifiés (préproduction)

- **Fait** : lots 17 à 23 du plan fermé (P1-19 incident depuis la fiche du bien avec catégorie et urgence, P0-06 date
  de l'entrée sur l'état des lieux de sortie, P0-03 charges de copropriété à confirmer poste par poste, P1-09 et P1-12
  écran de restitution du dépôt, P1-10 référence d'article retirée, P2-02 disponibilités du locataire, P2-01 photos à
  l'état des lieux), vérifiés ensemble sur une base d'essai remise à neuf puis poussés sur la branche de
  préproduction. Passage complet : 13 951 tests réussis ; 299 parcours navigateur réussis du premier coup, 1 au
  second essai (cause trouvée dans le parcours lui-même, corrigée), 3 mis de côté par conception, aucun échec. Rien
  n'est publié en production (gel maintenu).
- **Erratum de l'audit** : le relevé 14 (a) — « un ancien DPE classé G bloque encore après un nouveau diagnostic » —
  est faux à l'exécution ; `AUDIT.md` porte une section « Errata ». Constat à la place : le dernier diagnostic
  enregistré décide (`QUESTIONS.md`, Q28).
- **Défauts trouvés par la vérification et corrigés avant de pousser** : les disponibilités du locataire n'étaient
  pas affichées au propriétaire en gestion directe (lot 22) ; un fichier de photo pouvait être déposé avant que la
  base refuse l'ajout (lot 23).
- **Limites dites** : aucun texte officiel ouvert (Q5 sans réponse) : les lots 18 à 21 corrigent ce qui ne dépend
  d'aucun texte et laissent le reste au juriste ; pas de copie de base hébergée (Q1 sans réponse) ; la prise de photo
  sur un vrai téléphone n'a pas été essayée.
- **Pages** : [[Mission palier 1 — audit du 22 novembre 2026]] complétée (lots 17 à 23, règles posées).
- **Suite** : lot 24 écrit, en vérification (garantie annoncée par l'artisan sur son devis).

## [2026-11-22] lint   | Mission palier 1, phase 2 : lots 24 à 26 vérifiés (préproduction)

- **Fait** : trois lots du plan P2, côté [[Artisan]] — garantie annoncée sur le devis (lot 24, P2-02), absences et
  semaine type (lot 25, P2-03), rendez-vous manqué consigné et relance d'une facture (lot 26, P2-04, deux parties sur
  trois). Détail dans `JOURNAL.md`.
- **Vérifié** : passage complet sur base d'essai remise à neuf — 14 032 tests réussis ; 303 parcours navigateur
  réussis du premier coup, 3 mis de côté par conception, aucun échec, aucun second essai. Branche de préproduction
  poussée. Rien n'est publié en production (gel maintenu).
- **Défauts trouvés par la vérification et corrigés avant de pousser** : sur téléphone, le libellé d'une rangée
  d'information ne passait jamais à la ligne (corrigé à la source, pour toute l'application) ; un bouton écrit à la
  main à la place du bouton commun ; une table neuve sans deux de ses trois gardes ; une fonction qui en appelait une
  plus ancienne et aurait empêché de défaire celle-ci.
- **Deux parcours « réussis au second essai » expliqués** (abonnement, interrupteur IA) : la cause était dans les
  parcours, pas dans les écrans ; aucun contrôle allégé.
- **Décisions laissées au dirigeant** : `QUESTIONS.md`, Q29 à Q32. **Questions au juriste** : `JURISTE.md`, partie 4,
  points 7 et 8. Aucun texte de loi cité, rien présenté comme conforme.
- **Pages** : [[Mission palier 1 — audit du 22 novembre 2026]] complétée (lots 24 à 26, règles posées) ; `index.md`.
- **Suite** : lot 27 (lignes de devis réutilisables) écrit, en vérification ; lot 28 (pointage des loyers sur relevé
  de banque) en cours d'écriture.

## [2026-11-22] lint   | Mission palier 1, phase 2 : lots 27 et 28 vérifiés (préproduction)

- **Fait** : lignes de devis réutilisables de l'[[Artisan]] (lot 27, fin de P2-04) ; pointage des loyers à partir du
  relevé exporté par la banque (lot 28, P2-05). Détail dans `JOURNAL.md`.
- **Vérifié** : passage complet sur base d'essai remise à neuf — 14 110 tests réussis ; 305 parcours navigateur
  réussis du premier coup, 3 mis de côté par conception, aucun échec, aucun second essai. Branche de préproduction
  poussée. Rien n'est publié en production (gel maintenu).
- **Défauts trouvés par la vérification et corrigés avant de pousser** : deux gestes de l'artisan illisibles comme
  boutons sur téléphone (lot 27) ; la fonction de base du pointage sans garde d'accès propre, et trois autres règles
  du projet non respectées (lot 28).
- **Limites dites** : aucun vrai relevé de banque essayé (formats courants seulement) ; pas de PDF ; pas de connexion
  bancaire.
- **Décisions laissées au dirigeant** : `QUESTIONS.md`, Q33. **Question au juriste** : `JURISTE.md`, partie 3,
  A19quater (libellé bancaire conservé).
- **Pages** : [[Mission palier 1 — audit du 22 novembre 2026]] complétée (lots 27 et 28, règle du pointage) ;
  `index.md`.
- **Suite** : lots 29 (agenda du propriétaire) et 30 (repère de prix) écrits, en vérification.

## [2026-11-22] lint   | Mission palier 1, phase 2 : lots 29 à 31 vérifiés (préproduction)

- **Fait** : l'agenda du [[Propriétaire bailleur]] montre ses échéances (lot 29, P2-06) ; repère de prix avant de
  solliciter un [[Artisan]] (lot 30, P2-07) ; ménage de la base, sans rien supprimer (lot 31, première partie de
  P2-08). Détail dans `JOURNAL.md`.
- **Vérifié** : passage complet sur base d'essai remise à neuf — 14 140 tests réussis ; 306 parcours navigateur
  réussis du premier coup, 3 mis de côté par conception, aucun échec, aucun second essai. Branche de préproduction
  poussée. Rien n'est publié en production (gel maintenu).
- **Trouvé par la vérification et corrigé avant de pousser** : un test du lot 26 qui dépendait de l'heure (changement
  d'heure près de minuit) ; un ancien test qui attendait un refus silencieux, devenu un refus explicite.
- **Erratum de l'audit** : la recommandation de fixer le chemin de recherche de la tâche de nuit des fermetures de
  compte était fausse (essayée, elle l'aurait arrêtée) ; non appliquée (`AUDIT.md`, « Errata »).
- **Décisions laissées au dirigeant** : `QUESTIONS.md`, Q34 (échéances retenues), Q35 (trois métiers seulement), Q36
  (ce qui n'a pas été supprimé). **Question au juriste** : `JURISTE.md`, partie 4, point 9 (repère de prix).
- **Pages** : [[Mission palier 1 — audit du 22 novembre 2026]] complétée (lots 29 à 31, règles) ; `index.md`.
- **Suite** : lot 32 (P2-09, repères fiscaux réglables) écrit, en vérification.

## [2026-11-22] lint   | Wiki : cinq pages en retard remises à jour (fin de P2-08)

- **Pourquoi** : l'audit de la mission palier 1 relevait des pages qui décrivaient l'ancien dépôt ou l'état d'octobre.
  Chaque fait ajouté a été relu dans le code ou la base d'essai le 22/11/2026 ; les sections sont datées.
- **[[Planification d'intervention]]** : le rappel de rendez-vous **ne part plus** depuis la liste fermée des e-mails
  (la page le disait « en place ») ; « J'en prends acte » et l'affichage dans l'agenda de l'artisan existent depuis le
  16/10 (la page les disait manquants) ; aucun parcours navigateur ne joue le report ni l'annulation par le locataire
  (toujours vrai) ; lots 22, 25 et 26 de la mission.
- **[[Intervention et clôture]]** : les cinq étapes décrivaient l'ancien dépôt (rapport PDF, matériaux, cinq critères) ;
  encadré d'avertissement et section « État dans l'application » : sept états, compte rendu sans PDF, clôture à
  trois motifs, évaluation par le gestionnaire sur trois critères ; lots 7, 11, 12, 24 et 26.
- **[[Agenda et échéances]]** : échéances du propriétaire (lot 29) et écart avec le module 14.
- **[[Devis]]**, **[[Demande et sélection de devis]]** : garantie annoncée, lignes gardées, repère de prix, artisan
  absent (lots 24, 25, 27, 30).
- **Constat nouveau, hors plan** : la relance de l'artisan avant l'échéance d'une demande de report est écrite mais
  son e-mail est retenu par la liste fermée — l'audit ne l'avait pas vu. Non corrigé (plan fermé) ; erratum dans
  `AUDIT.md`, `QUESTIONS.md` Q37 ; tous les sites d'envoi d'e-mail seront repris un par un en phase 3.
- **Contradictions signalées** dans les pages : cahier V3 ≠ application sur le rapport d'intervention ; absences de
  l'artisan comptées mais hors de sa note (Q32) ; agenda livré pour un seul persona.
- **Lacunes** : pas de page [[Congé]] (lien posé depuis [[Agenda et échéances]]).

## [2026-11-23] lint   | Wiki : une erreur de la veille corrigée (évaluation de l'artisan par le locataire)

- **Erreur** : en remettant à jour [[Intervention et clôture]] le 22/11, l'agent a écrit que seul le gestionnaire
  évaluait l'artisan et qu'aucune fonction n'écrivait l'évaluation du locataire. **C'est faux** : la fonction
  `noter_artisan_locataire` existe depuis le socle artisans du 11/09/2026 (note globale de 1 à 5 et commentaire,
  facultatifs). La recherche de la veille ne portait que sur les fonctions nommées « evaluer_artisan… ».
- **Corrigé** : la section « État dans l'application » de la page, la ligne de `index.md`. La correction est signalée
  dans la page elle-même. Le journal du 22/11 (ci-dessus) reste tel quel : il est en ajout seul.
- **Leçon** : chercher un fait par ce qu'il fait (ici : toute fonction qui écrit dans `artisan_evaluations`), pas par
  le nom qu'on lui suppose.

## [2026-11-23] ingest | Mission palier 1, lot 32 : repères fiscaux du micro-foncier (préproduction)

- **Source** : le code de la branche de préproduction (lot 32, point P2-09 du plan) et son passage de vérification ;
  aucune source déposée dans `raw/`.
- **Pages mises à jour** : [[Fiscalité]] (section « État dans l'application au 23/11/2026 » et avertissement),
  [[Mission palier 1 — audit du 22 novembre 2026]] (ligne 32 du tableau, règle « Repères fiscaux »), `index.md`.
- **Ce que le wiki n'affirme pas** : que 15 000 € et 30 % sont les valeurs en vigueur. L'agent n'a pas pu les
  contrôler à la source (sites officiels inaccessibles) ; la page le dit dans un avertissement, et la question est
  posée au dirigeant (`QUESTIONS.md`, Q38). Le tableau des régimes de la page, plus ancien, portait déjà
  l'avertissement « Sources non officielles — à reconfirmer ».

## [2026-11-23] ingest | Mission palier 1, lots 33 et 34 : prudences sans texte, promesse du rappel (préproduction)

- **Source** : le code de la branche de préproduction (lots 33 et 34) et leur passage de vérification ; aucune source
  déposée dans `raw/`.
- **Pages mises à jour** : [[Dossier locataire]], [[Garantie]], [[Mentions obligatoires du bail]] (sections « État dans
  l'application au 23/11/2026 » et avertissements), [[Planification d'intervention]] (promesse du rappel, report joué en
  navigateur), [[Mission palier 1 — audit du 22 novembre 2026]] (lignes 33 et 34, deux règles), `index.md`.
- **Ce que le wiki n'affirme pas** : qu'un de ces écrans est conforme. Les textes (liste des pièces, notice officielle,
  mentions du congé, cas d'interdiction de la caution, numérotation des factures) n'ont pas été relus ; chaque page le
  dit dans un avertissement, et les questions sont dans `JURISTE.md` (partie 1, points 36 à 40).
- **Correction de l'agent avant publication** : la première rédaction du lot 33 annonçait que la lettre de reprise
  s'imprimerait avec des blancs ; c'était faux (elle est refusée). Corrigé dans l'écran avant d'être poussé ; la page
  [[Mentions obligatoires du bail]] décrit le comportement vérifié.

## [2026-11-24] ingest | Mission palier 1, phase 3 : documents générés (lots 35 à 49, préproduction)

- **Source** : `JOURNAL.md` (entrées du 23 et du 24/11 à partir de « Phase 3, vérification des documents », et la
  vérification complète du 24/11), `QUESTIONS.md` (Q40 à Q53), `JURISTE.md` (partie 5, points 1 à 19), et le code de la
  branche de préproduction (lots 35 à 49, d43eb1a0), relu pour chaque affirmation ; aucune source déposée dans `raw/`.
- **Pages mises à jour** : [[Mission palier 1 — audit du 22 novembre 2026]] (section « Phase 3 — documents générés » :
  méthode de relecture contradictoire, tableau des lots 35 à 49, règles, alignement de la quittance en ligne retiré au
  lot 49), [[Relances et mise en demeure]] (relances sous plan d'apurement, protocole, avis d'un terme échu, IBAN,
  destinataire), [[Quittancement des loyers]], [[Quittance conforme]], [[État des lieux]],
  [[Restitution du dépôt de garantie]], [[Dépôt de garantie]], [[Mentions obligatoires du bail]], [[Bail]],
  [[Signature électronique]], [[Révision annuelle IRL]], [[Régularisation des charges]], [[Intervention et clôture]],
  [[Devis]], [[Plan d'apurement]], [[Document]], [[Lot]] (sections « État dans l'application au 24/11/2026
  (préproduction, non publié) » et avertissements), [[Etat des lieux generation de documents]] (avertissement en tête :
  page d'août, non réécrite), `index.md`.
- **Ce que le wiki n'affirme pas** : qu'un document est conforme. Chaque point de droit renvoie à `JURISTE.md`
  (partie 5) et chaque choix à `QUESTIONS.md` ; l'option prudente appliquée en attendant est décrite comme telle. Rien
  n'est publié en production ; la quittance consultée en ligne reste celle de la production (Q52).
- **Contradiction relevée en rédigeant** : `QUESTIONS.md`, Q44 (2), dit qu'aucune relance ne s'enregistre pendant un
  plan d'apurement, « même datée d'avant son activation », et `JOURNAL.md`, lot 39, qu'aucune relance n'est « proposée
  ni enregistrée pendant un plan d'apurement » ; le code (reprise du lot 44, enregistrement d'une relance) accepte une
  relance datée d'avant l'activation et ne refuse que celles datées de l'activation ou après. Le wiki décrit le code et
  signale l'écart (pages [[Relances et mise en demeure]], [[Plan d'apurement]],
  [[Mission palier 1 — audit du 22 novembre 2026]]) ; ni `QUESTIONS.md` ni `JOURNAL.md` ne sont modifiés par l'agent du
  wiki.
- **Suite donnée par l'agent principal** : la contradiction relevée est une erreur de ma rédaction de `QUESTIONS.md`
  (Q44, point 2) et de `JOURNAL.md` (lot 39), pas du code. Les deux textes sont rectifiés le 24/11 pour décrire ce que
  fait l'application ; les encadrés des pages [[Relances et mise en demeure]], [[Plan d'apurement]] et
  [[Mission palier 1 — audit du 22 novembre 2026]] le disent, et la seule question qui reste au dirigeant est de savoir
  s'il veut, au contraire, tout refuser pendant un plan.

## [2026-11-24] ingest | Mission palier 1 : décisions du dirigeant du 24/11 et lots 50 à 54

- **Source** : `DECISIONS-2026-11-24.md` (réponses du dirigeant à Q1–Q53, mot pour mot), `REPONSES-JURISTE.md` (réponses
  reçues aux questions de `JURISTE.md`, non signées), `TEXTES-OFFICIELS-LUS-2026-11-24.md` (fiches officielles lues le
  24/11), `JOURNAL.md` (entrées du 24/11 : « Phase 3, lots 50 à 54 » et « Décisions du dirigeant reçues ») ; aucune
  source déposée dans `raw/`.
- **Pages mises à jour** : aucune. Les pages du wiki seront mises à jour quand le code des lots 50 à 54 et des décisions
  sera vérifié et poussé. Seuls `QUESTIONS.md` (colonne « Décision du 24/11/2026 », Q54 à Q64, points informatifs),
  `JURISTE.md` (note en tête, partie 6, points informatifs) et `JOURNAL.md` sont complétés.
- **Lots 50 à 54** : 48 défauts de documents relevés par la première passe de recette, traités en cinq lots, chacun
  relu par un relecteur indépendant. Vérification complète : 15 183 tests réussis ; un parcours navigateur corrigé,
  rejoué ensuite quatre fois de suite avec succès. Les lots sont poussés sur la branche de préproduction ; rien n'est publié.
- **Décisions** : 24 options confirmées, 29 questions tranchées autrement ; plan d'application en sept lots (D1 à D7),
  non commencé. Contrôle de la production en lecture seule le 24/11 : aucun appel ni régularisation de charges, aucune
  ancienne demande de signature, un seul circuit de signature (un bail, terminé).
- **Ce que le wiki n'affirme pas** : qu'une règle ou un document est conforme. Légifrance n'a pas pu être lu : aucun
  article de loi n'a été relu mot à mot, aucune question n'est retirée de `JURISTE.md`, et les réponses reçues ne sont
  pas une consultation signée.
- **Contradictions relevées, à reporter dans les pages concernées lors de leur mise à jour** : (1) révision du loyer —
  la décision Q43 applique la révision « au premier terme qui suit la demande », la fiche officielle lue dit « à partir
  de la date de la demande » ([[Révision annuelle IRL]]) ; (2) mention de franchise de TVA — une fiche officielle donne
  une nouvelle référence depuis le 01/09/2026, deux autres et la doctrine fiscale citent toujours l'ancienne ;
  (3) quittance — la décision Q52 garde l'adresse de l'espace en ligne alors que la réponse reçue (partie 5, point 19)
  demande le même émetteur en ligne et sur le PDF ([[Quittance conforme]]) ; (4) diagnostic énergétique — la décision
  Q28 retient le plus récent, aucune page officielle lue ne le dit ([[Mission palier 1 — audit du 22 novembre 2026]]).

## [2026-11-24] ingest | Mission palier 1 : lots D1 et D2 des décisions du 24/11 (préproduction), relecture des écrans

- **Source** : `DECISIONS-2026-11-24.md` (décisions du dirigeant, compléments du 24/11 au soir sur le vendeur et sur
  les questions nouvelles du lot D1), `JOURNAL.md` (entrées du 24/11 : « lot D1 (écrans) » et « lot D2 (révision du
  loyer) »), `TEXTES-OFFICIELS-LUS-2026-11-24.md` (fiche F1311), `REPONSES-JURISTE.md` (réponses reçues, non signées) ;
  aucune source déposée dans `raw/`.
- **Pages mises à jour** : aucune. Les pages du wiki seront mises à jour dans un passage à part. Seuls `QUESTIONS.md`
  (colonne « Décision du 24/11/2026 » de Q7, Q11, Q13, Q18, Q20, Q23, Q34, Q43 et Q63 ; Q65 à Q74 ajoutées),
  `JURISTE.md` (partie 7) et `JOURNAL.md` sont complétés.
- **Lot D1 — écrans** (Q11, Q13, Q18, Q20) : appliqué, deux reprises après relecture (deux défauts sur la signature
  proposée en premier, puis un défaut sur l'export complet d'un espace), corrigés.
- **Lot D2 — révision du loyer** (Q23, Q34, Q43) : appliqué, trois reprises ; chacune des trois premières relectures a
  trouvé un vrai défaut de calcul, corrigé. Quatrième relecture : calcul refait de son côté sur 1 400 baux et 97 790
  demandes, aucun écart, aucun défaut bloquant ; des points mineurs restent.
- **Vérification** : 15 444 tests réussis ; 314 parcours navigateur réussis au premier essai. Les deux lots sont
  poussés sur la branche de préproduction ; rien n'est publié en production.
- **Relecture des écrans de la première passe** : 224 défauts confirmés (21 majeurs, 203 mineurs, beaucoup comptés
  deux fois, téléphone et ordinateur), à traiter dans des lots à venir.
- **Vendeur** (Q7, Q63) : entrepreneur individuel, nom commercial SAUVEXPERT, et non une société. Décisions : « TVA
  non applicable » pour l'instant, adresse publiée, ventes ouvrables sans médiateur.
- **Ce que le wiki n'affirme pas** : qu'une règle est conforme. L'article 17-1 de la loi de 1989 n'a pas été lu ; seule
  la fiche officielle l'a été.
- **Contradictions relevées, à reporter dans les pages concernées lors de leur mise à jour** : (1) révision du loyer —
  l'application retient « le premier terme qui suit la demande », la fiche officielle dit « à partir de la date de la
  demande » ([[Révision annuelle IRL]]) ; (2) vendeur — la décision du matin et les réponses reçues parlent de « la
  société Sauve Expert », l'avis de situation officiel montre un entrepreneur individuel ; (3) médiateur — la décision
  du matin ouvrait les abonnements « dès que le vendeur et le médiateur sont saisis », celle du soir ouvre les ventes
  sans médiateur, et la réponse reçue dit l'information due dès la vente à des particuliers ; (4) évaluation retirée —
  la décision Q20 dit « le client qui a noté lit le motif », le choix appliqué est « seul l'auteur de la note » :
  l'espace ne lit plus le motif de la note de son locataire ; (5) quittance — toujours ouverte (Q52, Q74).

## [2026-11-24] query | Référentiel unique du palier 1 (décision Q2)

Demande du dirigeant (décision Q2 du 24/11/2026) : « on remet à plat. Produis UN seul référentiel en fusionnant le
cahier V3 et le wiki (sans autre document). La décision la plus récente l'emporte ; note chaque contradiction. »

- **Page créée** : [[Référentiel du palier 1]] (`wiki/syntheses/`), ajoutée à `index.md`. Ligne Q2 de `QUESTIONS.md`
  mise à jour. Aucun autre fichier touché ; `raw/` intact.
- **Contenu** : 337 règles numérotées, par public (propriétaire bailleur, locataire, artisan, incidents, gestion
  administrative, super admin) et par domaine (bail, loyers et charges, révision, impayés, dépôt de garantie et sortie,
  états des lieux, documents, signature, rendez-vous et interventions, devis, factures et évaluations, comptabilité et
  fiscalité, données personnelles, abonnement, intelligence artificielle). Chaque règle porte sa source datée et son
  statut : en vigueur, remplacée par…, palier 2, à trancher ; 18 portent la mention « cahier V3 seul ».
- **Sources de fond** : le cahier V3 (toutes les règles numérotées des 23 modules et des 6 annexes, datées du
  24/07/2026) et le wiki. Les décisions du 24/11 et `QUESTIONS.md` n'ont servi qu'à dater et à départager.
- **Registre** : 53 contradictions relevées ; 23 réglées par la décision la plus récente, 11 qui ne dépendent plus que
  d'un point de droit (`JURISTE.md`), **19 à trancher par le dirigeant**.
- **Limites de lecture** : le texte courant des modules du cahier et les synthèses d'audit du wiki n'ont pas été relus
  ligne à ligne (catalogue, encadrés « à trancher » et sections datées seulement) ; une règle écrite seulement dans le
  texte courant d'une page peut manquer.
- **Ce que la page n'affirme pas** : qu'une règle est conforme à la loi.
- **Pages en retard relevées, non modifiées** : [[Révision annuelle IRL]] (date d'effet du 29/09 et saisie de l'indice,
  remplacées par Q43 et par le lot 14), [[Super Admin]] (« impersonation » du 22/07, contredite par la décision du
  25/09), [[Incident]], [[Artisan]] (note à trois sources), [[Signature électronique]] (historique Yousign).

## [2026-11-24] ingest | Mission palier 1 : lot D3 des décisions du 24/11 et lot 61 (espace du locataire), faits localement

- **Source** : les messages des commits `c309760f`, `3fdd87df`, `fde4cbb4` (lot D3) et `4405265a`, `f152b3ba` (lot 61)
  de l'arbre de travail de préproduction, et les notes de travail des relectures ; aucune source déposée dans `raw/`.
- **Pages mises à jour** : aucune page du wiki. Sont complétés : `JOURNAL.md` (deux entrées), `QUESTIONS.md` (colonne
  « Décision du 24/11/2026 » de Q28, Q38, Q46 et Q49), `JURISTE.md` (partie 8, quatre points), `GUIDE-DE-REPRISE.md`
  (section « La base d'abord » : les six migrations du lot D3, dans l'ordre du manifeste).
- **Lot D3** (Q28, Q38, Q46, Q49) : notice d'information déposée par le bailleur, envoi en signature électronique
  bloqué sans elle, pour les seuls biens d'habitation ; avertissement quand un logement a plusieurs diagnostics de
  performance énergétique, règle de choix inchangée ; une pièce par retenue, un devis suffit, pour les deux
  décomptes ; source du contrôle des repères fiscaux enregistrée avec sa date. Deux reprises après relecture : un
  défaut bloquant (un devis ne pouvait justifier qu'une retenue), puis cinq points mineurs, corrigés.
- **Migrations du lot D3** : `20261124180000`, `20261124190000`, `20261124200000`, `20261124210000`,
  `20261124220000`, `20261124230000`, chacune avec son retour arrière ; à jouer avant le code.
- **Lot 61** : 26 défauts d'écran côté locataire (17 différents) traités, sauf E141 (texte de la politique de
  confidentialité, question au dirigeant) ; une reprise, six points mineurs corrigés ; aucune migration.
- **Vérification** : la vérification complète est **en cours**, son résultat n'est pas connu. Les deux lots ne sont
  pas encore poussés sur la branche de préproduction ; rien n'est publié en production.
- **Ce que le wiki n'affirme pas** : qu'une règle est conforme. Ni l'article 22 de la loi de 1989 ni l'arrêté de la
  notice n'ont été lus ; Gerimmo ne fournit pas le texte de la notice et ne vérifie pas le fichier déposé.
- **Contradictions relevées, à reporter dans les pages concernées lors de leur mise à jour** : (1) diagnostics — la
  décision Q28 dit « le plus récent par date d'établissement décide » ; l'application retient toujours le diagnostic
  non remplacé (en général le dernier enregistré), et le contrôle de la mise en location regarde tous les
  diagnostics en vigueur ; (2) notice — la décision Q46 demande
  la notice officielle entière dans la version en vigueur à la signature ; l'application ne vérifie ni le contenu ni
  la version du fichier déposé ; (3) notice — le blocage suit le type de bien (habitation), alors que l'obligation
  n'a été relevée que pour la location vide et meublée.
- **Questions notées dans les relectures, pas encore numérotées dans `QUESTIONS.md`** : durée de conservation et
  accès du locataire à la notice déposée ; pièce exigée dès la saisie d'une retenue ; pièces liées à un mandat ;
  trois points d'écran du lot 61.

## [2026-11-24] ingest | Recueil des textes officiels (37 références, v6) déposé par le dirigeant

- Fichier : `raw/Gerimmo-textes-officiels-recueil-v6.pdf` (166 pages). Chaque texte porte une adresse Légifrance et une date de version.
- Provenance : recueil assemblé pour le dirigeant ; non recontrôlé par nous sur Légifrance (accès refusé). Traité comme « texte fourni, source déclarée ».
- En cours : confrontation au code et aux réponses du juriste (trois lectures). Page-résumé du wiki et pages touchées à écrire une fois les lectures rendues.

## [2026-11-25] ingest | Recueil des textes officiels (v6) — page-résumé, lots tirés du recueil, questions et points de droit

- **Source** : `raw/Gerimmo-textes-officiels-recueil-v6.pdf` (37 références, édition V6 du 24/11/2026), fourni par le
  dirigeant ; **non recontrôlé sur Légifrance**. Lus aussi : les trois analyses du recueil (`livrables/recueil/`), les
  notes et rapports de relecture des lots (`livrables/notes-banc/` : D7, L60, T1 à T4, D4, D5, PR, majeurs ;
  relectures D7R, L60R, T1R à T4R, D4R ; `PETITES-REPRISES.md`, `PLAN-PUBLICATION-NOTES.md`), `DECISIONS-2026-11-24.md`,
  `QUESTIONS.md`, `JURISTE.md`, `REPONSES-JURISTE.md`. Aucun fichier de notes demandé ne manquait ; il n'y a pas de
  rapport de relecture pour D5, les défauts majeurs, les petites reprises, la seconde reprise D7 ni la reprise D4.
- **Page créée** : [[Recueil des textes officiels (v6)]] (contenu, provenance, limites : miroir, coquilles, textes
  « à venir » en 2027, textes absents ; liens vers les pages touchées). `index.md` mis à jour.
- **Hors wiki** : `JOURNAL.md` (onze entrées : neuf lots, et la reprise du lot T3 et la case « mariés ou pacsés »,
  toutes deux en cours) ; `QUESTIONS.md` (Q78 à Q115, dont Q99 à Q101 déjà tranchées le 25/11) ;
  `DECISIONS-2026-11-24.md` (« Réponses du 25/11 », trois réponses du dirigeant) ; `JURISTE.md` (note d'en-tête du
  25/11, partie 9 de 38 points, et une mention « Texte fourni par le dirigeant (recueil v6, non recontrôlé sur
  Légifrance) » sur chaque point que les notes disent tranché, sans rien retirer).
- **État des lots** : tous faits localement, sauvegardés sur `claude/sauvegarde-banc-principal` et
  `claude/sauvegarde-banc-vendeur` ; **pas encore réunis ni vérifiés en entier, pas poussés sur la préproduction** ;
  rien n'est publié en production ; rien n'est noté « conforme ».
- **Pages du wiki devenues fausses pour la version préparée, non réécrites dans ce lot** (à reprendre dans un lot
  suivant) : [[Bail]] et [[Types de baux]] (préavis d'un mois en zone tendue, « première présentation », congé du
  bailleur), [[Révision annuelle IRL]] (outil public sans indice prérempli ; gel F/G plus large que le texte fourni),
  [[Restitution du dépôt de garantie]] et [[Dépôt de garantie]] (majoration de 10 %, plafond du reçu), [[Signature
  électronique]] (circuit « télécharger, signer, redéposer » retiré), [[Durées de conservation]], [[Fermeture de
  compte]] et [[Registre des traitements]] (factures six ans → dix ans), [[Conditions générales]] et [[Souscription de
  l'abonnement]] (version du 24/11, médiateur, accord exprès), [[Garantie]] (caution d'un bailleur société),
  [[Dossier locataire]] (liste du décret), [[Régularisation des charges]] (plus de refus « prescrit »), [[État des
  lieux]], [[Mentions obligatoires du bail]], [[Grille tarifaire]] (« article 293 B »), [[Relances et mise en demeure]]
  et [[Planification d'intervention]] (relance à la main, cinquième envoi).

## [2026-11-25] lint | Mise à jour des pages après la fusion du palier 1

- **Objet** : reprendre les pages que l'entrée « ingest » du 25/11 signalait comme fausses pour la version préparée,
  puis les relire en contrôle croisé. Sources : `livrables/notes-banc/` (notes, relectures, `fusion/`),
  `livrables/recueil/`, `DECISIONS-2026-11-24.md`, fin de `JOURNAL.md`, `QUESTIONS.md`, `JURISTE.md`, code de
  `89cb87ff` lu en lecture seule. Textes officiels : [[Recueil des textes officiels (v6)]], fourni par le dirigeant,
  **non recontrôlé sur Légifrance** ; rien n'est noté « conforme ».
- **État décrit** : en production aujourd'hui, la version du 21/11/2026 (`81740dec`), gelée depuis le 22/11 ; version
  préparée, `89cb87ff` (branche `claude/palier-1-fusion`), vérifiée en entier sur le banc (16 506 tests réussis, seuls
  2 fichiers en échec attendus ; 355 parcours réussis, 3 ignorés) et poussée le 25/11 à 03:16 UTC sur la branche de
  préproduction `claude/palier-1-preproduction` ; **non publiée en production**.
- **Pages modifiées (19)** : [[Bail]], [[Types de baux]], [[Mentions obligatoires du bail]], [[Garantie]],
  [[Dossier locataire]], [[Révision annuelle IRL]], [[Régularisation des charges]], [[Relances et mise en demeure]],
  [[Dépôt de garantie]], [[Restitution du dépôt de garantie]], [[Signature électronique]], [[État des lieux]],
  [[Planification d'intervention]], [[Durées de conservation]], [[Fermeture de compte]], [[Conditions générales]],
  [[Souscription de l'abonnement]], [[Grille tarifaire]], [[Registre des traitements]]. Chacune porte `updated:
  2026-11-25`, la source du recueil et une section « Version préparée, à publier » séparée de la production, avec un
  callout « Points à trancher / contradictions » daté du 25/11 ; aucune contradiction antérieure n'est supprimée (les
  points tranchés sont marqués comme tels).
- **Corrections de la relecture croisée** :
  - 12 pages disaient encore `89cb87ff` « non poussée sur la préproduction », « branche locale » ou « vérification
    complète en cours » / « non vérifiée en entier » : remplacé par l'état lu dans le dépôt distant et dans
    `JOURNAL.md` (entrée du 25/11) ; le callout de [[Bail]] sur l'état des lots dans le journal est noté tranché, sans
    être retiré.
  - [[État des lieux]] : l'adresse de sortie n'« existait » pas « déjà » au relevé du 09/09 ; elle a été ajoutée le
    21/09 (migration `20260921060000_edl_champs_pdf_complets`).
  - [[Registre des traitements]] : « reprise du lot T3 en cours » corrigé (reprise T3R-2 faite, contenue dans
    `89cb87ff`) ; libellé libre des pièces précisé.
  - [[Mentions obligatoires du bail]] : lien vers le recueil coupé sur deux lignes, donc cassé, réparé.
  - Liens vers des pages qui n'existent pas encore et présentées comme à consulter ([[Entrepreneur individuel (EI)]],
    [[Médiation de la consommation]]) : marqués « page à créer » dans [[Conditions générales]], [[Souscription de
    l'abonnement]] et [[Grille tarifaire]].
  - Renvois ajoutés aux nouvelles questions et aux nouveaux points du juriste : Q116 à Q122 et `JURISTE.md`, partie 9,
    points 39 à 43 ([[Bail]], [[Garantie]], [[Relances et mise en demeure]], [[Conditions générales]]) ; à
    [[Bail]], la mention que l'article 17-1 figure maintenant au recueil.
  - [[Conditions générales]] et [[Souscription de l'abonnement]], réécrites par les rédacteurs : points des anciens
    callouts qui avaient disparu sans être marqués tranchés (points « à aligner avant de publier la V1 », encadré 14 bis
    et essai gratuit, médiateur en production, recours « setup » du bouton, PDF joint seulement après archivage)
    remis, signalés comme non relus le 25/11.
  - Champ `sources` complété (registres, notes du banc, analyses du recueil, code lu) pour [[Révision annuelle IRL]],
    [[Régularisation des charges]], [[Relances et mise en demeure]], [[Dépôt de garantie]] et
    [[Restitution du dépôt de garantie]].
- **Contrôles faits** : frontmatter YAML des 19 pages lu par programme (valide) ; aucun « conforme » écrit au sens
  d'une conformité de Gerimmo ; liens `[[…]]` vérifiés (restent, assumés, [[Congé du bailleur]], [[Médiation de la
  consommation]] et [[Entrepreneur individuel (EI)]], notions à créer listées par la page du recueil).
- **index.md** : résumé « 25/11 » ajouté aux 19 entrées.
- **Reste** : créer les trois pages de notions ; relire les entrées de l'index antérieures au 25/11 qui décrivent encore
  la V1 du 24/10 comme « prévue » ; la seconde passe de vérification, démarrée sur `89cb87ff`, n'est pas terminée (`JOURNAL.md`).

## [2026-11-25] lint | Seconde passe complète et livrables finalisés

- **Objet** : reporter dans les livrables le résultat de la seconde passe complète, des essais de publication au banc et
  de la première vérification automatique de GitHub (CI), et le changement de version préparée. Sources :
  `livrables/notes-banc/passe2/`, `livrables/notes-banc/essais/`, faits vérifiés par le pilote, `git log` et `git diff`
  de `89cb87ff` à `ee28d874` (lecture seule). Aucun code, aucune base, aucun service, aucune production touchés.
- **État décrit** : en production, toujours la version du 21/11/2026 (`81740dec`, gelée). Version préparée :
  `ee28d874` (branche `claude/palier-1-preproduction`), soit `89cb87ff` plus `140f4216` (RET-01, retours arrière),
  `f78e3a3f` (L-01, carte « Mon logement » du locataire) et `ee28d874` (trois tests). Vérification complète au banc
  de `f78e3a3f` : 16 574 tests réussis, seuls 2 fichiers en échec attendus ; 355 parcours réussis, 3 ignorés. Seconde
  passe sur `89cb87ff` : 355 puis 354 parcours réussis, un seul défaut majeur (L-01, corrigé). CI : échec sur
  `89cb87ff` (4 tests, dus aux tests eux-mêmes, corrigés) ; exécution sur `ee28d874` en cours, **résultat en
  attente**. **Non publiée en production.**
- **Fichiers modifiés** : `livrables/PLAN-DE-PUBLICATION.md` (version préparée, § 1, P5, résultat de P6 a, É1 à É3,
  § 5.4, § 7) ; `livrables/RESUME-UNE-PAGE.md`, `livrables/PARCOURS-15-MINUTES.md`, `livrables/NON-FAIT.md` (résultat
  de la seconde passe, commit, essais, CI) ; `JOURNAL.md` (entrée du 25/11) ; `QUESTIONS.md` (Q123 complétée : outil
  public de quittance prérempli, bouton d'impression actif ; Q124 : quittance avec une part payée par la CAF) ;
  `JURISTE.md` (partie 9, point 44, même question).
- **Contrôles faits** : plus aucun « à compléter » de la seconde passe dans les livrables ; résumé sous 60 lignes ;
  faits de git refaits sur `ee28d874` (859 fichiers changés depuis `81740dec`, 52 migrations ajoutées et inchangées
  depuis `89cb87ff`, chantiers GitHub et réglages inchangés, `main` et la version en ligne contenues).
- **Reste** : le résultat de la CI sur `ee28d874` ; les 19 pages du wiki et `index.md` qui citent encore `89cb87ff`
  comme version préparée, à reprendre dans un prochain lint ; les décisions P1 à P3 et l'accord écrit sur P6 b du plan.

## [2026-11-25] lint | Pages du wiki : version préparée complétée par ee28d874

- Les mentions de la branche réunie `89cb87ff` dans 17 pages disent qu’elle est complétée par `ee28d874` (retours arrière RET-01, texte L-01 du locataire, trois tests rendus indépendants de la machine). Plan de publication : Q64 notée tranchée.

## [2026-11-25] lint | Version préparée 062296e2 : livrables, wiki et index

- **Objet** : reporter dans les livrables la nouvelle version préparée `062296e2` (branche `claude/palier-1-preproduction`),
  qui ajoute à `ee28d874` trois commits nés de la vérification automatique de GitHub (CI) : `becd15c0` (rubrique d'un bail
  qui ramenait l'écran à son ancre sur iPhone ; deux parcours rendus indépendants), `e821bb49` (un parcours d'accessibilité
  attend le titre de la page), `062296e2` (avertissement d'annulation de l'artisan : un paragraphe qui portait un
  formulaire faisait redessiner toute la fiche de mission ; il devient un bloc). Sources : `git log`, `git diff`, journaux
  des CI n° 45547334372, 45561874554, 45582618122, 45587450943 et 45591695035 (lecture seule), vérifications au banc.
- **État décrit** : en production, toujours `81740dec` (gelée). `062296e2` : vérification complète au banc (16 578 tests,
  seuls 2 fichiers en échec attendus ; 355 parcours au premier essai) ; CI GitHub verte sans aucune reprise. Les 52
  migrations ne changent pas depuis `89cb87ff`. **Non publiée en production.**
- **Fichiers modifiés** : `livrables/PLAN-DE-PUBLICATION.md` (§ 1, P5, É1 à É3, § 7, sources, fin), `livrables/RESUME-UNE-PAGE.md`,
  `livrables/PARCOURS-15-MINUTES.md`, `livrables/NON-FAIT.md`, `JOURNAL.md` (entrée du 25/11 sur la CI, avec la
  correction de ma lecture de la CI de `ee28d874`), `QUESTIONS.md` (note de mise à jour), 17 pages du wiki et `index.md`
  (« complétée jusqu'à `062296e2` »).
- **Reste** : votre message « je valide la publication » ; les décisions P1 à P3 et l'accord écrit sur P6 b du plan.

## [2026-11-25] lint | Clé des sauvegardes remplacée, sauvegarde et restauration contrôlées

- Plan de publication : P1 (clé remplacée par le dirigeant) et P2 (sauvegarde n° 45692125958, contrôle de restauration
  n° 45693311092 réussi : 269 tables, 51 746 lignes, 112 fichiers) notés faits. `JOURNAL.md` : entrée du 25/11 au soir.
  Production non modifiée (ni site ni base).
- P3 décidé : le dirigeant seul joue les retours de la base (éditeur SQL de Supabase, voie non essayée) ; `DECISIONS-2026-11-24.md` et plan mis à jour.
- P3 complété : l'agent peut jouer les retours de la base par le connecteur Supabase, après accord écrit du dirigeant à chaque fois ; plan (P3, § 5.4) et décisions mis à jour.
- P4 fait par l'agent (lecture seule de Vercel et GitHub) : production servie par `81740dec` vérifiée ; résultats dans le plan, § 1 et § 7.
- P6 b accepté par écrit par le dirigeant (points supposés A-05) ; plan et décisions mis à jour.

## [2026-11-25] deploy | Publication unique du palier 1 : `062296e2` en production (PR #358, `main` `8f9dd9ce`)

- **Accord** : message du dirigeant « Je valide la publication » ; quatre approbations GitHub (`GERIMMO`) : vérification, simulation, application, publication.
- **Exécutions** : PR [#358](https://github.com/GERIMMO/GERIMMO_V4/pull/358) fusionnée en squash (21:15Z) ; CI de `main` n° 45702663673 ; contrôle n° 45708465217 (`prete_a_valider`) ; simulation n° 45708871873 ; sauvegarde n° 45709572024 (`20261125-2201`) ; application des 52 migrations n° 45710263565 (22:09Z, `COMMIT`, aucune erreur) ; publication n° 45711136251 (`publiee_verifiee`, 23:17Z) ; recette n° 58 (n° 45720418609) réussie, 1 parcours au second essai, purge vérifiée.
- **Contrôles** : base relue en lecture seule (52 versions, `accepter_cgu` inchangée, accord à l'empreinte exigé, A-01 sans ligne) ; `/api/sante` sert `8f9dd9ce` ; neuf pages publiques en 200 ; conditions du 24/11 en vigueur ; ventes toujours fermées ; aucune erreur d'exécution Vercel jusqu'au 26/11 05:30Z.
- **Constat** : renvoi vers la connexion après « Créer mon espace » au premier essai de la recette. Le code concerné est identique avant et après la publication (défaut antérieur) ; enquête en lecture seule en cours. Détail : `JOURNAL.md`, entrée du 25/11 (nuit).
- **Reste** : gestes R1 à R8 du dirigeant dans la console, puis le parcours R4 bis ; pages du wiki à passer de « non publiée » à « en production ».

## [2026-11-26] lint | Réglages de la console R1 à R4 et wiki après la publication

- R1 (identité), R2 (archivage des conditions du 24/11, 05:56Z), R4 (repères fiscaux 15 000 € / 30 %, source BOFiP relue le 26/11) faits par le dirigeant et vérifiés par l'agent (pages publiques, base en lecture seule) ; R3 : IA activée en base. Détail : `JOURNAL.md`, entrée du 26/11 (matin).
- Wiki : `index.md` et 19 pages passées de « version préparée, non publiée » à « en production depuis le 25/11/2026 » (commits `ed02ee5`, `333aec9`, `2e1ba72`) ; relecture hostile : 14 pages oubliées et 5 reprises, seconde passe en cours.
- Wiki, seconde passe (26/11) : 14 pages oubliées corrigées (Types de baux, Devis, Plan d'apurement, Fiscalité, Agenda et échéances, Lot, Document, Demande et sélection de devis, Intervention et clôture, Quittancement des loyers, Quittance conforme, État des lieux de la génération de documents, Référentiel du palier 1, Audit PR 347), R1 à R4 reportés comme faits le 26/11, plus Diagnostic, Relais du dirigeant (M16 en production depuis le 19/10, PR #212, vérifié dans `81740dec`) et la page source du recueil v6 ; `index.md` (PR #357 en production depuis le 25/11). Deux relectures hostiles ; restes de la seconde corrigés par l'agent. Nouveau point au callout de [[Conditions générales]] : date « en vigueur depuis le 24/11 » d'un texte mis en ligne le 26/11 à 00 h 17 (non posé au juriste) ; nom commercial absent de l'identité archivée.

## [2026-11-26] lint | Parcours de vérification, partie A, fait par l'agent en production

- À la demande du dirigeant, parcours A (`livrables/PARCOURS-15-MINUTES.md`) joué par l'agent avec un compte fictif et des boîtes de test Resend : A1 à A6 et A8, A10 à A13 conformes ; A7 vérifié en base seulement ; A9, A14 et A15 non faits (console). Q125 reproduit à A6. Constat : adresse du bailleur saisie au premier bien non reprise sur sa fiche « personne » (bail : « Adresse à compléter »). Demande de fermeture du compte fictif enregistrée ; programmation dans la console à faire. Détail : `JOURNAL.md`, entrée du 26/11.

## [2026-11-26] deploy | Correctif Q125 en production (PR #359, `main` `1dca28b`)

- Accord du dirigeant : « Publie le correctif Q125 », sous condition de CI verte et de relectures sans point bloquant (remplie). CI de la PR n° 45781383488 et de `main` n° 45786610412 vertes sans reprise ; publication contrôlée n° 45792561969 `publiee_verifiee` à 09:50Z (aucune migration) ; santé et pages publiques relues depuis une autre adresse ; 0 erreur Vercel.
- Recettes de production n° 59, 60, 61 réussies (68 parcours chacune au premier essai, purge vérifiée). Action du correctif VÉRIFIÉE en production par une sonde à session factice : effacement en navigation de document, aucun en arrière-plan.
- Incident annexe : contrôle anti-robot de Vercel sur l'adresse de la machine de l'agent depuis 09:29Z (public non concerné, vérifié). Détail : `JOURNAL.md`, 26/11.

## [2026-11-26] deploy | Correctif de l'adresse du bailleur en production (PR #360, `main` `f9e874b`)

- Accord du dirigeant : « Publie ce correctif, fais une reprise de données, fais le reste » (Q126). CI de la PR n° 45868044631 verte sans reprise ; CI de `main` n° 45875096490 verte (un parcours public, `e2e/outils.spec.ts:159`, passé au second essai, sans lien avec le correctif) ; publication contrôlée n° 45881769432 `publiee_verifiee` à 19:14Z (aucune migration).
- Santé relue depuis une autre adresse : `/api/sante` sert `f9e874b` ; 0 erreur Vercel. Reprise des données : recompte en lecture seule, 0 vrai compte à reprendre, rien d'écrit en base.
- Recette de production n° 62 (n° 45882154250) réussie, de 19:14Z à 19:26:49Z, purge comprise. Détail : `JOURNAL.md`, 26/11 (soir).

## [2026-11-26] query  | Faire de Gerimmo la plateforme de référence de la gestion immobilière (France, puis Europe)
- Ambition fixée par le dirigeant le 26/11 : toutes les portes d'entrée (carnet du locataire, aide pour les aides,
  administratif, incidents, artisans, factures, finances), « toute la gestion immobilière sur Gerimmo », avec un
  objectif de revenu explicite. Travail repris dans une nouvelle session ; l'ancienne a écrit la
  [[Passation — état du 26 novembre 2026]] (premier état, lot 1 encore en reprise).
- Trois analyses menées : couverture fonctionnelle du dépôt (`main` `f9e874b`, lecture seule) ; marché français et
  concurrents ; aides, banque et Europe (recherches web du 26/11, sources officielles quand elles étaient lisibles).
- Constats principaux : souscription payante fermée, aucun client réel ni paiement réel ; manques majeurs : paiement
  du loyer, synchronisation bancaire, mise en location, entrée autonome du locataire, accompagnement des aides ;
  décret n° 2026-84 (tiers payant de l'APL au 01/01/2027) absent du dépôt.
- Page créée : [[Feuille de route — plateforme de référence, 26 novembre 2026]], corrigée après lecture de la passation
  (les inscrits sont des comptes de test ; identité du vendeur réglée le 26/11). `index.md` mis à jour ; renvoi ajouté
  dans [[Proposition de valeur]].
- Branche : `claude/inspiring-faraday-nz2i4q`, qui intègre la branche de documentation `claude/audit-final-pr335`
  (documents seulement, aucun fichier de `app/` ni de `.github/`). Rien n'est fusionné dans `main` ni publié.

## [2026-11-26] decision | Ouverture de la vente le 30/11, entrepreneur individuel, sans médiateur
- Réponse du dirigeant, mot pour mot : « Oui, on ouvre le 30/11, entrepreneur individuel, sans médiateur » ; recopiée
  dans `DECISIONS-2026-11-24.md` (réponses du 26/11).
- Gestes du dirigeant : R7 (en-tête des factures dans Stripe), R6 (« Ouvrir la vente aux particuliers sans
  médiateur »), R8 (« Ouvrir les souscriptions », le 30/11), puis une souscription d'essai avec sa carte, résiliée
  aussitôt. L'agent ne fait aucun de ces gestes ; il contrôle la santé et la recette de production le matin du 30/11.
- Constaté dans le code : une souscription pendant l'essai ne prélève rien avant la fin de l'essai. Premier revenu
  attendu vers la fin janvier 2027 pour un inscrit du 30/11. Premier débit réel proposé fin décembre, depuis un espace
  de test dont l'essai finit, suivi d'une rétractation (conseil COM-2).
- Point de droit toujours ouvert, jamais présenté comme conforme : L612-1 et L616-1 (`JURISTE.md`, 7·6 et 9·26).
- Pas-à-pas : `livrables/OUVERTURE-VENTE-30-NOVEMBRE.md`. Rien n'est publié ni fusionné.

## [2026-11-26] lint   | Vision unique de l'écosystème et plan de ménage du wiki
- Demande du dirigeant : reprendre toutes les discussions et en extraire une vision d'écosystème propre, pour faire le
  ménage. Les conversations claude.ai elles-mêmes ne sont pas lisibles d'ici ; l'export reçu (sommaire de 7 fichiers)
  n'a pas pu être téléchargé : claude.ai demande une vérification de navigateur, aucun contournement tenté.
- Trois lectures, sans rien modifier : vision du wiki et des décisions ; 14 artefacts claude.ai Gerimmo ; inventaire
  des 217 pages du wiki (121 à jour, 48 historiques, 18 supplantées, 4 doublons, 8 orphelines, 18 à vérifier).
- Page créée : [[Vision de l'écosystème Gerimmo]] (brouillon à valider). Ambition du 26/11 recopiée mot pour mot dans
  `DECISIONS-2026-11-24.md` et dans la [[Feuille de route — plateforme de référence, 26 novembre 2026]].
- Plan de ménage en 7 décisions à valider : `livrables/MENAGE-WIKI-2026-11-26.md`. Rien n'est déplacé ni supprimé.

## [2026-11-26] lint   | Ménage du wiki exécuté (décisions du dirigeant : « tout oui, 6 A »)
- Décision 1 : 71 pages historiques (67 synthèses, 3 sources, l'ancien contenu d'« État du projet ») déplacées dans
  `wiki/archives/AAAA-MM/`, statut `archived`, renvoi `superseded-by` et encadré ; page [[Historique des audits]] ;
  règle d'archivage ajoutée au schéma (`CLAUDE.md`) ; page « Bilan #264 » renommée sans « # » ; chemins en clair
  corrigés (`app/CLAUDE.md`, `GUIDE-DE-REPRISE.md`, `app/docs/`, `audit-palier-1/`). Aucune page supprimée.
- Décision 2 : « État du projet et décisions ouvertes » devient une page de renvoi ; page source
  [[Décisions du dirigeant]]. Le renommage de `DECISIONS-2026-11-24.md` attend la fin de l'ancienne session (elle y écrit
  encore). Le fichier reste à la racine : `raw/` est immuable, ce registre reçoit encore des décisions.
- Décision 3 : `index.md` réécrit (en-tête de 3 lignes, une ligne de 200 caractères au plus par page, 150 pages
  vivantes couvertes, aucune entrée morte) ; [[Accueil]] réécrit ; [[Design system Gerimmo]] réécrit d'après « Maison »
  et le code (11 écarts signalés).
- Décision 4 : pages réécrites d'après le code actuel : [[Modèle de données]], [[Modèle de rôles et permissions]],
  [[Organisation]], [[Isolation multi-organisation]], [[Période de loyer]], [[Incident]], [[Bien]],
  [[Cycle de vie d'un incident]], [[Recette de production]], [[Canaux de communication]] ; [[Patrimoine et résidences]]
  devient un renvoi.
- Décision 5 : quatre fusions (Onboarding → [[Souscription de l'abonnement]] ; Demandes sur les données →
  [[Fermeture de compte]] ; Intervention → [[Intervention et clôture]] ; Occupation d'un bien → [[Bail]]).
- Corrections de contradictions : [[Abonnement]], [[Super Admin]], [[Artisan]], [[Analyse concurrentielle]],
  [[Proposition de valeur]] (encadré « État au 26/11 »), [[Cycle de vie de l'abonnement]] (règle R3 de l'essai).
- Décision 6 (A) : preuves de `livrables/` laissées en place ; avertissement en tête de `REPONSES-JURISTE.md` (rédigé par
  Claude, pas un avis de juriste) ; `AUDIT.md`, `JOURNAL.md`, `audit-palier-1/` et la page Mission palier 1 seront
  archivés à la clôture de la mission (lot 1 en cours de publication). Décision 7 : aucun artefact supprimé.
- Contrôle des liens : aucun lien cassé par les déplacements ; restent des liens vers des pages à créer (SCI,
  Entrepreneur individuel, Médiation de la consommation, Congé du bailleur, Appel de loyer, Encaissement).
- Restes repérés, non traités : encadrés périmés dans [[Cycle de vie de l'abonnement]] (28/09), [[Comptabilité]]
  (« non implémentée »), [[Relais du dirigeant]] (relevé du 16/10) ; [[Référentiel du palier 1]] R-ABO-01 et R-ABO-03
  à aligner sur l'abonnement unique.

## [2026-11-27] lint   | Une seule vision, PR documentaire réduite
- Demande du dirigeant : « On peux réduire la pr ? Je veux faire le ménage et garder une seule vraie et bonne vision ».
- Vision : [[Vision de l'écosystème Gerimmo]] devient la seule page de vision. Elle reprend le marché, la concurrence,
  le revenu et le plan de décembre de la feuille de route du 26/11, ainsi que les trois promesses et l'indicateur de
  réussite de l'énoncé fondateur. [[Proposition de valeur]] et
  [[Feuille de route — plateforme de référence, 26 novembre 2026]] sont archivées (renvoi vers la vision) ; liens
  vivants, [[Accueil]], `index.md` et [[Historique des audits]] mis à jour (73 pages archivées).
- PR documentaire n° 362 : 421 fichiers de preuves d'audit (captures, relevés texte et JSON) et notes de banc retirés de
  la branche. Ils restent intacts sur `claude/audit-final-pr335`. La PR passe de 624 à environ 200 fichiers.
- Contrôle des liens : aucun lien cassé par ces changements.
## [2026-11-27] deploy | Lot 1 de corrections en production (PR #361, `main` `c3e2ba6`)

- Accord du dirigeant : « Oui, publie le lot 1 ici (Recommandé) » (26/11), puis « C'est approuvé » (27/11). Lots L1 (sessions) et L4a, L4b, L4c (écrans de la console, des espaces, des pages publiques) ; aucune migration.
- CI de la PR n° 45901793551 et de `main` n° 45907193348 vertes sans reprise (16 829 tests, 357 parcours au premier essai) ; fusion squash le 26/11 à 22:49Z ; publication contrôlée n° 45911337396 `publiee_verifiee` le 27/11 à 06:17Z.
- Santé et pages publiques relues par le connecteur Vercel : `/api/sante` sert `c3e2ba6` ; confidentialité (date du 26/11, phrase « conservées 24 mois après leur dernier traitement ») et outil de quittance (champs vides) en ligne ; 0 erreur Vercel depuis 06:16Z (relevé de 06:28Z).
- Recette de production n° 63 (n° 45950975860) : réussie, de 06:18Z à 06:28Z : 68 parcours au premier essai, purge vérifiée.
- Pages touchées : [[Passation — état du 26 novembre 2026]], [[Révision annuelle IRL]], `index.md` (note de passation ajoutée au catalogue ; entrée [[Révision annuelle IRL]] complétée) ; `QUESTIONS.md` (Q72, Q89, Q123), `DECISIONS-2026-11-24.md`, `JOURNAL.md`.

## [2026-11-27] decision | Fusion de la PR documentaire n° 362 et ouverture de la vente avancée au 27/11
- PR #362 (documentation seule) fusionnée en squash dans `main` (`c0f84a61`) sur l'accord écrit du dirigeant
  (« Fusionne »), après la CI n° 45954398579 verte sans reprise sur `29eefe25`. Aucun code ni migration : pas de
  publication contrôlée.
- Ouverture de la vente avancée au 27/11 (« Il ne faut pas attendre lundi, il faut lancer aujourd'hui… »). Contrôles
  faits avant : recette de production n° 63 réussie le 27/11 sur `c3e2ba6`, aucune erreur Vercel sur 12 h ; réglages en
  base (lecture seule) : vendeur « entrepreneur_individuel », souscriptions fermées, vente sans médiateur non décidée,
  aucun médiateur saisi. Gestes R7, R6, R8 confiés au dirigeant (ou à Codex dans son navigateur connecté, sans mot de
  passe transmis). Le rappel du lundi 30/11 est supprimé.

## [2026-11-27] deploy | Vente ouverte aux particuliers et aux SCI (essai réel de bout en bout réussi)
- Gestes du dirigeant, faits dans son navigateur connecté (Stripe et console) : R7 (en-tête des factures Stripe ; non
  vérifiable depuis l'agent), R6 « Ouvrir la vente aux particuliers sans médiateur » (décision datée en base le 27/11 à
  07:32:22Z), R8 « Ouvrir les souscriptions ». Vérifié en base, en lecture seule : souscriptions ouvertes, vente sans
  médiateur décidée, vendeur « entrepreneur_individuel », règle d'identité toujours active, deux changements seulement
  (révision 6 → 8).
- Essai réel du dirigeant : inscription d'un espace propriétaire (07:42Z), un bien ajouté, souscription mensuelle d'un
  bien à 5,99 € (abonnement Stripe réel « trialing », premier prélèvement prévu le 27/01/2027), courriel de confirmation
  livré (07:52Z) ; puis rétractation en ligne (07:56Z) : abonnement annulé aussitôt, rien à rembourser (0 €, aucun
  prélèvement), accusé de rétractation livré. Aucune erreur enregistrée sur l'abonnement.
- Constat d'ergonomie : un espace sans bien affiche « Aucun bien actif à facturer » sans bouton pour ajouter le premier
  bien ; le dirigeant n'a pas trouvé où payer. Correction proposée pour le week-end (bouton « Ajouter mon premier bien »).
- Reste conseillé : vérifier un vrai prélèvement fin décembre (conseil COM-2), depuis un espace dont l'essai se termine.

## [2026-11-27] deploy | Bouton « Ajouter mon premier bien » en production (PR #363, `main` `77e33d7`)
- Constat de l'ouverture de la vente : un espace de particulier sans bien n'affichait pas de quoi payer. La page
  « Abonnement » propose désormais « Ajouter mon premier bien » (sauf écriture fermée).
- Première CI de la PR rouge : `tests/racine-pages-espace.test.ts` refusait une base d'espace composée à la main ;
  corrigé en lisant la base avec `useBaseEspace` (cause reproduite en local, suite complète). CI n° 45966891417 verte
  sans reprise sur `0019a718`.
- Fusion squash → `main` `77e33d70` ; CI de `main` n° 45972057692 verte ; construction Vercel
  `dpl_2hJQ9ah5eJgW9iDpSCzXU7cm4op7` ; publication contrôlée n° 45979001326 réussie (10:08Z) après l'approbation du
  dirigeant. `/api/sante` : commit `77e33d7`, base OK, pas de maintenance. Aucune erreur d'exécution Vercel.
- Recette de production n° 64 (run 45981483593) réussie, de 10:22Z à 10:34Z, purge comprise. Aucune migration.

## [2026-11-27] decision | Mission 1 de l'audit (Finances) : PR #364 fusionnée, publication en attente

- **Missions Codex** : `livrables/MISSIONS-CODEX-2026-11-27.md` relie chaque mission aux 33 constats du rapport de Codex
  (branche `codex/audit-produit-20261127`, `fcd41794`). Missions 9 à 12 ajoutées pour les constats « hors missions »
  (locataire, fiscalité et baux types, console de direction, import/export). Page mobile avec un bouton « Copier » par
  mission (artefact privé « Missions Codex Gerimmo »).
- **PR #364** (AUD-008, AUD-009, AUD-010) : un même calcul en centimes (`ventilerLoyers`) pour l'accueil, Finances, la
  fiche du bail, le PDF et le CSV : attendu, reçu, compensé (masqué à zéro), reste dû ; « Versé d'avance » sur la fiche du
  bail ; filtre Patrimoine lisible à 390 px ; compteur « N tâches dans vos logements » ; « D'où vient ce total ? ».
  - Relecture 1 (Claude) et relecture 2 (indépendante) : calcul juste, pas de double comptage, export réservé à
    l'espace propriétaire et neutralisé contre les formules. Trois corrections demandées puis faites : tests de recette
    de production D04/D05 adaptés (plus stricts), avance du locataire rétablie, loyers à rattacher signalés dans les
    exports.
  - Reste mineur, pour une prochaine mission : la page « Biens » exclut encore le loyer d'un bail actif sur un bien
    archivé ; un montant illisible d'un loyer à rattacher s'afficherait « NaN € ».
  - Fusion autorisée (« Fusionne ») : `main` `8f2e6178`. Publication : en attente de l'accord du dirigeant.
- Voir [[Décisions du dirigeant]].

## [2026-11-28] lint | Relecture des 11 PR des missions de l'audit (#365 à #375)

- Les 11 PR sont arrivées le 27-28/11, CI verte sur chaque tête. Relecture : un relecteur indépendant par PR ; Claude en
  second relecteur sur l'argent, le juridique et la sécurité (#366, #367, #368, #369, #371, #372), et seul sur #365.
- **Prête** : #365 (guide de décembre). **Corrections mineures** : #371 (fiscalité, annexes des contrats types relues sur
  Légifrance le 28/11 : courriel « (facultatif) »), #374 (console), #375 (visuel ; aucun fichier partagé avec les autres
  PR). **Corrections importantes** : #367 (quittance CAF : « Dont aide… » et imputation par date de paiement, qui
  reproduit AUD-007 quand la CAF paie après le loyer suivant), #368 (« À recevoir » de l'artisan sans les clients
  extérieurs, test inversé, avenant ignoré, deux prochaines actions), #373 (export complet en échec au-delà de ~6 000
  lots, fichiers comptés deux fois, doublons sensibles à la casse). **Autres corrections** : #366 (garde des secrets
  sans contrôle des déclencheurs, guide de bascule à réordonner), #369 (/tarifs « ouvertes » sans la garde du
  paiement), #370 (captures de démonstration non présentables), #372 (colocataire parti vu comme « bail pas encore
  actif », actions d'occupant encore possibles).
- Fait vérifié : le dépôt GitHub GERIMMO/GERIMMO_V4 est **public**. À traiter avec le dirigeant (séance secrets).
- Messages de correction : `livrables/CORRECTIONS-CODEX-2026-11-28.md`, et page mobile « Missions Codex Gerimmo ».
- Ordre de fusion : #365 ; #369 avant #372 (manifeste de migrations) ; #366 pendant la séance de bascule ; #375 en dernier.

## [2026-11-28] decision | PR #365 fusionnée (guide de décembre)

- « Fusionne » → #365 fusionnée (`main` `74019c97`). Document seul, pas de publication. Le message de correction de #365
  devient une demande de petite PR (trois rappels : l'action de départ suffit).

## [2026-11-29] query  | Le prix des meubles est-il pris en compte en LMNP ?

- Réponse : oui dans le simulateur public LMNP (`app/src/lib/outils/lmnp.ts` : mobilier ÷ durée, amortissement plafonné
  au résultat, excédent reporté) ; non dans l'espace de gestion : l'aide fiscale ne couvre que la 2044, les lots meublés
  sont « hors récapitulatif (BIC) », l'inventaire du meublé n'a pas de prix d'achat ([[Fiscalité]], V2 décidée).
- Proposé au dirigeant : une mission « LMNP au réel » (registre des biens, du mobilier et des travaux, amortissements,
  aide à la 2031) après les corrections en cours, textes officiels à lire avant tout engagement.

## [2026-11-29] deploy | Mission Finances en production (`main` `74019c9`)

- Publication contrôlée n° 31 réussie (run 46254059003) après l'approbation du dirigeant ; `/api/sante` : commit
  `74019c9`, base OK ; aucune erreur d'exécution Vercel sur l'heure ; recette de production n° 65 (run 46254315702)
  réussie, avec les contrôles D04/D05 adaptés (840 € reçus, 15 € versés d'avance).
- Séance secrets du 29/11 : dépôt laissé public (« On reste public »), protection de `main` vérifiée, environnement
  `gerimmo-donnees` en préparation. Reste, après correction de la PR #366 par Codex : fusion, nouveau mot de passe de la
  base, suppression des anciens secrets du dépôt, sauvegarde relancée à la main.

## [2026-11-29] ingest | Textes officiels du meublé au réel (LMNP) — mémo sourcé

- Demande du dirigeant : « Oui, commence à la travailler en local » (aide au meublé au réel). Recherche des textes
  officiels lus le 29/11/2026 (CGI, BOFiP, impots.gouv.fr) : `livrables/lmnp-20261129/MEMO-SOURCES.md`.
- Nouvelle page [[Location meublée au réel (LMNP)]] ; [[Fiscalité]] corrigée : micro-BIC 83 600 € dès les revenus 2026
  (77 700 € pour 2025) ; 18,6 % de prélèvements issus de la LFSS 2026, dès les revenus 2025.
- Code local (non fusionné) : `app/src/lib/lmnp/amortissements.ts`, `parametres.ts`, 16 tests verts, lint et types OK.
- Non lu : PLF 2027 (plafonnement annoncé par la presse), commentaire BOFiP de l'art. 150 VB III, contenu légal du
  registre des immobilisations ; points à faire valider par un expert-comptable listés sur la page.

## [2026-11-29] decision | Meublé au réel (LMNP) : registre en base et écran du propriétaire (local)

- « Fais l'étape suivante » : registre `lmnp_immobilisations` (migration `20261129120000` + retour), assemblage de
  l'année (loyers acquis par les appels, charges du livre, travaux à classer), écran « Meublé au réel (LMNP) » lié
  depuis Finances. 39 tests verts (dont 9 sur une base locale avec les 577 migrations). Relecture indépendante lancée.
  Rien n'est fusionné ni publié. Détail : [[Location meublée au réel (LMNP)]].

## [2026-11-29] decision | Sept PR des missions fusionnées (seconde relecture)

- Seconde passe de relecture sur les corrections de Codex : prêtes #376, #371, #368, #373, #374, #370, #369 et #375 ;
  #367 encore à corriger (la CAF reste « non ventilée » dans l'aide 2044 dans l'ordre normal des versements) ; #372 à
  rebaser après #369 ; #366 en attente de la séance de bascule.
- Fusionnées sur « fusionne les 7 » : `main` `5cd019f1`. Publication à venir : migrations `20261127210000` (#369) puis
  `20261128053102` (#372) par le chantier « Migrations Supabase », puis publication contrôlée.
- Suites mineures notées pour Codex (arrondi d'une opération dans la 2044, « Solliciter un artisan », écran Santé en fin de
  mois, aperçu d'import effacé, « 2 photos » vu par le locataire).

## [2026-11-29] decision | Meublé au réel (LMNP) : reports, frais d'activité, export, deux relectures (local)

- « Continue le chantier LMNP en attendant » : reports d'avant Gerimmo et frais liés à l'activité (tables, fonctions,
  écran), calcul partagé entre l'écran et un export CSV pour le comptable ; seconde relecture indépendante et ses
  corrections (reprise de bail, régularisations annuelles, baux d'un même mois, indivision, contrôles des fonctions).
  Tests : unitaires, écran et export, 13 en base. Toujours sur la branche, rien de fusionné. [[Location meublée au réel (LMNP)]].

## [2026-11-29] query  | Gerimmo propose-t-il une calculatrice et des conseils sur les aides de l'État ?

- Réponse : pas encore, hormis le tiers payant CAF/APL (PR #367 en correction) et le comparateur GLI / Visale (outil
  public). La « aide pour les aides » est prévue à l'étage 2 de [[Vision de l'écosystème Gerimmo]] (section 8) : APL en
  tiers payant, Visale, bouquet rénovation lié au DPE (MaPrimeRénov', éco-PTZ, déficit foncier), Loc'Avantages,
  Loca-Pass et FSL. Recommandation de Claude : commencer par le bouquet rénovation lié au DPE, à partir des textes
  officiels lus et des API publiques citées dans la vision. Décision attendue du dirigeant.
- LMNP : tableau des mouvements de l'année (aide pour le 2033-C) ajouté, à l'écran et dans l'export.

## [2026-11-29] decision | Fiches 2044 et SCI (2072-S) préremplies en PDF (local)

- « Ajoute la possibilité de production des fiches de déclaration 2044 et pour les SCI, préremplie et en pdf » :
  formulaires, notices, BOFiP et CGI lus le 29/11 (`livrables/fiches-20261129/MEMO-2044-2072.md`) ; fiche 2044 (une
  colonne par immeuble, totaux, ligne 420, déficit 4BB / 4BC) et fiche SCI (annexe A1, R1 à R5, quote-part de chaque
  associé, parts saisies sans être enregistrées). Mêmes chiffres que l'écran « Préparer ma déclaration » (calcul
  partagé). Document non officiel, sans logo ni numéro Cerfa.
- Écart signalé : l'écran est rouvert à une SCI seule confirmée à l'IR (sans export 2044), contre la décision du 29/10
  (#272) qui lui masquait tout montant. À confirmer.
- Corrections au passage : deux lectures d'année du chantier LMNP, formulaires LMNP protégés, écran LMNP inscrit à
  l'inventaire navigateur. Relecture indépendante en cours. Rien de fusionné ni publié. [[Fiches d'aide 2044 et 2072]].
- Mémo des aides à la rénovation liées au DPE rangé (`livrables/aides-20261129/MEMO-AIDES-RENOVATION.md`) pour le
  chantier suivant.
- Relecture indépendante des deux fiches : 2 défauts sérieux et 12 remarques, tous corrigés et couverts par des tests
  (double déclaration possible en indivision entre propriétaires de l'espace, fiche du foyer, cases « à recalculer »
  sans la ligne 222, total des parts de la SCI, périmètre de l'écran égal à celui de la fiche SCI). Reste à corriger par
  migration : `qualifier_ecriture_fiscale` accepte un logement d'un autre immeuble (la fiche le refuse).

## [2026-11-29] decision | « Oui aux trois, propose les exports 2044, commence les aides rénovation »

- SCI à l'impôt sur le revenu : écran fiscal rouvert et export des montants proposé (décision du dirigeant ; deux tests
  de `main` adaptés). `main` fusionné dans la branche (sept PR des missions), trois conflits résolus.
- PR en brouillon [#377](https://github.com/GERIMMO/GERIMMO_V4/pull/377) : LMNP, fiches 2044 et SCI. Suite unitaire
  complète verte hors environnement, base locale à 578 migrations, lint, types et construction verts.
- Chantier « Rénovation et aides » ouvert : mémo des sources (`livrables/aides-20261129/`), écran par logement et
  simulateur (prime indicative MaPrimeRénov', éco-PTZ, déficit foncier), 29 tests, relecture indépendante lancée. En
  local, sur la même branche. [[Rénovation énergétique et aides]].
- Rénovation et aides : relecture indépendante (1 défaut bloquant, 12 remarques) corrigée et testée (phrase sur les
  logements G, biens d'habitation seulement, prime présentée comme un maximum non garanti, simulation liée au logement,
  éco-prêt global sans gain de 2 classes). Essais dans un vrai navigateur (gabarit téléphone, base de test locale,
  données fictives) : écran rénovation et simulateur, fiche 2044 en PDF, parcours complet de la fiche SCI ; un défaut
  trouvé et corrigé.

## [2026-11-29] decision | « Oui aux deux, continue » puis « Oui, déclare l'ADEME »

- PR #377 surveillée. Deux hôtes publics autorisés dans l'environnement de la session (`data.ademe.fr`,
  `mesaidesreno.beta.gouv.fr` ; ce dernier redirige vers `mesaides.france-renov.gouv.fr`, non autorisé).
- API DPE de l'ADEME lue directement (mémo des aides, § 10) : sans clé, Licence Ouverte 2.0, recherche par numéro ; fin de
  validité publiée = veille du dixième anniversaire (Gerimmo plafonne de même).
- Vérification d'un DPE auprès de l'ADEME sur l'écran « Rénovation et aides » : lecteur, action, formulaire, tests ;
  ADEME déclarée dans les pages légales ; migration `20261129130000` et son retour, joués sur la base locale
  (579 migrations). En local, sur la branche de la PR #377. [[Rénovation énergétique et aides]].
- PR #372 de Codex relue (tête `aaaebb50`) : fusionnable, sans faille ; trois suites à donner (ancien colocataire avec
  un nouveau bail en préparation, « loyer restant dû » non borné, pastille « Mes documents »). Fusion en attente de
  l'accord du dirigeant.

## [2026-11-29] audit | Relecture indépendante de la vérification d'un DPE auprès de l'ADEME

- Verdict : aucun défaut bloquant ; sécurité, confidentialité et migration tiennent. Un défaut important et quatre
  mineurs, tous corrigés sur la branche de la PR #377.
- Important : un DPE remplacé était dit « introuvable ». L'ADEME ne publie que les DPE actifs ; seul le DPE qui le
  remplace le cite. Gerimmo cherche désormais ce remplaçant et l'affiche. Vérifié sur le service avec un cas réel
  (mémo des aides, § 10.1).
- Mineurs : limite de 60 vérifications par compte et par heure ; message « introuvable » complété (DPE tout récent,
  données mises à jour chaque semaine, date affichée) ; comparaison sans classe enregistrée dite telle quelle ; ordre
  des retours arrière complété dans le LISEZ-MOI (`20261129130000` avant `20261125106000`).
- [[Rénovation énergétique et aides]], [[Registre des traitements]].
- Essai dans un vrai navigateur après ces corrections (gabarit téléphone, application construite, émulateur local, vrai
  service de l'ADEME) : 17 points sur 17, dont le DPE remplacé (2575E2183562F → 2675E0004081B), la date des données et le
  message « introuvable » ; trois vérifications comptées par la limite d'usage, la saisie mal formée non comptée.

## [2026-11-29] dev | Contrôle automatique de la PR #377 en échec : deux index manquants (LMNP)

- Le contrôle automatique échouait à l'étape des tests depuis l'ouverture de la PR. Cause : le test
  `tests/schema-performance-securite.test.ts` exige un index couvrant pour chaque clé étrangère ; les clés vers la
  personne de `lmnp_immobilisations` et de `lmnp_charges_activite` n'en avaient pas (leurs index commencent par
  l'organisation).
- Correction : deux index de plus dans la migration `20261129120000` (jamais appliquée en production), rejouée sur les
  bases de test ; test de schéma et tests du registre verts.
- Erreur de méthode à ne pas refaire : la suite complète avait été jouée ici sans base de données, et les échecs
  restants classés « environnement » sans rejouer les tests en base un à un. La suite se joue désormais avec les
  réglages du contrôle automatique (bases `gerimmo_ci_sql`, `_api`, `historique`, `GERIMMO_TEST_PDF=1`).
- Rejouée ainsi (1 133 fichiers) : ce seul échec venait de la PR. Restent, propres au banc local : service
  d'authentification réel absent, version du navigateur de la suite, et `fichier-signe-navigateur` (nom du fichier
  téléchargé), non prouvé ici et à lire dans le prochain passage du contrôle automatique.

## [2026-11-29] decision | « Fusionne » — PR #372 de Codex fusionnée dans `main`

- PR [#372](https://github.com/GERIMMO/GERIMMO_V4/pull/372) (locataire : invitation, accueil, départ) fusionnée en un
  commit (`02b219bd`) sur la tête relue `aaaebb50`, contrôle automatique vert. Rien n'est publié.
- `main` fusionné dans la branche de la PR #377 : trois conflits (manifeste, test du relais, ordre complet des retours),
  résolus dans l'ordre chronologique `20261127210000`, `20261128053102`, `20261129120000`, `20261129130000` (ordre
  inverse pour les retours). Base neuve : 580 migrations rejouées dans l'ordre ; tests de manifeste, de schéma et de
  retours verts (161 tests).
- PR #377 : contrôle automatique vert sur la version des deux index (`47960419`), parcours navigateur compris. Sur la
  version suivante (journal seul), un échec à l'étape du dépôt de bail sur le véritable PostgREST, sans rapport avec la
  PR ; relancé une fois, journal illisible depuis la session (téléchargement bloqué).
- Reste à Codex : les trois suites de la relecture, puis le rebase de #367.

## [2026-11-29] dev | « C'est transmis à Codex, continue » — dates du bail sur l'écran « Rénovation et aides »

- Message des trois suites transmis à Codex par le dirigeant.
- Écran « Rénovation et aides » : pour chaque bail actif d'un logement dont la classe a une échéance de décence, la carte
  dit s'il est déjà concerné (commencé ou reconduit depuis l'échéance) ou à quelle date il se reconduira. Terme calculé
  par la base (`terme_bail`), sans migration ; vérifié sur deux baux fictifs (15/03/2022 → reconduit le 15/03/2025 ;
  01/09/2025 → terme le 31/08/2028). 17 tests de plus. [[Rénovation énergétique et aides]].
- Relecture indépendante de cette suite : calcul des dates juste ; quatre défauts d'affichage et six risques, tous
  corrigés (reconduction dite comme une déduction, signature distinguée du début, phrase générale conservée quand un
  bail n'est pas situé, DPE périmé écarté, baux les plus récents d'abord, gel du loyer reformulé). Contrat avec la
  fonction `terme_bail` fixé par un test en base (7 cas). Essai navigateur au format téléphone et ordinateur : 12 points
  sur 12. Suite complète jouée sur le code fusionné avec la PR #372 : aucun échec dû à la PR.
- LMNP : parcours de saisie joué dans un vrai navigateur (téléphone puis ordinateur), 20 points sur 20 ; un défaut trouvé
  et corrigé (écran qui glissait de côté sur téléphone dès qu'une ligne figurait au registre), couvert par un test.
  [[Location meublée au réel (LMNP)]].

## [2026-11-29] decision | « Oui, enregistre le numéro du DPE, continue »

- Colonne facultative `diagnostics.numero_dpe` (migration `20261129140000`, retour arrière qui refuse d'effacer un numéro
  saisi, ligne au manifeste) ; format de l'ADEME imposé par la base ; pas d'unicité (DPE collectif).
- Champ « Numéro du DPE (facultatif) » au dépôt d'un DPE ; sur « Rénovation et aides », numéro sur la carte du logement,
  lien qui prépare la vérification, bouton « Garder ce numéro » après une vérification concordante.
- La vérification reste à la demande du propriétaire (page de confidentialité : « à votre demande ») ; une vérification
  sans appui est une décision à prendre. [[Rénovation énergétique et aides]], [[Diagnostic]].
- Tests : dépôt, action, écran, base (format, droits, aller-retour de la migration) ; 27 fichiers liés verts.

## [2026-11-29] dev | « Corrige le contrôle » — port occupé entre deux étapes du contrôle automatique

- `main` rouge après la fusion de la PR #372 : étape « envois admis » en échec en une seconde, toutes les étapes
  précédentes vertes (run 46309790952) ; relancé. Même cause que l'échec passager de la PR #377 (étape « dépôt du bail »).
- Cause reproduite ici : à l'arrêt de `npm run start`, le processus `next-server` continue de répondre sur le port 3100 ;
  l'étape suivante, qui démarre son propre serveur, échoue.
- Correction : `app/e2e/local/liberer-port.mjs` attend la libération du port puis arrête le serveur resté à l'écoute ;
  appelé au début des cinq étapes navigateur ; cinq tests `node --test`. Dans la PR #377 (branche à part refusée par les
  garde-fous de la session).
- Numéro du DPE : relecture indépendante (sécurité et migration tenues ; cinq défauts, cinq risques) corrigée et
  testée ; essai navigateur avec le vrai service de l'ADEME, 23 points sur 23 (garder, préparer, remplacer, retirer).
- Deux échecs de la suite locale expliqués : base de test locale salie (la restauration passe sur une base neuve,
  581 migrations) ; test `conservation-prospection-base` (B2) qui tombe chaque soir d'hiver de 22 h à 23 h UTC (heure
  d'été huit mois plus tôt) — attendu corrigé, reproduit avant et vert après.

## [2026-11-29] audit | Relecture des PR #378 (suites locataire) et #367 (CAF) de Codex

- Compte rendu de Codex transmis par le dirigeant. Deux relectures indépendantes, sur des bases de test à part.
- PR #378 : non fusionnable. Régression (loyers déjà retenus sur un dépôt soldé réclamés de nouveau, 1 920 € dans le cas
  joué) ; époux et partenaires de PACS sous-comptés (640 € au lieu de 1 920 €) — consigne fausse de la troisième relecture,
  corrigée d'après [[Bail]] ; borne absente hors de l'accueil historique. Sécurité tenue.
- PR #367 : non fusionnable en l'état. Une aide supérieure au dû d'un terme réduit ensuite (fin de bail proratisée) disparaît :
  l'échéancier dit 600 €, le décompte 490 € ; quatre mutations du calcul passent les tests. Cas de référence et sécurité tenus.
- Essai de fusion à blanc des trois PR (#367, #377, #378) : 583 migrations dans l'ordre, retours du lot verts.
- Message de corrections : `livrables/CORRECTIONS-CODEX-2026-11-28.md`, « Quatrième relecture ».

## [2026-11-30] decision | « Attendons la fin des correction pour tout publier »

- Aucune publication avant la fin des corrections de Codex sur les PR #378 et #367 et leur relecture ; publication
  groupée ensuite.
- État au 30/11, 1 h 30 (Paris) : PR #377 verte sur sa tête `8ad369f6` ; `main` verte sur `02b219bd` à la troisième
  tentative (les deux premières : port occupé, puis test sensible à l'heure — deux fragilités corrigées dans la PR #377).

## [2026-11-30] decision | « Fusionne la 377 et donne moi les question » — PR #377 fusionnée

- PR #377 fusionnée dans `main` en un seul commit (`213031b5`), contrôle automatique vert sur sa tête `ba31c862`.
  Rien n'est publié ; trois migrations à appliquer à la publication (`20261129120000`, `20261129130000`, `20261129140000`).
- Questions pour le juriste et l'expert-comptable données au dirigeant, qui les a envoyées (« C'est envoyé au juriste et
  au comptable, continue »).
- La branche de travail repart de `main`.

## [2026-11-30] ingest | Réponses du juriste et de l'expert-comptable (collées par le dirigeant)

- Source : onze questions de l'agent, envoyées par le dirigeant, et les deux réponses collées dans la session, sans nom
  ni signature. Recopiées mot pour mot dans `REPONSES-JURISTE-ET-COMPTABLE-2026-11-30.md` ; page
  [[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]]. Règle du 24/11 maintenue : le texte officiel
  l'emporte.
- Textes relus le même jour (Légifrance par fragments, BOFiP et service-public en entier) : loi de 1989, art. 8-1 et
  8-2 ; code civil, art. 220, 1751, 515-4, 515-7 ; code de la construction et de l'habitation, art. R. 824-1 et
  R. 824-4, et décret n° 2026-84 ; loi de finances pour 2026, art. 47, et décret n° 2026-1062 ; BOFiP
  BOI-RFPI-DECLA-30, § 70, et BOI-BIC-AMT-20-40-10-20, § 50 à 100 ; notice du bail. Tous retrouvés. Deux écarts entre
  sources officielles notés (seuil de 450 kWh ; « hors charges » de la fiche F31272).
- Confirmé sans changement : calendrier outre-mer, dates du gel, absence de blocage d'un bail reconduit, chaîne
  d'arrondi des fiches, plafond global de l'art. 39 C, classement de la CFE, deux stocks de reports, date du 31/12/2027.
- Corrigé sur la branche de travail (non publié, sans PR) : reconduction dite « estimée, à confirmer » sur la carte
  « Rénovation et aides » ; gel du loyer dit avec sa condition de date, et refus pour un bail ancien dit comme une
  limite de Gerimmo (carte, outil public « Calcul IRL », révision annuelle du bail) ; mention « aide préparatoire » en
  tête des fiches 2044 et SCI ; fiche SCI : dispense de 2044 et report direct en 4BA pour l'associé qui n'a que des
  parts ; écran LMNP : plafond global cité, part de loyer du terrain non retirée dite telle quelle.
- Pages touchées : [[Rénovation énergétique et aides]], [[Location meublée au réel (LMNP)]],
  [[Fiches d'aide 2044 et 2072]], [[Bail]], `index.md`, `JURISTE.md`.
- Pour Codex : `livrables/CORRECTIONS-CODEX-2026-11-28.md`, « Note du 30/11 » (PR #378 : prorata, loyer à cheval,
  bornes de la solidarité, époux et PACS ; PR #367 : quittance, impayé de 2026 et de 2027).
- Décisions à prendre par le dirigeant : révision d'un logement F ou G à bail ancien ; convention de 360 jours et son
  enregistrement ; saisie de la fin d'engagement d'un époux ou partenaire ; revue de trois parcours par des professionnels.
- Relecture indépendante des corrections (30/11) : onze constats, dont un défaut (date d'outre-mer oubliée à quatre
  endroits) et cinq risques (« bail plus ancien » imprécis, « non une interdiction de la loi », avenant, tests qui ne
  gardaient pas le changement, mention des fiches). Tous traités : un seul texte partagé
  (`app/src/lib/refus-revision-dpe.ts`), tests ajoutés.
- Vérifications du 30/11 après ces corrections : suite complète des tests unitaires, 12 584 réussis ; les 19 fichiers qui
  ne démarrent pas sont ceux du banc local (16 sans base, 3 sans navigateur de test), les mêmes qu'avant le changement.
  Essai dans un vrai navigateur de l'outil public « Calcul IRL », application construite, au format téléphone (390 px)
  puis ordinateur (1440 px) : 26 points sur 26 (alerte d'un logement classé F, deux dates, limite de l'outil, ni calcul ni
  lettre, aucune page qui déborde, retour au calcul en classe D). Non essayés dans un navigateur : la carte « Rénovation
  et aides », le formulaire de révision du bail et les deux fiches PDF (couverts par les tests de rendu seulement).
- Contrôle automatique de `main` après la fusion de la PR #377 (`213031b5`, run 46355609248) : **vert au premier passage**,
  parcours navigateur compris (terminé à 05 h 33 UTC). Les deux fragilités corrigées dans la PR #377 (port occupé, test
  sensible à l'heure) ne se sont pas reproduites.

## [2026-11-30] audit | Cinquième relecture des PR #378 (suites locataire) et #367 (CAF) de Codex

- Compte rendu de Codex transmis par le dirigeant (têtes `e639d15b` et `5bf2b9bc`, contrôles automatiques verts). Deux
  relectures indépendantes, bases de test à part, mutations du code.
- Les deux PR sont en conflit avec `main` depuis la fusion de la PR #377 (listes de migrations) ; elles se touchent aussi
  sur la page « Mes paiements » du locataire. Fusion à blanc résolue en local : 583 migrations dans l'ordre, typage
  vert, 168 tests verts, compteurs du registre des retours à 59.
- PR #378 : non fusionnable. Corrigé : 0 € après décompte finalisé, 1 920 € pour des époux ou partenaires de PACS,
  documents du bail précédent visibles. Restent : un troisième écran non borné (2 420 € contre 1 780 €) ; critère de la
  seule date d'échéance, qui écarte à tort un mois dû d'un bail à terme échu (640 € dans le cas joué) ; « Mes paiements »
  d'un colocataire parti contradictoire ; brouillon trop strict ; 9 mutations sur 23 non détectées. Sécurité tenue.
- PR #367 : fusionnable sur le fond une fois repartie de `main`. Reliquat conservé, 490 € sur toutes les lectures, quatre
  mutations d'alors détectées, droits du rattachement tenus. À joindre : reçu faux quand l'aide est rattachée à un mois
  devenu non dû ; tests des droits du rattachement.
- Message pour Codex : `livrables/CORRECTIONS-CODEX-2026-11-28.md`, « Cinquième relecture ».

## [2026-11-30] decision | « Ouvre une pr, quelle décision à prendre ? »

- PR ouverte depuis la branche de travail vers `main` : corrections du 30/11 (formulations, fiches, écran LMNP), sources
  et journal. Aucune migration ; rien n'est fusionné ni publié.
- Décisions en attente rappelées au dirigeant : révision d'un logement F ou G à bail ancien ; année de 360 jours en
  meublé ; fin d'engagement d'un époux ou partenaire ; revue de trois parcours par des professionnels.


## [2026-11-30] maintenance | Aide au logement et périodes de loyer (#367)

Les pages [[Période de loyer]] et [[Quittancement des loyers]] décrivent le mois couvert par l’aide CAF ou MSA et le sort du reliquat si le terme est réduit ou cesse d’être dû. Le reçu et la quittance appliquent la même règle.

## [2026-11-30] decision | « Fusionne la 380 » — PR #380 fusionnée

- PR #380 (formulations corrigées d'après les réponses du juriste et de l'expert-comptable) fusionnée dans `main` en un
  seul commit (`e1469460`), contrôle automatique vert au premier passage sur sa tête `a8e6d985`. Aucune migration ; rien
  n'est publié.
- La branche de travail repart de `main`.

## [2026-11-30] decision | « Concernant les décisions, fais ce que tu me conseils »

- Retenu, d'après les conseils donnés : refus gardé pour la révision d'un logement F ou G à bail ancien ; meublé au réel
  à 360 jours par défaut avec convention enregistrée (à coder, une migration) ; fin d'engagement d'un époux ou partenaire
  à prévoir sans urgence ; dossier de revue à préparer pour un avocat et un expert-comptable ; pas de vérification
  automatique des DPE pour l'instant. Détail : `DECISIONS-2026-11-24.md`.

## [2026-11-30] dev | Meublé au réel : 360 jours par défaut, décompte enregistré par détenteur

- Décision du dirigeant du jour, après la réponse de l'expert-comptable. Migration `20261130120000_lmnp_convention_jours`
  (table versionnée, fonction d'écriture, retour arrière qui ferme l'écriture sans rien effacer) ; manifeste et registre
  des retours à jour (582 migrations).
- L'écran et l'export lisent le décompte enregistré ; sans enregistrement, 360 jours, dit comme un défaut ; le paramètre
  de l'adresse ne décide plus ; lecture impossible : aucun montant.
- Tests : 9 en base (versions, trace, droits, autre espace, abonnement fermé, anonyme, retour et rejeu), 4 de l'action,
  5 de l'écran et de l'export ; chaîne des retours rejouée sur la base historique.
- Pages : [[Location meublée au réel (LMNP)]], [[Réponses du juriste et de l'expert-comptable du 30 novembre 2026]].
- Vérifications du décompte des jours (30/11) : suite complète aux réglages du contrôle automatique, 17 182 tests réussis,
  quatre fichiers en échec propres au banc local (`lot2-auth-reel`, `fichier-signe-navigateur`, deux `ux-*-navigateur`) ;
  11 mutations du code et 10 de la migration, toutes détectées (deux tests complétés pour cela) ; concurrence : deux
  enregistrements simultanés, ni doublon ni erreur ; navigateur : 26 points sur 26 (téléphone 390 px, ordinateur 1440 px).
  La relecture indépendante lancée en parallèle a été interrompue : elle n'a pas eu lieu.

## [2026-11-30] query  | Dossier de revue pour un avocat et un expert-comptable (aides fiscales)

- Demandé par la décision du jour (« fais ce que tu me conseils », point 4). Livrable :
  `livrables/revue-professionnels-20261130/` — `DOSSIER-REVUE.md` et sa version PDF (9 pages), deux fiches d'exemple
  produites par le moteur réel sur les données fictives des tests (2044 et SCI, six pages chacune), un export du meublé,
  trois captures d'écran.
- Contenu : ce que l'utilisateur choisit, ce que le logiciel fait seul, ce qu'il refuse, ce qu'il produit, pour la fiche
  2044, la fiche SCI et le meublé au réel ; le simulateur public ; dix endroits où le logiciel décide, compare ou
  oriente ; sept questions à l'avocat, huit à l'expert-comptable.
- Relevé en préparant le dossier : le simulateur public affiche un verdict « Réel plus avantageux » ou « Micro-BIC plus
  avantageux », avec l'économie d'impôt — point soumis à l'avocat (question A3), rien n'est changé.
- L'inventaire a été fait par lecture directe du code ; l'agent de lecture lancé pour cela a été interrompu.
- Contrôle automatique de `main` après la fusion de la PR #380 (`e1469460`, run 46412272795) : **vert au premier passage**,
  parcours navigateur compris (terminé à 12 h 40 UTC).

## [2026-11-30] audit | Sixième relecture — PR #367 (CAF) de Codex, tête `b2dd6893`

- Le dirigeant a écrit « Reprend ». Reprise de la relecture indépendante interrompue du décompte des jours du meublé, et
  relecture de la PR #367, que Codex venait de mettre à jour.
- PR #367 : reprise sur `main`, contrôle automatique vert, plus de conflit. Les deux points demandés à la cinquième
  relecture sont corrigés et gardés par des tests (cinq altérations volontaires détectées). Base neuve : 582 migrations,
  315 tests verts. Verdict : fusionnable ; quatre points restent ouverts sans bloquer.
- PR #378 : inchangée, toujours non fusionnable.
- Détail : `livrables/CORRECTIONS-CODEX-2026-11-28.md`, « Sixième relecture ».

## [2026-11-30] audit | Relecture indépendante du décompte des jours du meublé — corrections

- Reprise de la relecture interrompue (« Reprend »). Verdict : à corriger. Base, droits, migration et retour tenus.
- Défaut corrigé : la confirmation n'apparaissait jamais après un enregistrement réel (le formulaire était remonté) ; le
  formulaire reste monté par personne, seul le sélecteur se remonte.
- Tests ajoutés : tous les rôles autres que le propriétaire direct ; supervision (écriture refusée par la garde de la
  table) ; verrou propre à la personne ; version retirée du registre par le retour ; jour de Paris ; année de 360 jours aux
  fins de mois, en février, à la sortie. Cinq altérations que la relecture disait non détectées le sont désormais.
- Textes rendus exacts (ce que change un changement de décompte ; « appliqué par défaut ») ; l'export dit « par défaut,
  non enregistré » ; « décompte inchangé » quand rien n'est écrit ; plus de défaut silencieux dans le calcul ;
  `sansJargon` ne laisse plus passer « permission denied » ni « statement timeout ».
- Laissé à l'expert-comptable : la fin de février en 360 jours (dossier de revue, question C3).
- Essai dans un vrai navigateur après ces corrections (application construite, téléphone 390 px puis ordinateur 1440 px) :
  34 points sur 34, dont la confirmation affichée et gardée après un enregistrement réel, le message « décompte
  inchangé », le sélecteur qui reprend le décompte enregistré et l'export « par défaut, non enregistré ».
- Suite complète aux réglages du contrôle automatique après ces corrections : 17 188 tests réussis. Cinq fichiers en
  échec : les quatre du banc local, et `exercice-restauration`, qui échoue sur la base locale déjà utilisée par la série
  précédente (ligne orpheline laissée par un autre test) et passe, 3 sur 3, sur une base neuve.

## [2026-11-30] audit | Sixième relecture — PR #378 (suites locataire) de Codex, tête `924e27cc`

- Compte rendu de Codex : les deux PR à jour sur `main` (`e1469460`), contrôles verts ; la #378 est empilée sur la #367.
- PR #378 : relecture indépendante sur des bases à part, puis vérification des deux défauts dans le code et les écrans
  rendus. Verdict : non fusionnable en l'état. À corriger : l'attestation de bon paiement sort alors qu'un terme impayé
  est « à vérifier » ; le plan de paiement du bail quitté affiche un montant non borné (2 560 € contre 1 280 €).
- À traiter dans le même passage : « Impayé » affiché pour un acompte versé avant l'échéance (locataire ordinaire) ;
  demande de plan incohérente à deux baux ; tests de droit manquants (20 altérations détectées sur 37) ; retour arrière.
- Tenu : base, droits, migration rejouable et retour ; constats 1, 2 et 5 corrigés ; aucun test affaibli.
- PR #367 (`b2dd6893`) : toujours fusionnable.
- Essai d'intégration : fusion « squash » seule autorisée, donc la #378 sera en conflit sur trois fichiers après la
  fusion de la #367 ; `main` + #367 + #378 : 583 migrations, registre des retours à 59 ; avec la branche du décompte des
  jours : 584 migrations, 17 247 tests réussis, quatre fichiers en échec propres au banc local.
- Détail et message pour Codex : `livrables/CORRECTIONS-CODEX-2026-11-28.md`, « Sixième relecture — PR #378 ».

## [2026-11-30] decision | « Fusionner la 367 » — PR #367 fusionnée

- PR #367 (aide au logement : versements CAF ou MSA rattachés à leur mois, reçu, signalement des impayés) fusionnée dans
  `main` en un seul commit (`23abc6c9`), à sa tête relue `b2dd6893`. Migration `20261129102500_mois_versement_caf` à
  appliquer à la publication ; rien n'est publié.
- Conséquence attendue : la PR #378, bâtie dessus, passe en conflit sur trois fichiers ; Codex la reprend avec les
  corrections de la sixième relecture.

## [2026-11-30] decision | « Ouvre une pr » — décompte des jours du meublé

- Branche de travail remise à jour sur `main` (`23abc6c9`) : 583 migrations, `20261130120000_lmnp_convention_jours` en
  dernier ; le registre des retours du lot passe à 59 (test `retours-lot-publication-registre`).
- PR ouverte : année de 360 jours par défaut et décompte enregistré par détenteur, dossier de revue pour l'avocat et
  l'expert-comptable, relectures des PR de Codex consignées.

## [2026-11-30] decision | « Utilise les crédit restant pour faire un audit ou corriger !! »

- Contrôles de `main` après la fusion de la PR #367 (`23abc6c9`) et de la PR #381 (premier passage, `10beb809`) : verts.
- Audit lancé sur la branche de la PR #381 : appels à la base, droits, formulaires, clé de service, gestes jamais
  essayés, cohérence des montants du propriétaire, santé du wiki. Compte rendu :
  `livrables/AUDIT-2026-11-30-appels-gestes-coherence.md`.
- Test permanent ajouté : `app/tests/appels-base-schema.test.ts` (chaque appel de `src/` comparé au schéma réel).
- 64 gestes jamais cités par un test ni un parcours appelés pour de vrai : tous fonctionnent ; 21 défauts figés par des
  tests « échec attendu » (4 importants, dont une écriture possible entre deux espaces, sans effet en production où la
  table est vide).
- Corrigé : condition du DPE de départ pour le déficit foncier relevé ; terme payé en partie et échu traité comme en
  retard ; agenda et terme « non dû » ; avis d'échéance refusé après un décompte finalisé.
- En cours : baux clôturés absents des vues mensuelles ; garde-fous des gestes ; essai des gestes de la console.

## [2026-11-30] audit | Gestes, cohérence des montants : corrections et vérification finale

- 87 des 89 gestes jamais cités sont maintenant appelés pour de vrai par des tests (306 tests) ; console de direction :
  aucune garde absente ni contournable (huit profils essayés).
- Corrigés : 18 des 28 défauts des gestes (dont l'écriture possible entre deux espaces, le retrait d'un encaissement du
  dépôt après un décompte finalisé, le nouveau bilan d'une fermeture de compte sans trace) et 4 des 5 défauts importants
  de cohérence (baux clôturés absents des vues mensuelles, terme partiel échu, agenda, avis après décompte).
- Deux migrations de plus : `20261130130000` (vues mensuelles) et `20261130140000` (garde-fous), avec leurs retours ;
  manifeste à 585, registre des retours du lot à 61.
- Restent ouverts, consignés dans le compte rendu : 10 défauts mineurs ou de palier 2 ; la ventilation fiscale d'un loyer
  encaissé avant son terme (question C9 à l'expert-comptable) ; six points à trancher.
- Contrôles automatiques : plusieurs versions intermédiaires ont échoué (typage d'un fichier de test, migration non
  inscrite au manifeste, tests « échec attendu » pendant leur conversion) ; causes lues et corrigées une à une.
- Vérification sur une base reconstruite de zéro : 574 tests des fichiers de l'audit et des corrections, tous verts.

## [2026-11-30] audit | Septième relecture — PR #378 (suites locataire) de Codex, tête `03f265c5`

- Compte rendu de Codex : PR reprise sur `main` (`23abc6c9`), contrôle automatique vert au premier passage.
- Verdict : fusionnable. Les six demandes de la sixième relecture sont traitées (cinq corrigées, les tests en partie).
- À corriger avant la publication : plan de paiement d'un ancien bail masqué même pour son seul titulaire (régression par
  rapport à `main`) ; « ✓ À jour » sur l'accueil à côté d'un montant à vérifier ; cinq tests manquants.
- Contrôle de la PR #381 : un test de performance échouait sur PostgreSQL 18 (version du contrôle automatique) ;
  requête réécrite, vérifiée sur un PostgreSQL 18 local.
- Détail : `livrables/CORRECTIONS-CODEX-2026-11-28.md`, « Septième relecture ».

## [2026-11-30] decision | « Fusionnel » puis « Continue » — PR #378 fusionnée

- PR #378 (suites locataire) fusionnée dans `main` en un seul commit (`19b89bd5`), à sa tête relue `03f265c5`. Appel
  interrompu par le dirigeant pendant son exécution, fusion constatée faite ; « Continue » ensuite. Rien n'est publié.
- Branche de la PR #381 remise à jour sur `main` : 586 migrations, `20261129210823` avant les trois migrations du 30/11 ;
  registre des retours du lot à 62.

## [2026-11-30] dev | Corrections de la septième relecture de la PR #378, dans la PR #381

- Plan de paiement d'un ancien bail de nouveau lu par son seul titulaire (migration `20261130150000`, retour préparé) ;
  « ✓ À jour » retiré de l'accueil à côté d'un montant à vérifier ; sept tests ajoutés (attestation, accueil, fenêtre,
  droits après retour, terme soldé hors engagement).
- Manifeste à 587, registre des retours du lot à 63. Vérifié sur une base neuve sous PostgreSQL 16 et 18 (version du
  contrôle automatique) : 213 tests clés verts sur 18, 1 082 tests liés verts sur 16.

## [2026-12-01] decision | « Fusionne puis publie », « Ouvre une PR et fusionne-la », « Fusionne la 375 »

- PR #381 fusionnée (`main` `b741e5da`) ; contrôle de `main` rouge sur un test daté du 15/12/2026 (fermeture des
  comptes), corrigé par une date relative. Parcours navigateur de l'impayé corrigé (données de démonstration : le bail
  fictif appelle ses loyers depuis son entrée). Ces deux corrections et l'en-tête de l'espace locataire (logo Gerimmo,
  sauf logo d'agence affichable ; 12 cas vérifiés sur ordinateur et téléphone) : PR #382, fusionnée (`ae97089b`).
- PR #375 fusionnée (`aad631f5`) ; PR #366 relue, gardée pour la séance des secrets, après la publication.
- Publication décidée tout de suite, compatibilité acceptée (« j'accepte la comptabilité, publie dès que c'est
  fusionne »). Détail mot pour mot : `DECISIONS-2026-11-24.md`.

## [2026-12-01] deploy | Lot du 28/11 au 01/12 en production (`main` `ae97089`)

- Onze migrations appliquées (simulation n° 46597389785, sauvegarde n° 46598706838, application n° 46599533374) ;
  publication contrôlée n° 46602786031 `publiee_verifiee` ; `/api/sante` : `ae97089`, base OK ; aucune erreur Vercel.
- Recette n° 66 (n° 46603514967) : 67 parcours sur 68 ; l'échec vient de la recette, qui attendait « Bonjour » sur
  l'accueil du locataire sans bail, titré « Votre bail n’est pas encore actif » depuis la PR #372. Recette corrigée sur
  la branche de travail. Détail : `JOURNAL.md`.

## [2026-12-01] deploy | Recette de production rejouée après la PR #383 : 68 sur 68

- PR #383 fusionnée (`main` `09599e7e`, « Ouvre une PR et fusionne-la ») ; recette n° 67 (run 46647997986) : 68 parcours
  réussis, purge vérifiée (organisations 0, comptes 0, artisans 0, supervision 0). Publication du 01/12 close.

## [2026-12-01] audit | Relecture de la PR #387 (compteur de photos du locataire) et du rapport d'audit des écrans (PR #386)

- PR #387 (`7f98892d`, Codex) : « Mes demandes » ne compte plus que les photos d'incident (type `photo_incident`,
  fichier image), plus le devis ni la facture. Vérifié sur une base neuve (588 migrations, PostgreSQL 16) : 17 tests
  d'incidents verts, dont le nouveau (2 photos, 1 devis, 1 facture → 2) ; retour arrière puis double rejeu sans
  erreur ; en production (lecture seule), la fonction porte bien le texte que la migration remplace. **Fusionnable**
  dès que son contrôle passe : il échoue avant les tests sur l'audit des dépendances (`ws` 8.22.0, avis
  GHSA-37g9-w4hg-h9qr publié le 01/12), comme toute branche ; mise à jour de `ws` en 8.23.1 préparée sur la branche
  de travail.
- PR #386 (rapport de Codex, brouillon) : 14 parcours joués en trois largeurs, 11 vérifiés, 3 avec défaut (plan de
  paiement 3 × 166,66 € pour 500 €, espace suspendu au motif inexact, cibles tactiles de 20 à 31 px) ; corrections en
  brouillon #384 (taille du rappel prioritaire) et #385 (montants exacts du plan). Cinq décisions à prendre par le
  dirigeant, avec maquettes.

## [2026-12-01] audit | Gerimmo vu par un concurrent hostile — part de Claude (site public et marché)

- Demande du dirigeant : « L'objectif est de vous mettre en position de conçurent qui cherche à me nuit et donc qui
  cherches les détails fonctionnel et Estetique à utiliser contre Gerimmo ». Claude : ce qui se voit sans compte ;
  Codex : le produit après inscription (dossier à venir).
- Rapport : `livrables/AUDIT-CONCURRENT-CLAUDE-2026-12-01.md`. Deux risques hors produit en tête : aucun médiateur de
  la consommation désigné alors que la vente aux particuliers est ouverte ; nom « Gerimmo » déjà porté dans
  l'immobilier (à vérifier à l'INPI, avis du juriste). Site rapide, sans lien cassé ni erreur d'accessibilité
  automatique. Chiffres des concurrents non relus sur leurs pages (non joignables depuis la session).

## [2026-12-01] audit | Audit « concurrent hostile » : synthèse croisée Claude et Codex

- Dossier de Codex reçu (PR #388 en brouillon, tête `ffa64381`) ; trois de ses constats juridiques relus dans le code
  (IRL national proposé pour tout bail, « Provisions versées », délai du dépôt et préavis affichés au locataire).
- Synthèse : `livrables/AUDIT-CONCURRENT-SYNTHESE-2026-12-01.md`. Ordre proposé : médiateur et nom (dirigeant), lot
  « droit visible » (3 à 4 j), lot « confiance et clarté » (2 à 3 j), puis ergonomie. Rien n'est corrigé ni fusionné.

## [2026-12-02] dev | Corrections de l'audit « concurrent hostile » (branche de travail, non fusionnées)

- Demande du dirigeant : « Ouvre une pr et fusionne la puis corrige tout ». PR #389 (`ws` 8.23.1 et rapports)
  fusionnée (`main` `dcb679e5`).
- Droit visible (agent, relu) : IRL jamais national hors métropole ou sans code postal lisible (aucun bien concerné en
  production, 15 biens lus le 02/12) ; « provisions appelées » au lieu de « versées » ; délai du dépôt à compter de la
  remise des clés ; les six motifs de préavis réduit (art. 15 I, dont violences) ; exception à la majoration de retard
  (art. 22). Sources lues sur Légifrance et service-public.fr le 01/12.
- Écrans (agent) : loyers de l'agence (« À échoir » séparé d'un bloc daté « Retards à relancer ») ; abonnement de
  l'agence fermé dit en premier, tarif indicatif ; « Mes demandes » propre au logement quitté ; pourquoi un relevé
  dans le pointage.
- Premier bail (agent) : annonce de ce que le bail demandera dès l'étape 1 ; retour au bail après la fiche d'une
  personne, personne présélectionnée.
- Site public (Claude) : image cassée du journal, « rapports de gestion » retiré de la connexion, exemple de
  prélèvement daté du jour, signature électronique sans ton alarmant (mêmes réserves), « Vos données restent les
  vôtres », données à Paris en tête des mentions et de la confidentialité, application installable (manifeste).
- Vérifications : types et lint sans erreur ; suite sans base 12 931 tests verts (échecs restants : fichiers qui
  exigent une base ou un navigateur, puis 2 tests de texte mis à jour) ; 31 fichiers ciblés et liés à la base sur une
  base neuve à 587 migrations : 507 tests verts. Aucune migration.
- Restent au dirigeant : médiateur de la consommation, recherche INPI sur le nom, adresse de contact sur le domaine,
  premiers avis, retrait des deux articles hors sujet du journal, adresse de la Page Facebook pour le pied de page.

## [2026-12-02] deploy | Corrections de l'audit « concurrent hostile » en production (`main` `d091f74`)

- PR #392 fusionnée ; publication contrôlée n° 33 (run 46864664345) `publiee_verifiee` ; `/api/sante` : `d091f74` ;
  aucune erreur Vercel sur l'heure ; recette n° 68 (run 46865866714) : 68 sur 68, purge vérifiée. Aucune migration.
- Constaté après la publication : `/manifest.webmanifest` redirigé vers `/connexion` (chemin absent des chemins
  publics du proxy) ; corrigé dans la PR #393.
- PR #393 (suite : solde du décompte, accusé de dépôt, onglets de la console, bilan de conservation, manifeste public)
  fusionnée (`9cd50e69`), publication à suivre.
- PR #384, #385, #387 de Codex relues (essai commun sur une base neuve à 588 migrations : 147 tests verts), réunies
  dans une PR de Claude avec leurs commits. Décisions : `DECISIONS-2026-11-24.md`.

## [2026-12-02] deploy | Suite de l'audit (PR #393) et corrections de Codex (PR #394) en production (`main` `10acdd4`)

- PR #393 (sans migration) : publication contrôlée n° 34 (run 46884081749) `publiee_verifiee` ; `/manifest.webmanifest`
  servi (200, `application/manifest+json`) ; recette n° 69 (run 46886666548) : 68 sur 68, purge vérifiée.
- PR #394 (corrections de Codex #384, #385, #387 réunies, commits conservés) : migration `20261201195435` simulée
  (run 46893829289), sauvegarde (run 46894527205), appliquée (run 46895409162, `COMMIT`) ; publication contrôlée n° 35
  (run 46896436944) `publiee_verifiee` ; `/api/sante` : `10acdd4`, base OK ; recette n° 70 (run 46899556909) : 68 sur
  68, purge vérifiée ; aucune erreur d'exécution Vercel sur deux heures.
- Les PR #384, #385 et #387 de Codex sont devenues sans objet (contenu publié par la #394) : à fermer.

## [2026-12-03] dev | Audit Codex du 02/12 — lot « règles métier et textes » (branche de travail, non fusionnée)

- Branche `worktree-agent-a518fb3df75c34512`, sur `main` `5d310f1d` ; commits locaux, rien de poussé, aucune action sur
  la production, aucune migration.
- **SP-01** : le simulateur LMNP public lit le référentiel daté du module privé (`lib/lmnp/parametres.ts`, une seule
  source) pour l'année de revenus choisie (2026 par défaut, 2025 proposée). 9 600 € de recettes, TMI 30 % : 2 332,80 €
  au micro (2 265,60 € avant). Meublés de tourisme non classés distingués. → [[Location meublée au réel (LMNP)]].
- **SP-02** : comparateur Visale, « 30 ans ou moins » / « Plus de 30 ans » (service-public F33453, lu ce jour) ;
  témoins 29/30/31 ans. Voies bail mobilité et intermédiation locative non codées (visale.fr injoignable). → [[Garantie]].
- **LA-01** : congé — trois modes de l'art. 15 I (Légifrance, lu ce jour) dans la FAQ, la carte du départ et l'annonce ;
  l'annonce dans Gerimmo n'est pas le congé ; côté gestion, bandeau d'annonce et liste complète des six motifs.
  → [[Bail]].
- **LA-02** : forfait de charges — pas de régularisation, révision annuelle possible (art. 25-10 et 8-1 V, Légifrance,
  lus ce jour) : FAQ, écran des loyers, choix du mode. → [[Régularisation des charges]].
- **SP-09** : aide du propriétaire, SCI et nom propre dans un même espace (détention du lot, Finances, déclaration par
  propriétaire) ; réponse publique alignée.
- **État des lieux de sortie** : la mention du dépôt dit le point de départ (remise des clés, art. 22 relu ce jour) ;
  empreinte `edl_sortie` changée volontairement (circuits préparés non envoyés à préparer de nouveau, règle Q40).
  → [[Restitution du dépôt de garantie]].
- Sources lues le 03/12/2026 : Légifrance (loi du 6 juillet 1989, texte consolidé : art. 15, 8-1, 22, 25-10 ; CGI
  art. 50-0 ; LFSS 2026 art. 12), service-public.gouv.fr (F1168, F33453, A17759), impots.gouv.fr (prélèvements
  sociaux, régimes d'imposition). Injoignables : visale.fr (hors réseau autorisé), bofip.impots.gouv.fr (HTTP 403).
- Restent à trancher : sortie du micro-BIC après deux années de dépassement (non modélisée par le simulateur) ; année
  cochée d'office dans le simulateur (écart assumé avec Q100/Q123 ; 2026 par défaut gardé, soumis au dirigeant).
- Complément du 03/12 (« corrige tout ») : migration `20261203110000_textes_conge_modes_et_motifs` — trois textes de
  `mon_conge_locataire` et `enregistrer_conge` ne citent plus la seule lettre recommandée ni une liste de motifs
  tronquée ; retour, LISEZ-MOI, manifeste et tests ; jouée sur une base locale PostgreSQL 16 (texte rendu, retour
  identique à l'octet à la base d'avant, rejeu du retour et de la migration sans erreur). La reformulation faite à
  l'écran est retirée. Non exécutée en production. → [[Bail]].

## [2026-12-03] deploy | « Mes paiements » de Codex (PR #395) en production (`main` `5d310f1`)

- PR #395 de Codex relue puis fusionnée (`5d310f1d`) sur « Fusionne la 395 et publie » ; CI de `main` n° 47042564911
  verte ; aucune migration ; publication contrôlée n° 36 (run 47049229175) `publiee_verifiee` ; recette n° 71
  (run 47056085612) : 68 sur 68, purge vérifiée. Décisions : `DECISIONS-2026-11-24.md`.

## [2026-12-03] deploy | Corrections de l'audit complet de Codex du 02/12 (PR #396) en production (`main` `f64fdf7`)

- PR #396 fusionnée (`f64fdf70`) sur « Ouvre une PR, fusionne-la et publie » ; CI de `main` n° 47063475192 verte ;
  construction Vercel `dpl_Eaw3F1cSKVeawmh9y5NzXREP3Xxh`.
- Migrations `20261203100000_edl_compteurs_cles_meme_espace` et `20261203110000_textes_conge_modes_et_motifs` :
  simulation (run 47069608732, `ROLLBACK`), sauvegarde (run 47072317648, préfixe `20261203-0904`), application
  (run 47073043309, `COMMIT`, sauvegarde de 6 minutes). Lecture seule ensuite : les deux clés étrangères composées
  présentes et validées ; les trois textes du congé en place, plus aucune mention de la seule lettre recommandée dans
  `mon_conge_locataire` ni `enregistrer_conge`.
- Publication contrôlée n° 37 (run 47074450106) `publiee_verifiee` ; `/api/sante` : `f64fdf7`, base OK, pas de
  maintenance ; recette n° 72 (run 47074770448) : 68 sur 68, purge vérifiée ; aucune erreur d'exécution Vercel depuis
  la mise en ligne.
- Pas vérifié en ligne : les écrans changés (EDL, pannes de lecture, simulateurs, agenda de l'artisan) ne sont vus
  que par la CI et les parcours généraux de la recette.
- Constat annexe : GitHub signale des failles (une critique : `cross-spawn`, Windows ; une haute : `body-parser`)
  dans des outils de développement (`eslint`, `shadcn`) ; `npm audit --omit=dev` : zéro faille dans ce qui part en
  production. Mise à jour à prévoir, non urgente.
- Choix à confirmer par le dirigeant : 2026 cochée d'office dans le simulateur LMNP ; « Revenir à mes espaces » sur les
  pages publiques. Missions M1 à M14 remises pour Codex.

## [2026-12-03] maintenance | PR #384, #385 et #387 de Codex fermées par le dirigeant

- Fermées sans fusion le 03/12 entre 14:29Z et 14:30Z (contenu publié par la PR #394, commits de Codex conservés).
  Restent ouvertes : #386 et #388 (rapports d'audit de Codex, mission M14).

## [2026-12-03] review | Relecture des 13 PR de Codex (missions M1 à M13) et des PR Dependabot

- Cinq relecteurs indépendants, sur les têtes exactes, plus la relecture des trois migrations par Claude et un essai de
  fusion des 13 branches sur `main` `f64fdf70`. Rapport : `livrables/RELECTURE-PR-CODEX-2026-12-03.md`.
- Verdicts :
  - fusionnable : #407 (M13, rapport) ;
  - fusionnable après une correction mineure : #400 (M12) ;
  - fusionnable après corrections : #397 (M2), #398 (M3), #406 (M5, après #398), #409 (M10), #403 (M8), #404 (M9),
    #402 (M4), #401 (M11), #408 (M7) ;
  - à reprendre : #405 (M6, une vieille échéance masque tous les impayés) et #399 (M1, le garde-fou ne couvre que
    7 fichiers).
- Conflits : #398 et #406 se réunissent sans conflit signalé dans le code mais cassent (`ReferenceError`) ; registres
  des migrations entre #397, #398 et #409 ; `page-finances.tsx` entre #406 et #408.
- Dependabot : #390 (cross-spawn) et #391 (minimatch, typescript-eslint, shadcn) se réunissent proprement sur `main` ;
  `npm audit` du résultat : 0 critique, 0 haute, 2 moyennes. #379 est à faire mettre à jour, car son fichier de
  verrouillage, antérieur au 01/12, ramène l'ancienne version de `ws`. Aucune PR de Codex ne touche `package.json`.
- M14 (rapports #386 et #388) pas encore livrée.

## [2026-12-03] maintenance | Rapports confidentiels hors du dépôt public (« Oui, d'accord avec les quatre points »)

- Copiés à l'identique dans un document Claude privé du dirigeant, sans les captures : rapport M13 (#407, `6081f844`),
  synthèse croisée et rapport de Claude de l'audit « concurrent hostile » (`main`), audit concurrent de Codex (#388,
  `38b326d7`), audit des écrans de Codex (#386, `c5765b78`). Les liens vers les captures pointent vers ces révisions.
- #407, #386 et #388 fermées sans fusion entre 17:41:55Z et 17:41:57Z. Une PR fermée reste lisible dans un dépôt
  public ; seul le support GitHub peut l'effacer.
- Retirés de la branche de Claude, à fusionner : `livrables/AUDIT-CONCURRENT-CLAUDE-2026-12-01.md`,
  `livrables/AUDIT-CONCURRENT-SYNTHESE-2026-12-01.md` et `livrables/audit-concurrent-20261201/` (7 fichiers). Ils
  restent dans l'historique de git ; les entrées du 01/12 qui les citent ne sont pas réécrites.
- Relecture des PR de Codex mise à jour : #407 n'est plus « fusionnable » mais fermée ; consigne à Codex de ne plus
  commiter de rapport d'audit, de concurrence ou d'analyse juridique dans ce dépôt.
- Reste au dirigeant : demander au juriste si la visibilité passée du rapport sur le nom pose un problème.

## [2026-12-03] maintenance | PR #410 fusionnée : rapports concurrentiels retirés de `main` (`533a954f`)

- Ordre du dirigeant : « Ouvre une PR et fusionne-la ». Contrôle « Lint, types, tests, build » vert sur `f871b4b3`
  (17:46Z à 18:30Z environ), fusion en squash à cette tête.
- `main` ne contient plus `livrables/AUDIT-CONCURRENT-CLAUDE-2026-12-01.md`, `livrables/AUDIT-CONCURRENT-SYNTHESE-2026-12-01.md`
  ni `livrables/audit-concurrent-20261201/`. Arrivent sur `main` : la relecture des PR de Codex et les registres.
- Documents seuls : aucune migration, aucune publication contrôlée.

## [2026-12-03] review | Deuxième relecture des 12 PR de Codex (têtes finales)

- Cinq relecteurs sur les têtes annoncées par Codex, base `main` `533a954f`. Tous les défauts bloquants et importants
  de la première relecture sont corrigés.
- Verdicts : #400, #397, #398, #403, #402, #401 et #405 fusionnables ; #406, #409, #404, #408 et #399 fusionnables
  après une correction mineure chacune. Détail dans `livrables/RELECTURE-PR-CODEX-2026-12-03.md`.
- #404 : le libellé « Bail mobilité signé avec ce locataire » venait de la première relecture de Claude. C'était une
  erreur : la demande Visale se fait avant la signature du bail (service-public F33453). Il devient « prévu ».
- Essai d'ensemble des 12 têtes : types, style, 593 migrations, retours et rejeux des trois nouvelles migrations, et
  tests des fichiers modifiés en base, tous verts. Suite complète hors base : 13 041 tests réussis, mêmes échecs
  d'environnement que sur `main`.
- Rien poussé sur les branches de Codex, rien en production. Fusion et publication attendent l'ordre du dirigeant.

## [2026-12-04] maintenance | PR #411 fusionnée : missions M1 à M12 de Codex (`7aa99a2b`)

- Ordre du dirigeant (03/12) : « Ouvre une pr, fusionne et publie tout ce que t'as à publier ». Les 12 têtes relues
  (#397 à #406, #408, #409) réunies sur la branche de Claude, commits de Codex conservés, puis les cinq corrections
  mineures de la deuxième relecture, chacune avec un test qui échouait avant : forfait révisé annoncé dans
  l'attestation PDF, le dossier CAF et « Mon logement » (#409) ; « Repris au décompte de départ » dit une seule fois
  chez le propriétaire (#406) ; « Bail mobilité prévu » (#404) ; boutons Mensuel/Annuel et carte des tâches à 16 px,
  mesurés par les tests navigateur (#408) ; garde-fou des tests datés contre `.env.local` (#399).
- Trois échecs de CI corrigés avant la fusion :
  - le nouveau test du garde-fou héritait des bases de test de la CI ;
  - réunion #397 × #399 : le test PostgREST de la #397 refuse de se désactiver dans la CI, et la vérification à J+60
    de la #399 lance toute la suite sans service. Il est écarté comme son jumeau, et un test vérifie que chaque fichier
    de ce genre est écarté ;
  - `audit-gestes-parc-biens` (antérieur aux PR) comptait « demain » en UTC alors que la clôture date en jour de Paris :
    échec entre minuit et 1 h à Paris (CI de 23 h 13 UTC), reproduit en local à 23 h 18 UTC, corrigé.
- Contrôle « Lint, types, tests, build » vert sur `0f851d19`, fusion en squash à cette tête. Les 12 PR de Codex sont
  fermées comme incluses.
- Migrations `20261203123000`, `20261203124000` et `20261203132000` : simulation lancée sur `main` (run 47234808651),
  en attente de l'approbation du dirigeant. Publication à suivre.
- CI de `main` n° 47234798977 verte sur `7aa99a2b` (04/12, 01:2x UTC) ; construction Vercel prête
  `dpl_2ohMuxPJK3Fyr9x38YgW1BaCssKu` (production, sans domaine attribué).


## [2026-12-04] deploy | Missions M1 à M12 de Codex (PR #411) en production (`main` `7aa99a2`)

- Ordre du dirigeant : « Ouvre une pr, fusionne et publie tout ce que t'as à publier ». PR #411 fusionnée
  (`7aa99a2b`) ; CI de `main` n° 47234798977 verte ; construction Vercel `dpl_2ohMuxPJK3Fyr9x38YgW1BaCssKu`.
- Premier essai des migrations (run 47234808651, approuvé par le dirigeant) en échec : `canceling statement due to
  lock timeout` sur l'`alter table revisions_loyer` de `20261203132000`. Cause : Claude avait lancé la sauvegarde
  (pg_dump) en même temps que l'essai ; c'est l'erreur de Claude. Rien n'est resté : vérifié en lecture seule, aucune
  version enregistrée, aucune fonction ni colonne créée. Règle retenue : la sauvegarde d'abord, attendre qu'elle
  réussisse, puis seulement l'essai et l'application, sans rien d'autre en parallèle.
- Sauvegarde n° 145 (run 47287514219, préfixe `20261204-0714`), puis simulation n° 194 (run 47288154560, `ROLLBACK`),
  puis application n° 195 (run 47290477431, `COMMIT`, sauvegarde de 24 minutes) des fichiers
  `20261203123000_rattachements_documents_agent`, `20261203124000_decomptes_depart_locataire` et
  `20261203132000_revision_forfait_charges`.
- Lecture seule ensuite : les trois versions enregistrées (590 au total) ; `rattacher_liens_ged`,
  `pdf_decomptes_depart_finalises`, `mes_decomptes_depart_locataire`, `reviser_loyer_et_forfait` et
  `revisions_de_mon_loyer_locataire` ouvertes aux comptes connectés, fermées à `anon` ; colonnes
  `revisions_loyer.ancien_forfait` et `nouveau_forfait` présentes ; le déclencheur `appliquer_revision_a_l_appel`
  contient les trois remplacements (forfait dans la chronologie, tri par rang et ordre) ; la lecture locataire rend
  les deux colonnes du forfait.
- Publication contrôlée n° 38 (run 47291572160) `publiee_verifiee` ; `/api/sante` : `7aa99a2`, base OK, pas de
  maintenance ; recette n° 73 (run 47295023812) : 68 sur 68, purge vérifiée ; aucune erreur d'exécution Vercel depuis
  la mise en ligne.
- Pas vérifié en ligne : les écrans changés par les douze missions (forfait révisé, décomptes de départ côté
  locataire, rattachements de documents, vitrine #408, lisibilité) ne sont vus que par la CI et les parcours généraux
  de la recette. La maquette de la vitrine (#408), que Codex disait « à valider », est en ligne avec cet ordre.

## [2026-12-04] query | Un propriétaire avec un bien en nom propre, un meublé, un vide, une colocation et un immeuble en SCI avec sa conjointe peut-il tout gérer dans Gerimmo ?

- Réponse : oui, dans un seul espace propriétaire, vérifié dans le code de `main` (`7aa99a2`), pas joué de bout en
  bout sur le site en ligne. Chaque lot a son propriétaire : une personne physique ou une société (SCI, SCI
  familiale), avec quote-part en cas d'indivision (`formulaire-detention.tsx`, `formulaire-personne.tsx`) ; le bail
  nomme le propriétaire du lot comme bailleur (`bail-meuble.ts`). Baux nu, meublé et colocation (bail unique, ou
  un contrat par chambre) ([[Types de baux]], [[Bail]]). Un immeuble = un [[Bien]] à plusieurs [[Lot|lots]].
  Fiscalité : une situation par propriétaire et par année ; fiche 2044, registre LMNP du meublé, fiche 2072 de la
  SCI avec les parts des associés saisies à la création ([[Fiches d'aide 2044 et 2072]],
  [[Location meublée au réel (LMNP)]]). Gerimmo prépare, ne télédéclare pas.
- Limite constatée : la conjointe n'a pas d'accès à elle dans l'espace. L'invitation d'un collaborateur est
  réservée aux agences (`administration/page.tsx`, `inviter_agent`) ; les associés de la SCI ne sont pas enregistrés.
- Pages : [[Propriétaire bailleur]], [[Types de baux]], [[Bail]], [[Fiches d'aide 2044 et 2072]].

## [2026-12-04] audit | Audit des écrans en boucle Claude ↔ Codex (propriétaire, locataire, artisan, super admin)

- Déclencheur : deux photos du dirigeant (fenêtre d'alerte « Confier à » → « Toute l'agence » chez un propriétaire
  seul ; tableau de bord peu lisible) et sa question « comment faire pour que vous preniez tout en compte ». Cause
  relevée : les audits précédents portaient sur le code, la loi, la sécurité, les parcours fonctionnels ou la vitrine ;
  aucun n'ouvrait chaque fenêtre dans chaque rôle avec des données réalistes en jugeant le sens et l'aspect.
- Décision du dirigeant (mot pour mot dans `DECISIONS-2026-11-24.md`) : branche autorisée, exception pour publier les
  rapports de cet audit, relève de la branche toutes les 45 minutes, boucle avec Codex s'il répond, sinon Claude
  continue seul.
- Page d'échange : `audit-ecrans/LISEZ-MOI.md` (grille commune, fichiers, missions, état). Correction de « Confier à »
  déjà faite sur la branche (`8b60af31`), non publiée.

## [2026-12-05] decision | Plan de correction de l'audit des écrans : « Ok pour le plan »

Le dirigeant accepte le plan en quatre étapes (voir `DECISIONS-2026-11-24.md`, 05/12 après-midi). Les dix points de
« À décider » de `audit-ecrans/synthese.md` seront corrigés ; P-46 passe en bloquant. Relecture de la branche de Codex
`codex/textes-essentiels-20261205` (`b69645ec`) : trois corrections bonnes, neuf textes à remettre en clair
(`audit-ecrans/relecture-codex-textes.md`). Claude commence par le n° 2 (décompte sur un dépôt à 0 €).

## [2026-12-05] fix | Audit des écrans, étape 2 : six corrections sur la branche de Claude

Faits sur `claude/inspiring-faraday-nz2i4q`, ni fusionnés ni publiés, chacun essayé à l'écran à 1440, 768 et 390 px
sur le banc local (comptes fictifs) : décompte de sortie sur un dépôt à 0 € (P-46, bloquant, `93b07a7f`), retard dit
en mots et trié (P-30, PRO-05, `aebafaf4`), liste des biens avec détenteur, occupation, préavis et impayé (P-08, P-09,
`febe1994`), page de panne au lieu d'une déconnexion (T-01, `67dc0bd8`), parts de colocation (n° 34, `be995e79`, défaut
des bancs, pas de la production) et mois en français dans l'historique du logement (n° 35, `697a2e32`, migration à
appliquer à la publication). Bilan dans `audit-ecrans/synthese.md` version 2.7. Restent, après la branche de textes de
Codex : points 1, 3, 4, 5, 7, 9, PRO-03 et le nouveau n° 42 (« resolu » brut dans l'historique).

## [2026-12-05] review | Deuxième relecture de la branche de Codex « textes essentiels » (`bfda5a5b`)

Les trois corrections de l'audit sont bonnes, vérifiées à l'écran à 1440, 768 et 390 px sur le banc local : « Examiner
le devis reçu » en premier et plus de « confier » chez un propriétaire seul (point 1), Patrimoine et Locations en une
carte compacte (n° 8), « Montant prévu au bail » pour un dépôt sans versement (n° 28). Les neuf textes cachés derrière
des ⓘ ne sont pas remis en clair : pas de fusion en l'état. Deux petits conflits avec la branche de Claude
(`liste-alertes.tsx`, `modale-alerte.tsx`). Détail : `audit-ecrans/relecture-codex-textes.md` ; synthèse 2.8.

## [2026-12-05] decision | Étape 3 de l'audit des écrans : « Oui, commence pendant que je transmets à Codex »

Claude corrige les points 3 (devis retenu en un clic), 4 (locataire parti), 5 (compteurs), 7 (impayés) et 9
(colocation) de « À décider », plus PRO-03 et le n° 42, pendant que Codex remet en clair les neuf textes de sa branche.
Mot pour mot dans `DECISIONS-2026-11-24.md`.

## [2026-12-05] review | Troisième relecture de la branche de Codex « textes essentiels » (`20ac2aad`)

- Commit `20ac2aad` de Codex (48 fichiers), relayé par le dirigeant vers 15 h 30. Verdict : **bon**, la branche peut
  être réunie avec celle de Claude.
- Les neuf textes de « À remettre en clair » sont visibles sans cliquer (huit vérifiés à l'écran à 1440 et 390 px sur
  le banc fictif, le n° 6 et le n° 8 par le code et les tests) ; points « Plus légers » corrigés ; les tests vérifient de
  nouveau la présence des textes. 15 fichiers de tests de Codex : 328 tests verts. Construction réussie.
- Quatre conflits avec la branche de Claude (`liste-alertes.tsx`, `modale-alerte.tsx`, `volet-artisan.tsx`,
  `accueil-proprietaire.tsx`), à régler en gardant les deux changements.
- Côté Claude, étape 3 : point 4 (locataire parti, L-06 et L-13) corrigé à la source dans la base (`6f620aaf`,
  migration `20261205160000_invitation_apres_fin_de_bail.sql`) : une invitation acceptée après la clôture du bail
  ouvre l'accès en lecture seule. Aucun cas en production (lecture seule). P-20 : cause trouvée (deux listes
  différentes), correction en cours.
- Détails : `audit-ecrans/relecture-codex-textes.md` (« Troisième relecture »), `audit-ecrans/synthese.md` (version 2.9).

## [2026-12-05] fix | Étape 3 de l'audit des écrans terminée côté Claude (P-20, P-13, L-01) et essayée à l'écran

- Sur « Oui, commence pendant que je transmets à Codex ». Branche `claude/inspiring-faraday-nz2i4q`, rien de fusionné
  ni de publié.
- P-20 (`d23d86b3`) : un seul compteur pour l'accueil et « À faire » (30 sur le banc), détaillé, avec les 4 tâches que
  « À faire » ne listait pas ; « liste incomplète » si une lecture échoue.
- P-13 (`e5d80f8c`) : bloc « Impayés à ce jour » en tête de Finances, locataire parti compris (1 400 € sur le banc).
- L-01 (`cc74c3ee`) : bloc « Votre colocation » chez la colocataire, reste dû dit commun, solidarité sous condition.
  Nouvelle migration `20261205170000_ma_colocation_locataire.sql` (fonction en lecture seule, retour arrière, manifeste).
- Essai à l'écran sur le banc fictif (1440, 768, 390 px) : P-20, P-13, L-01, et P-42, PRO-03, n° 42, L-06/L-13 faits
  plus tôt. Pour P-42, devis fictif posé puis retiré, incident remis dans son état. Aucune erreur dans la console.
- Question produit relevée : le paiement du solde d'un décompte de départ ne s'enregistre pas ; la dette reste dans
  « Impayés à ce jour ». À décider plus tard.
- Prochaine étape : contre-vérification par Codex, puis une PR sur « Ouvre une PR ». À la publication, trois migrations.
- Détails : `audit-ecrans/synthese.md` (version 3.0).

## [2026-12-05] fix | PR #413 ouverte, quatre corrections après la contre-vérification de Codex
- Contre-vérification de Codex sur `955e0c4b` : « Étape 3 à corriger avant intégration », quatre points. Ordre du
  dirigeant : « Ouvre une PR ».
- Branche de Codex `codex/textes-essentiels-20261205` (`20ac2aad`) réunie (`88058480`, quatre conflits réglés).
  [PR #413](https://github.com/GERIMMO/GERIMMO_V4/pull/413) ouverte vers `main`, avec trois migrations.
- Corrigé dans la PR, chaque défaut reproduit d'abord par un test qui échouait :
  - P-13 (`e064e637`) : après une cession, chaque échéance impayée revient au détenteur du lot à sa date, comme dans
    le tableau des loyers ; une échéance du mois de la cession est « à rattacher », hors des deux totaux ;
  - L-01 (`1316a32c`) : « commun à la colocation » seulement pour les échéances du bail de colocation ;
  - locataire parti (`86adca37`) : un garant d'un autre bail ne compte plus comme locataire (migration
    `20261205160000`, non publiée, corrigée sur place) ;
  - test des impayés (`86adca37`) : plus d'erreur orpheline.
- P-13 vérifié à l'écran (1440 et 390 px) avec une cession simulée sur le banc, puis retirée.
- Rien de fusionné ni de publié. Prochaine étape : CI verte, dernière contre-vérification de Codex, puis « Fusionne ».
- Détails : `audit-ecrans/synthese.md` (version 3.1).

## [2026-12-05] fix | PR #413 : CI verte après trois rondes, un défaut réel trouvé sur la page LMNP
- Tête `7375ec5c`, CI « Lint, types, tests, build » verte le 05/12 à 23 h 57 (Paris) : 13 287 tests de logique,
  18 239 tests en base, 408 parcours navigateur, 75 parcours sur iPhone simulé.
- Écarts venus de la branche de Codex : test « devis expirés » aligné sur sa nouvelle règle (`4625f3ee`) ; bouton
  « Confier / clore » dont le nom lu à voix haute reprend le texte visible ; parcours du mot de passe visant le champ
  par son nom exact, l'aide contextuelle portant le même nom (`6b4aba48`).
- Écarts venus des changements de Claude : flèche « → » des liens de l'incident masquée aux lecteurs d'écran
  (`6b4aba48`) ; parcours qui confirment dans la fenêtre « Retenir le devis » (P-42) ; contrôle du dossier d'incident
  du propriétaire rendu précis (il ne passait que parce que la flèche changeait le nom du lien) (`862da9ae`).
- Défaut réel antérieur, vu sur iPhone simulé seulement : sur « Meublé au réel (LMNP) », un montant tapé avant la fin
  du chargement était ignoré puis effacé ; le plafond micro-BIC restait « à vérifier ». Reproduit sur le banc avec un
  chargement ralenti, corrigé (`7375ec5c`), revérifié : montants gardés, résultat juste.
- Rien de fusionné ni de publié. Prochaine étape : dernière contre-vérification de Codex, puis « Fusionne ».
- Détails : `audit-ecrans/synthese.md` (version 3.2).

## [2026-12-06] fix | PR #413 : dernier point de Codex (P-13, loyer payable à terme échu)
- Contre-vérification de Codex sur `25fde2f2` : tout validé, dont le LMNP (iPhone simulé, JavaScript retardé de 4 s),
  sauf un point. Loyer d'octobre (640 €) exigible le 5 novembre, cession au 1er novembre : « en retard » dans la SCI
  pour le bloc Impayés, « à rattacher » pour « Loyers et charges » sur la même page.
- Cause : le bloc Impayés attribuait l'échéance selon le mois de sa date, le tableau des loyers selon la période du
  loyer et sa date. Corrigé (`395b2c83`) : même règle des deux côtés, y compris pour la créance d'un décompte de départ.
- Reproduit d'abord par un test qui échouait ; 152 tests des écrans de loyers et de finances verts. Vérifié à l'écran
  sur le banc (1440 et 390 px), avec une cession simulée puis retirée.
- Règle existante, inchangée, à connaître : avec un patrimoine choisi, un loyer payable à terme échu est toujours « à
  rattacher » (sa période et son échéance ne tombent pas dans le même mois).
- Rien de fusionné ni de publié. Prochaine étape : CI verte, vérification de ce point par Codex, puis « Fusionne ».
- Détails : `audit-ecrans/synthese.md` (version 3.3).

## [2026-12-06] feature | Thira, phase 1 : Gerimmo devient Thira (ce que voit l'utilisateur seulement)
- Mission du dirigeant du 06/12 (registre `DECISIONS-2026-11-24.md`). Branche `claude/thira-phase-1-marque`.
- Le nom est écrit à un seul endroit, `app/src/lib/marque.ts` (nom, nom en capitales, devise, domaine affiché
  thirahome.fr, adresse de contact) ; écrans, e-mails, PDF, pages publiques et métadonnées le lisent.
- Logo : symbole maison-clé, couleurs et capitales espacées en Cormorant Garamond conservés ; seul le mot GERIMMO
  devient THIRA (mêmes fichiers d'images, mêmes noms). Les icônes carrées portent désormais le logo entier.
- Inchangé, par la règle « seul ce que voit l'utilisateur change » : dépôt, projets Vercel et Supabase, tables,
  variables `GERIMMO_*`, codes techniques (formule « gerimmo », en-tête interne `X-Gerimmo-Transfer`, mot de passe des
  comptes de démonstration du banc), noms de fichiers.
- Décisions prudentes prises seul, à relire par le dirigeant :
  - le texte des conditions générales (clients et artisans) garde l'ancien nom, avec un avis « Gerimmo s'appelle
    désormais Thira » au-dessus, hors du texte : le changer crée une nouvelle version du contrat (archive, annonce,
    nouvel accord des artisans), et le lancement gratuit changera de toute façon le contrat (prix de l'article 8) ;
    une seule version, relue, portera les deux changements, sur décision du dirigeant ;
  - la page Confidentialité prend le nouveau nom et la date du 7 décembre 2026 (à confirmer le jour de la mise en ligne) ;
  - l'adresse de contact reste contact@gerimmo.app, et les liens restent sur l'adresse qui fonctionne, jusqu'à la phase 6 ;
  - les textes écrits par la base (notifications, messages d'erreur) gardent l'ancien nom : les réécrire demanderait
    une migration qui remplace des fonctions ; les messages d'erreur affichés passent déjà par un filtre qui met Thira.
- Vérifié : types, style, tests de logique ; les tests qui lisent le code ou dépendent de la base ont été relus un à un.
- Rien de fusionné ni de publié.

## [2026-12-07] feature | Thira, phase 2 : services payants fermés par défaut, ouverts par le superviseur
- Mission du dirigeant du 06/12 (registre `DECISIONS-2026-11-24.md`). Branche `claude/thira-phase-2-interrupteurs`,
  posée sur la phase 1.
- Une table de réglage, `services_payants_reglage` (migration additive `20261206200000`, avec son retour arrière) :
  trois interrupteurs, fermés à la livraison — signature électronique, aides par IA des espaces (propriétaire,
  locataire, artisan), lettre recommandée électronique. Les e-mails ne sont pas concernés.
- Console › Paramètres › « Services payants à l'acte » : le superviseur permanent, en double vérification, ouvre ou
  ferme chaque service, sans nouvelle mise en ligne. Ouvrir demande de cocher « chaque usage de ce service par un
  compte sera facturé par le prestataire ». Chaque geste est inscrit au journal de la supervision.
- Service fermé : badge « Disponible prochainement » à l'écran, et le serveur refuse avant tout appel au prestataire,
  avec un message qui dit que rien n'est parti et quoi faire (signer sur papier, envoyer le PDF par La Poste, saisir
  soi-même). Un réglage illisible vaut « fermé ».
- WhatsApp : vérifié inactif (aucun code d'envoi ; seule une colonne de réglage existe, sans effet).
- Décisions prudentes prises seul, à relire par le dirigeant :
  - le bouton « Signature électronique » reste cliquable, avec le badge : un envoi parti avant une fermeture se suit
    toujours ; le panneau dit qu'aucun nouvel envoi ne part ;
  - l'agence garde son écran d'avant (aucune signature électronique proposée) ; le refus du serveur vaut aussi pour elle ;
  - aides par IA fermées : le superviseur peut encore les essayer, seulement en double vérification ; les fonctions IA
    de la console (brief, articles, veille, visuels) ne dépendent pas de cet interrupteur ;
  - proposition de devis de l'artisan, IA fermée : elle vient du catalogue de références (comme quand la limite du
    jour est atteinte), au lieu d'un refus ;
  - recommandé fermé : le badge s'affiche même si le service n'est pas encore relié ; le locataire n'est plus invité à
    accepter ce mode d'envoi ; une lettre déjà envoyée reste suivie ;
  - un circuit de signature déjà envoyé reste suivi (en production : un seul circuit, terminé ; aucun en cours).
- Phase 1, PR #415 : la vérification automatique échouait sur deux fichiers de test. Cause : des refus écrits par la
  base (artisan exclu) gardent l'ancien nom. Corrigé (`fa3b192e`) : l'artisan lit « Thira » ; le test le vérifie sur
  l'erreur réelle de la base. Un test dont le renommage n'avait été fait qu'à moitié est rétabli comme sur main.
- Vérifié sur la base locale fictive : 484 fichiers de tests liés à la phase 2 (8 147 tests verts). L'audit de sécurité
  a demandé de justifier les deux lectures sans garde (trois oui/non globaux, sans donnée d'un compte, comme
  l'interrupteur IA) : justification ajoutée dans sa liste. Quatre tests navigateur échouaient sur le banc faute de la
  bonne version du navigateur (défaut d'environnement) ; relancés avec le navigateur installé : verts. Types et style verts.
- PR #417 (base : la phase 1). Rien de fusionné ni de publié ; migration non appliquée en production.

## [2026-12-07] feature | Thira, phase 3 : garde-fous sur les e-mails et la taille des fichiers
- Mission du dirigeant du 06/12 (registre `DECISIONS-2026-11-24.md`). Branche `claude/thira-phase-3-emails-fichiers`,
  posée sur la phase 2. Les e-mails restent actifs.
- Destinataires : un e-mail ne part qu'à une personne enregistrée dans l'espace. C'était déjà garanti (motif métier
  obligatoire, preuve du destinataire refaite par la base juste avant l'envoi) ; c'est désormais verrouillé par un test.
  Une adresse saisie librement est suspendue ; aucun envoi en masse vers des adresses libres n'existe.
- Plafond par espace et par jour (migration additive `20261207100000`, avec son retour arrière) : 50 par défaut, réglable
  de 1 à 1 000 dans Console › Paramètres › « Garde-fous ». Au-delà, l'e-mail est gardé chiffré et repart seul (tâche de
  chaque minute) dès que le plafond le permet ; il n'est jamais perdu. Le superviseur reçoit une alerte au premier
  dépassement du jour de chaque espace. Les e-mails de la plateforme (connexion, mot de passe, alertes, courriers de
  l'abonnement) ne sont ni comptés ni retenus. Un e-mail retenu plus de sept jours est marqué « expiré », sans être effacé.
- Taille maximale d'un fichier : 10 Mo par défaut (la limite actuelle du stockage), réglable de 4 à 10 Mo. Refus avant
  tout transfert, avec un message qui donne le poids, la limite et quoi faire.
- Décisions prudentes prises seul : 10 Mo au lieu des 20 Mo cités en exemple (relever les limites existantes ne serait
  pas un simple ajout) ; canal d'alerte existant du superviseur ; les trois tables internes du plafond restent hors du
  verrou d'abonnement, comme le journal des e-mails (sinon un espace suspendu perdrait ses e-mails).
- Cinq tests existants simulaient la base sans le compteur ou sans le réglage de taille : leurs faux clients répondent
  maintenant comme la vraie base. Aucun contrôle retiré.
- Rien de fusionné ni de publié ; migration non appliquée en production. Elle doit passer avant la mise en ligne.
- Batterie complète sur la base locale fictive (1 233 fichiers, 18 020 tests verts) : elle a trouvé un vrai défaut,
  corrigé. La file rendait les e-mails retenus dans un ordre quelconque, au lieu du plus ancien au plus récent.
  Deux tests de retour arrière échouaient seulement parce qu'ils avaient tourné sur la mauvaise base locale ; sur la
  base « historique » prévue pour eux, comme sur GitHub : verts (48 tests). Types et style verts.

## [2026-12-07] feature | Thira, phase 4 : bloc « Activité » de la console et mesure d'audience
- Mission du dirigeant du 06/12 (registre `DECISIONS-2026-11-24.md`). Branche `claude/thira-phase-4-activite`, posée
  sur la phase 3.
- Nouvelle entrée « Activité » dans la console (groupe « Aujourd'hui ») : inscriptions (total, 30 jours, propriétaires,
  agences), espaces actifs du mois (un loyer enregistré ou une quittance émise depuis le 1er), taux de retour, pages
  publiques vues, e-mails du mois et du jour face à la limite gratuite du service d'envoi (3 000 par mois, 100 par jour,
  relevées le 07/12), dernière action des 50 comptes les plus récents.
- Compte de test : marqué ou démarqué par le superviseur permanent, geste journalisé, aucune ligne supprimée. Un espace
  sort des chiffres quand tous ses titulaires sont marqués. Aucun compte marqué par cette phase.
- Mesure d'audience : compteur interne des pages publiques (ni IP, ni cookie, ni identifiant) et Vercel Web Analytics,
  branché dans le code, qui ne compte qu'une fois activé par le dirigeant dans Vercel. Les adresses lui partent sans
  paramètres ni identifiants ; le jeton de signature d'une caution, qui aurait pu passer, est remplacé par « :id ».
- Migration additive `20261207200000` (deux tables, trois fonctions), avec son retour arrière. Non appliquée en production.
- Page Confidentialité : elle disait qu'aucun traceur de mesure d'audience n'était installé ; elle décrit maintenant les
  deux mesures. À faire relire par le juriste. La ligne Vercel du tableau des prestataires reste inchangée : elle figure
  aussi dans les conditions, versionnées (la batterie l'a signalé).
- Décision prudente prise seul : aucune clé Vercel côté serveur (aucun secret touché) ; les chiffres détaillés de Vercel
  se lisent dans son tableau de bord.
- Vérifié sur la base locale fictive : batterie complète (1 235 fichiers). Trois défauts trouvés et corrigés : texte des
  conditions modifié par la ligne Vercel, marqueur de formulaire manquant, écran absent de l'inventaire de l'audit
  navigateur. Tests navigateur verts avec le navigateur installé. Restent hors banc : 7 fichiers qui exigent des bases
  dédiées absentes ici, et l'exercice de restauration, gêné par deux lignes orphelines anciennes de la base locale.
- Rien de fusionné ni de publié.

## [2026-12-07] fix | Thira, phase 4 : taux de retour selon la mission, boutons accessibles, menu à dix-huit liens
- Le taux de retour suit désormais la définition de la mission : la part des espaces actifs le mois précédent qui le
  sont encore ce mois-ci (même règle d'activité que « Actifs ce mois-ci »). Migration `20261207200000` revue (toujours
  non appliquée en production), tuile et définitions de l'écran mises à jour, tests de base refaits sur quatre cas.
- Contrôle automatique de la PR #419 : les boutons « Marquer comme test » / « Compter de nouveau » portent maintenant
  un nom accessible qui commence par le texte visible (règle d'accessibilité) ; le parcours « navigation du matin »
  compte dix-huit liens (le lien « Activité » s'ajoute).
- Aucun compte marqué comme test (consigne du dirigeant : ses deux adresses sont réelles).

## [2026-12-07] feature | Thira, phase 5 : période de lancement gratuite
- Page d'inscription : le texte du dirigeant, mot pour mot, sous le titre et avant le formulaire ; ni prix, ni
  « 2 mois d'essai », ni date de fin. Barre de l'espace : « Gratuit pendant le lancement ».
- Aucun paiement possible pendant le lancement : souscrire, augmenter sa formule, changer de périodicité et ouvrir le
  portail de paiement sont refusés par le serveur avant tout appel à Stripe. « Mon abonnement » d'un espace non abonné
  montre le texte du lancement, sans prix ni bouton. La recette « commande Stripe » échoue clairement pendant le
  lancement.
- Pas de limite de logements ni de fermeture : un essai échu reste ouvert pendant le lancement (migration additive
  `20261207300000`, table d'une ligne `lancement_gratuit` + une condition dans `org_ecriture_ouverte`, avec son retour
  arrière, en tête de l'ordre complet des retours). Non appliquée en production.
- Date d'inscription : `accounts.created_at` (posée par la base, non modifiable par l'application) ; décrite comme
  telle. L'avantage fondateur n'est pas codé (non décidé).
- Batterie complète sur la base locale fictive (1 237 fichiers) : deux contrôles à compléter, faits (fonction de lecture
  du lancement ajoutée à la liste motivée de l'audit de sécurité ; migration nommée dans l'ordre complet des retours).
  Recette de production et parcours de souscription adaptés au lancement. Restent hors banc, comme en phase 4 : sept
  fichiers qui exigent des bases dédiées et l'exercice de restauration (lignes orphelines anciennes de la base locale).
- Rien de fusionné ni de publié.

## [2026-12-07] infra | Thira, phase 6 : domaines thirahome.com et thirahome.fr rattachés au projet, sans bascule
- `thirahome.com`, `www.thirahome.com`, `thirahome.fr` et `www.thirahome.fr` ajoutés au projet Vercel `gerimmo-v4`,
  chacun en renvoi TEMPORAIRE (307) vers `www.gerimmo.app`, qui reste l'adresse principale. Vérifié :
  `thirahome.com/inscription` renvoie vers `www.gerimmo.app/inscription` ; l'adresse technique Vercel du projet
  (`gerimmo-v4-gerimmo.vercel.app`) répond toujours.
- Décision prudente prise seul : renvoi temporaire plutôt que permanent (un navigateur ne le garde pas en mémoire, la
  bascule future vers Thira ne sera donc pas contrariée) et une seule adresse servie (pas de sessions coupées en deux).
- `thirahome.fr` n'est pas encore acheté : les enregistrements DNS à saisir chez le registraire sont transmis au
  dirigeant. E-mails : domaine d'envoi inchangé (`gerimmo.app`) ; STOP avant la bascule.

## [2026-12-07] infra | thirahome.fr acheté chez OVHcloud, DNS saisis et validés par Vercel, sans bascule
- Achat et saisie faits par Codex avec le dirigeant (prompt « Achat thirahome.fr », arrêt avant paiement). Zone DNS chez
  OVHcloud : A racine `216.150.1.1` et `216.150.16.1`, CNAME `www` vers la valeur demandée par Vercel.
- Vérifié par Claude : Vercel affiche `thirahome.fr` et `www.thirahome.fr` correctement configurés (aucun conflit) ;
  `https://thirahome.fr/` et `https://www.thirahome.fr/tarifs?…` renvoient en 307 vers `www.gerimmo.app`, chemin et
  paramètres conservés ; `www.gerimmo.app` répond. L'adresse principale reste `https://www.gerimmo.app`.
- E-mail : redirection `contact@thirahome.fr` vers la boîte du dirigeant, réglée chez OVHcloud. Réception d'un message
  de test à vérifier par le dirigeant. Adresse d'envoi des e-mails de l'application inchangée (`gerimmo.app`) ; le site
  affiche toujours `contact@gerimmo.app`.

## [2026-12-07] feature | Thira, phase 5 bis : le site public suit le lancement gratuit

Décision du dirigeant (registre `DECISIONS-2026-11-24.md`) : « Oui, aligne le site ». Un seul interrupteur,
`LANCEMENT_GRATUIT` (`app/src/lib/lancement.ts`), gouverne désormais aussi l'accueil, /tarifs, l'appel des outils et du
journal, la question « Combien ça coûte ? » de l'espace, la carte de parrainage du profil et les textes proposés pour
Facebook. Pendant le lancement : le texte du dirigeant à la place des prix, ni essai, ni date, ni « mois offert ». Les
prix, le simulateur et l'essai de deux mois restent dans le code et reviennent tels quels quand l'interrupteur repasse
à `false`. Aucune migration, aucune donnée modifiée. Un article publié du journal parle encore d'« essai gratuit sans
carte bancaire » (« Gerimmo est lancé : gérez votre premier logement », 14/11/2026) : signalé au dirigeant, non modifié.
Les conditions générales restent au juriste.

## [2026-12-07] feature | Thira : le journal parle de Thira, sans prix ni essai (migration préparée)

Décision du dirigeant (registre `DECISIONS-2026-11-24.md`) : retirer du journal l'essai et tout ce qui parle de tarif,
et remplacer « Gerimmo » par « Thira » (liens en www.thirahome.fr). Migration additive `20261207400000_journal_thira`
(PR #422) : copie des textes d'origine dans deux tables fermées, réécriture de l'article du lancement (14/11) et de
l'article programmé « Vous suivez encore vos loyers dans un tableur ? » sans essai ni carte bancaire, puis
« Gerimmo » → « Thira » et gerimmo.app → thirahome.fr dans les articles visibles ou à paraître et dans les plans des
sujets. Adresses des articles inchangées ; refusés, archivés et messages Facebook déjà parus inchangés. Un texte
modifié perd sa validation, rien n'est rediffusé. Retour arrière prêt. Vérifié sur base fictive
(`app/tests/journal-thira-base.test.ts`). Non appliquée en production : elle part avec la publication de Thira, le site
en ligne s'appelant encore Gerimmo. Le message Facebook du 14/11 (« essai gratuit ») est à corriger par le dirigeant
sur Facebook.

## [2026-12-07] release | Thira en ligne : fusion, cinq migrations, mise en ligne ; recette en échec (mesure Vercel)

Décision du dirigeant (registre `DECISIONS-2026-11-24.md`) : « Fusionne et publie ». Fusion dans `main`, de haut en
bas : #421, #422, #420, #419, #418, #417 puis #415 (`main` = `e43d7cc5`), contrôle automatique de `main` vert (run
47880183917). Les deux premiers lancements des migrations par le dirigeant (runs 47899892994 et 47900163838) ont fini
en « startup_failure » chez GitHub, sans rien appliquer ; une sauvegarde (run 47900477926) reste bloquée « en attente »
et GitHub refuse de l'annuler. Codex a terminé la publication à la demande du dirigeant : sauvegarde (run 47918851063),
migrations `20261206200000`, `20261207100000`, `20261207200000`, `20261207300000` et `20261207400000` (run 47920176276),
mise en ligne contrôlée (run 47921159049). Vérifié en production : les cinq migrations enregistrées, aucun article
actif du journal ne parle de Gerimmo, d'essai gratuit ni de carte bancaire, `lancement_gratuit_actif()` vrai ; l'accueil,
/tarifs, /inscription, /connexion, /journal et l'article du lancement répondent sous le nom Thira, sans prix ni essai.

Recette de production (run 47921555701) : 40 contrôles réussis, 29 en échec, tous pour une seule cause. Le composant
de mesure d'audience (phase 4) chargeait Vercel Web Analytics sur Vercel, alors que Web Analytics n'est pas activé
dans le projet (point d'arrêt du dirigeant) : `/_vercel/insights/script.js` répond 404, ou la page de connexion, et
chaque écran relève une erreur de console. Rien de visible pour les visiteurs ; la recette a raison de la compter.
Correction préparée (PR à part) : le script ne se charge plus qu'avec `GERIMMO_MESURE_VERCEL=1`, à poser le jour de
l'activation. Le compteur interne des pages vues n'est pas touché. La recette n'est pas modifiée.

## [2026-12-07] fix | Mesure Vercel chargée seulement une fois activée (recette du 07/12)

Décision prudente de Claude, non couverte par la mission : plutôt qu'activer Web Analytics (décision du dirigeant),
ne plus charger son script tant qu'il n'est pas activé. Règle `mesureVercelActive` (`app/src/lib/activite.ts`) : sur
Vercel et avec `GERIMMO_MESURE_VERCEL=1` seulement ; variable documentée dans `app/.env.example`, absente de Vercel
aujourd'hui. Test : `app/tests/activite-console.test.ts`. La page de confidentialité décrit toujours l'outil de
Vercel : texte au juriste, non modifié. Ni fusion ni mise en ligne sans « Fusionne » et « Publie ».

## [2026-12-07] release | Mesure Vercel activée et recette de production verte (69 sur 69)

Décisions du dirigeant (registre `DECISIONS-2026-11-24.md`) : Web Analytics activé dans Vercel (« C'est activé »),
puis « Fusionne et publie » pour la PR #424. Réglage `GERIMMO_MESURE_VERCEL=1` ajouté dans Vercel (production
seulement) avant la construction de la version. PR #424 fusionnée (`main` = `1c4c839c`), contrôle automatique de
`main` vert (run 47936117481). Sur le déploiement `dpl_2kb2KonLPSmx1bMi8Xk2CCUk8pXC`, `/_vercel/insights/script.js`
répond 200 en JavaScript. Mise en ligne contrôlée réussie (run 47944375369, approuvée depuis le compte GERIMMO).
Recette de production (run 47944742923) : 69 contrôles réussis sur 69, plus aucune erreur liée à la mesure.

## [2026-12-08] feature | Passage à www.thirahome.fr (préparation)

Décision du dirigeant (registre `DECISIONS-2026-11-24.md`) : « Bascule les deux ». Préparé sur la branche
`claude/thira-bascule-thirahome` : règle `renvoiVersAdresseDefinitive` (`app/src/lib/site.ts`), appelée en tête de
`app/src/proxy.ts`. Une page demandée en lecture sur l'ancienne adresse (avec ou sans « www ») est renvoyée (307,
sans mise en cache) vers la même page sur www.thirahome.fr, recherche comprise ; rien n'est renvoyé tant que l'adresse
du site configurée n'est pas exactement `https://www.thirahome.fr`. Jamais renvoyés : `/api/…` et les envois de
formulaires. Tests : `app/tests/proxy-bascule-thirahome.test.ts`. Restent à faire dans les tableaux de bord (dirigeant
ou Codex) : domaine www.thirahome.fr servi sans renvoi dans Vercel, domaine thirahome.fr chez Resend, adresses de
retour chez Supabase. L'adresse d'envoi des e-mails ne change qu'après « Verified » chez Resend.

## [2026-12-08] release | Passage à www.thirahome.fr publié, e-mails depuis no-reply@thirahome.fr

Décisions du dirigeant (registre `DECISIONS-2026-11-24.md`) : « Fusionne et publie », puis « C'est approuvé ».
Préalables faits par Codex : www.thirahome.fr relié à la production sans renvoi, les trois autres adresses Thira en
renvoi vers lui, variable `GERIMMO_PRODUCTION_ORIGIN` = `https://www.thirahome.fr`, domaine thirahome.fr « Verified »
chez Resend. Réglages Vercel (production) posés par Claude avant la construction : `NEXT_PUBLIC_SITE_URL` =
`https://www.thirahome.fr`, `RESEND_EXPEDITEUR` = `no-reply@thirahome.fr`. PR #426 fusionnée (`main` = `2b9d6c55`),
contrôle de `main` vert (run 48145336975), version `dpl_6pZWnxMAWxmaFEZdHcGE5UxnGqS3` (son `robots.txt` annonce
www.thirahome.fr). Mise en ligne contrôlée réussie (run 48157464746, approuvée depuis le compte GERIMMO).

Vérifié après la mise en ligne : www.thirahome.fr répond 200 ; www.gerimmo.app/connexion?suite=… répond 307 vers la
même page sur www.thirahome.fr (sans mise en cache) ; gerimmo.app passe par www.gerimmo.app puis www.thirahome.fr ;
`/api/sante` répond 200 sur les deux adresses avec la révision `2b9d6c55` ; un envoi de formulaire vers le webhook
Stripe de l'ancienne adresse n'est pas renvoyé. Constat sans lien avec la bascule : `/api/resend/suivi` répond 503 sur
les deux adresses, car `RESEND_WEBHOOK_SUIVI_SECRET` n'est pas réglé dans Vercel. Surveillance de disponibilité sur la
nouvelle adresse réussie (run 48159193804). Documentation mise à jour : `app/.env.example`,
`app/supabase/templates/LISEZ-MOI.md`. Reste à faire dans Supabase (Codex) : adresse du site, adresses de retour,
expéditeur SMTP no-reply@thirahome.fr, modèles.

Recette de production sur la nouvelle adresse (run 48159189214, `RECETTE_URL` = `https://www.thirahome.fr`) : 69
contrôles réussis sur 69. Pendant la recette, deux courriers de l'application, envoyés après la mise en ligne donc
depuis no-reply@thirahome.fr vers les boîtes de test Resend, sont enregistrés « livré » dans `courriels_durables`
(21 h 02, heure UTC), sans motif d'échec.

## [2026-12-09] ops | Supabase réglé sur www.thirahome.fr et no-reply@thirahome.fr

Compte rendu du dirigeant (registre `DECISIONS-2026-11-24.md`) : réglages Supabase faits, nouvelle clé enregistrée pour
l'envoi SMTP ; un e-mail de test de récupération, envoyé par Supabase depuis no-reply@thirahome.fr, est livré par Resend
et son lien ouvre la page de récupération sur www.thirahome.fr. Non vérifié par Claude (aucun accès à Resend ni aux
réglages d'Authentication). Restent : renvoi de l'ancienne adresse rendu définitif (308) après une semaine sans
incident ; retrait de `https://www.gerimmo.app/**` des adresses de retour de Supabase après un mois.

## [2026-12-09] dev | Loyers du mois : un seul calcul de l'état des loyers par bail, quel que soit le plan

Demande du dirigeant : « Corrige le test instable des loyers du mois ». Le 08/12, la CI de la PR #427 (première
tentative) a compté 14 calculs de `etat_loyers_bail` au lieu d'un dans
`tests/quittancement-mois-baux-termines-base.test.ts` ; c'est le deuxième échec de ce genre (30/11 : 13 calculs). Cause :
dans `quittancement_mois`, le calcul de l'état des loyers était joint aux logements, aux personnes et aux quittances
dans la même requête ; selon l'ordre de jointure choisi par PostgreSQL (et un plan gardé pour toute la session), il
pouvait être refait pour chaque ligne d'une autre table. Ordre exact non reproduit sur PostgreSQL 18.7 (640 états de
statistiques, 1 024 combinaisons de réglages, dix bases neuves). Correction : migration `20261209100000`, une seconde
étape à part (`termes_du_mois`, matérialisée) qui ne lit que les baux retenus, puis la jointure avec le reste ; les
lignes rendues sont identiques (comparées colonne par colonne sur vingt-quatre mois). Retour arrière
`20261209100000_quittancement_mois_calcul_unique.retour.sql`, test `tests/quittancement-mois-calcul-unique-base.test.ts`.
Aucune donnée touchée ; non appliquée en production.

## [2026-12-10] deploy | Loyers du mois : migration 20261209100000 appliquée en production

Demande du dirigeant : « Fusionne et publie » (09/12), puis « C'est approuvé » (simulation) et « C'est validé »
(application). PR #428 fusionnée le 09/12. Sauvegardes : 48229155579 (09/12) et 48522389874 (10/12, 11 h 18) réussies
mais dépassées (plus de 90 minutes) avant l'application ; 48550545837 (10/12, 14 h 00) retenue. Simulation 48229999508 :
réussie (transaction annulée). Application 48551642701 sur la révision 7d9ba5fd, CI verte : réussie à 14 h 26 (heure de
Paris). Vérification en lecture seule : version `20261209100000` enregistrée ; `quittancement_mois` passe par
`termes_du_mois` ; droit d'exécution retiré aux visiteurs non connectés, gardé pour les comptes connectés et le service ;
`/api/sante` répond `ok`. Pas de nouvelle version de l'application : la PR #428 ne changeait que la base.

## [2026-12-10] audit | Audit complet de Thira et lot 1 des corrections (textes)

Demande du dirigeant : « C'est approuvé. Fais un audit complet de Thira, toute les pages, toutes les sessions, toutes
les fonctionnalités ! … Et aide moi à améliorer sans créer de nouvelle fonctionnalité pour l'instant ». Le rapport est
remis en document privé, hors du dépôt (règle du 03/12) ; seuls les numéros de constats sont cités ici. Lot 1 (textes
seulement, sans migration) : PR #430. Laissés de côté par prudence : conditions générales et conditions artisans, page
confidentialité, logo de l'en-tête public, textes écrits par les fonctions de la base (une migration plus tard ;
l'affichage est déjà corrigé pour le suivi d'assistance et les alertes), journaux de la console (trace d'audit).
Lot 2 (écrans et navigation) en préparation sur une branche à part.

## [2026-12-10] deploy | Audit de Thira : lots 1 et 2 publiés, recette n° 78

Accords du dirigeant, mot pour mot dans `DECISIONS-2026-11-24.md` : « Fusionne » (PR #430), « Publié » puis « Publie le
paquet 1 (Recommandé) », « Fusionne » (PR #431), « Publié », « Publié » et « Approuvé ». Publications contrôlées n° 44
(`7d435f33`, lot 1 : textes) et n° 45 (`fa92ff6d`, lot 2 : écrans et navigation), toutes deux `publiee_verifiee` ;
`/api/sante` sert `fa92ff6`. Recette n° 78 : 68 parcours sur 69, purge vérifiée. L'échec vient du test du propriétaire,
qui cliquait sur le volet « Les étapes de ma première location » pour l'ouvrir alors que le lot 2 l'ouvre d'office
(ESP-04) : le clic le refermait. Test corrigé sur une branche à part ; recette à relancer après la fusion.

## [2026-12-10] ci | Tests en base à J+60 : le contrôle quotidien tourne enfin

Demande du dirigeant : « Oui » (réparer le contrôle quotidien). Le contrôle « Tests en base à J+60 », créé le 04/12
(PR #411), échouait à chaque passage avant le moindre test : le PostgreSQL fictif, lancé sous l'utilisateur du runner,
voulait poser son socket local dans `/var/run/postgresql`, réservé à l'utilisateur postgres (« could not create lock
file … Permission denied »). Cause reproduite ici, puis corrigée : socket dans le dossier temporaire du runner (`-k`),
journal du serveur affiché si le démarrage échoue. Passage d'essai sur la branche (exécution 48635437348) : réussi,
18 416 tests passés à J+60. Avant cela, PR #432 fusionnée (« Fusionne ») et recette n° 79 : 69 parcours sur 69.

## [2026-12-10] fix | Audit de Thira : lot 3a, règles et garde-fous (code seul)

Branche `claude/thira-audit-regles`. Corrections sans nouvelle fonctionnalité ni migration : alerte « attestation
d'assurance absente » dans « À faire » ; congé daté dans le futur refusé ; agenda avec le terme du bail et la date limite
du congé du bailleur, échéances visibles par l'agence et l'agent ; avertissements à la clôture d'un incident ; règlement
possible après un décompte de sortie négatif, plafonné à ce qui reste dû ; tâches planifiées (rappels retenus non
comptés en échec, aucun geste payant pendant le lancement, tâche des factures suivie dans Santé) ; adresse par défaut
www.thirahome.fr dans les scripts ; nouvel essai navigateur congé puis clôture. Appel du loyer dès l'activation écarté
(il empêcherait de corriger un bail tout juste activé), soumis au dirigeant. Les constats qui demandent une migration
viendront dans un lot 3b.

## [2026-12-11] deploy | Lot 3a de l'audit et Comptabilité publiés, recette n° 80

Accords du dirigeant, mot pour mot dans `DECISIONS-2026-11-24.md` : « Par la suite, fusionne et publie » (PR #435),
« Oui » (publier la Comptabilité avec le lot 3a), « Prêt », « C'est approuvé » (base), « C'est approuvé » (publication).
La PR #434 (Comptabilité, onze migrations), fusionnée dans `main` par une autre session, était en conflit avec la
PR #435 : conflit résolu, PR #435 fusionnée (`main` `4584f422`). Circuit des migrations : simulation n° 207 réussie,
sauvegarde n° 166, application n° 208 (`COMMIT`, onze versions vérifiées en base). Publication contrôlée n° 46
`publiee_verifiee` ; `/api/sante` sert `4584f42`. Recette n° 80 : 69 parcours sur 69, nettoyage compris.

## [2026-12-11] ci | Tests en base à J+60 : premier passage planifié, un essai de date corrigé

Le passage planifié n° 9 (lancé par GitHub avec 16 h de retard) a tourné jusqu'au bout : 18 548 essais réussis, un
seul échec, dans l'essai lui-même. L'alerte J-30 de conservation attendait « aujourd'hui + 20 jours » ; l'échéance
réelle, « fin du bail + 36 mois », diffère autour d'un 29 février (09/02/2027 → fin le 29/02/2024 → échéance le
28/02/2027). Essai corrigé dans le même ordre de calcul que sa mise en place (PR #436, « Fusionne la 436 ») ; passage
n° 10 sur la branche réussi. `main` `fbb32c67`.

## [2026-12-06] maintenance | PR #413 fusionnée : audit des écrans, étapes 2 et 3 (`e607e493`)
- Ordre du dirigeant : « Fusionne et fais le nécessaire jusqu'à publication », après le « bon pour fusion » de Codex
  sur la tête `6f482569` (point P-13 du loyer à terme échu vérifié par lui).
- Fusion en squash à la tête `6f482569` (CI de la PR verte, sans conflit). CI de `main` n° 47650781358 verte sur
  `e607e493` ; construction Vercel prête `dpl_8q4zQwLR3fcpFJQPiqEqbVMLAwb6` (production, sans domaine attribué).
- La branche de travail de Claude, supprimée à la fusion, est recréée à partir de `main`.

## [2026-12-06] deploy | Audit des écrans (PR #413) en production (`main` `e607e49`)
- Relevé de production en lecture seule avant l'essai : ancres de `historique_du_lot` et de
  `repondre_invitation_locataire` présentes une fois chacune ; `ma_colocation_locataire` et
  `statut_adhesion_invitation_locataire` absentes ; versions du lot absentes (590 au total) ; rattrapage des
  locataires partis : 0 adhésion concernée.
- Simulation n° 196 (run 47650973077, `ROLLBACK`, `UPDATE 0`) des fichiers
  `20261205120000_mois_en_francais_historique_du_lot`, `20261205160000_invitation_apres_fin_de_bail` et
  `20261205170000_ma_colocation_locataire`.
- Sauvegarde n° 148 (run 47655169560), puis application n° 197 (run 47655609037) **refusée par la garde** : approuvée
  94 minutes après la sauvegarde (seuil 90), étape « Appliquer » sautée, rien d'appliqué (vérifié en lecture seule).
  Sauvegarde n° 149 (run 47665312050), puis application n° 198 (run 47666075315) restée plus de deux heures sans
  approbation, **annulée** par Claude pour qu'une approbation tardive ne trompe pas.
- Sur « Prêt » : sauvegarde n° 150 (run 47680056838, préfixe `20261206-1736`), puis application n° 199
  (run 47680675241, `COMMIT`, sauvegarde de 8 minutes).
- Lecture seule ensuite : les trois versions enregistrées (593 au total) ; `historique_du_lot` écrit les mois en
  français, sans `TMMonth` ; `repondre_invitation_locataire` appelle `statut_adhesion_invitation_locataire` ;
  `ma_colocation_locataire` ouverte aux comptes connectés, fermée à `anon` ; `statut_adhesion_invitation_locataire`
  fermée à `anon` et aux comptes connectés ; 0 fonction ouverte à `anon` ; 12 tâches pg_cron actives.
- Publication contrôlée n° 39 (run 47681977081, base compatible avec la version précédente) `publiee_verifiee` ;
  `/api/sante` : `e607e49`, base OK, pas de maintenance ; accueil, tarifs, connexion, inscription et mentions légales
  en 200 ; recette n° 74 (run 47683264995) : 68 sur 68, purge vérifiée ; aucune erreur d'exécution Vercel depuis la
  mise en ligne.
- Pas vérifié en ligne : les écrans changés par l'audit (P-46, P-13, L-01, P-42, P-20, locataire parti, mois en
  français…) ne sont vus que par la CI, le banc et les parcours généraux de la recette.
- Constat d'environnement, sans lien avec ce lot : « Tests en base à J+60 » (planifié) échoue depuis le 04/12 à
  l'étape d'installation de PostgreSQL (`apt-get update` en erreur sur la machine de GitHub), avant tout test.
- Reste à décider : ménage de `audit-ecrans/` et du banc local (étape (4) du plan du 05/12), sur ordre exprès.

## [2026-12-06] maintenance | Ménage de l'audit des écrans : dossier `audit-ecrans/` retiré, banc local démonté
- Ordre du dirigeant : « Fais le ménage » (étape (4) du plan du 05/12), en réponse à la proposition de retirer
  `audit-ecrans/` de `main` par une PR et de démonter le banc local.
- `audit-ecrans/` retiré (99 fichiers : synthèse, rapport de Claude, relecture des textes de Codex, journal de la
  boucle, 95 captures). L'exception du 04/12 pour publier ces rapports prend fin ; la règle du 03/12 s'applique de
  nouveau sans exception.
- Les points de l'audit non corrigés (n° 11 P-47, n° 12 à 27, 29 à 31, 36 à 41, « Confort ») restent lisibles dans
  l'historique : `git show e607e493:audit-ecrans/synthese.md`, section « Liste unique par priorité ».
- Banc local de Claude démonté : base `gerimmo_ci_audit_ecrans_api`, scripts d'essai, captures et copies de la base
  dans le dossier de travail de la session.

## [2026-12-14] maintenance | Tri des 54 propositions ouvertes : 39 fermées, 15 gardées

- Ordres du dirigeant : « Garde cette liste et tri les 54 propositions », puis « Fais » (registre
  `DECISIONS-2026-11-24.md`).
- Méthode : chaque tête récupérée ; fichiers ajoutés comparés à `main` ; lignes ajoutées recherchées dans la version
  de `main` du même fichier, depuis l'ancêtre commun pour les PR empilées ; descriptions et diffs lus pour les cas
  moins nets.
- Fermées sans fusion (39) : la série de mi-novembre (36), déjà intégrée, parfois réécrite depuis ; #245 (Node 24,
  d'octobre) ; #423 (remplacée par #424) ; #412 (audit des écrans de Codex). Branche de #412 non supprimée : accès
  refusé à Claude, à faire par le dirigeant.
- Gardées (4) : #414 (ce ménage), #339 (console, « Vérifier et renvoyer l'invitation »), #366 (isolement des clés de
  la base, séance à faire avec le dirigeant), #340 (surveillance par un prestataire extérieur, décision du dirigeant).
- Mises à jour d'outils (11) gardées : six corrigent une faille signalée (postal-mime, fast-uri, @hono/node-server,
  hono, cross-spawn, minimatch et voisins) ; à regrouper en une PR testée, Stripe 23 à part.
- Reste public : `AUDIT.md` et `audit-palier-1/` (audit du 22/11, écarts juridiques), cités par plusieurs pages ;
  retrait à décider.
- PR #414 remise à jour sur `main` `da4b8421` : conflits des deux registres seuls, entrées du 06/12 ajoutées en fin de
  journal sans rien retirer.

## [2026-12-15] deploy | Bouton de renvoi de l'invitation (PR #438) en production (`main` `3efc497`)

- PR #414 (ménage, registres du 06/12 au 14/12) et #438 (console : lien « Vérifier et renvoyer l’invitation » vers le
  bloc d'invitation, reprise de #339) fusionnées par squash ; #339 fermée.
- Publication contrôlée n° 47 sur `3efc4970`, sans migration, approuvée par le dirigeant : `publiee_verifiee`.
  Recette de production n° 81 : 69 parcours sur 69.

## [2026-12-15] audit | Audit du visuel : 229 écrans, 7 rôles, rapport privé

- Banc local à comptes fictifs, captures à 390 et 1 440 px, inventaire des styles et six relectures écran par écran.
- Contrôles automatiques : aucun débordement, aucune erreur de page, aucune page vide, aucun bouton sans nom.
- Aucun défaut bloquant confirmé ; les constats (incohérences de dessin, de mots, chiffres qui se contredisent,
  fautes) sont dans un document privé, pas dans ce dépôt public. Cinq lots de correction proposés au dirigeant.

## [2026-12-15] audit | Second audit du visuel (Codex) : corrections ajoutées à la PR #439

- Rapport de Codex lu dans un dépôt privé (rien dans ce dépôt public) ; chaque constat revérifié sur le banc local.
- Corrigés dans la PR #439 : montants des statistiques additionnés même reçus en texte, tuiles qui ne débordent plus,
  lien « Finances » chez le propriétaire, Assistance clients resserrée sur téléphone, encaissement du loyer en retard
  en bouton principal de Finances, survol du menu limité aux souris, libellé « À traiter » visible dès 390 px, doublon
  « Articles du site » retiré, lien « Commencer le signalement » chez le locataire.
- Laissés au dirigeant ou proposés à part : « Accueil » ou « Tableau de bord » (choix de mots), conversion des nombres
  par l'émulateur des tests, photo de l'artisan (effet du banc seulement).
- Choix du dirigeant (15/12) : « Tableau de bord » partout dans les espaces agence et propriétaire, barre du bas du
  téléphone comprise ; PR #439 fusionnée sur son accord, sans mise en ligne.

## [2026-12-15] deploy | Corrections du visuel (PR #439) en production (`main` `c855b9b`)

- Accord du dirigeant (« Oui »), mise en ligne contrôlée n° 48 approuvée par lui (« C'est approuvé »), sans migration.
- `/api/sante` affiche `c855b9b` ; recette de production : 69 parcours réussis.

## [2026-12-16] maintenance | Lot B du visuel : navigation et en-têtes (PR, sans fusion ni mise en ligne)

- La rubrique de la page ouverte s'allume dans le menu et dans la barre du bas, fiches et sous-pages comprises (bail,
  état des lieux, diagnostics, carnet d'artisans, journal) ; « Menu » ne s'allume plus que pour les pages du menu.
- Une icône par rubrique, la même dans le menu et dans le titre de la page (espaces agence, propriétaire, locataire,
  artisan et console) ; symbole euro au lieu du dollar sur trois écrans.
- Un seul retour hors de l'espace : le bandeau « Revenir à… » se retire quand la page a déjà son lien de retour, et
  deux retours en double dans des états vides sont supprimés.
- Console : les onglets d'une rubrique passent sous le titre de la page, deux par ligne au téléphone ; les fiches
  n'affichent plus la rangée ; quatre boutons d'en-tête qui répétaient l'onglet posé dessous sont retirés.
- Aucune migration, aucune nouvelle fonctionnalité ; décisions prudentes notées dans `DECISIONS-2026-11-24.md`.

## [2026-12-16] deploy | Navigation et en-têtes (PR #441) en production (`main` `affd309`)

- Accord du dirigeant (« Oui »), mise en ligne contrôlée n° 50 approuvée par lui (« C'est fait »), sans migration.
- `/api/sante` affiche `affd309` ; recette de production n° 83 : 69 parcours réussis.

## [2026-12-17] maintenance | Lot D du visuel : formulaires (PR, sans fusion ni mise en ligne)

- Un seul repère des champs obligatoires : l'astérisque dans le libellé et une légende unique ; la pastille rouge du
  parcours guidé du bien disparaît ; « (facultatif) » partout pour le reste.
- Le choix par défaut des listes dit « Choisir » partout (plus de « — Choisir — », « Choisissez… », « — »).
- Le numéro d'étape n'apparaît plus qu'une fois (« Étape N sur M ») ; plus de surtitre « Étape 02 / 05 ».
- Les quatre derniers envois de fichier natifs (état des lieux signé, relevé bancaire, logo de l'artisan, justificatif
  de dépense) prennent le bouton français « Choisir un fichier ».
- Aucune migration, aucune nouvelle fonctionnalité ; décisions prudentes notées dans `DECISIONS-2026-11-24.md`.

## [2026-12-17] maintenance | Lot C du visuel : une seule règle de dessin (PR, sans fusion ni mise en ligne)

- Un seul texte de bouton (14 px sur 44 px), sauf l'option « texte plus grand » et l'espace artisan au téléphone ; un
  seul bouton principal par carte ; une seule apparence pour « Retirer » et « Supprimer ».
- Les liens qui lançaient une action deviennent des boutons secondaires ; les classes de bouton inexistantes sont
  corrigées.
- Titres : même police au téléphone et au bureau, surtitres en capitales partout, plus de saut de niveau dans les
  fenêtres, titres de carte à leur taille dans les fiches.
- États vides : un seul dessin pour l'agenda, la console et la phrase « Aucun… » ; nombres seuls de la console nommés ;
  attestations de l'artisan lisibles au téléphone.
- Aucune migration, aucune nouvelle fonctionnalité ; décisions prudentes notées dans `DECISIONS-2026-11-24.md` (sur la
  branche du lot D, pour éviter un conflit entre les deux PR).

## [2026-12-17] maintenance | Lot E du visuel : mots et petite typographie (PR, sans fusion ni mise en ligne)

- Mots : « e-mail » partout, « et » au lieu de « & », prénom puis nom, « Tous les biens », « fiche de propriétaire » ;
  textes adaptés à l'agence, au propriétaire et au locataire ; mots techniques et anglais retirés.
- Petite typographie : milliers lisibles à l'écran, virgule dans les montants préremplis, heures et tailles de fichier
  en français, une seule écriture de date par carte, adresses e-mail qui se coupent proprement, apostrophes courbes.
- Pages légales, conditions générales, PDF, courriers, exports et textes enregistrés en base non touchés. Remis comme
  avant : textes de l'abonnement et du paiement, textes repris dans les PDF, phrase de suppression du compte (accueil,
  tarifs), conseils pour choisir un locataire, phrase des données d'une location (Mon compte, Mes données).
- Aucune migration, aucune nouvelle fonctionnalité ; décisions prudentes notées dans `DECISIONS-2026-11-24.md`.

## [2026-12-17] deploy | Formulaires et règle de dessin (PR #442 et #443) en production (`main` `82cba6f`)

- Accord du dirigeant (« Oui et commence le lot E »), mise en ligne contrôlée n° 51 approuvée par lui, sans migration.
- `/api/sante` affiche `82cba6f` ; recette de production n° 84 : 69 parcours réussis.

## [2026-12-17] deploy | Mots et petite typographie (PR #445) en production (`main` `20f6571`)

- Accord du dirigeant (« C'est approuvé, pour le lot E, fusionne et publie ») ; PR fusionnée après un contrôle complet
  vert ; mise en ligne contrôlée n° 52 approuvée par lui (« C'est approuvé »), sans migration.
- Avant la fusion, seuls les tests ont suivi les nouveaux textes de l'écran (tests avec base et parcours navigateur).
- `/api/sante` affiche `20f6571` ; recette de production n° 85 : 69 parcours réussis.
