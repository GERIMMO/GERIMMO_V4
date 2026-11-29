/**
 * RÉNOVATION ÉNERGÉTIQUE ET AIDES — écran et simulateur (29/11/2026). Attendus : textes officiels lus le 29/11/2026
 * (livrables/aides-20261129/MEMO-AIDES-RENOVATION.md). Base simulée qui applique vraiment les filtres ; jour figé au 29/11/2026.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { baseSimulee, type BaseSimulee, type Ligne } from "./fixtures/base-simulee";
import { simuler } from "../src/lib/renovation/simulation";

const banc = vi.hoisted(() => ({ base: null as unknown, proprietaire: true, introuvable: 0 }));
vi.mock("next/navigation", () => ({ notFound: () => { banc.introuvable++; throw new Error("NEXT_NOT_FOUND"); }, redirect: vi.fn(), unstable_rethrow: vi.fn() }));
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: async () => ({ supabase: (banc.base as BaseSimulee).client, estProprietaire: banc.proprietaire, traverseeLectureSeule: false, role: banc.proprietaire ? "proprietaire_direct" : "admin_agence", user: { id: "u" } }) }));
vi.mock("@/lib/ged", async (original) => ({ ...(await original<typeof import("../src/lib/ged")>()), aujourdhuiParis: () => "2026-11-29" }));

import PageRenovation from "../src/app/agence/[orgId]/renovation/page";

const o = { organization_id: "org" };
const lot = (id: string, bien: string, extra: Ligne = {}): Ligne => ({ ...o, id, nom: "Lot unique", bien_id: bien, etat: "loue", meuble: false, ...extra });
const bien = (id: string, nom: string, cp: string, annee: number | null = 1970, type = "appartement"): Ligne => ({ ...o, id, nom, type, postal_code: cp, annee_construction: annee, archived_at: null });
const dpe = (id: string, lotId: string, classe: string | null, realise: string, expire: string | null, extra: Ligne = {}): Ligne => ({ ...o, id, lot_id: lotId, type: "dpe", classe_dpe: classe, date_realisation: realise, date_expiration: expire, archived_at: null, created_at: `${realise}T10:00:00Z`, ...extra });

function dossier(): Record<string, Ligne[]> {
  return {
    lots: [lot("lg", "bg"), lot("lf", "bf"), lot("ld", "bd"), lot("lv", "bv"), lot("la", "ba"), lot("lr", "br"), lot("archive", "bg", { etat: "archive" }), lot("autre", "bx", { organization_id: "autre" })],
    biens: [bien("bg", "Studio Gambetta", "69003"), bien("bf", "T2 Foch", "33000"), bien("bd", "Maison Dumas", "44000", 2020), bien("bv", "Sans DPE", "75011"), bien("ba", "Ancien DPE", "13001"), bien("br", "Case Réunion", "97400"), { ...bien("bx", "Autre espace", "69001"), organization_id: "autre" }],
    diagnostics: [
      dpe("d-g", "lg", "G", "2023-04-10", "2033-04-09"),
      dpe("d-f", "lf", "F", "2022-09-01", "2032-08-31"),
      dpe("d-d", "ld", "D", "2024-01-15", "2034-01-14"),
      dpe("d-a", "la", "E", "2019-05-20", "2029-05-19"),
      dpe("d-r", "lr", "G", "2024-06-01", "2034-05-31"),
      // Un DPE archivé (remplacé) et un état des risques ne comptent pas.
      dpe("d-g-vieux", "lg", "E", "2024-01-01", "2034-01-01", { archived_at: "2024-02-01T00:00:00Z" }),
      { ...dpe("erp", "lg", null, "2026-10-01", "2027-04-01"), type: "erp" },
      { ...dpe("d-autre", "autre", "G", "2024-01-01", "2034-01-01"), organization_id: "autre" },
    ],
    detentions: [{ ...o, id: "det", lot_id: "lg", person_id: "p1", date_fin: null }],
    persons: [{ ...o, id: "p1", nom: "Moreau", qualite: "Personne physique" }],
  };
}
const poser = (tables: Record<string, Ligne[]>, options = {}) => { banc.base = baseSimulee(tables, { plafondLignes: 1000, ...options }); };
const texteDe = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;|&apos;|’/g, "'").replace(/&amp;/g, "&").replace(/[  ]/g, " ").replace(/\s+/g, " ")
  // Une balise retirée (montant en gras) laisse une espace avant la ponctuation qui la suit.
  .replace(/ ([,.])/g, "$1");
const afficher = async (recherche: Record<string, string> = {}) => renderToStaticMarkup(await PageRenovation({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve(recherche) }));
/** Le texte de la carte d'un logement (du nom jusqu'au logement suivant ou au simulateur). */
function carte(texte: string, nom: string): string {
  const debut = texte.indexOf(nom);
  const fin = texte.indexOf("Ouvrir le logement et son DPE", debut);
  return texte.slice(debut, fin);
}

beforeEach(() => { banc.proprietaire = true; banc.introuvable = 0; poser(dossier()); });

describe("écran « Rénovation et aides » — logements", () => {
  it("réservé au propriétaire direct", async () => {
    banc.proprietaire = false;
    await expect(afficher()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(banc.introuvable).toBe(1);
  });

  it("n'affiche que les logements non archivés de l'espace, chacun avec son DPE retenu", async () => {
    const t = texteDe(await afficher());
    for (const nom of ["Studio Gambetta", "T2 Foch", "Maison Dumas", "Sans DPE", "Ancien DPE", "Case Réunion"]) expect(t).toContain(nom);
    expect(t).not.toContain("Autre espace");
    expect(carte(t, "Studio Gambetta")).toContain("Classe G");
    expect(carte(t, "Studio Gambetta")).toContain("DPE établi le 10/04/2023, valable jusqu'au 09/04/2033.");
  });

  it("classe G en métropole : plus de bail signé, renouvelé ou reconduit depuis le 01/01/2025 ; loyer gelé depuis le 24/08/2022", async () => {
    const c = carte(texteDe(await afficher()), "Studio Gambetta");
    expect(c).toContain("depuis le 01/01/2025, un logement classé G ne peut plus faire l'objet d'un bail signé, renouvelé ou reconduit tacitement");
    // Relecture du 29/11 (bloquant) : rien n'est affirmé sur un bail plus ancien ; aucun conseil de calendrier de travaux.
    expect(c).toContain("Si le bail a été signé, renouvelé ou reconduit depuis cette date, le logement est déjà concerné ; pour un bail plus ancien, l'effet avant son renouvellement est à vérifier avec un professionnel du droit.");
    expect(c).not.toContain("Des travaux sont à prévoir");
    expect(c).toContain("Loyer gelé : ni révision annuelle, ni hausse à la relocation ou au renouvellement, pour un bail signé, renouvelé ou reconduit depuis le 24/08/2022.");
    expect(c).toContain("Aides à étudier : MaPrimeRénov' rénovation d'ampleur (sous conditions) ; éco-prêt à taux zéro ; déficit foncier relevé à 21 400 € (location nue au réel).");
  });

  // Suite du 29/11 : le calendrier se lit à partir de la date du bail. Le terme vient de la fonction de base `terme_bail`.
  describe("baux en cours", () => {
    const bail = (id: string, lotId: string, debut: string | null, extra: Ligne = {}): Ligne => ({ ...o, id, lot_id: lotId, etat: "actif", date_debut: debut, meuble_etudiant: false, ...extra });
    /** Pose le dossier avec ces baux ; `termes` : par bail, le terme rendu par la base, ou une erreur. */
    function avecBaux(baux: Ligne[], termes: Record<string, string | null | Error> = {}) {
      const appels: Record<string, unknown>[] = [];
      poser({ ...dossier(), baux }, { rpc: { terme_bail: (args: Record<string, unknown>) => {
        appels.push(args);
        const t = termes[String(args.p_bail)];
        if (t === undefined) throw new Error(`terme non prévu : ${String(args.p_bail)}`);
        return t instanceof Error ? { data: null, error: { message: t.message } } : { data: t, error: null };
      } } });
      return appels;
    }

    it("classe G, bail reconduit depuis le 01/01/2025 : déjà concerné, avec ses dates ; la phrase générale laisse la place", async () => {
      const appels = avecBaux([bail("bail-g", "lg", "2022-03-15")], { "bail-g": "2025-03-14" });
      const c = carte(texteDe(await afficher()), "Studio Gambetta");
      expect(c).toContain("Bail en cours commencé le 15/03/2022, reconduit le 15/03/2025 : ce logement est déjà concerné par cette règle.");
      expect(c).not.toContain("Si le bail a été signé, renouvelé ou reconduit depuis cette date");
      // La base reçoit la VEILLE de l'échéance : un terme au 31/12/2024 se reconduit le 01/01/2025.
      expect(appels).toEqual([{ p_bail: "bail-g", p_date: "2024-12-31" }]);
    });

    it("classe G, bail commencé après l'échéance : concerné sans appel à la base ; bail plus ancien non reconduit : sa date, et le renvoi au professionnel", async () => {
      let appels = avecBaux([bail("bail-g", "lg", "2025-02-10")]);
      expect(carte(texteDe(await afficher()), "Studio Gambetta")).toContain("Bail en cours commencé le 10/02/2025, après cette date : ce logement est déjà concerné par cette règle.");
      expect(appels).toEqual([]);
      appels = avecBaux([bail("bail-g", "lg", "2024-06-01")], { "bail-g": "2027-05-31" });
      const c = carte(texteDe(await afficher()), "Studio Gambetta");
      expect(c).toContain("Bail en cours commencé le 01/06/2024 : son terme est le 31/05/2027. S'il est reconduit, ce sera le 01/06/2027, et ce logement sera alors concerné. D'ici là, l'effet sur ce bail est à vérifier avec un professionnel du droit.");
      expect(c).not.toContain("déjà concerné");
    });

    it("classe F (échéance à venir) : la reconduction à compter du 01/01/2028 ; classe D : aucune ligne de bail, aucun appel", async () => {
      const appels = avecBaux([bail("bail-f", "lf", "2025-09-01"), bail("bail-d", "ld", "2020-01-01")], { "bail-f": "2028-08-31" });
      const t = texteDe(await afficher());
      expect(carte(t, "T2 Foch")).toContain("Bail en cours commencé le 01/09/2025 : s'il est reconduit à son terme du 31/08/2028, ce sera le 01/09/2028. C'est à cette date que la règle s'appliquerait à ce bail.");
      expect(carte(t, "Maison Dumas")).not.toContain("Bail en cours");
      expect(appels).toEqual([{ p_bail: "bail-f", p_date: "2027-12-31" }]);
    });

    it("bail étudiant, terme non calculé, terme illisible : dit tel quel, rien n'est déduit", async () => {
      avecBaux([bail("etu", "lg", "2024-09-01", { meuble_etudiant: true })], { etu: "2025-05-31" });
      expect(carte(texteDe(await afficher()), "Studio Gambetta")).toContain("Bail en cours (étudiant, neuf mois) commencé le 01/09/2024 : il prend fin le 31/05/2025, sans reconduction.");
      avecBaux([bail("reduit", "lg", "2024-06-01")], { reduit: null });
      expect(carte(texteDe(await afficher()), "Studio Gambetta")).toContain("Bail en cours commencé le 01/06/2024 : Gerimmo ne calcule pas son terme (durée réduite ou date de début absente). Reportez-vous au contrat.");
      avecBaux([bail("panne", "lg", "2024-06-01")], { panne: new Error("indisponible") });
      const c = carte(texteDe(await afficher()), "Studio Gambetta");
      expect(c).toContain("Bail en cours commencé le 01/06/2024 : son terme n'a pas pu être lu. Rechargez la page dans un instant.");
      expect(c).not.toContain("concerné");
      // La fonction qui lève (au lieu de rendre une erreur) ne casse pas l'écran non plus.
      avecBaux([bail("imprevu", "lg", "2024-06-01")]);
      expect(carte(texteDe(await afficher()), "Studio Gambetta")).toContain("son terme n'a pas pu être lu");
    });

    it("seuls les baux actifs de l'espace ; colocation : quatre baux détaillés, les autres renvoyés à la fiche", async () => {
      avecBaux([bail("fini", "lg", "2025-03-01", { etat: "termine" }), bail("preavis", "lg", "2025-03-01", { etat: "preavis" }), bail("ailleurs", "lg", "2025-03-01", { organization_id: "autre" })]);
      const sans = carte(texteDe(await afficher()), "Studio Gambetta");
      expect(sans).not.toContain("Bail en cours");
      expect(sans).toContain("Si le bail a été signé, renouvelé ou reconduit depuis cette date");
      avecBaux(["2025-02-01", "2025-03-01", "2025-04-01", "2025-05-01", "2025-06-01", "2025-07-01"].map((d, i) => bail(`c${i}`, "lg", d)));
      const c = carte(texteDe(await afficher()), "Studio Gambetta");
      expect(c.match(/Bail en cours commencé le/g)).toHaveLength(4);
      expect(c).toContain("commencé le 01/02/2025");
      expect(c).not.toContain("commencé le 01/06/2025");
      expect(c).toContain("2 autres baux en cours pour ce logement : ouvrez sa fiche.");
      avecBaux(["2025-02-01", "2025-03-01", "2025-04-01", "2025-05-01", "2025-06-01"].map((d, i) => bail(`c${i}`, "lg", d)));
      expect(carte(texteDe(await afficher()), "Studio Gambetta")).toContain("1 autre bail en cours pour ce logement : ouvrez sa fiche.");
    });

    it("lecture des baux en échec : aucune liste partielle", async () => {
      poser({ ...dossier(), baux: [bail("bail-g", "lg", "2022-03-15")] }, { lecturesEnErreur: { baux: "indisponible" } });
      const t = texteDe(await afficher());
      expect(t).toContain("n'ont pas pu être lus en entier. Aucune liste partielle n'est affichée");
      expect(t).not.toContain("Studio Gambetta");
    });
  });

  it("classe F : échéance du 01/01/2028 avec le nombre de jours ; classe D : aucune échéance, pas de rénovation d'ampleur", async () => {
    const t = texteDe(await afficher());
    expect(carte(t, "T2 Foch")).toContain("à partir du 01/01/2028 (dans 398 jours), un logement classé F ne pourra plus faire l'objet d'un bail");
    expect(carte(t, "T2 Foch")).toContain("Loyer gelé");
    const d = carte(t, "Maison Dumas");
    expect(d).toContain("aucune échéance prévue par la loi pour la classe D.");
    expect(d).not.toContain("Loyer gelé");
    expect(d).toContain("Aides à étudier : éco-prêt à taux zéro.");
    expect(d).toContain("Classe E, F ou G avant les travaux : non");
    expect(d).toContain("Logement d'au moins 15 ans : non — Construit en 2020.");
  });

  it("outre-mer : calendrier de la loi (G au 01/01/2028), gel depuis le 01/07/2024, rénovation d'ampleur exclue", async () => {
    const c = carte(texteDe(await afficher()), "Case Réunion");
    expect(c).toContain("à partir du 01/01/2028");
    expect(c).toContain("reconduit depuis le 01/07/2024");
    expect(c).toContain("Logement en métropole : non — La rénovation d'ampleur ne s'applique pas en outre-mer.");
    expect(c).not.toContain("MaPrimeRénov' rénovation d'ampleur (sous conditions)");
  });

  it("ancien DPE (2019) : plus valable depuis le 31/12/2024, même si le rapport annonce 2029 ; logement sans DPE : invitation à l'enregistrer", async () => {
    const t = texteDe(await afficher());
    expect(carte(t, "Ancien DPE")).toContain("DPE plus valable : établi le 20/05/2019, il ne l'était que jusqu'au 31/12/2024.");
    expect(carte(t, "Ancien DPE")).not.toContain("valable jusqu'au 19/05/2029");
    expect(carte(t, "Sans DPE")).toContain("DPE non enregistré");
    expect(carte(t, "Sans DPE")).toContain("Enregistrez le DPE de ce logement");
  });

  it("une société propriétaire : la condition « personne physique » reste à vérifier, jamais « non »", async () => {
    const tables = dossier();
    tables.persons = [{ ...o, id: "p1", nom: "SCI Tilleuls", qualite: "SCI" }];
    poser(tables);
    const c = carte(texteDe(await afficher()), "Studio Gambetta");
    expect(c).toContain("Bailleur personne physique : à vérifier — Le décret vise les personnes physiques");
    expect(c).toContain("MaPrimeRénov' rénovation d'ampleur (sous conditions)");
  });

  it("seuls les biens d'habitation : ni parking ni local, même avec un DPE (relecture du 29/11)", async () => {
    const tables = dossier();
    tables.biens.push(bien("bp", "Parking Vauban", "69006", 1990, "parking"), bien("bl", "Local Carnot", "69002", 1960, "local"));
    tables.lots.push(lot("lp", "bp"), lot("ll", "bl"));
    tables.diagnostics.push(dpe("d-l", "ll", "G", "2023-01-01", "2033-01-01"));
    poser(tables);
    const t = texteDe(await afficher());
    expect(t).not.toContain("Parking Vauban");
    expect(t).not.toContain("Local Carnot");
    expect(t).toContain("Studio Gambetta");
  });

  it("Saint-Martin (97150) : aucun calendrier affirmé ; propriétaire non renseigné : « à vérifier »", async () => {
    const tables = dossier();
    tables.biens.push(bien("bs", "Villa Saint-Martin", "97150"));
    tables.lots.push(lot("ls", "bs"));
    tables.diagnostics.push(dpe("d-s", "ls", "G", "2023-01-01", "2033-01-01"));
    tables.detentions = []; tables.persons = [];
    poser(tables);
    const c = carte(texteDe(await afficher()), "Villa Saint-Martin");
    expect(c).toContain("Code postal du bien à vérifier : le calendrier applicable n'a pas pu être déterminé.");
    expect(c).not.toContain("ne peut plus faire l'objet");
    expect(c).not.toContain("Loyer gelé");
    expect(c).toContain("Bailleur personne physique : à vérifier — Propriétaire du logement non renseigné.");
  });

  it("deux DPE en vigueur de classes différentes : le plus récent est retenu, et l'écran le signale", async () => {
    const tables = dossier();
    tables.diagnostics.push(dpe("d-g-2", "lg", "D", "2024-05-01", "2034-04-30"));
    poser(tables);
    const c = carte(texteDe(await afficher()), "Studio Gambetta");
    expect(c).toContain("Classe D");
    expect(c).toContain("Plusieurs DPE sont en vigueur pour ce logement (autre classe : G).");
  });

  it("date d'expiration saisie au-delà de dix ans : plafonnée", async () => {
    const tables = dossier();
    tables.diagnostics = tables.diagnostics.map(d => d.id === "d-d" ? { ...d, date_expiration: "2044-01-15" } : d);
    poser(tables);
    expect(carte(texteDe(await afficher()), "Maison Dumas")).toContain("DPE établi le 15/01/2024, valable jusqu'au 14/01/2034.");
  });

  it("nom du logement : le bien seul quand le logement porte son nom, sinon « bien — logement »", async () => {
    const tables = dossier();
    tables.lots = tables.lots.map(l => l.id === "lg" ? { ...l, nom: "Studio Gambetta" } : l.id === "lf" ? { ...l, nom: "2e étage" } : l);
    poser(tables);
    const t = texteDe(await afficher());
    expect(t).not.toContain("Studio Gambetta — Studio Gambetta");
    expect(t).toContain("T2 Foch — 2e étage");
  });

  it("vérifier un DPE auprès de l'ADEME : le formulaire dit ce qui est transmis avant l'envoi, et propose les logements", async () => {
    const html = await afficher();
    const t = texteDe(html);
    expect(t).toContain("Vérifier un DPE auprès de l'ADEME");
    expect(t).toContain("Gerimmo transmet ce seul numéro à l'ADEME, service public, pour retrouver le diagnostic. Le diagnostic retrouvé n'est pas enregistré dans Gerimmo.");
    expect(t).toContain("L'ADEME met ses données à jour chaque semaine : un DPE tout récent peut ne pas y être encore.");
    expect(html).toContain('name="numero"');
    expect(html).toMatch(/<option value="lg">Studio Gambetta<\/option>/);
    // Aucun résultat tant que rien n'est demandé.
    expect(t).not.toContain("DPE n°");
  });

  it("à connaître aussi : TVA en métropole seulement, CEE à vérifier", async () => {
    const t = texteDe(await afficher());
    expect(t).toContain("TVA à 5,5 %, en métropole");
    expect(t).toContain("Taux outre-mer non vérifié.");
    expect(t).toContain("Accès du bailleur à vérifier avec France Rénov'");
  });

  it("une lecture en échec n'affiche aucune liste partielle", async () => {
    poser(dossier(), { lecturesEnErreur: { diagnostics: "indisponible" } });
    const t = texteDe(await afficher());
    expect(t).toContain("n'ont pas pu être lus en entier. Aucune liste partielle n'est affichée");
    expect(t).not.toContain("Studio Gambetta");
  });

  it("les liens passent par /espace (décision D27) et proposent la simulation avec la classe du logement", async () => {
    const html = await afficher();
    expect(html).toContain('href="/espace/org/parc/bg/lots/lg"');
    expect(html).toContain('href="/espace/org/renovation?logement=lg&amp;avant=G#simulateur"');
    expect(html).not.toContain('href="/agence/');
  });
});

describe("écran « Rénovation et aides » — simulateur", () => {
  const saisie = { calcul: "1", avant: "F", apres: "C", ht: "40000", ttc: "42 200,00", revenus: "modeste", pret: "renovation_globale" };

  it("sans saisie : le formulaire seul, aucun résultat", async () => {
    const t = texteDe(await afficher());
    expect(t).toContain("Simuler des travaux");
    expect(t).not.toContain("Résultat pour un passage");
  });

  it("F vers C, 40 000 € HT, revenus modestes : prime indicative, reste à payer, éco-PTZ et déficit foncier", async () => {
    const t = texteDe(await afficher(saisie));
    expect(t).toContain("Résultat pour un passage de F à C (3 classes gagnées)");
    // 60 % × 40 000 € = 24 000 € ; plafond des aides 90 % × 42 200 € = 37 980 € (sans effet).
    // Relecture du 29/11 : un maximum non garanti, avec le renvoi vers France Rénov' sur la même ligne ; jamais « prime indicative ».
    expect(t).toContain("Prime : au plus 60 % de 40 000,00 € hors taxes, soit 24 000,00 € au maximum, non garantis : seule l'Anah l'accorde, après un rendez-vous obligatoire avec France Rénov' (0 808 800 700).");
    expect(t).not.toContain("Prime indicative");
    expect(t).toContain("Le gain de classes est celui que constate l'audit énergétique");
    expect(t).toContain("pas de prime si une maison individuelle garde un chauffage au gaz");
    expect(t).toContain("Reste à payer si la prime maximale est accordée : 18 200,00 €.");
    expect(t).toContain("dans la limite de 50 000,00 €, sur 20 ans au plus.");
    expect(t).toContain("si tout le devis porte sur des travaux de rénovation énergétique éligibles");
    expect(t).toContain("exercée en inscrivant ces dépenses ligne 224 bis de la déclaration n° 2044");
    // 18 200 € sur 20 ans : 75,84 € par mois (arrondi au centime supérieur).
    expect(t).toContain("Prêt sans intérêt possible jusqu'à 18 200,00 € (plafond de 50 000,00 €");
    expect(t).toContain("soit environ 75,84 € par mois sur 20 ans au plus.");
    expect(t).toContain("peut atteindre 21 400,00 € au lieu de 10 700,00 €");
    expect(t).toContain("Barème du 01/09/2026, dans la limite du budget de l'Anah.");
  });

  it("travaux au-delà du plafond : la base hors taxes est limitée (30 000 € pour 2 classes)", async () => {
    const t = texteDe(await afficher({ ...saisie, avant: "E", apres: "C", ht: "45000", ttc: "47475", revenus: "tres_modeste" }));
    expect(t).toContain("Prime : au plus 80 % de 30 000,00 € hors taxes (travaux retenus dans la limite de 30 000,00 €), soit 24 000,00 € au maximum");
  });

  it("logement classé D, ou gain d'une seule classe : pas de rénovation d'ampleur, et le dit", async () => {
    const d = texteDe(await afficher({ ...saisie, avant: "D", apres: "B" }));
    expect(d).toContain("La rénovation d'ampleur concerne les logements classés E, F ou G avant travaux ; le vôtre est classé D.");
    expect(d).toContain("La limite ordinaire de 10 700,00 € s'applique");
    expect(d).toContain("Reste à payer : 42 200,00 €.");
    const un = texteDe(await afficher({ ...saisie, avant: "F", apres: "E" }));
    expect(un).toContain("demande un gain d'au moins 2 classes ; de F à E, le gain est de 1.");
  });

  it("saisie incomplète ou incohérente : un message, aucun montant", async () => {
    expect(texteDe(await afficher({ ...saisie, ht: "abc" }))).toContain("Montant hors taxes des travaux :");
    expect(texteDe(await afficher({ ...saisie, ttc: "100" }))).toContain("Le montant toutes taxes comprises ne peut pas être inférieur au montant hors taxes.");
    expect(texteDe(await afficher({ ...saisie, revenus: "riche" }))).toContain("Choisissez la catégorie de revenus de votre foyer.");
    expect(texteDe(await afficher({ calcul: "1", avant: "G" }))).toContain("Choisissez la classe du DPE avant les travaux et la classe visée après.");
    for (const r of [{ ...saisie, ht: "abc" }, { ...saisie, ttc: "100" }]) expect(texteDe(await afficher(r))).not.toContain("au maximum");
    // Un TTC sans rapport avec le hors taxes (plus de 20 % d'écart) est une erreur de saisie.
    expect(texteDe(await afficher({ ...saisie, ht: "1000", ttc: "9000000" }))).toContain("dépasse le hors taxes de plus de 20 %");
    // « toString » et « constructor » ne sont ni une catégorie de revenus ni une nature de travaux.
    expect(texteDe(await afficher({ ...saisie, revenus: "toString" }))).toContain("Choisissez la catégorie de revenus de votre foyer.");
    expect(texteDe(await afficher({ ...saisie, pret: "constructor" }))).toContain("Choisissez la nature des travaux pour l'éco-prêt à taux zéro.");
  });

  it("simulation d'un logement que sa carte écarte (outre-mer, trop récent) : aucune prime chiffrée, et le motif", async () => {
    const reunion = texteDe(await afficher({ ...saisie, logement: "lr", avant: "G", apres: "D" }));
    expect(reunion).toContain("Simulation pour Case Réunion.");
    expect(reunion).toContain("Ce logement ne remplit pas une condition de la rénovation d'ampleur : logement en métropole (La rénovation d'ampleur ne s'applique pas en outre-mer).");
    expect(reunion).not.toContain("au maximum, non garantis");
    expect(reunion).toContain("Reste à payer : 42 200,00 €.");
    // Le logement reste porté par le formulaire pour le calcul suivant.
    expect(await afficher({ ...saisie, logement: "lr" })).toContain('<input type="hidden" name="logement" value="lr"/>');
    // Un identifiant inconnu (ou d'un autre espace) ne change rien : simulation sans logement.
    expect(texteDe(await afficher({ ...saisie, logement: "autre" }))).toContain("au maximum, non garantis");
  });

  it("éco-prêt « rénovation globale » sans gain de 2 classes : aucun montant, et pourquoi", async () => {
    const t = texteDe(await afficher({ ...saisie, avant: "F", apres: "E" }));
    expect(t).toContain("L'éco-prêt « rénovation globale » demande un audit montrant un gain d'au moins 2 classes ; de F à E, le gain est de 1.");
    expect(t).not.toContain("Prêt sans intérêt possible");
    expect(texteDe(await afficher({ ...saisie, avant: "F", apres: "E", pret: "une_action" }))).toContain("Prêt sans intérêt possible jusqu'à 15 000,00 €");
  });

  it("le lien « Simuler des travaux pour ce logement » préremplit la classe sans afficher d'erreur ni de résultat", async () => {
    const html = await afficher({ logement: "lg", avant: "G" });
    expect(texteDe(html)).toContain("Simulation pour Studio Gambetta.");
    expect(html).toMatch(/<option value="G" selected="">G<\/option>/);
    expect(html).not.toContain('role="alert"');
    expect(texteDe(html)).not.toContain("Résultat pour un passage");
  });

  it("simuler() : pur, sans arrondi caché ; les montants saisis à la française sont lus", () => {
    const r = simuler({ calcul: "1", avant: "G", apres: "D", ht: "12 500,50", ttc: "13188,03", revenus: "intermediaire", pret: "deux_travaux" });
    expect(r.etat).toBe("ok");
    if (r.etat !== "ok") return;
    expect(r.simulation).toMatchObject({ gain: 3, htCents: 1_250_050, ttcCents: 1_318_803, resteAPayerCents: 1_318_803 - 562_523 });
    expect(r.simulation.prime).toMatchObject({ baseCents: 1_250_050, taux: 0.45, primeCents: 562_523 });
    expect(r.simulation.ecoPtz).toMatchObject({ plafondCents: 2_500_000, montantCents: 756_280, dureeMaxAnnees: 15 });
    expect(r.simulation.motifSansPret).toBeNull();
    expect(r.simulation.deficit).toEqual({ eligible: true, limiteCents: 2_140_000 });
    expect(simuler({})).toEqual({ etat: "vide" });
    expect(simuler({ avant: "G", apres: "D", ht: "100", ttc: "100", revenus: "modeste", pret: "une_action" })).toEqual({ etat: "vide" });
  });
});
