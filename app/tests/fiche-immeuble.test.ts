import { describe, expect, it } from "vitest";
import { etatDuLot, etatRevision, immeubleEnRegle, jourLu, lireReperesDesBaux, loyerDuMois, seReconduit, typeDuLot, type BailDImmeuble } from "@/lib/fiche-immeuble";
import type { TacheAccueil } from "@/lib/taches-accueil-proprietaire";

// Biens et locations (maquette validée le 30/12/2026) : chaque mot de l'écran vient d'une règle déjà en service.
const JOUR = "2026-12-30";
const bail = (reste: Partial<BailDImmeuble> = {}): BailDImmeuble => ({ id: "b", etat: "actif", type: "nu", date_debut: "2025-06-15", date_fin: null, revision_irl: true, ...reste });

describe("l'état d'un lot en un mot", () => {
  const lire = (reste: Partial<Parameters<typeof etatDuLot>[0]> = {}) => etatDuLot({ etat: "loue", baux: [{ id: "b", etat: "actif", fin: "2028-06-14", reconduit: true }], retards: new Map(), jour: JOUR, ...reste });
  it("l'impayé passe avant le départ, le départ avant la fin de bail", () => {
    expect(lire()).toEqual({ texte: "À jour", ton: "bon" });
    expect(lire({ etat: "preavis", retards: new Map([["b", 1]]) }).texte).toBe("Loyer attendu");
    expect(lire({ etat: "preavis" }).texte).toBe("Départ prévu");
    expect(lire({ baux: [{ id: "b", etat: "actif", fin: "2027-01-12", reconduit: false }] }).texte).toBe("Fin de bail");
    expect(lire({ baux: [{ id: "b", etat: "actif", fin: "2027-03-01", reconduit: false }] }).texte).toBe("À jour");
  });
  it("un bail qui se reconduit n'est jamais « Fin de bail », même à douze jours de son terme (audit du 31/12/2026)", () => {
    expect(lire({ baux: [{ id: "b", etat: "actif", fin: "2027-01-12", reconduit: true }] })).toEqual({ texte: "À jour", ton: "bon" });
    expect(seReconduit(bail())).toBe(true);
    expect(seReconduit(bail({ type: "meuble" }))).toBe(true);
    expect(seReconduit(bail({ type: "colocation", meuble_etudiant: false }))).toBe(true);
    // Il finit : congé enregistré, date de fin inscrite, bail étudiant de neuf mois.
    expect(seReconduit(bail({ etat: "preavis" }))).toBe(false);
    expect(seReconduit(bail({ date_fin: "2027-01-31" }))).toBe(false);
    expect(seReconduit(bail({ type: "meuble", meuble_etudiant: true }))).toBe(false);
    // La mention étudiante n'existe pas en location vide : elle n'y change rien.
    expect(seReconduit(bail({ meuble_etudiant: true }))).toBe(true);
  });
  it("des loyers illisibles ne deviennent jamais « À jour », un lot sans bail n'est « Libre » que s'il est disponible", () => {
    expect(lire({ retards: null })).toEqual({ texte: "Loyers non lus", ton: "attente" });
    expect(lire({ etat: "disponible", baux: [] }).texte).toBe("Libre");
    expect(lire({ etat: "brouillon", baux: [] }).texte).not.toBe("Libre");
  });
});

describe("le loyer du mois d'un bail", () => {
  const ligne = (montant_du: number, montant_couvert: number, statut = "attendu") => ({ bail_id: "b", montant_du, montant_couvert, statut });
  it("reçu, attendu, en partie, ou rien d'attendu", () => {
    expect(loyerDuMois("b", [ligne(720, 720)], new Map())).toEqual({ texte: "Reçu", ton: "bon" });
    expect(loyerDuMois("b", [ligne(720, 0)], new Map())).toEqual({ texte: "Attendu", ton: "attente" });
    expect(loyerDuMois("b", [ligne(720, 0)], new Map([["b", 72000]])).ton).toBe("urgent");
    expect(loyerDuMois("b", [ligne(720.5, 20)], new Map()).texte).toBe("Reste 700,50\u00A0€");
    expect(loyerDuMois("b", [ligne(720, 0, "non_du")], new Map()).texte).toBe("Aucun loyer attendu");
    expect(loyerDuMois("b", null, null)).toEqual({ texte: "Non lu", ton: "attente" });
  });
});

describe("la révision du loyer", () => {
  it("demande passée sous silence, déjà faite, pas encore possible, bloquée ou non prévue", () => {
    expect(etatRevision(bail(), [], null, JOUR)).toEqual({ texte: "Avant le 14 juin 2027", ton: "attente" });
    expect(etatRevision(bail(), ["2026-07-01"], null, JOUR)).toEqual({ texte: "Le 15 juin 2027", ton: "neutre" });
    expect(etatRevision(bail({ date_debut: "2026-09-01" }), [], null, JOUR)).toEqual({ texte: "Le 1er sept. 2027", ton: "neutre" });
    expect(etatRevision(bail(), [], "G", JOUR).texte).toBe("Bloquée, DPE G");
    expect(etatRevision(bail({ revision_irl: false }), [], null, JOUR).texte).toBe("Non prévue au bail");
  });
});

describe("le terme de chaque bail", () => {
  const base = (rpc: (args: { p_bail: string }) => unknown, revisions: { data: unknown; error: unknown; count: number | null }) => {
    const requete: Record<string, unknown> = {};
    for (const m of ["select", "eq", "order"]) requete[m] = () => requete;
    requete.range = async () => revisions;
    return { from: () => requete, rpc: async (_: string, args: { p_bail: string }) => rpc(args) } as never;
  };
  it("se lit en base quand le bail court sans date de fin ; une date inscrite l'emporte ; une panne reste inconnue", async () => {
    const db = base(({ p_bail }) => p_bail === "casse" ? { data: null, error: { message: "panne" } } : { data: "2028-06-14", error: null }, { data: [], error: null, count: 0 });
    const lus = await lireReperesDesBaux(db, "org", [bail({ id: "court" }), bail({ id: "date", date_fin: "2027-02-01" }), bail({ id: "casse" })].map(b => ({ ...b, classeDpe: null })), JOUR);
    expect([...lus].map(([id, r]) => [id, r.fin])).toEqual(expect.arrayContaining([["court", "2028-06-14"], ["date", "2027-02-01"], ["casse", null]]));
  });
  it("sans les révisions enregistrées, aucune révision n'est annoncée", async () => {
    const lus = await lireReperesDesBaux(base(() => ({ data: null, error: null }), { data: null, error: { message: "panne" }, count: null }), "org", [{ ...bail(), classeDpe: null }], JOUR);
    expect(lus.get("b")).toEqual({ fin: null, reconduit: true, revision: null });
  });
});

describe("l'immeuble en règle", () => {
  const bien = { id: "bien", type: "immeuble", annee_construction: 2015, zone_tendue: true as boolean | null };
  const lots = [{ id: "a", nom: "Appartement 1" }, { id: "b", nom: "Appartement 2" }];
  const dpe = (lot_id: string, date_expiration: string) => ({ type: "dpe", lot_id, bien_id: null, date_expiration });
  const regles = (reste: Partial<Parameters<typeof immeubleEnRegle>[0]> = {}) => Object.fromEntries(immeubleEnRegle({ bien, lots, diagnostics: [], taches: [], consommationsIllisibles: false, ...reste }).map(p => [p.nom, p]));
  it("un DPE expiré ne couvre pas le logement, et le logement est nommé", () => {
    expect(regles({ diagnostics: [dpe("a", "2099-01-01"), dpe("b", "2020-01-01")] })["DPE des logements"]).toMatchObject({ etat: "1 à fournir", detail: "Appartement 2", ton: "attente" });
    expect(regles({ diagnostics: [dpe("a", "2099-01-01"), dpe("b", "2099-01-01")] })["DPE des logements"]).toMatchObject({ etat: "Tous valides", ton: "bon" });
  });
  it("une lecture en échec, une zone non renseignée et un relevé en attente se disent", () => {
    expect(regles({ diagnostics: null })["DPE des logements"].etat).toBe("Lecture impossible");
    expect(regles({ bien: { ...bien, zone_tendue: null } })["Préavis du locataire"].etat).toBe("À préciser");
    expect(regles()["Préavis du locataire"].etat).toBe("1 mois");
    expect(regles({ taches: [{ titre: "Relevé manquant" } as TacheAccueil] })["Charges et compteurs"]).toMatchObject({ etat: "1 à traiter", detail: "Relevé manquant" });
  });
  it("ne parle pas de l'assurance de l'immeuble, que Thira ne suit pas, ni de DPE pour un parking", () => {
    expect(Object.keys(regles()).join(" ")).not.toMatch(/assurance/i);
    expect(Object.keys(regles({ bien: { ...bien, type: "parking" } }))).toEqual(["Diagnostics de l’immeuble", "Charges et compteurs"]);
  });
});

it("les dates et le type du lot se lisent sans inventer ce qui manque", () => {
  expect(jourLu("2028-06-14")).toBe("14 juin 2028");
  expect(typeDuLot({ pieces: 2, surface_m2: null })).toBe("T2");
  expect(typeDuLot({ pieces: null, surface_m2: null })).toBe("");
});
