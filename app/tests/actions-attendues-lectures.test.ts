import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { actionsAttendues, lireActionsAttendues } from "@/lib/actions-attendues";
import { chargerActionsDuJour, regrouperActionsDuJour } from "@/lib/actions-du-jour";
import { preparerVerificationsProprietaire } from "@/lib/verifications-proprietaire";

type Ligne = Record<string, unknown> & { id: string };
type Lecture = { table: string; count?: string; ordres: string[]; filtres: [string, string, unknown][]; plage?: [number, number] };
type Incident = "erreur" | "rejete" | "sans-compte" | "incomplete";
function client(tables: Record<string, Ligne[]>, incidents: Record<string, Incident> = {}, plafond = 1000) {
  const lectures: Lecture[] = [];
  const requete = (table: string, options?: { count?: string }) => {
    const lecture: Lecture = { table, count: options?.count, ordres: [], filtres: [] }; lectures.push(lecture);
    const q = {
      select(_colonnes: string, config?: { count?: string }) { lecture.count = config?.count; return q; },
      eq(c: string, v: unknown) { lecture.filtres.push(["eq", c, v]); return q; },
      is(c: string, v: unknown) { lecture.filtres.push(["is", c, v]); return q; },
      in(c: string, v: unknown[]) { lecture.filtres.push(["in", c, v]); return q; },
      or() { return q; },
      order(c: string) { lecture.ordres.push(c); return q; },
      range(debut: number, fin: number) { lecture.plage = [debut, fin]; return q; },
      then<R>(resolve: (r: { data: Ligne[] | null; error: { message: string } | null; count: number | null }) => R, reject?: (e: unknown) => R) {
        if (incidents[table] === "rejete") return Promise.reject(new Error("Transport interrompu")).then(resolve, reject);
        const lignes = (tables[table] ?? []).filter(l => lecture.filtres.every(([op, c, v]) => op === "in" ? (v as unknown[]).includes(l[c]) : l[c] === v))
          .sort((a, b) => a.id.localeCompare(b.id));
        const debut = lecture.plage?.[0] ?? 0, fin = Math.min((lecture.plage?.[1] ?? lignes.length) + 1, debut + plafond);
        return Promise.resolve({
          data: incidents[table] === "erreur" ? null : lignes.slice(debut, fin),
          error: incidents[table] === "erreur" ? { message: "Lecture refusée" } : null,
          count: lecture.count !== "exact" || incidents[table] === "sans-compte" ? null : lignes.length + (incidents[table] === "incomplete" ? 1 : 0),
        }).then(resolve, reject);
      },
    }; return q;
  };
  const db = { from: requete, rpc: (nom: string, _params: unknown, options?: { count?: string }) => requete(nom, options) } as unknown as SupabaseClient;
  return { db, lectures };
}
const ligne = (champs: Ligne): Ligne => ({ organization_id: "org", archived_at: null, ...champs });
const base = (): Record<string, Ligne[]> => ({
  baux: [ligne({ id: "bail", lot_id: "lot", etat: "actif", lot: { id: "lot", nom: "Logement", bien_id: "bien", bien: { id: "bien", nom: "Immeuble", type: "appartement", annee_construction: 2000 } } })],
  etats_des_lieux: [ligne({ id: "edl", bail_id: "bail", type: "entree", etat: "signe" })],
  appels_loyer: [ligne({ id: "appel", bail_id: "bail", montant_du: 600, date_echeance: "2026-10-01" })],
  encaissements: [ligne({ id: "encaissement", bail_id: "bail", montant: 600 })],
  diagnostics: [ligne({ id: "dpe", type: "dpe", lot_id: "lot", bien_id: null, date_expiration: "2030-01-01" }), ligne({ id: "erp", type: "erp", lot_id: null, bien_id: "bien", date_expiration: "2030-01-01" })],
  documents_a_renouveler: [], alerts: [], rapports_gestion: [],
});
const cles = (resultat: Awaited<ReturnType<typeof lireActionsAttendues>>) => resultat.actions.map(a => a.cle);
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-10-26T12:00:00Z")); });
afterEach(() => vi.useRealTimers());

describe("Actions attendues : ne rien déduire d'une lecture défaillante", () => {
  it("garde le retour tableau historique et une lecture détaillée sans erreur quand tout est vérifié", async () => {
    const { db } = client(base());
    expect(await actionsAttendues(db, "org")).toEqual([]);
    expect(await lireActionsAttendues(db, "org")).toEqual({ actions: [], erreurs: { baux: false, edls: false, appels: false, encaissements: false, diagnostics: false, pieces: false, revisions: false, assurances: false } });
  });

  it.each([
    ["restitutions", "appels"], ["baux", "baux"], ["etats_des_lieux", "edls"], ["appels_loyer", "appels"],
    ["encaissements", "encaissements"], ["diagnostics", "diagnostics"], ["documents_a_renouveler", "pieces"],
  ] as const)("signale l'échec de %s sans fabriquer d'action", async (table, erreur) => {
    const resultat = await lireActionsAttendues(client(base(), { [table]: "erreur" }).db, "org");
    expect(resultat.erreurs[erreur]).toBe(true); expect(resultat.actions).toEqual([]);
  });

  it.each(["erreur", "rejete", "sans-compte", "incomplete"] as const)("un paiement illisible (%s) ne devient jamais un loyer impayé", async incident => {
    const resultat = await lireActionsAttendues(client(base(), { encaissements: incident }).db, "org");
    expect(resultat.erreurs.encaissements).toBe(true); expect(cles(resultat)).not.toContain("impaye-bail");
  });

  it("conserve les catégories fiables lorsque les règlements sont indisponibles", async () => {
    const tables = base(); tables.etats_des_lieux = [];
    tables.documents_a_renouveler = [ligne({ id: "piece", titre: "Attestation", expire_le: "2026-10-01" })];
    const resultat = await lireActionsAttendues(client(tables, { encaissements: "erreur" }).db, "org", { racine: "/espace" });
    expect(cles(resultat)).toEqual(["edl-bail", "piece-piece"]);
    expect(resultat.actions.every(a => a.href.startsWith("/espace/org/"))).toBe(true);
  });

  it("signale un bail illisible tout en gardant les pièces de l'organisation vérifiées", async () => {
    const tables = base(); tables.documents_a_renouveler = [ligne({ id: "piece", titre: "Attestation", expire_le: "2026-10-01" })];
    const { db, lectures } = client(tables, { baux: "erreur" });
    const resultat = await lireActionsAttendues(db, "org");
    expect(resultat.erreurs.baux).toBe(true); expect(cles(resultat)).toEqual(["piece-piece"]);
    expect(lectures.map(l => l.table)).toEqual(["baux", "documents_a_renouveler"]);
  });

  it("ne réclame que le second bail lorsque le premier figure au décompte de départ", async () => {
    const tables = base();
    tables.encaissements = [];
    tables.baux.push({ ...tables.baux[0], id: "second" });
    tables.appels_loyer.push({ ...tables.appels_loyer[0], id: "second-appel", bail_id: "second" });
    tables.restitutions = [ligne({ id: "sortie", bail_id: "bail", statut: "finalise" })];
    const actions = cles(await lireActionsAttendues(client(tables).db, "org"));
    expect(actions.filter(cle => cle.startsWith("impaye-"))).toEqual(["impaye-second"]);
  });

  it("écarte le bail clôturé au décompte avant de lire ses anciennes échéances", async () => {
    const tables = base();
    tables.baux.push({ ...tables.baux[0], id: "clos", etat: "termine", date_fin: "2019-09-30" });
    tables.appels_loyer.push(ligne({ id: "ancien", bail_id: "clos", montant_du: 600.005, date_echeance: "2019-09-01" }));
    tables.encaissements = [ligne({ id: "ancien-reglement", bail_id: "clos", montant: 50.005 })];
    tables.restitutions = [ligne({ id: "sortie", bail_id: "clos", statut: "finalise" })];
    const { db, lectures } = client(tables);
    const resultat = await lireActionsAttendues(db, "org");
    expect(cles(resultat)).toEqual(["impaye-bail"]);
    expect(resultat.erreurs).toMatchObject({ appels: false, encaissements: false });
    for (const lecture of lectures.filter(l => ["appels_loyer", "encaissements"].includes(l.table))) {
      expect(lecture.filtres).toContainEqual(["in", "bail_id", ["bail"]]);
    }
  });

  it.each(["appels_loyer", "encaissements"] as const)("isole les montants illisibles de %s au bail concerné", async table => {
    const tables = base();
    tables.encaissements = [];
    tables.baux.push({ ...tables.baux[0], id: "clos", etat: "termine", date_fin: "2019-09-30" });
    tables.appels_loyer.push(ligne({ id: "ancien", bail_id: "clos", montant_du: 600, date_echeance: "2019-09-01" }));
    if (table === "appels_loyer") tables.appels_loyer[1].montant_du = 600.005;
    else tables.encaissements.push(ligne({ id: "ancien-reglement", bail_id: "clos", montant: 50.005 }));
    const resultat = await lireActionsAttendues(client(tables).db, "org");
    expect(cles(resultat)).toEqual(["impaye-bail"]);
    expect(resultat.erreurs[table === "appels_loyer" ? "appels" : "encaissements"]).toBe(true);
  });

  it("dit à la personne en agence qu’elle doit traiter le solde sans répéter la consigne sur la fiche", async () => {
    const tables = base();
    tables.baux[0] = { ...tables.baux[0], etat: "termine", date_fin: "2026-10-15" };
    tables.encaissements[0].montant = 500;
    const lire = (bailId?: string) => lireActionsAttendues(client(tables).db, "org", { bailId, racine: "/agence" });
    expect((await lire()).actions[0].detail).toMatch(/^100,00\s€ échus non couverts · À traiter par vous$/);
    expect((await lire("bail")).actions[0].detail).toMatch(/^100,00\s€ échus non couverts$/);
  });

  it("continue à montrer une dette réelle seulement lorsque les appels et règlements sont fiables", async () => {
    const tables = base(); tables.encaissements[0].montant = 500;
    const resultat = await lireActionsAttendues(client(tables).db, "org");
    expect(cles(resultat)).toEqual(["impaye-bail"]); expect(resultat.actions[0].detail).toContain("100,00");
    expect(Object.values(resultat.erreurs).some(Boolean)).toBe(false);
  });

  it("le solde échu d’un bail clôturé est une seule tâche, vers son dossier et avec le responsable", async () => {
    const tables = base();
    tables.baux[0] = { ...tables.baux[0], etat: "termine", date_fin: "2026-10-15" };
    tables.etats_des_lieux = [];
    tables.diagnostics = [];
    tables.encaissements[0].montant = 500;
    const { actions: attendues } = await lireActionsAttendues(client(tables).db, "org", { racine: "/espace" });
    expect(attendues).toEqual([expect.objectContaining({
      cle: "impaye-bail", titre: "Impayé d’un bail clôturé — Logement",
      detail: expect.stringMatching(/^100,00\s€ échus non couverts · À traiter par le bailleur$/),
      href: "/espace/org/baux/bail#loyers",
    })]);
    const plan = regrouperActionsDuJour({ orgId: "org", userId: "bailleur", portefeuille: null, attendues, alertes: [], rapports: [], racine: "/espace" });
    const verifications = preparerVerificationsProprietaire({
      actions: plan.surLesBaux, aujourdHui: "2026-10-26", loyersIndisponibles: false,
      lignesLoyers: [{ appel_id: "appel", bail_id: "bail", lot_nom: "Logement", locataire: "Essai", periode: "2026-10-01",
        date_echeance: "2026-10-01", montant_du: 600, montant_couvert: 500, non_recu_signale_le: null }],
    });
    expect(verifications.actions).toHaveLength(1);
    expect(verifications.actions[0].nature).toBe("Bail clôturé");
    expect(verifications.rappels.dus).toEqual([]);
    expect(verifications.total).toBe(1);
    expect(verifications.premiere).toEqual({ titre: "Impayé d’un bail clôturé — Logement", source: "action" });
  });

  it.each(["solde", "decompte", "plan", "portefeuille"])("l’impayé clôturé n’apparaît pas si le dossier est déjà traité ou hors périmètre (%s)", async situation => {
    const tables = base();
    tables.baux[0] = { ...tables.baux[0], etat: "termine", date_fin: "2026-10-15" };
    tables.encaissements[0].montant = situation === "solde" ? 600 : 500;
    if (situation === "decompte") tables.restitutions = [ligne({ id: "restitution", bail_id: "bail", statut: "finalise" })];
    if (situation === "plan") tables.plans_apurement = [ligne({ id: "plan", bail_id: "bail", etat: "actif" })];
    const resultat = await lireActionsAttendues(client(tables).db, "org", { portefeuille: situation === "portefeuille" ? new Set() : null });
    expect(resultat.actions).toEqual([]);
  });

  it("garde l’impayé courant si les plans d’apurement des baux clôturés n’ont pas pu être lus", async () => {
    const tables = base();
    tables.encaissements = [];
    tables.baux.push({ ...tables.baux[0], id: "clos", etat: "termine", date_fin: "2026-10-15" });
    tables.appels_loyer.push({ ...tables.appels_loyer[0], id: "clos-appel", bail_id: "clos" });
    const resultat = await lireActionsAttendues(client(tables, { plans_apurement: "rejete" }).db, "org");
    expect(resultat.erreurs.appels).toBe(true);
    expect(cles(resultat)).toEqual(["impaye-bail"]);
  });

  it("ne déduit pas des impayés l’aide réservée à un terme non échu", async () => {
    const tables = base();
    tables.appels_loyer = [
      { ...tables.appels_loyer[0], periode: "2026-10-01", montant_du: 1200 },
      { ...tables.appels_loyer[0], id: "nov", periode: "2026-11-01", date_echeance: "2026-11-01" },
    ];
    tables.encaissements = [{ ...tables.encaissements[0], montant: 210, mode: "caf", mois_caf: "2026-11-01" }];
    const resultat = await lireActionsAttendues(client(tables).db, "org");
    expect(cles(resultat)).toEqual(["impaye-bail"]);
    expect(resultat.actions[0].detail).toMatch(/1\s*200,00/);
  });

  it.each([
    ["2026-10-12", "2026-10-01"],
    ["2026-09-30", "2026-10-01"],
  ])("répartit le reliquat sur septembre quand le bail finit le %s et l’aide vise %s", async (fin, mois) => {
    const tables = base();
    tables.baux[0].date_fin = fin;
    tables.appels_loyer = [
      { ...tables.appels_loyer[0], periode: "2026-09-01", date_echeance: "2026-09-01" },
      { ...tables.appels_loyer[0], id: "oct", periode: "2026-10-01", date_echeance: "2026-10-01", montant_du: 100 },
    ];
    tables.encaissements[0] = { ...tables.encaissements[0], montant: 210, mode: "caf", mois_caf: mois };
    const resultat = await lireActionsAttendues(client(tables).db, "org");
    expect(cles(resultat)).toEqual(["impaye-bail"]);
    expect(resultat.actions[0].detail).toContain(fin.startsWith("2026-10") ? "490,00" : "390,00");
  });

  it.each(["NaN", "Infinity", "", -1, 0.004])("un ancien montant incohérent (%s) est aussi une incertitude", async montant => {
    const tables = base(); tables.encaissements[0].montant = montant;
    const resultat = await lireActionsAttendues(client(tables).db, "org");
    expect(resultat.erreurs.encaissements).toBe(true); expect(cles(resultat)).not.toContain("impaye-bail");
  });
});

describe("Actions attendues : bail repris en cours (décisions 2B et 3A du 22/11/2026)", () => {
  it("un bail repris en cours — date de bascule renseignée — ne se voit pas réclamer l'état des lieux d'entrée", async () => {
    const tables = base(); tables.etats_des_lieux = [];
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["edl-bail"]);
    tables.baux[0].loyers_suivis_depuis = "2026-10-01";
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual([]);
  });

  it("deux baux, un seul repris : seul l'autre garde son rappel d'état des lieux", async () => {
    const tables = base(); tables.etats_des_lieux = [];
    tables.baux[0].loyers_suivis_depuis = "2026-10-01";
    tables.baux.push({ ...tables.baux[0], id: "second", loyers_suivis_depuis: null });
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["edl-second"]);
  });

  it("un DPE classé G se signale, sans être critique, et dit ce qu'il empêche dans Thira", async () => {
    const tables = base();
    tables.diagnostics[0].classe_dpe = "G";
    const resultat = await lireActionsAttendues(client(tables).db, "org", { racine: "/espace" });
    expect(cles(resultat)).toEqual(["dpe-g-lot"]);
    expect(resultat.actions[0]).toMatchObject({
      titre: "DPE classé G — Logement",
      detail: "Un nouveau bail ne pourra pas être activé sur ce logement tant que son DPE reste classé G",
      href: "/espace/org/parc/bien/lots/lot#diagnostics",
      critique: false,
    });
  });

  it.each(["A", "F", null, undefined, "g"])("une autre classe (%s) ne signale rien", async classe => {
    const tables = base();
    tables.diagnostics[0].classe_dpe = classe as never;
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual([]);
  });

  it("un DPE classé G et expiré donne les deux rappels, chacun avec sa clé", async () => {
    const tables = base();
    tables.diagnostics[0].classe_dpe = "G"; tables.diagnostics[0].date_expiration = "2026-01-01";
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["dpe-lot", "dpe-g-lot"]);
  });

  it("sur la fiche d'un bail, le rappel ne répète pas le nom du lot", async () => {
    const tables = base();
    tables.diagnostics[0].classe_dpe = "G";
    const resultat = await lireActionsAttendues(client(tables).db, "org", { bailId: "bail" });
    expect(resultat.actions.map(a => a.titre)).toEqual(["DPE classé G"]);
  });

  it("la lecture des baux demande la date de bascule, celle des diagnostics la classe du DPE", () => {
    const source = readFileSync("src/lib/actions-attendues.ts", "utf8");
    expect(source).toContain('"id, etat, lot_id, chambre_id, loyers_suivis_depuis, date_debut, date_fin, revision_irl, locataire_principal, lot:lots(');
    expect(source).toContain('.select("id,type,lot_id,bien_id,date_realisation,date_expiration,classe_dpe", { count: "exact" })');
  });
});

describe("Actions attendues : pagination et périmètre", () => {
  it("lit le 1001e règlement et évite le faux euro impayé", async () => {
    const tables = base(); tables.appels_loyer[0].montant_du = 1001;
    tables.encaissements = Array.from({ length: 1001 }, (_, i) => ligne({ id: `e${String(i).padStart(4, "0")}`, bail_id: "bail", montant: 1 }));
    const { db, lectures } = client(tables, {}, 200);
    expect((await lireActionsAttendues(db, "org")).actions).toEqual([]);
    expect(lectures.filter(l => l.table === "encaissements").map(l => l.plage?.[0])).toEqual([0, 200, 400, 600, 800, 1000]);
    for (const lecture of lectures) { expect(lecture.count).toBe("exact"); expect(lecture.ordres.at(-1)).toBe("id"); }
  });

  it("lit les baux au-delà du plafond et borne chaque filtre IN à cent contrats", async () => {
    const tables = base(); tables.baux = Array.from({ length: 1001 }, (_, i) => ({ ...tables.baux[0], id: `b${String(i).padStart(4, "0")}` }));
    const { db, lectures } = client(tables, {}, 200);
    const resultat = await lireActionsAttendues(db, "org");
    expect(resultat.actions.filter(a => a.cle.startsWith("edl-"))).toHaveLength(1001);
    for (const lecture of lectures) {
      const filtre = lecture.filtres.find(([op, c]) => op === "in" && c === "bail_id");
      if (filtre) expect((filtre[2] as string[]).length).toBeLessThanOrEqual(100);
    }
  });

  it("lit aussi le dernier appel, le dernier diagnostic et toutes les pièces expirées", async () => {
    const tables = base();
    tables.appels_loyer = Array.from({ length: 1001 }, (_, i) => ligne({ id: `a${String(i).padStart(4, "0")}`, bail_id: "bail", montant_du: 1, date_echeance: "2026-10-01" }));
    tables.encaissements[0].montant = 1000;
    tables.diagnostics = Array.from({ length: 1000 }, (_, i) => ligne({ id: `d${String(i).padStart(4, "0")}`, type: "dpe", lot_id: `autre-${i}`, bien_id: null, date_expiration: "2030-01-01" }))
      .concat(tables.diagnostics.map(d => ({ ...d, id: `z-${d.id}` })));
    tables.documents_a_renouveler = Array.from({ length: 1001 }, (_, i) => ligne({ id: `p${String(i).padStart(4, "0")}`, titre: `Pièce ${i}`, expire_le: "2026-10-01" }));
    const resultat = await lireActionsAttendues(client(tables, {}, 200).db, "org");
    expect(resultat.actions[0].cle).toBe("impaye-bail"); expect(resultat.actions[0].detail).toContain("1,00");
    expect(resultat.actions.filter(a => a.cle.startsWith("piece-"))).toHaveLength(1001);
    expect(cles(resultat)).not.toContain("dpe-lot"); expect(cles(resultat)).not.toContain("erp-bien");
    expect(Object.values(resultat.erreurs).some(Boolean)).toBe(false);
  });

  it("un bail précis conserve son filtre et ne lit pas les pièces globales", async () => {
    const { db, lectures } = client(base());
    await lireActionsAttendues(db, "org", { bailId: "bail" });
    expect(lectures[0].filtres).toContainEqual(["eq", "id", "bail"]);
    expect(lectures.some(l => l.table === "documents_a_renouveler")).toBe(false);
    for (const lecture of lectures) expect(lecture.filtres).toContainEqual(["eq", "organization_id", "org"]);
  });

  it("colocation : deux baux de chambres d'un même lot ont des titres distincts (audit du 27/10, LAT-04)", async () => {
    const tables = base(); tables.etats_des_lieux = [];
    tables.baux = [
      { ...tables.baux[0], id: "jardin", chambre_id: "c-jardin" },
      { ...tables.baux[0], id: "rue", chambre_id: "c-rue" },
      { ...tables.baux[0], id: "entier", chambre_id: null },
    ];
    tables.lot_chambres = [ligne({ id: "c-jardin", nom: "Chambre Jardin" }), ligne({ id: "c-rue", nom: "Chambre Rue" })];
    const { db, lectures } = client(tables);
    const titres = (await lireActionsAttendues(db, "org")).actions.filter(a => a.cle.startsWith("edl-")).map(a => a.titre);
    expect(titres).toEqual([
      "État des lieux d’entrée à signer — Logement",
      "État des lieux d’entrée à signer — Logement · Chambre Jardin",
      "État des lieux d’entrée à signer — Logement · Chambre Rue",
    ]);
    expect(lectures.find(l => l.table === "lot_chambres")?.filtres).toContainEqual(["eq", "organization_id", "org"]);
    // Chambres illisibles : le lot reste le repère, sans incertitude sur les actions.
    const repli = await lireActionsAttendues(client(tables, { lot_chambres: "erreur" }).db, "org");
    expect(repli.actions.filter(a => a.cle.startsWith("edl-")).map(a => a.titre)).toEqual(Array(3).fill("État des lieux d’entrée à signer — Logement"));
    expect(Object.values(repli.erreurs).some(Boolean)).toBe(false);
  });

  it("écarte les baux extérieurs au portefeuille sans leur fabriquer de blocages", async () => {
    const { db, lectures } = client(base());
    expect((await lireActionsAttendues(db, "org", { portefeuille: new Set(["autre-lot"]) })).actions).toEqual([]);
    expect(lectures.some(l => l.table === "encaissements")).toBe(false);
  });
});

describe("Plan du jour : contrat d'incertitude des actions sur les baux", () => {
  it.each(["baux", "etats_des_lieux", "appels_loyer", "encaissements", "diagnostics", "documents_a_renouveler"])("remonte %s par erreurs.baux, sans faux impayé", async table => {
    const resultat = await chargerActionsDuJour(client(base(), { [table]: "erreur" }).db, "org", { userId: "moi", portefeuille: null });
    expect(resultat.erreurs).toEqual({ baux: true, alertes: false, rapports: false });
    expect(resultat.attendues).toEqual([]); expect(resultat.plan.total).toBe(0);
  });
});

// Audit palier 1 du 22/11/2026, P1-13 : rien ne rappelait la révision annuelle du loyer. Le rappel paraît à la date
// anniversaire d'un bail qui prévoit la révision, reste soixante jours, et s'efface dès que la révision est enregistrée.
// « Aujourd'hui » vaut le 26/10/2026 (horloge du fichier).
describe("Actions attendues : rappel de la révision annuelle du loyer (P1-13)", () => {
  const avecBail = (champs: Record<string, unknown>) => { const t = base(); Object.assign(t.baux[0], { date_debut: "2025-10-20", revision_irl: true, ...champs }); return t; };

  it("à la date anniversaire d'un bail révisable : un rappel non critique, qui mène au formulaire de révision", async () => {
    const { db, lectures } = client(avecBail({}));
    const resultat = await lireActionsAttendues(db, "org", { racine: "/espace" });
    expect(cles(resultat)).toEqual(["revision-bail"]);
    expect(resultat.actions[0]).toEqual({
      cle: "revision-bail",
      logementId: "lot",
      titre: "Révision annuelle du loyer possible — Logement",
      // Décisions du 24/11/2026 : le rappel affiche la date limite (Q23) et dit que le loyer révisé s'applique au premier
      // terme qui suit la demande (Q43) ; il ne dit plus « prend effet à la date de la demande ».
      detail: "Date de révision du 20/10/2026, à demander au plus tard le 19/10/2027 : le loyer révisé s’applique au premier terme qui suit la demande",
      href: "/espace/org/baux/bail#revision-loyer",
      critique: false,
    });
    expect(resultat.erreurs.revisions).toBe(false);
    // Les révisions ne sont relues que pour les baux concernés, dans leur espace.
    const lecture = lectures.find(l => l.table === "revisions_loyer");
    expect(lecture?.filtres).toEqual([["eq", "organization_id", "org"], ["in", "bail_id", ["bail"]]]);
  });

  it("sur la fiche du bail, le titre ne répète pas le logement", async () => {
    const resultat = await lireActionsAttendues(client(avecBail({})).db, "org", { bailId: "bail" });
    expect(resultat.actions.map(a => a.titre)).toEqual(["Révision annuelle du loyer possible"]);
  });

  it("la révision enregistrée depuis la date anniversaire efface le rappel ; celle de l'an dernier ne l'efface pas", async () => {
    const tables = avecBail({});
    tables.revisions_loyer = [ligne({ id: "r1", bail_id: "bail", date_effet: "2025-11-03" })];
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["revision-bail"]);
    tables.revisions_loyer.push(ligne({ id: "r2", bail_id: "bail", date_effet: "2026-10-20" }));
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual([]);
    // La révision d'un AUTRE bail ne compte pas.
    tables.revisions_loyer = [ligne({ id: "r3", bail_id: "autre", date_effet: "2026-10-22" })];
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["revision-bail"]);
  });

  it("le rappel reste soixante jours après la date anniversaire, pas un de plus — et rien n'est relu hors de cette fenêtre", async () => {
    // Du 27/08 au 26/10 : soixante jours.
    expect(cles(await lireActionsAttendues(client(avecBail({ date_debut: "2024-08-27" })).db, "org"))).toEqual(["revision-bail"]);
    const horsFenetre = client(avecBail({ date_debut: "2024-08-26" }));
    expect(cles(await lireActionsAttendues(horsFenetre.db, "org"))).toEqual([]);
    expect(horsFenetre.lectures.map(l => l.table)).not.toContain("revisions_loyer");
    // Le jour même de la date anniversaire.
    expect(cles(await lireActionsAttendues(client(avecBail({ date_debut: "2023-10-26" })).db, "org"))).toEqual(["revision-bail"]);
    // La veille : la date anniversaire retenue est celle de l'an dernier, loin hors de la fenêtre du premier rappel.
    // Décision Q23 du 24/11/2026 : ce jour-là est le DERNIER jour du délai d'un an (révision prévue le 27/10/2025, date
    // limite le 26/10/2026) ; ce n'est plus « aucun rappel » mais le second rappel, celui de la date limite.
    expect(cles(await lireActionsAttendues(client(avecBail({ date_debut: "2023-10-27" })).db, "org"))).toEqual(["revision-limite-bail"]);
    // Entre les deux fenêtres (date de révision il y a huit mois) : aucun rappel, rien n'est relu.
    const entreLesDeux = client(avecBail({ date_debut: "2024-03-01" }));
    expect(cles(await lireActionsAttendues(entreLesDeux.db, "org"))).toEqual([]);
    expect(entreLesDeux.lectures.map(l => l.table)).not.toContain("revisions_loyer");
  });

  // Décision Q23 du 24/11/2026 : « second rappel 30 jours avant » la date limite, au même endroit que le premier.
  describe("second rappel, trente jours avant la date limite (décision Q23 du 24/11)", () => {
    // Révision prévue le 26/11/2025, date limite le 25/11/2026 : trente jours après « aujourd'hui » (26/10/2026).
    const aTrenteJours = { date_debut: "2023-11-26" };

    it("paraît trente jours avant la date limite, pas trente et un, et jusqu'au dernier jour", async () => {
      const resultat = await lireActionsAttendues(client(avecBail(aTrenteJours)).db, "org", { racine: "/espace" });
      expect(resultat.actions).toEqual([{
        cle: "revision-limite-bail",
        logementId: "lot",
        titre: "Révision annuelle du loyer : date limite le 25/11/2026 — Logement",
        detail: "Révision prévue le 26/11/2025, pas encore demandée : passé le 25/11/2026, elle n’est plus possible pour cette année-là",
        href: "/espace/org/baux/bail#revision-loyer",
        critique: false,
        // « À faire » range par cette date : sans elle, la révision du dernier jour passait dans « À préparer ».
        echeance: "2026-11-25",
      }]);
      const tropTot = client(avecBail({ date_debut: "2023-11-27" }));
      expect(cles(await lireActionsAttendues(tropTot.db, "org"))).toEqual([]);
      expect(tropTot.lectures.map(l => l.table)).not.toContain("revisions_loyer");
    });

    it("s'efface dès que la révision de cette année-là est enregistrée ; celle d'une année d'avant ne l'efface pas", async () => {
      const tables = avecBail(aTrenteJours);
      tables.revisions_loyer = [ligne({ id: "r0", bail_id: "bail", date_effet: "2025-01-10" })];
      expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["revision-limite-bail"]);
      tables.revisions_loyer.push(ligne({ id: "r1", bail_id: "bail", date_effet: "2026-03-02" }));
      expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual([]);
    });

    it("même silence que le premier : bail en préavis, sans clause, DPE F ou G, lecture en échec", async () => {
      for (const champs of [{ etat: "preavis" }, { revision_irl: false }]) {
        expect(cles(await lireActionsAttendues(client(avecBail({ ...aTrenteJours, ...champs })).db, "org"))).toEqual([]);
      }
      const passoire = avecBail(aTrenteJours);
      passoire.diagnostics[0] = { ...passoire.diagnostics[0], classe_dpe: "G", date_realisation: "2024-05-01" };
      expect(cles(await lireActionsAttendues(client(passoire).db, "org")).filter(c => c.startsWith("revision-"))).toEqual([]);
      const illisible = await lireActionsAttendues(client(avecBail(aTrenteJours), { revisions_loyer: "erreur" }).db, "org");
      expect(illisible.erreurs.revisions).toBe(true);
      expect(cles(illisible)).toEqual([]);
    });

    it("même circuit que le premier : un item de « À faire », aucun e-mail, aucune écriture", async () => {
      const source = readFileSync("src/lib/actions-attendues.ts", "utf8");
      // La seule fonction de base appelée est une lecture (les pièces à renouveler).
      expect(source).not.toMatch(/notifications|envoyer|\.insert\(|\.update\(|\.delete\(/);
      expect(source.match(/\.rpc\("([a-z_]+)"/g)).toEqual(['.rpc("documents_a_renouveler"']);
      const { JOURS_SECOND_RAPPEL_REVISION } = await import("@/lib/actions-attendues");
      expect(JOURS_SECOND_RAPPEL_REVISION).toBe(30);
    });
  });

  it.each([
    ["avant la première date anniversaire", { date_debut: "2026-01-10" }],
    ["sans clause de révision", { revision_irl: false }],
    ["clause de révision inconnue", { revision_irl: null }],
    ["sans date d'entrée", { date_debut: null }],
    ["bail en préavis", { etat: "preavis" }],
  ])("pas de rappel : %s", async (_cas, champs) => {
    const { db, lectures } = client(avecBail(champs));
    expect(cles(await lireActionsAttendues(db, "org"))).toEqual([]);
    expect(lectures.map(l => l.table)).not.toContain("revisions_loyer");
  });

  it("pas de rappel quand la base refuserait la révision : dernier DPE du logement classé F ou G", async () => {
    for (const classe of ["F", "G"]) {
      const tables = avecBail({});
      tables.diagnostics[0] = { ...tables.diagnostics[0], classe_dpe: classe, date_realisation: "2024-05-01" };
      expect(cles(await lireActionsAttendues(client(tables).db, "org")).filter(c => c.startsWith("revision-")), classe).toEqual([]);
    }
    // Un DPE plus récent classé D remplace l'ancien classé F : le rappel revient. L'inverse le retire.
    const tables = avecBail({});
    tables.diagnostics[0] = { ...tables.diagnostics[0], classe_dpe: "F", date_realisation: "2020-05-01" };
    tables.diagnostics.push(ligne({ id: "dpe-recent", type: "dpe", lot_id: "lot", bien_id: null, date_expiration: "2035-01-01", date_realisation: "2025-05-01", classe_dpe: "D" }));
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toContain("revision-bail");
    tables.diagnostics[2].classe_dpe = "F"; tables.diagnostics[0].classe_dpe = "D";
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).not.toContain("revision-bail");
    // Le DPE d'un AUTRE logement ne compte pas.
    tables.diagnostics[2].lot_id = "autre-lot";
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toContain("revision-bail");
  });

  it.each(["erreur", "rejete", "sans-compte", "incomplete"] as const)("révisions illisibles (%s) : l'incertitude est dite, aucun rappel n'est supposé", async incident => {
    const resultat = await lireActionsAttendues(client(avecBail({}), { revisions_loyer: incident }).db, "org");
    expect(resultat.erreurs.revisions).toBe(true);
    expect(cles(resultat)).toEqual([]);
  });

  it("diagnostics illisibles : pas de rappel non plus (on ne sait pas si la base accepterait la révision)", async () => {
    const resultat = await lireActionsAttendues(client(avecBail({}), { diagnostics: "erreur" }).db, "org");
    expect(resultat.erreurs.diagnostics).toBe(true);
    expect(cles(resultat)).not.toContain("revision-bail");
  });

  it("rangé après ce qui fragilise le bail et la conformité, avant l'intendance des pièces ; hors portefeuille, rien", async () => {
    const tables = avecBail({}); tables.etats_des_lieux = [];
    tables.documents_a_renouveler = [ligne({ id: "piece", titre: "Attestation", expire_le: "2026-10-01" })];
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["edl-bail", "revision-bail", "piece-piece"]);
    const horsPortefeuille = await lireActionsAttendues(client(avecBail({})).db, "org", { portefeuille: new Set(["autre-lot"]) });
    expect(cles(horsPortefeuille)).toEqual([]);
  });

  it("l'ancre du rappel existe sur le formulaire de révision, et la fenêtre est celle annoncée", async () => {
    const formulaire = readFileSync("src/app/agence/[orgId]/baux/[bailId]/formulaire-loyers.tsx", "utf8");
    expect(formulaire).toContain('<div id="revision-loyer" className="scroll-mt-24');
    const { JOURS_RAPPEL_REVISION } = await import("@/lib/actions-attendues");
    expect(JOURS_RAPPEL_REVISION).toBe(60);
  });
});

describe("Actions attendues : attestation d’assurance du locataire absente (audit Thira du 10/12, ADM-05)", () => {
  const avecLocataire = () => {
    const tables = base();
    tables.baux[0].locataire_principal = "locataire";
    tables.bail_personnes = []; tables.document_liens = [];
    return tables;
  };
  const attestation = (id: string, personne: string, champs: Record<string, unknown> = {}) =>
    ligne({ id, entite: "personne", entite_id: personne, document: { type: "attestation_assurance", purged_at: null, ...champs } });

  it("un bail en cours sans attestation : un rappel non critique, qui mène à la fiche du locataire", async () => {
    const resultat = await lireActionsAttendues(client(avecLocataire()).db, "org", { racine: "/espace" });
    expect(cles(resultat)).toEqual(["assurance-bail"]);
    expect(resultat.actions[0]).toMatchObject({
      titre: "Attestation d’assurance du locataire absente — Logement",
      detail: "Aucune attestation n’est classée pour le locataire : à lui demander, puis à classer sur sa fiche",
      href: "/espace/org/personnes/locataire#pieces",
      critique: false,
    });
    expect(resultat.erreurs.assurances).toBe(false);
  });

  it("l'attestation du locataire principal efface le rappel ; une pièce purgée ou d'un autre type ne compte pas", async () => {
    const tables = avecLocataire();
    tables.document_liens = [attestation("lien", "locataire")];
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual([]);
    tables.document_liens = [attestation("purgee", "locataire", { purged_at: "2026-10-01T00:00:00Z" }), attestation("autre", "locataire", { type: "piece_identite" })];
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["assurance-bail"]);
  });

  it("colocation : l'attestation d'un colocataire présent suffit, celle d'un colocataire parti ou d'un garant non", async () => {
    const tables = avecLocataire();
    tables.document_liens = [attestation("lien-parti", "parti"), attestation("lien-garant", "garant")];
    tables.bail_personnes = [
      ligne({ id: "bp-parti", bail_id: "bail", person_id: "parti", role: "colocataire", date_depart: "2026-09-30" }),
      ligne({ id: "bp-garant", bail_id: "bail", person_id: "garant", role: "garant", date_depart: null }),
    ];
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["assurance-bail"]);
    tables.bail_personnes.push(ligne({ id: "bp-present", bail_id: "bail", person_id: "present", role: "colocataire", date_depart: null }));
    tables.document_liens.push(attestation("lien-present", "present"));
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual([]);
  });

  it("en préavis aussi ; pas sur un bail clôturé, ni sans locataire principal connu", async () => {
    const tables = avecLocataire();
    tables.baux[0].etat = "preavis";
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["assurance-bail"]);
    tables.baux[0].etat = "termine";
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual([]);
    tables.baux[0].etat = "actif"; tables.baux[0].locataire_principal = null;
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual([]);
  });

  it.each(["bail_personnes", "document_liens"] as const)("une lecture en échec (%s) ne fabrique pas d'absence", async table => {
    const resultat = await lireActionsAttendues(client(avecLocataire(), { [table]: "erreur" }).db, "org");
    expect(resultat.erreurs.assurances).toBe(true);
    expect(cles(resultat)).toEqual([]);
  });

  it("rangé après la conformité, avant la révision et les pièces ; sur la fiche du bail, sans répéter le logement", async () => {
    const tables = avecLocataire(); tables.diagnostics[0].classe_dpe = "G";
    tables.documents_a_renouveler = [ligne({ id: "piece", titre: "Attestation", expire_le: "2026-10-01" })];
    expect(cles(await lireActionsAttendues(client(tables).db, "org"))).toEqual(["dpe-g-lot", "assurance-bail", "piece-piece"]);
    const fiche = await lireActionsAttendues(client(tables).db, "org", { bailId: "bail" });
    expect(fiche.actions.map(a => a.titre)).toEqual(["DPE classé G", "Attestation d’assurance du locataire absente"]);
  });
});
