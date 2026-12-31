import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionDuJour } from "@/lib/actions-du-jour";
import { preparerVerificationsProprietaire } from "@/lib/verifications-proprietaire";

const m = vi.hoisted(() => ({ pilotage: vi.fn(), verifications: vi.fn(), demarrage: vi.fn(), rpc: vi.fn(), consommations: vi.fn() }));
vi.mock("@/lib/taches-consommations", () => ({ chargerTachesConsommations: m.consommations }));
vi.mock("@/lib/pilotage-proprietaire", () => ({ chargerPilotageProprietaire: m.pilotage }));
vi.mock("@/lib/lecture-verifications-proprietaire", () => ({ chargerVerificationsProprietaire: m.verifications }));
vi.mock("@/lib/incidents-verifications", () => ({ chargerIncidentsVerifications: async () => ({ incidents: new Map(), indisponible: false }) }));
vi.mock("@/components/suivi-echeanciers-charges", () => ({ SuiviEcheanciersCharges: () => null }));
vi.mock("@/components/accueil-bienvenue", () => ({ AccueilBienvenue: () => null }));
vi.mock("@/components/parcours-demarrage", () => ({ ParcoursDemarrage: (props: { premierBien?: boolean }) => { m.demarrage(props); return createElement("p", null, "GUIDE PREMIÈRE LOCATION"); } }));
vi.mock("@/components/actions-rapides-incident", () => ({ ActionsRapidesIncident: () => null }));
vi.mock("@/components/rappels-loyers", () => ({ RappelsLoyers: () => null }));
import { AccueilProprietaire } from "@/app/agence/[orgId]/accueil-proprietaire";

const lot = { id: "lot", bien_id: "bien", nom: "Studio des Lilas", etat: "disponible" };
const action = (cle: string, critique = false): ActionDuJour => ({
  source: "bail", cle, nature: "Sur un bail", titre: cle, criticite: critique ? "critique" : "normale",
  href: `/espace/org/baux/${cle}#edl`, detail: null, echeance: null,
});
function lecture(actions: ActionDuJour[] = [], loyers = false, error = false) {
  return { erreurs: { baux: error }, lectureLoyers: { error: null },
    verifications: preparerVerificationsProprietaire({ actions, aujourdHui: "2026-10-27", loyersIndisponibles: false,
      lignesLoyers: loyers ? [{ appel_id: "appel", bail_id: "bail", lot_nom: lot.nom, locataire: "Camille", periode: "2026-10-01", date_echeance: "2026-10-05", montant_du: 800, montant_couvert: 0, non_recu_signale_le: null }] : [],
    }),
  };
}
const pilotage = () => ({
  patrimoine: { biens: 1, lots: [lot], contrats: 0, lotsOccupes: 0, lotsSansBail: [], chambresSansBail: 0 },
  encaisse: 0, diagnostics: [], reglages: { appels_envoi_auto: false, quittances_envoi_auto: false, relances_envoi_auto: false },
});
beforeEach(() => {
  vi.clearAllMocks(); m.pilotage.mockResolvedValue(pilotage()); m.verifications.mockResolvedValue(lecture());
  m.rpc.mockResolvedValue({ data: [], error: null });
  m.consommations.mockResolvedValue({ taches: [], indisponible: false });
});
async function rendre() {
  return renderToStaticMarkup(await AccueilProprietaire({ supabase: { rpc: m.rpc } as never, orgId: "org", userId: "gerant",
    organisation: { name: "SCI", status: "active", essai_fin: null } }));
}

describe("accueil propriétaire : un mois sans échéance", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T23:30:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("affiche un seul état vide daté à Paris et garde l’accès aux finances", async () => {
    const html = await rendre();
    expect(html).toContain("Aucun loyer attendu en décembre 2026.");
    expect(html).not.toContain('aria-label="Montants des échéances"');
    expect(html).not.toContain('role="progressbar"');
    expect(html).not.toMatch(/0,00\s€ reçus/);
    expect(html).toMatch(/href="\/espace\/org\/loyers"[^>]*>Voir les finances/);
  });

  it("distingue l’encaissement du mois et le loyer antérieur qui reste à traiter", async () => {
    m.pilotage.mockResolvedValue({ ...pilotage(), encaisse: 180.5 });
    m.verifications.mockResolvedValue(lecture([], true));
    const html = await rendre();
    expect(html).toContain("Aucun loyer attendu en décembre 2026.");
    expect(html).toMatch(/180,50\s€ reçus en décembre 2026, toutes échéances confondues/);
    expect(html).toContain("Des loyers de mois précédents restent à traiter.");
    expect(html).toContain("Confirmer les loyers reçus");
    expect(html).not.toContain('aria-label="Montants des échéances"');
  });

  it("affiche l’indisponibilité des encaissements sans remplacer leur montant par zéro", async () => {
    m.pilotage.mockResolvedValue({ ...pilotage(), encaisse: null });
    const html = await rendre();
    expect(html).toContain("Aucun loyer attendu en décembre 2026.");
    expect(html).toContain("Encaissements du mois indisponibles");
    expect(html).not.toMatch(/0,00\s€ reçus/);
  });
});

describe("accueil propriétaire : patrimoine et locations", () => {
  const chiffresDuPatrimoine = (html: string) => html.match(/<section [^>]*aria-label="Votre patrimoine en bref">([\s\S]*?)<\/section>/)?.[1] ?? "";
  const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  it("réunit les biens, les lots et les locations derrière un seul lien vers le parc", async () => {
    const donnees = pilotage();
    const autreLot = { ...lot, id: "autre-lot" };
    m.pilotage.mockResolvedValue({
      ...donnees,
      patrimoine: { ...donnees.patrimoine, biens: 2, lots: [lot, autreLot], contrats: 1, lotsOccupes: 1 },
    });

    const chiffres = chiffresDuPatrimoine(await rendre());
    const ouverturesParc = [...chiffres.matchAll(/<a [^>]*href="\/espace\/org\/parc"[^>]*>([\s\S]*?)<\/a>/g)];
    expect(ouverturesParc).toHaveLength(1);
    expect(texte(ouverturesParc[0][1])).toMatch(/50 % d’occupation, 1 lot sur 2/);
    expect(chiffres).toContain('href="/espace/org/loyers"');
  });

  it("remplace les références d’incident dans les demandes de l’accueil", async () => {
    m.verifications.mockResolvedValue(lecture([action("Incident à qualifier — INC-2026-0018", true)]));
    const page = await rendre();
    expect(page).toContain("Incident à qualifier — Dossier n° 0018 de 2026");
    expect(page).not.toContain(">Incident à qualifier — INC-");
  });

  it("garde les deux états indisponibles et l’alerte quand la lecture du parc échoue", async () => {
    m.pilotage.mockResolvedValue({ ...pilotage(), patrimoine: null });
    const html = await rendre();
    const chiffres = chiffresDuPatrimoine(html);
    expect(texte(chiffres)).toMatch(/Patrimoine indisponible, locations indisponibles/);
    expect(texte(chiffres)).not.toMatch(/\d+ (?:%|bien|lot|contrat)/);
    expect(html).toMatch(/role="alert"[^>]*>Certains chiffres n’ont pas pu être vérifiés/);
  });
});

describe("accueil propriétaire : priorités et tâches à leur place", () => {
  it("inclut une facture à répartir dans les tâches et signale une lecture consommations incomplète", async () => {
    m.consommations.mockResolvedValue({ taches: [{ cle: "repartition:f", type: "facture_repartition", titre: "Répartir la facture EAU-TEST", detail: null, contexte: "Eau", lieu: null, echeance: null, href: "/espace/org/parc/bien#consommations", geste: "Préparer", nature: "demande" }], indisponible: false });
    const html = await rendre();
    expect(html).toContain("Répartir la facture EAU-TEST");
    expect(html).not.toContain('data-signal-alerte="true"');
    m.consommations.mockResolvedValue({ taches: [], indisponible: true });
    expect(await rendre()).toContain("La liste peut être incomplète");
    expect(await rendre()).not.toContain("Aucune tâche détectée");
  });

  it("charge les loyers du mois en demandant uniquement les échéances de cet espace", async () => {
    m.rpc.mockImplementation(async (nom: string) => ({ error: null, data: nom === "quittancement_mois" ? [
      { lot_id: "lot", montant_du: "1000", montant_couvert: "400" },
    ] : [] }));
    const html = await rendre();
    expect(html).toContain('aria-valuenow="40"');
    expect(html).toMatch(/400\s€<\/b><small>encaissés sur 1\s000\s€/);
    expect(m.rpc).toHaveBeenCalledWith("quittancement_mois", { p_org: "org", p_mois: expect.stringMatching(/^\d{4}-\d{2}-01$/) });
    expect(html).toContain("Actions rapides");
    expect(html).toContain("À faire maintenant");
  });

  // Baux clôturés (30/11/2026) : les loyers du mois comptent aussi le terme d'un bail clôturé ; le reste d'un terme repris
  // au décompte de départ reste dans « Attendu » et sort du total à encaisser.
  it("nomme la part du reste dû reprise au décompte de départ, et seulement elle", async () => {
    m.rpc.mockImplementation(async (nom: string) => ({ error: null, data: nom === "quittancement_mois" ? [
      { lot_id: "lot", montant_du: 640, montant_couvert: 0, statut: "au_decompte" },
      { lot_id: "lot", montant_du: 192, montant_couvert: 192, statut: "paye" },
      { lot_id: "lot", montant_du: 500, montant_couvert: 0, statut: "impaye" },
    ] : [] }));
    const texte = (await rendre()).replace(/[\u00a0\u202f]/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(texte).toContain("192 € encaissés sur 1 332 €");
    expect(texte).toContain("500 € à encaisser, 1 loyer");
    expect(texte).toContain("640 € repris au décompte de départ");
    m.rpc.mockImplementation(async (nom: string) => ({ error: null, data: nom === "quittancement_mois" ? [
      { lot_id: "lot", montant_du: 640, montant_couvert: 0, statut: "impaye" },
    ] : [] }));
    expect(await rendre()).not.toContain("repris au décompte");
  });

  it("compte le loyer d’un bail actif sur un lot archivé, même sans patrimoine actif", async () => {
    const p = pilotage();
    m.pilotage.mockResolvedValue({ ...p, patrimoine: { ...p.patrimoine, biens: 0, lots: [] } });
    m.rpc.mockImplementation(async (nom: string) => ({ error: null, data: nom === "quittancement_mois"
      ? [{ lot_id: "lot-archive", montant_du: 640, montant_couvert: 0 }]
      : [] }));
    const html = await rendre();
    expect(html).toContain("Loyers du mois");
    expect(html).toMatch(/encaissés sur 640\s€/);
    expect(m.demarrage).not.toHaveBeenCalledWith(expect.objectContaining({ premierBien: true }));
  });

  it("signale une lecture du mois impossible sans afficher un montant inventé", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "indisponible" } });
    const html = await rendre();
    expect(html).toContain("Montants indisponibles");
    expect(html).not.toContain("Aucun loyer attendu");
    expect(html).not.toContain('aria-label="Loyers encaissés');
  });
  // Phase 3, lot 44 (reste du lot 39) : la tâche comptait une nouvelle mensualité due d'un bail sous plan d'apurement et
  // annonçait « avant toute relance », alors qu'aucune relance ne suit pendant le plan.
  it("lot 44 : une mensualité due d'un bail sous plan reste à vérifier, sans annoncer de relance", async () => {
    m.verifications.mockResolvedValue(lecture([], true));
    expect(await rendre()).toContain("1 échéance à vérifier avant toute relance");
    const sousPlan = lecture([], true);
    sousPlan.verifications.rappels.dus = sousPlan.verifications.rappels.dus.map((l) => ({ ...l, plan_apurement_en_cours: true,
      point: { etape: "echeance" as const, date: "2026-11-05", aConfirmer: true } }));
    m.verifications.mockResolvedValue(sousPlan);
    const html = await rendre();
    expect(html).toContain("Confirmer les loyers reçus");
    expect(html).toContain("1 échéance à vérifier");
    expect(html).not.toContain("avant toute relance");
  });
  it("affiche les urgences du même espace en premier", async () => {
    m.verifications.mockResolvedValue(lecture([action("Urgence TEST", true), action("Demande courante TEST")], true));
    const html = await rendre();
    const carteTaches = html.split('id="taches-proprietaire"')[1];
    expect(carteTaches).toContain("Demande courante TEST");
    expect(carteTaches.indexOf("Urgence TEST")).toBeLessThan(carteTaches.indexOf("Confirmer les loyers reçus"));
    expect(carteTaches.indexOf("Confirmer les loyers reçus")).toBeLessThan(carteTaches.indexOf("Demande courante TEST"));
    expect(html.split('id="taches-proprietaire"')[0]).not.toContain("Demande courante TEST");
  });

  it("oriente les demandes courantes vers la liste visible, puis revient au patrimoine une fois traitées", async () => {
    m.verifications.mockResolvedValue(lecture([action("Demande TEST")]));
    const html = await rendre();
    expect(html).toMatch(/<h2 id="taches-proprietaire-titre">À faire maintenant<\/h2>/);
    expect(html).toMatch(/<a [^>]*data-signal-alerte="true"[^>]*>(?:(?!<\/a>)[\s\S])*Demande TEST/);
    expect(html).not.toContain("Mettre le clignotement en pause");
    expect(html).not.toContain('Toutes les demandes');
    expect(html).not.toContain('aria-controls="taches-proprietaire-suite"');
    m.verifications.mockResolvedValue(lecture());
    const apres = await rendre();
    expect(apres).toContain("Aucune tâche détectée");
    expect(apres).toContain("Votre patrimoine en bref");
    expect(apres).not.toContain('data-signal-alerte="true"');
  });

  it("réunit les demandes, diagnostics et préparations dans la même liste", async () => {
    const donnees = pilotage();
    const loue = { ...lot, id: "loue", nom: "T2 loué", etat: "loue" };
    m.pilotage.mockResolvedValue({ ...donnees, patrimoine: { ...donnees.patrimoine, lots: [lot, loue], lotsSansBail: [lot] },
      diagnostics: [{ id: "dpe", lot_id: "loue", classe_dpe: "F", date_realisation: "2020-01-01", lot: loue }] });
    m.verifications.mockResolvedValue(lecture([action("Demande TEST")]));
    const html = await rendre();
    expect(html).toContain("Demande TEST");
    expect(html).toContain("Vérifier les conditions de location");
    expect(html).toContain("Le logement est prêt pour son bail");
    expect(html).not.toContain("À vérifier</span>");
  });

  it("le montant des échéances du mois mène à leur détail avec une aide sur les encaissements", async () => {
    m.rpc.mockImplementation(async (nom: string) => ({ error: null, data: nom === "quittancement_mois" ? [
      { lot_id: "lot", montant_du: 640, montant_couvert: 200 },
    ] : [] }));
    const html = await rendre();
    expect(html).toContain('href="/espace/org/loyers?detail=1#detail-total-loyers"');
    expect(html).toContain("Loyers du mois");
    expect(html).toContain("Comprendre les encaissements du mois");
  });

  it("garde les tâches fiables sans annoncer un repos quand une source échoue", async () => {
    m.verifications.mockResolvedValue(lecture([action("Demande connue")], false, true));
    const html = await rendre();
    expect(html).toContain("Demande connue");
    expect(html).toContain("La liste peut être incomplète");
    expect(html).not.toContain("Aucune tâche");
  });

  it("garde la préparation accessible après une rupture de transport du contrôle", async () => {
    const donnees = pilotage();
    m.pilotage.mockResolvedValue({ ...donnees, patrimoine: { ...donnees.patrimoine, lotsSansBail: [lot] } });
    m.rpc.mockRejectedValue(new Error("lecture indisponible"));
    const html = await rendre();
    expect(html).toContain("Préparation à vérifier");
    expect(html).toContain('href="/espace/org/parc/bien/lots/lot"');
    expect(html).not.toContain("Le logement est prêt");
  });

  it("ne fait pas disparaître les autres tâches si le patrimoine ou les diagnostics sont illisibles", async () => {
    m.pilotage.mockResolvedValue({ ...pilotage(), patrimoine: null, diagnostics: null });
    m.verifications.mockResolvedValue(lecture([action("Demande fiable")]));
    const html = await rendre();
    expect(html).toContain("Demande fiable");
    expect(html).toContain("La liste peut être incomplète");
    expect(html).not.toContain("Aucune tâche");
  });
});


describe("accueil : compte neuf et fin du tutoriel", () => {
  it("place les actions rapides avant les tâches et les chiffres", async () => {
    m.verifications.mockResolvedValue(lecture([action("DPE Lilas")]));
    const html = await rendre();
    expect(html).toContain("Actions rapides");
    expect(html.indexOf("Actions rapides")).toBeLessThan(html.indexOf("À faire maintenant"));
    expect(html.indexOf("À faire maintenant")).toBeLessThan(html.indexOf("Loyers du mois"));
    expect(html).toContain("À savoir sur vos envois");
    expect(html).toContain("Les relances locatives et les avis d’échéance par e-mail restent suspendus");
  });
  it("compte neuf : guide sans faux indicateurs ni raccourcis prématurés", async () => {
    const p = pilotage();
    m.pilotage.mockResolvedValue({ ...p, patrimoine: { ...p.patrimoine, biens: 0, lots: [] } });
    const html = await rendre();
    expect(m.demarrage).toHaveBeenCalledWith(expect.objectContaining({ premierBien: true }));
    expect(html).toContain("GUIDE PREMIÈRE LOCATION");
    expect(html).not.toContain("Votre patrimoine en bref");
    expect(html).not.toContain("Actions rapides");
    expect(html).toContain("À savoir sur vos envois");
  });
  it.each([1, 2])("%i contrats actifs : aucun tutoriel de première location", async contrats => {
    const p = pilotage();
    m.pilotage.mockResolvedValue({ ...p, patrimoine: { ...p.patrimoine, contrats } });
    expect(await rendre()).not.toContain("GUIDE PREMIÈRE LOCATION");
    expect(m.demarrage).not.toHaveBeenCalled();
  });
  it("n’efface pas les encaissements quand le dernier bien est archivé", async () => {
    const p = pilotage();
    m.pilotage.mockResolvedValue({ ...p, encaisse: 700, patrimoine: { ...p.patrimoine, biens: 0, lots: [] } });
    const html = await rendre();
    expect(html).toContain("Votre patrimoine en bref");
    expect(html).toContain("700,00");
  });
  it("montre cinq tâches, puis les suivantes sur demande, sans les supprimer", async () => {
    m.verifications.mockResolvedValue(lecture(Array.from({ length: 8 }, (_, i) => action(`Demande ${i + 1}`))));
    const html = await rendre();
    const avantDepliage = html.slice(0, html.indexOf("<details"));
    const boutonPlus = '<button type="button" aria-controls="taches-proprietaire-suite" aria-expanded="false">Plus';
    expect(html.indexOf(boutonPlus)).toBeGreaterThan(html.indexOf("Demande 8"));
    expect(html).toContain('<details id="taches-proprietaire-suite"');
    expect(avantDepliage).not.toContain("Autres tâches à faire");
    expect(html).toContain("Autres tâches à faire");
    for (const n of [1, 2, 3, 4, 5]) expect(avantDepliage).toContain(`Demande ${n}`);
    for (const n of [6, 7, 8]) {
      expect(avantDepliage).not.toContain(`Demande ${n}`);
      expect(html).toContain(`Demande ${n}`);
    }
    expect(html).not.toContain("Voir les 3 autres tâches");
  });
  it("une date limite du jour passe devant les demandes sans date, même reçue en dernier (audit du 31/12/2026)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-31T09:00:00Z"));
    try {
      m.verifications.mockResolvedValue(lecture([...Array.from({ length: 8 }, (_, i) => action(`Demande ${i + 1}`)), { ...action("Révision du loyer"), echeance: "2026-12-31" }]));
      const html = await rendre();
      expect(html.indexOf("Révision du loyer")).toBeGreaterThan(-1);
      expect(html.indexOf("Révision du loyer")).toBeLessThan(html.indexOf("Demande 1"));
      expect(html).toContain("À faire aujourd’hui");
    } finally { vi.useRealTimers(); }
  });
});
