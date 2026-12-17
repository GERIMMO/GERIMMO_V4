import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { baseSimulee, type BaseSimulee } from "./fixtures/base-simulee";

const banc = vi.hoisted(() => ({ db: null as BaseSimulee | null, proprietaire: true, traversee: false }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({ supabase: banc.db!.client, estProprietaire: banc.proprietaire, traverseeLectureSeule: banc.traversee }),
}));
vi.mock("@/app/actions/lmnp", () => ({ enregistrerImmobilisationLmnp: async () => ({}), retirerImmobilisationLmnp: async () => ({}), classerDepenseLmnp: async () => ({}), enregistrerReportsLmnp: async () => ({}), enregistrerChargeActiviteLmnp: async () => ({}), retirerChargeActiviteLmnp: async () => ({}), enregistrerConventionJoursLmnp: async () => ({}) }));
vi.mock("@/components/lmnp/repere-micro-bic", async importOriginal => {
  const actual = await importOriginal<typeof import("@/components/lmnp/repere-micro-bic")>();
  return { RepereMicroBic: vi.fn(actual.RepereMicroBic) };
});
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("introuvable"); } }));

import { RepereMicroBic } from "@/components/lmnp/repere-micro-bic";
import PageLmnp from "@/app/agence/[orgId]/comptabilite/lmnp/page";
import { GET as exporterLmnp } from "@/app/agence/[orgId]/comptabilite/lmnp/export/route";

const org = { organization_id: "parc" };
const autre = { organization_id: "autre" };
const appels = (o: Record<string, string>, bail: string) => Array.from({ length: 12 }, (_, i) => ({ ...o, id: `${bail}-${i}`, bail_id: bail, periode: `2026-${String(i + 1).padStart(2, "0")}-01`, montant_du: "650.00" }));

beforeEach(() => {
  banc.proprietaire = true; banc.traversee = false;
  banc.db = baseSimulee({
    detentions: [
      { ...org, person_id: "p1", lot_id: "L1", quote_part: 100, date_debut: "2025-01-01", date_fin: null },
      { ...autre, person_id: "p9", lot_id: "L9", quote_part: 100, date_debut: "2025-01-01", date_fin: null },
    ],
    persons: [{ ...org, id: "p1", nom: "Claire Fictive", qualite: "Personne physique" }, { ...autre, id: "p9", nom: "Autre espace", qualite: null }],
    lots: [{ ...org, id: "L1", nom: "Studio du Verger", bien_id: "B1", meuble: true }, { ...autre, id: "L9", nom: "Lot étranger", bien_id: "B9", meuble: true }],
    fiscal_exercices_lots: [{ ...org, lot_id: "L1", annee: 2026, version: 1, periodes: [{ debut: "2026-01-01", fin: "2026-12-31", regime: "meuble", quote_part: 100 }] }],
    baux: [{ ...org, id: "bail1", lot_id: "L1", date_fin: null, loyers_suivis_depuis: null }, { ...autre, id: "bail9", lot_id: "L9", date_fin: null, loyers_suivis_depuis: null }],
    fiscal_profils_detenteurs: [{ ...org, person_id: "p1", annee: 2026, version: 1, imposition: "ir", location_meublee: "reel" }],
    lmnp_classements_ecritures: [],
    appels_loyer: [...appels(org, "bail1"), ...appels(autre, "bail9")],
    journal_par_bien: [
      { ...org, id: "e1", lot_id: "L1", bien_id: "B1", categorie: "assurance", sens: "depense", montant: "180.00", date_piece: "2026-02-01", contre_ecriture_de: null, libelle: "Assurance PNO" },
      { ...org, id: "e2", lot_id: "L1", bien_id: "B1", categorie: "taxe_fonciere", sens: "depense", montant: "900.00", date_piece: "2026-10-15", contre_ecriture_de: null, libelle: "Taxe foncière" },
      { ...org, id: "e3", lot_id: "L1", bien_id: "B1", categorie: "travaux", sens: "depense", montant: "2400.00", date_piece: "2026-05-02", contre_ecriture_de: null, libelle: "Remplacement chauffe-eau" },
      { ...autre, id: "e9", lot_id: "L9", bien_id: "B9", categorie: "assurance", sens: "depense", montant: "999.00", date_piece: "2026-02-01", contre_ecriture_de: null, libelle: "Étrangère" },
    ],
    lmnp_immobilisations: [
      { ...org, id: "11111111-1111-4111-8111-111111111111", person_id: "p1", lot_id: "L1", nature: "mobilier", libelle: "Mobilier du studio", valeur_cents: 500_000, acquis_le: "2025-12-20", mise_en_service: "2026-01-01", duree_annees: "10.00", sortie_le: null, retiree_le: null },
      { ...org, id: "22222222-2222-4222-8222-222222222222", person_id: "p1", lot_id: "L1", nature: "structure", libelle: "Bâti", valeur_cents: 9_000_000, acquis_le: "2025-12-20", mise_en_service: "2026-01-01", duree_annees: "30.00", sortie_le: null, retiree_le: null },
      { ...org, id: "33333333-3333-4333-8333-333333333333", person_id: "p1", lot_id: "L1", nature: "mobilier", libelle: "Retiré par erreur", valeur_cents: 100_000, acquis_le: "2026-01-01", mise_en_service: "2026-01-01", duree_annees: "5.00", sortie_le: null, retiree_le: "2026-11-01T10:00:00Z" },
    ],
  });
});

const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/[\s  ]+/g, " ");
const rendre = async (recherche: Record<string, string> = { annee: "2026" }) =>
  texte(renderToStaticMarkup(await PageLmnp({ params: Promise.resolve({ orgId: "parc" }), searchParams: Promise.resolve(recherche) })));

it("calcule le résultat de l'année depuis les appels, le livre et le registre, sans les données d'un autre espace", async () => {
  const t = await rendre();
  expect(t).toContain("Résultat estimé 2026 · Claire Fictive");
  expect(t).toMatch(/Loyers acquis de l’année \(appels, provisions de charges comprises\) 7 800,00 €/);
  expect(t).toMatch(/Charges du bien relevées dans le livre 1 080,00 €/);
  expect(t).toMatch(/Amortissements de l['’]année 3 500,00 €/);
  expect(t).toMatch(/Amortissement déduit 3 500,00 €/);
  expect(t).toMatch(/Bénéfice imposable estimé 3 220,00 €/);
  expect(t).toMatch(/Prélèvements sociaux estimés \(18,6 %\) 598,92 €/);
  // 30/11 (expert-comptable, point 2 b, relu au BOFiP) : plafond global, et part de loyer du terrain non retirée, dite telle quelle.
  expect(t).toContain("appliqué à l’ensemble de vos logements meublés retenus, et non logement par logement (BOFiP, BOI-BIC-AMT-20-40-10-20, § 100)");
  expect(t).toContain("Thira compte tous les loyers, sans retirer de part pour le terrain, qui ne s’amortit pas — point à vérifier avec votre comptable.");
  expect(t).not.toContain("logement par logement, il peut différer");
  expect(t).not.toContain("Lot étranger");
  expect(t).not.toContain("999,00");
});

it("les travaux restent à classer, l'élément retiré n'est pas compté, le registre montre la dotation", async () => {
  const t = await rendre();
  expect(t).toMatch(/Dépenses non comptées, à classer ou à répartir \(1\)/);
  expect(t).toMatch(/Compter en charge/);
  expect(t).toContain("Remplacement chauffe-eau");
  expect(t).not.toContain("Retiré par erreur");
  expect(t).toMatch(/Mobilier du studio Studio du Verger 5 000,00 € 01\/01\/2026 10 ans 500,00 € 4 500,00 €/);
});

// Essai navigateur du 29/11 (téléphone 390 px) : dès qu'une ligne figurait au registre, tout l'écran glissait de côté
// (560 px). Le libellé « Actions », réservé aux lecteurs d'écran, est en position absolue : hors d'un conteneur `relative`,
// il échappe au défilement horizontal du tableau. Chaque tableau qui défile porte donc aussi `relative`.
it("les tableaux du registre défilent dans un conteneur positionné, qui retient le libellé réservé aux lecteurs d'écran", async () => {
  const html = renderToStaticMarkup(await PageLmnp({ params: Promise.resolve({ orgId: "parc" }), searchParams: Promise.resolve({ annee: "2026" }) }));
  const tableaux = html.match(/<div class="[^"]*"><table/g) ?? [];
  expect(tableaux.length).toBeGreaterThanOrEqual(1);
  for (const conteneur of tableaux) { expect(conteneur).toContain("overflow-x-auto"); expect(conteneur).toMatch(/class="(?:[^"]* )?relative(?: [^"]*)?"/); }
  expect(html).toMatch(/<span class="sr-only">Actions<\/span>/);
  // Sur téléphone, l'écran dit que le tableau continue vers la droite.
  expect(html).toMatch(/<p class="[^"]*sm:hidden[^"]*">Faites glisser le tableau vers la gauche pour voir la durée, la dotation, la valeur nette et le bouton « Retirer »\.<\/p>/);
});

it("comparaison micro-BIC avec le seuil daté", async () => {
  const t = await rendre({ annee: "2026" });
  expect(RepereMicroBic).toHaveBeenCalledWith(expect.objectContaining({ annee: 2026, seuil: 83_600, baseImposableCents: 390_000 }), undefined);
  expect(t).toMatch(/Pour 2026, comparez vos deux années de recettes HT à 83 600,00 €/);
  expect(t).toContain("Le plafond reste à vérifier");
  expect(t).not.toContain("la base indicative");
});

// Décompte des jours (30/11/2026) : enregistré par détenteur, il ne se choisit plus à l'affichage. Un meuble de 3 600 € sur
// dix ans mis en service le 15 mars donne 286 € la première année sur 360 jours (286/360), 288 € en jours exacts (292/365).
const MEUBLE_DE_MARS = { ...org, id: "44444444-4444-4444-8444-444444444444", person_id: "p1", lot_id: "L1", nature: "mobilier", libelle: "Canapé de mars", valeur_cents: 360_000, acquis_le: "2026-03-10", mise_en_service: "2026-03-15", duree_annees: "10.00", sortie_le: null, retiree_le: null };
const LIGNE_MARS = (dotation: string) => new RegExp(`Canapé de mars Studio du Verger 3 600,00 € 15/03/2026 10 ans ${dotation} €`);

it("aucun décompte enregistré : année de 360 jours, dit comme un défaut ; le paramètre de l'adresse ne décide plus", async () => {
  banc.db!.tables.lmnp_immobilisations.push(MEUBLE_DE_MARS);
  // Le décompte d'un autre espace ou d'un autre propriétaire ne sert jamais.
  banc.db!.tables.lmnp_conventions_jours = [{ ...autre, person_id: "p1", version: 3, convention: "jours_exacts", cree_le: "2026-11-01T10:00:00Z" }, { ...org, person_id: "p9", version: 1, convention: "jours_exacts", cree_le: "2026-11-01T10:00:00Z" }];
  const recherches: Record<string, string>[] = [{ annee: "2026" }, { annee: "2026", jours: "exacts" }];
  for (const recherche of recherches) {
    const t = await rendre(recherche);
    expect(t).toMatch(LIGNE_MARS("286,00"));
    expect(t).toContain("Décompte des jours de votre plan : année de 360 jours (mois de 30 jours) — appliqué par défaut, pas encore enregistré.");
    expect(t).toContain("Enregistrer ce décompte");
    expect(t).toMatch(/Amortissements de l['’]année 3 786,00 €/);
  }
  const html = renderToStaticMarkup(await PageLmnp({ params: Promise.resolve({ orgId: "parc" }), searchParams: Promise.resolve({ annee: "2026" }) }));
  // Le formulaire d'affichage ne porte plus le choix du décompte ; le lien d'export non plus.
  expect(html).not.toMatch(/<form method="get"[^>]*>(?:(?!<\/form>)[\s\S])*name="jours"/);
  expect(html).toMatch(/comptabilite\/lmnp\/export\?annee=2026&amp;personne=p1"/);
  expect(html).toMatch(/<select name="jours"[^>]*>\s*<option value="360" selected="">Année de 360 jours<\/option><option value="exacts">Jours exacts<\/option>/);
  // L'export dit que ce décompte n'est qu'appliqué par défaut.
  expect(await (await exporter()).text()).toContain('"Décompte des jours";"Année de 360 jours (par défaut, non enregistré)"');
});

it("décompte enregistré : la dernière version décide, à l'écran comme dans l'export", async () => {
  banc.db!.tables.lmnp_immobilisations.push(MEUBLE_DE_MARS);
  banc.db!.tables.lmnp_conventions_jours = [
    { ...org, person_id: "p1", version: 1, convention: "annee_360", cree_le: "2026-11-29T09:00:00Z" },
    { ...org, person_id: "p1", version: 2, convention: "jours_exacts", cree_le: "2026-11-30T09:30:00Z" },
  ];
  const t = await rendre();
  expect(t).toMatch(LIGNE_MARS("288,00"));
  // Le résultat de l'année suit le même décompte que le registre (3 500 € + 288 €), pas le défaut.
  expect(t).toMatch(/Amortissements de l['’]année 3 788,00 €/);
  expect(t).toMatch(/Amortissement déduit 3 788,00 €/);
  expect(t).toContain("Décompte des jours de votre plan : jours exacts (365 ou 366 jours), enregistré le 30/11/2026.");
  expect(t).toContain("Changer le décompte");
  expect(t).toContain("Si vous reprenez un plan d’amortissement existant, gardez le sien : en changer modifie la dotation de la première et de la dernière année de chaque élément, y compris pour des années déjà déclarées");
  expect(t).toContain("Le texte fiscal compte le temps en jours sans imposer l’un ou l’autre décompte (BOFiP, BOI-BIC-AMT-20-10)");
  expect(t).toContain("Thira garde la date et l’auteur de chaque changement.");
  expect(t).not.toMatch(/recalcule toutes les annuités|conservé dans l'historique|Les deux décomptes sont admis/);
  const csv = await (await exporter("annee=2026&personne=p1&jours=360")).text();
  expect(csv).toContain('"Décompte des jours";"Jours exacts"');
  expect(csv).toContain('"Canapé de mars";"Mobilier et équipement";"Studio du Verger";3600,00;10/03/2026;15/03/2026;10;288,00;');
  // Retour à 360 jours dans une troisième version : l'écran et l'export suivent.
  banc.db!.tables.lmnp_conventions_jours.push({ ...org, person_id: "p1", version: 3, convention: "annee_360", cree_le: "2026-12-01T08:00:00Z" });
  const apres = await rendre();
  expect(apres).toMatch(LIGNE_MARS("286,00"));
  expect(apres).toMatch(/Amortissements de l['’]année 3 786,00 €/);
  expect(await (await exporter()).text()).toContain('"Décompte des jours";"Année de 360 jours"');
});

it("décompte illisible ou inattendu : aucun montant à l'écran, aucun export", async () => {
  const tables = banc.db!.tables;
  banc.db = baseSimulee(tables, { lecturesEnErreur: { lmnp_conventions_jours: "panne" } });
  let t = await rendre();
  expect(t).toContain("Impossible de lire le décompte des jours enregistré. Rechargez la page.");
  expect(t).not.toMatch(/Bénéfice imposable|Amortissements de l'année/);
  expect((await exporter()).status).toBe(503);
  banc.db = baseSimulee({ ...tables, lmnp_conventions_jours: [{ ...org, person_id: "p1", version: 1, convention: "trente_jours", cree_le: "2026-11-30T09:30:00Z" }] });
  t = await rendre();
  expect(t).toContain("Impossible de lire le décompte des jours enregistré. Rechargez la page.");
  expect(t).not.toMatch(/Bénéfice imposable/);
  expect((await exporter()).status).toBe(503);
});

it("date d'enregistrement : au jour de Paris, pas au jour UTC", async () => {
  // Enregistré le 30/11 à 23 h 30 UTC : il est déjà le 1er décembre à Paris.
  banc.db!.tables.lmnp_conventions_jours = [{ ...org, person_id: "p1", version: 1, convention: "annee_360", cree_le: "2026-11-30T23:30:00Z" }];
  expect(await rendre()).toContain("année de 360 jours (mois de 30 jours), enregistré le 01/12/2026.");
});

it("le formulaire du décompte reste monté par personne ; seul son sélecteur se remonte après un enregistrement", async () => {
  // Relecture indépendante du 30/11 : avec une clé de formulaire qui changeait à chaque enregistrement, le message de
  // confirmation disparaissait avant d'être vu. Vérifié au navigateur ; ce test garde la construction.
  const { readFileSync } = await import("node:fs");
  const page = readFileSync("src/app/agence/[orgId]/comptabilite/lmnp/page.tsx", "utf8"), composant = readFileSync("src/components/lmnp/formulaires-registre.tsx", "utf8");
  expect(page).toContain('<FormulaireConventionJours key={personne.id} version={`${convention}:${conventionLue.enregistreeLe ?? ""}`}');
  expect(composant).toContain('<select key={version} name="jours"');
  expect(composant).not.toMatch(/<form[^>]*key=/);
});

it("en supervision, le décompte se lit mais ne se change pas", async () => {
  banc.traversee = true;
  const html = renderToStaticMarkup(await PageLmnp({ params: Promise.resolve({ orgId: "parc" }), searchParams: Promise.resolve({ annee: "2026" }) }));
  expect(html).toMatch(/aria-label="Décompte des jours"[^>]*><fieldset disabled=""/);
});

it("une lecture en échec n'affiche aucun montant", async () => {
  banc.db = baseSimulee({ detentions: [{ ...org, person_id: "p1", lot_id: "L1", quote_part: 100, date_debut: "2025-01-01", date_fin: null }], persons: [{ ...org, id: "p1", nom: "Claire Fictive", qualite: null }], lots: [] }, { lecturesEnErreur: { appels_loyer: "panne", baux: "panne" } });
  const t = await rendre();
  expect(t).toMatch(/Impossible de lire les baux/);
  expect(t).not.toMatch(/Bénéfice imposable/);
});

it("réservé au propriétaire direct ; en supervision, la saisie est fermée", async () => {
  banc.proprietaire = false;
  await expect(rendre()).rejects.toThrow("introuvable");
  banc.proprietaire = true; banc.traversee = true;
  const html = renderToStaticMarkup(await PageLmnp({ params: Promise.resolve({ orgId: "parc" }), searchParams: Promise.resolve({ annee: "2026" }) }));
  expect(html).toMatch(/<fieldset disabled=""/);
});

it("une société n'est pas calculée en LMNP", async () => {
  banc.db!.tables.persons[0].qualite = "SCI";
  const t = await rendre();
  expect(t).toMatch(/est une société, ou relève de l’impôt sur les sociétés/);
  expect(t).not.toMatch(/Bénéfice imposable/);
});

it("profil au micro-BIC : le calcul est présenté comme une simulation", async () => {
  banc.db!.tables.fiscal_profils_detenteurs[0].location_meublee = "micro";
  expect(await rendre()).toMatch(/indique le micro-BIC pour 2026 : ce calcul au réel est une simulation/);
});

it("reprend les recettes suivies des deux exercices et signale un profil micro à vérifier", async () => {
  const tables = banc.db!.tables;
  tables.fiscal_profils_detenteurs[0].location_meublee = "micro";
  tables.detentions[0].date_debut = "2024-01-01";
  for (const [annee, montant] of [[2024, 90_000], [2025, 95_000]]) {
    tables.fiscal_exercices_lots.push({ ...org, lot_id: "L1", annee, version: 1, periodes: [{ debut: `${annee}-01-01`, fin: `${annee}-12-31`, regime: "meuble", quote_part: 100 }] });
    tables.appels_loyer.push({ ...org, id: `annee-${annee}`, bail_id: "bail1", periode: `${annee}-01-01`, montant_du: montant });
  }
  const rendu = await rendre();
  expect(RepereMicroBic).toHaveBeenLastCalledWith(expect.objectContaining({
    recettesConnues: { precedente: 95_000, avantDerniere: 90_000 }, profilMicro: true,
  }), undefined);
  expect(rendu).toMatch(/votre profil fiscal indique le micro-BIC.*vérifiez/i);
  expect(rendu).toMatch(/15 000,00 €.*meublés de tourisme non classés/i);
});

it("pas de stock d'amortissement fantôme : sans années au réel connues, le calcul part de l'année affichée", async () => {
  banc.db!.tables.lmnp_immobilisations[1].mise_en_service = "2018-01-01";
  banc.db!.tables.lmnp_immobilisations[1].acquis_le = "2018-01-01";
  const t = await rendre();
  expect(t).toMatch(/Calcul depuis 2026/);
  expect(t).toMatch(/Amortissement différé, reporté sans limite de durée 0,00 €/);
  expect(t).toMatch(/Bénéfice imposable estimé 3 220,00 €/);
});

it("frais de l'activité et reports d'avant Thira entrent dans le calcul de l'année", async () => {
  banc.db!.tables.lmnp_charges_activite = [{ ...org, id: "c1", person_id: "p1", annee: 2026, libelle: "Honoraires du comptable", montant_cents: 48_000, retiree_le: null }];
  banc.db!.tables.lmnp_reports_initiaux = [{ ...org, person_id: "p1", annee: 2026, version: 1, amortissements_differes_cents: 100_000, deficits: [{ annee: 2020, montant_cents: 30_000 }], justification: "Liasse 2031 de 2025" }];
  const t = await rendre();
  // Plafond 6 720 ; 3 500 de l'année + 1 000 reportés = 4 500 déduits ; 7 800 − 1 080 − 480 − 4 500 = 1 740 ; déficit 2020 imputé (300).
  expect(t).toMatch(/Frais liés à l['’]activité \(comptable, CFE…\) 480,00 €/);
  expect(t).toMatch(/Amortissement déduit 4 500,00 €/);
  expect(t).toMatch(/Déficits antérieurs imputés 300,00 €/);
  expect(t).toMatch(/Bénéfice imposable estimé 1 440,00 €/);
  expect(t).toMatch(/avec vos reports au 1er janvier 2026/);
  expect(t).toContain("Honoraires du comptable");
});

const exporter = (q = "annee=2026&personne=p1") => exporterLmnp(new Request(`https://gerimmo.test/espace/parc/comptabilite/lmnp/export?${q}`), { params: Promise.resolve({ orgId: "parc" }) });

it("l'export CSV donne les chiffres de l'écran, neutralise les formules, et reste fermé en supervision", async () => {
  banc.db!.tables.lmnp_immobilisations[0].libelle = "=HYPERLINK(\"http://x\")";
  const reponse = await exporter();
  expect(reponse.status).toBe(200);
  expect(reponse.headers.get("content-type")).toMatch(/text\/csv/);
  const octets = new Uint8Array(await reponse.clone().arrayBuffer());
  expect([...octets.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const csv = await reponse.text();
  expect(csv).toContain('"Loyers acquis (appels de l\'année, provisions de charges comprises)";7800,00');
  expect(csv).toContain('"Amortissement déduit";3500,00');
  expect(csv).toContain('"Bénéfice imposable estimé";3220,00');
  expect(csv).toContain(`"'=HYPERLINK(""http://x"")";"Mobilier et équipement";"Studio du Verger";5000,00;20/12/2025;01/01/2026;10;500,00;4500,00;`);
  expect(csv).not.toContain("Lot étranger");
  // Bâti acquis le 20/12/2025, en service le 01/01/2026 : présent au 1er janvier, sans amortissement avant 2026.
  expect(csv).toContain('"Constructions";90000,00;0,00;0,00;90000,00;0,00;3000,00;0,00;3000,00');
  banc.traversee = true;
  expect((await exporter()).status).toBe(403);
  banc.traversee = false; banc.proprietaire = false;
  expect((await exporter()).status).toBe(403);
});

it("export : propriétaire d'un autre espace introuvable, société refusée", async () => {
  expect((await exporter("annee=2026&personne=p9")).status).toBe(404);
  banc.db!.tables.persons[0].qualite = "SCI";
  expect((await exporter()).status).toBe(409);
});

it("reprise d'un bail en novembre 2025 : 2025 incomplète n'entre pas dans le calcul, aucun report fantôme", async () => {
  const tables = banc.db!.tables;
  tables.baux[0].loyers_suivis_depuis = "2025-11-01";
  tables.appels_loyer.push(...["2025-11-01", "2025-12-01"].map((periode, i) => ({ ...org, id: `rep-${i}`, bail_id: "bail1", periode, montant_du: "650.00" })));
  tables.fiscal_profils_detenteurs.push({ ...org, person_id: "p1", annee: 2025, version: 1, imposition: "ir", location_meublee: "reel" });
  tables.fiscal_exercices_lots.push({ ...org, lot_id: "L1", annee: 2025, version: 1, periodes: [{ debut: "2025-01-01", fin: "2025-12-31", regime: "meuble", quote_part: 100 }] });
  for (const i of [0, 1]) { tables.lmnp_immobilisations[i].mise_en_service = "2024-01-01"; tables.lmnp_immobilisations[i].acquis_le = "2024-01-01"; }
  const t = await rendre();
  expect(t).toMatch(/Calcul depuis 2026/);
  expect(t).toMatch(/Amortissement déduit 3 500,00 €/);
  expect(t).toMatch(/Bénéfice imposable estimé 3 220,00 €/);
});

it("indivision : résultat de l'indivision signalé, sans estimation de prélèvements ni comparaison micro", async () => {
  banc.db!.tables.persons[0].qualite = "Indivision (personnes physiques)";
  const t = await rendre();
  expect(t).toMatch(/ce résultat est celui de l’indivision/);
  expect(t).not.toMatch(/Prélèvements sociaux estimés/);
  expect(t).not.toContain("Vérifier le plafond du micro-BIC");
});
