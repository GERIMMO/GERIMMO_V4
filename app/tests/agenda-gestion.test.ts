import { beforeEach, describe, expect, it, vi } from "vitest";
import { minuitParis, semaineAgenda, pageAgenda, vueAgenda } from "@/lib/agenda-gestion";
import { chargerAgendaGestion } from "@/app/actions/agenda-gestion";
import { PortefeuilleIndisponible } from "@/lib/portefeuille";
import { construireEcheances } from "@/lib/echeances-agenda";
const mocks = vi.hoisted(() => ({ acces: vi.fn(), portefeuille: vi.fn(), echeances: vi.fn(), rappels: vi.fn() }));
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: mocks.acces }));
vi.mock("@/lib/portefeuille", () => ({ lotsDuPortefeuille: mocks.portefeuille, PortefeuilleIndisponible: class extends Set {} }));
// Audit du 10/12 (ADM-04) : la lecture des échéances est éprouvée dans tests/echeances-agenda.test.ts ; ici, l'écran.
vi.mock("@/lib/echeances-agenda-lecture", () => ({ chargerEcheancesAgenda: mocks.echeances }));
vi.mock("@/lib/rappels-agenda", () => ({ chargerRappelsAgenda: mocks.rappels }));
function contexte(data: unknown[] = [], erreur = false) {
  const appels: [string, ...unknown[]][] = [];
  const q: Record<string, unknown> = {};
  for (const nom of ["select", "eq", "in", "is", "lt", "or", "order"]) q[nom] = (...args: unknown[]) => { appels.push([nom, ...args]); return q; };
  q.range = (...args: unknown[]) => { appels.push(["range", ...args]); return Promise.resolve({ data, error: erreur ? new Error("lecture impossible") : null, count: data.length }); };
  const from = vi.fn(() => q);
  mocks.acces.mockResolvedValue({ supabase: { from }, user: { id: "agent" }, role: "agent" });
  mocks.portefeuille.mockResolvedValue(new Set(["lot-a"]));
  return { from, appels };
}
beforeEach(() => vi.resetAllMocks());
describe("agenda de gestion", () => {
  it("refuse l’accès avant toute lecture", async () => {
    const c = contexte(); mocks.acces.mockRejectedValue(new Error("non autorisé"));
    await expect(chargerAgendaGestion("autre-org", {})).rejects.toThrow("non autorisé");
    expect(c.from).not.toHaveBeenCalled();
  });
  it("distingue un portefeuille vide d’un portefeuille indisponible", async () => {
    const c = contexte(); mocks.portefeuille.mockResolvedValue(new Set());
    expect(await chargerAgendaGestion("org", {})).toMatchObject({ lignes: [], total: 0, erreur: false });
    mocks.portefeuille.mockResolvedValue(new PortefeuilleIndisponible());
    expect(await chargerAgendaGestion("org", {})).toMatchObject({ lignes: [], erreur: true });
    expect(c.from).not.toHaveBeenCalled();
  });
  it("filtre l’organisation et le portefeuille avant la pagination et le comptage", async () => {
    const c = contexte([{ id: "rdv", incident: { id: "incident", lot_id: "lot-a" } }]);
    const r = await chargerAgendaGestion("alpha", { semaine: "2026-09-14", page: "2" });
    expect(r.lignes).toHaveLength(1);
    expect(c.appels).toContainEqual(["eq", "organization_id", "alpha"]);
    expect(c.appels).toContainEqual(["eq", "incident.organization_id", "alpha"]);
    expect(c.appels).toContainEqual(["in", "incident.lot_id", ["lot-a"]]);
    expect(c.appels[0][1]).toContain("!inner");
    expect(c.appels[0][2]).toEqual({ count: "exact" });
    expect(c.appels.at(-1)).toEqual(["range", 30, 59]);
    expect(c.appels).toContainEqual(["lt", "debut_prevu", "2026-09-20T22:00:00.000Z"]);
    expect(c.appels.find(([m]) => m === "or")?.[1]).toContain("fin_prevue.gt.2026-09-13T22:00:00.000Z");
  });
  it("sépare les propositions non datées des rendez-vous et des missions passées à vérifier", async () => {
    const c = contexte(); await chargerAgendaGestion("alpha", { vue: "a-planifier" });
    expect(c.appels).toContainEqual(["in", "statut", ["proposee", "acceptee"]]);
    expect(c.appels).toContainEqual(["is", "debut_prevu", null]);
    const d = contexte(); await chargerAgendaGestion("alpha", { vue: "a-verifier" });
    expect(d.appels).toContainEqual(["in", "statut", ["planifiee", "en_cours"]]);
    expect(d.appels.some(([m, col]) => m === "lt" && col === "fin_prevue")).toBe(true);
  });
  it("ne transforme pas une erreur de lecture en agenda vide rassurant", async () => {
    contexte([], true); expect(await chargerAgendaGestion("alpha", {})).toMatchObject({ erreur: true });
  });
  it("refuse une projection orpheline ou hors portefeuille", async () => {
    contexte([{ id: "intrus", incident: { id: "b", lot_id: "lot-b" } }, { id: "absent", incident: null }]);
    expect((await chargerAgendaGestion("alpha", {})).lignes).toEqual([]);
  });
  it("conserve les parties communes pour le propriétaire, sans les attribuer au portefeuille d’un agent", async () => {
    const commun={id:"mission-commune",incident:{id:"incident-commun",lot_id:null,bien_id:"immeuble",bien:{nom:"Résidence",address_line1:"1 rue du Test",city:"Paris"},lot:null}};
    contexte([commun]);mocks.portefeuille.mockResolvedValue(null);
    expect((await chargerAgendaGestion("org",{})).lignes).toHaveLength(1);
    contexte([commun]);
    expect((await chargerAgendaGestion("org",{})).lignes).toHaveLength(0);
  });
  it("l’admin conserve l’accès aux rendez-vous de son organisation", async () => {
    const c = contexte(); mocks.portefeuille.mockResolvedValue(null);
    await chargerAgendaGestion("alpha", {});
    expect(c.appels).toContainEqual(["eq", "organization_id", "alpha"]);
    expect(c.appels.some(([m, col]) => m === "in" && col === "incident.lot_id")).toBe(false);
  });
});
describe("dates civiles de l’agenda", () => {
  it("utilise le lundi et le jour parisien, même dimanche en UTC", () => {
    expect(semaineAgenda(undefined, new Date("2026-09-13T23:30:00Z")).lundi).toBe("2026-09-14");
    expect(semaineAgenda("2026-09-20")).toMatchObject({ lundi: "2026-09-14", suivant: "2026-09-21", precedent: "2026-09-07" });
  });
  it("gère les semaines de 167 et 169 heures lors du changement d’heure", () => {
    expect((Date.parse(minuitParis("2026-03-30")) - Date.parse(minuitParis("2026-03-23"))) / 3_600_000).toBe(167);
    expect((Date.parse(minuitParis("2026-10-26")) - Date.parse(minuitParis("2026-10-19"))) / 3_600_000).toBe(169);
  });
  it("rejette dates impossibles, tableaux et paramètres arbitraires", () => {
    const date = new Date("2026-09-14T10:00:00Z");
    expect(semaineAgenda("2026-02-30", date).lundi).toBe("2026-09-14");
    expect(semaineAgenda(["2026-01-01"], date).lundi).toBe("2026-09-14");
    expect(vueAgenda("inconnue")).toBe("semaine");
    expect(pageAgenda("-5")).toBe(1); expect(pageAgenda("999999999")).toBe(1);
  });
});
describe("calendrier mensuel de l’agenda (24/09)", () => {
  it("découpe un mois civil à partir du lundi, et retombe sur le mois courant sinon", async () => {
    const { moisAgenda, jourAgenda } = await import("@/lib/agenda-gestion");
    const fevrier = moisAgenda("2026-02");
    expect(fevrier).toMatchObject({ premier: "2026-02-01", suivant: "2026-03-01", precedent: "2026-01-01", decalage: 6 });
    expect(fevrier.jours).toHaveLength(28);
    expect(moisAgenda("2026-13", new Date("2026-09-24T10:00:00Z")).mois).toBe("2026-09");
    expect(moisAgenda(["2026-02"], new Date("2026-09-30T22:30:00Z")).mois).toBe("2026-10");
    expect(jourAgenda("2026-02-14", fevrier)).toBe("2026-02-14");
    expect(jourAgenda("2026-03-01", fevrier, new Date("2026-02-20T10:00:00Z"))).toBe("2026-02-20");
    expect(jourAgenda(undefined, fevrier, new Date("2026-09-24T10:00:00Z"))).toBe("2026-02-01");
  });
  it("lit le mois entier sans pagination", async () => {
    const c = contexte(); await chargerAgendaGestion("alpha", { vue: "mois", mois: "2026-09" });
    expect(c.appels).toContainEqual(["lt", "debut_prevu", "2026-09-30T22:00:00.000Z"]);
    expect(c.appels.find(([m]) => m === "or")?.[1]).toContain("fin_prevue.gt.2026-08-31T22:00:00.000Z");
    expect(c.appels.at(-1)).toEqual(["range", 0, 499]);
  });
});

// Audit du 10/12 (ADM-04) : l'agenda de l'agence et de l'agent n'affichait que les rendez-vous d'artisans ; seul le
// propriétaire direct voyait les échéances (loyers, états des lieux, congés, fins et termes des baux, dates limites).
describe("échéances dans l’agenda de l’agence et de l’agent (audit du 10/12, ADM-04)", () => {
  const JOUR = "2026-11-22";
  const liste = construireEcheances("/agence/org", JOUR, {
    loyers: [{ appelId: "a1", bailId: "bail", jour: JOUR, duCentimes: 80000, couvertCentimes: 0, lotNom: "Appartement T2", locataire: "Camille Fictif" }],
    edls: [], finsDeBail: [], conges: [],
    termes: [{ bailId: "bail", jour: "2026-11-30", lotNom: "Appartement T2", locataire: "Camille Fictif" }],
    limitesConge: [{ bailId: "bail", jour: JOUR, terme: "2027-05-22", lotNom: "Appartement T2", locataire: "Camille Fictif" }],
  });
  async function rendre(role: string, portefeuille: Set<string> | null, echeances: unknown, recherche: Record<string, string> = { mois: "2026-11", jour: JOUR }) {
    const c = contexte();
    mocks.acces.mockResolvedValue({ supabase: { from: c.from }, user: { id: "compte" }, role });
    mocks.portefeuille.mockResolvedValue(portefeuille);
    mocks.echeances.mockResolvedValue(echeances);
    if (!mocks.rappels.getMockImplementation()) mocks.rappels.mockResolvedValue({ liste: [], erreur: false });
    const { default: PageAgenda } = await import("@/app/agence/[orgId]/agenda/page");
    const { renderToStaticMarkup } = await import("react-dom/server");
    return renderToStaticMarkup(await PageAgenda({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({ vue: "mois", ...recherche }) }));
  }

  it("l’agent voit les échéances de son portefeuille : compte du mois, repère du jour, détail du jour ; ses rendez-vous restent", async () => {
    const portefeuille = new Set(["lot-a"]);
    const html = await rendre("agent", portefeuille, { liste, erreur: false });
    expect(mocks.echeances).toHaveBeenCalledTimes(1);
    expect(mocks.echeances).toHaveBeenCalledWith(expect.anything(), "org", expect.objectContaining({ premier: "2026-11-01", suivant: "2026-12-01" }), "/agence/org", expect.any(String), portefeuille);
    expect(html).toContain("Mon portefeuille · ");
    expect(html).toMatch(/<p class="text-xs text-muted-foreground" data-compte-mois="true">0 rendez-vous ce mois-ci · 3 échéances · Heure de Paris<\/p>/);
    // Le nom du jour est un texte réservé aux lecteurs d'écran, pas une étiquette : le compte « 2 éch. » affiché n'y
    // figure pas tel quel (WCAG 2.5.3, règle axe label-content-name-mismatch, relevée par le contrôle automatique).
    expect(html).toContain('<span class="sr-only">dimanche 22 novembre 2026, 2 échéances</span><span class="agenda-jour-numero" aria-hidden="true">22</span>');
    expect(html).toContain('<span class="sr-only">lundi 30 novembre 2026, 1 échéance</span>');
    expect(html).not.toMatch(/<a [^>]*class="agenda-jour[^"]*"[^>]*aria-label=/);
    expect(html).not.toMatch(/<a [^>]*aria-label="[^"]*"[^>]*class="agenda-jour/);
    expect(html.match(/data-echeances-jour="/g)).toHaveLength(2);
    const panneau = html.slice(html.indexOf("data-echeances-du-jour"));
    expect(panneau).toContain("<h3>Échéances du jour</h3>");
    expect(panneau).toMatch(/<a [^>]*data-echeance="loyer" data-a-faire="true" href="\/agence\/org\/baux\/bail#loyers">/);
    expect(panneau).toMatch(/<a [^>]*data-echeance="limite_conge_bailleur" data-a-faire="false" href="\/agence\/org\/baux\/bail#sortie-bail">/);
    expect(panneau).toContain("Dernier jour pour donner congé au locataire");
    // La liste des rendez-vous d'intervention est inchangée.
    expect(html).toContain("Aucun rendez-vous ce jour-là");
    expect(html).not.toContain("data-echeances-illisibles");
  });

  it("l’administrateur d’agence voit tout l’espace (`null`) ; le jour du terme le détaille", async () => {
    const html = await rendre("admin_agence", null, { liste, erreur: false }, { mois: "2026-11", jour: "2026-11-30" });
    expect(mocks.echeances.mock.calls[0][5]).toBeNull();
    expect(html).not.toContain("Mon portefeuille · ");
    expect(html).toMatch(/<a [^>]*data-echeance="terme_bail" data-a-faire="false" href="\/agence\/org\/baux\/bail">/);
    expect(html).toContain("Terme du bail");
  });

  it("des échéances illisibles sont dites, sans compte ni repère ; hors du calendrier, elles ne sont pas lues", async () => {
    const panne = await rendre("agent", new Set(["lot-a"]), { liste: [], erreur: true });
    expect(panne).toContain("data-echeances-illisibles");
    expect(panne).toMatch(/data-compte-mois="true">0 rendez-vous ce mois-ci · Heure de Paris</);
    expect(panne).not.toContain("data-echeances-jour=");
    expect(panne).not.toContain("data-echeances-du-jour");
    mocks.echeances.mockClear();
    mocks.rappels.mockClear();
    const autreVue = await rendre("agent", new Set(["lot-a"]), { liste, erreur: false }, { vue: "a-planifier" });
    expect(mocks.echeances).not.toHaveBeenCalled();
    expect(mocks.rappels).not.toHaveBeenCalled();
    expect(autreVue).not.toContain("data-echeances-du-jour");
  });

  it("intègre les rappels du mois et conserve les échéances du bail si leur lecture échoue", async () => {
    const rappel = { cle: "rappel-a", jour: JOUR, nature: "rappel", titre: "Rappeler le syndic", detail: "Rappel manuel", etat: null, aFaire: true, href: "/agence/org/alertes?traiter=a" };
    mocks.rappels.mockResolvedValue({ liste: [rappel], erreur: false });
    const html = await rendre("agent", new Set(["lot-a"]), { liste, erreur: false });
    expect(mocks.rappels).toHaveBeenCalledWith(expect.anything(), "org", "compte", expect.objectContaining({ premier: "2026-11-01", suivant: "2026-12-01" }), "/agence/org", expect.any(String), false, null);
    expect(html).toContain('data-echeances-jour="3"');
    expect(html).toMatch(/data-echeance="rappel" data-a-faire="true" href="\/agence\/org\/alertes\?traiter=a"/);
    expect(html).toContain("Rappeler le syndic");

    mocks.rappels.mockResolvedValue({ liste: [], erreur: true });
    const panne = await rendre("agent", new Set(["lot-a"]), { liste, erreur: false });
    expect(panne).toContain("Les rappels de ce mois n’ont pas pu être lus.");
    expect(panne).toContain('data-echeance="loyer"');
  });

  it("portefeuille illisible : l’agenda dit l’échec et ne lit aucune échéance — jamais le parc entier", async () => {
    const html = await rendre("agent", new PortefeuilleIndisponible(), { liste, erreur: false });
    expect(mocks.echeances).not.toHaveBeenCalled();
    expect(html).not.toContain("data-echeances-du-jour");
    expect(html).not.toContain("Dernier jour pour donner congé");
  });
});
