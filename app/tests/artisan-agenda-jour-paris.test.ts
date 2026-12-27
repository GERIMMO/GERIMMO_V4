import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const agenda = vi.hoisted(() => vi.fn(async (): Promise<{ lignes: Record<string, string | number>[]; erreur: boolean }> => ({ lignes: [], erreur: false })));

// L’agenda lit également les dates partagées avec le compte courant.
const datesPartagees = vi.hoisted(() => vi.fn(async (_nom: string, _parametres: object): Promise<{
  data: Record<string,string>[]; error: null;
}> => ({ data: [], error: null })));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: datesPartagees }) }));

vi.mock("@/app/artisan/acces", () => ({
  verifierAccesArtisan: async () => ({ fiche: { statut_plateforme: "valide" } }),
  chargerAgenda: agenda,
  chargerCreneauxMission: async () => ({
    erreur: false,
    lignes: [{ creneau_id: "date-proposee", statut: "propose", propose_par: "artisan", debut: "2026-11-21T09:00:00Z", fin: "2026-11-21T11:00:00Z" }],
  }),
  chargerDemandesRdv: async () => ({ lignes: [], erreur: false }),
  // Audit P1-05 : les discussions de mission portant un message à lire (aucune dans ces scénarios).
  chargerEchangesNonLus: async () => ({ lignes: [], erreur: false }),
}));
vi.mock("@/app/artisan/clients/resumes", () => ({ ChantiersDansAgenda: () => null }));
// Audit Codex du 02/12/2026 (LA-03) : l'agenda lit aussi l'activité privée (chantiers des clients externes).
const activitePrivee = vi.hoisted(() => vi.fn(async (): Promise<{ data: unknown; erreur?: string }> => ({ data: { clients: [], chantiers: [], rendez_vous: [] } })));
vi.mock("@/lib/artisan-prive", () => ({ chargerActivitePrivee: activitePrivee }));
vi.mock("@/app/artisan/carte-mission", () => ({ CarteMission: ({ligne}: {ligne: {intervention_id:string}}) => ligne.intervention_id }));

import PageAgendaArtisan from "@/app/artisan/agenda/page";

const fuseauInitial = process.env.TZ;
afterEach(() => {
  vi.useRealTimers();
  if (fuseauInitial === undefined) delete process.env.TZ;
  else process.env.TZ = fuseauInitial;
});

it("rend la date partagée dès le premier affichage dans l’agenda artisan", async () => {
  datesPartagees.mockResolvedValueOnce({ data: [{ intervention: "deffade1-1234", etat: "confirme",
    debut: "2027-01-08T09:00:00Z", fin: "2027-01-08T10:00:00Z" }], error: null });
  const html = renderToStaticMarkup(await PageAgendaArtisan({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
  expect(datesPartagees).toHaveBeenCalledWith("mes_dates_intervention",{ p_espace: "artisan", p_org: null });
  expect(html).toContain("Intervention DEFFADE1");
  expect(html).toContain("10:00");
});

describe("les sept jours de l’agenda commencent aujourd’hui à Paris", () => {
  it.each([
    ["UTC", "2026-10-18T22:30:00Z", "lundi 19 octobre 2026", [19, 20, 21, 22, 23, 24, 25]],
    ["America/Los_Angeles", "2026-10-18T22:30:00Z", "lundi 19 octobre 2026", [19, 20, 21, 22, 23, 24, 25]],
    ["Pacific/Kiritimati", "2026-10-18T10:30:00Z", "dimanche 18 octobre 2026", [18, 19, 20, 21, 22, 23, 24]],
    ["UTC", "2026-03-28T23:30:00Z", "dimanche 29 mars 2026", [29, 30, 31, 1, 2, 3, 4]],
    ["UTC", "2026-10-24T22:30:00Z", "dimanche 25 octobre 2026", [25, 26, 27, 28, 29, 30, 31]],
    ["UTC", "2026-12-31T23:30:00Z", "vendredi 1 janvier 2027", [1, 2, 3, 4, 5, 6, 7]],
  ])("serveur %s, instant %s", async (fuseau, instant, titre, numeros) => {
    process.env.TZ = fuseau;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(instant));
    const html = renderToStaticMarkup(await PageAgendaArtisan({params: Promise.resolve({}), searchParams: Promise.resolve({})}));
    const semaine = html.match(/<ol[^>]+aria-label="Rendez-vous des sept prochains jours"[^>]*>([\s\S]*?)<\/ol>/)?.[1] ?? "";
    const cases = [...semaine.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
    expect(html).toContain(titre);
    expect(html).toContain("Mes 7 prochains jours");
    expect(cases).toHaveLength(7);
    expect(cases.map((c) => Number(c.replace(/<[^>]+>/g, " ").match(/\b\d+\b/)?.[0]))).toEqual(numeros);
    expect(cases[0]).toContain("bg-[var(--marque-clair)]");
    expect(cases.slice(1).every((c) => !c.includes("bg-[var(--marque-clair)]"))).toBe(true);
  });
});

it("retire un travail déjà terminé du nombre de rendez-vous à venir et préserve son historique", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
  const debut_prevu = "2026-11-21T08:00:00Z";
  agenda.mockResolvedValueOnce({ erreur: false, lignes: [
    { debut_prevu, statut: "planifiee", intervention_id: "mission-attendue" },
    { debut_prevu, statut: "terminee", intervention_id: "mission-deja-terminee" },
  ] });
  const html = renderToStaticMarkup(await PageAgendaArtisan({params: Promise.resolve({}), searchParams: Promise.resolve({})}));
  expect(html).toContain('aria-label="1 rendez-vous"');
  expect(html).not.toContain('aria-label="2 rendez-vous"');
  const [calendrier, historique] = html.split("Historique des rendez-vous");
  expect(calendrier).toContain("mission-attendue");
  expect(calendrier).not.toContain("mission-deja-terminee");
  expect(historique).toContain("mission-deja-terminee");
});

it("lit le créneau proposé dans sa journée et permet de filtrer les missions sans rendez-vous", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
  const lignes: Record<string, string | number>[] = [
    { statut: "planifiee", debut_prevu: "2026-11-21T08:00:00Z", intervention_id: "mission-fixee" },
    { statut: "acceptee", debut_prevu: "", creneaux_en_attente: 1, intervention_id: "mission-proposee", incident_numero: "INC-2026-0042" },
  ];
  agenda.mockResolvedValueOnce({ erreur: false, lignes });
  const calendrier = renderToStaticMarkup(await PageAgendaArtisan({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
  expect(calendrier.match(/<section[^>]+id="jour-2026-11-21"[^>]*>[\s\S]*?<\/section>/)?.[0]).toContain("10 h – 12 h · Dossier n° 0042 de 2026 — date proposée au locataire, à garder libre");
  agenda.mockResolvedValueOnce({ erreur: false, lignes });
  const organisation = renderToStaticMarkup(await PageAgendaArtisan({ params: Promise.resolve({}), searchParams: Promise.resolve({ vue: "a-organiser" }) }));
  expect(organisation).toContain("mission-proposee");
  expect(organisation).not.toContain("mission-fixee");
});

/**
 * Audit Codex du 02/12/2026 (LA-03) : un chantier externe avec rendez-vous retenu à J+5 paraissait dans sa carte, mais
 * pas dans « Mes 7 prochains jours » ; un chantier externe accepté sans date disparaissait du filtre « À organiser ».
 */
describe("les chantiers des clients externes comptent dans l'agenda (LA-03)", () => {
  const client = { id: "c1", nom: "Mme Fictive", type: "particulier", email: "", telephone: "", adresse: "", revision: 1, archive_le: null };
  const chantier = (id: string, statut: string, titre: string) => ({ id, client_id: "c1", titre, adresse: "1 rue des Tests, 69001 Lyon", description: "", statut, revision: 1, bilan: null, photo_id: null });
  const activite = () => ({
    clients: [client],
    chantiers: [chantier("h-planifie", "planifie", "Chantier planifié FICTIF"), chantier("h-accepte", "accepte", "Chantier accepté FICTIF"), chantier("h-annule", "annule", "Chantier annulé FICTIF")],
    // J+5 : 21/11/2026 à 10:00 à Paris (09:00Z) ; le chantier annulé garde un ancien rendez-vous, qui ne compte plus.
    rendez_vous: [
      { id: "r1", chantier_id: "h-planifie", debut: "2026-11-21T09:00:00Z", fin: "2026-11-21T11:00:00Z", statut: "retenu", motif: "", conflit_motif: null },
      { id: "r2", chantier_id: "h-annule", debut: "2026-11-20T09:00:00Z", fin: "2026-11-20T10:00:00Z", statut: "retenu", motif: "", conflit_motif: null },
    ],
  });
  const semaine = (html: string) => html.match(/<ol[^>]+aria-label="Rendez-vous des sept prochains jours"[^>]*>([\s\S]*?)<\/ol>/)?.[1] ?? "";

  it("le rendez-vous externe à J+5 alimente sa case et sa journée ; un chantier annulé ne compte pas", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
    activitePrivee.mockResolvedValueOnce({ data: activite() });
    const html = renderToStaticMarkup(await PageAgendaArtisan({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
    const cases = [...semaine(html).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
    expect(cases[5]).toContain('aria-label="1 rendez-vous"');
    expect(cases[5]).toContain('href="#jour-2026-11-21"');
    // Le 20/11 (chantier annulé) reste vide.
    expect(cases[4]).toContain("aucun rendez-vous fixé");
    const journee = html.match(/<section[^>]+id="jour-2026-11-21"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(journee).toContain('href="/artisan/chantiers/h-planifie"');
    expect(journee).toContain("Chantier planifié FICTIF");
    expect(journee).toContain("Client externe · Mme Fictive");
    expect(html).not.toContain('id="jour-2026-11-20"');
  });

  it("le chantier accepté sans date paraît dans « Sans rendez-vous » et reste dans le filtre « À organiser », aux côtés des missions", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
    const lignes: Record<string, string | number>[] = [{ statut: "proposee", debut_prevu: "", intervention_id: "mission-a-accepter" }];
    for (const vue of [{}, { vue: "a-organiser" }]) {
      agenda.mockResolvedValueOnce({ erreur: false, lignes });
      activitePrivee.mockResolvedValueOnce({ data: activite() });
      const html = renderToStaticMarkup(await PageAgendaArtisan({ params: Promise.resolve({}), searchParams: Promise.resolve(vue) }));
      const sansRdv = html.split("Sans rendez-vous (2)")[1] ?? "";
      expect(sansRdv, JSON.stringify(vue)).toContain("mission-a-accepter");
      expect(sansRdv).toContain('href="/artisan/chantiers/h-accepte"');
      expect(sansRdv).toContain("Fixer le rendez-vous avec votre client");
      expect(html).not.toContain("Aucune intervention à organiser.");
    }
  });

  it("filtre « À organiser » : un seul chantier externe accepté suffit à ne pas le dire vide", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
    activitePrivee.mockResolvedValueOnce({ data: activite() });
    const html = renderToStaticMarkup(await PageAgendaArtisan({ params: Promise.resolve({}), searchParams: Promise.resolve({ vue: "a-organiser" }) }));
    expect(html).toContain("Sans rendez-vous (1)");
    expect(html).toContain('href="/artisan/chantiers/h-accepte"');
    expect(html).not.toContain("Aucune intervention à organiser.");
    // Le filtre ne montre que ce qui est à organiser : ni la semaine, ni le chantier planifié.
    expect(html).not.toContain("Mes 7 prochains jours");
    expect(html).not.toContain('href="/artisan/chantiers/h-planifie"');
  });

  it("une lecture en échec de l'activité privée se dit, au lieu d'un agenda qui paraîtrait complet", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
    activitePrivee.mockResolvedValueOnce({ data: null, erreur: "échec" });
    const html = renderToStaticMarkup(await PageAgendaArtisan({ params: Promise.resolve({}), searchParams: Promise.resolve({ vue: "a-organiser" }) }));
    expect(html).toContain("Vos chantiers de clients externes n’ont pas pu être lus");
  });
});
