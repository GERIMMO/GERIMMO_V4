/**
 * RÉNOVATION — vérifier un DPE auprès de l'ADEME : l'action du propriétaire (29/11/2026, décision du dirigeant). Le lecteur de
 * l'ADEME est simulé (ses propres tests : tests/renovation-ademe.test.ts) ; la base applique vraiment les filtres.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseSimulee, type BaseSimulee, type Ligne } from "./fixtures/base-simulee";

const NUMERO = "2669E0081199X";

// ---------------------------------------------------------------------------------------------------------------------------
// L'action du propriétaire
// ---------------------------------------------------------------------------------------------------------------------------

const banc = vi.hoisted(() => ({ base: null as unknown, proprietaire: true, traversee: false, lecture: null as unknown, appels: [] as string[], service: true, limite: { data: true as unknown, error: null as unknown }, compteurs: [] as { fonction: string; args: unknown }[] }));
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: async () => ({ supabase: (banc.base as BaseSimulee).client, user: { id: "compte-1" }, estProprietaire: banc.proprietaire, traverseeLectureSeule: banc.traversee }) }));
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => banc.service ? { rpc: async (fonction: string, args: unknown) => { banc.compteurs.push({ fonction, args }); return banc.limite; } } : null }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/ged", async (original) => ({ ...(await original<typeof import("../src/lib/ged")>()), aujourdhuiParis: () => "2026-11-29" }));
vi.mock("@/lib/renovation/ademe", async (original) => ({ ...(await original<typeof import("../src/lib/renovation/ademe")>()), lireDpeAdeme: async (numero: string) => { banc.appels.push(numero); return banc.lecture; } }));

import { enregistrerNumeroDpe, verifierDpeAdeme } from "../src/app/actions/renovation";

const LOT = "11111111-1111-4111-8111-111111111111", LOT_AUTRE = "22222222-2222-4222-8222-222222222222";
const o = { organization_id: "org" };
const dossier = (): Record<string, Ligne[]> => ({
  lots: [{ ...o, id: LOT }, { organization_id: "autre", id: LOT_AUTRE }],
  diagnostics: [
    { ...o, id: "d1", lot_id: LOT, type: "dpe", classe_dpe: "F", date_realisation: "2022-09-01", archived_at: null, created_at: "2022-09-02T10:00:00Z" },
    { ...o, id: "d0", lot_id: LOT, type: "dpe", classe_dpe: "G", date_realisation: "2021-08-01", archived_at: "2022-09-02T10:00:00Z", created_at: "2021-08-02T10:00:00Z" },
  ],
});
const DPE = { numero: NUMERO, nature: "existant", classe: "E", classeGes: "E", etabliLe: "2026-01-12", finValidite: "2036-01-11", typeBatiment: "appartement", anneeConstruction: 1965, surface: 73.9, adresse: "13bis Rue Saint Isidore 69003 Lyon", codePostal: "69003", remplace: null };
const formulaire = (champs: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(champs)) f.set(k, v); return f; };
const verifier = (champs: Record<string, string>) => verifierDpeAdeme("org", {}, formulaire(champs));

beforeEach(() => {
  banc.base = baseSimulee(dossier()); banc.proprietaire = true; banc.traversee = false; banc.appels = [];
  banc.service = true; banc.limite = { data: true, error: null }; banc.compteurs = [];
  banc.lecture = { etat: "trouve", dpe: DPE, remplacePar: null, donneesAu: "2026-11-25" };
});

describe("verifierDpeAdeme (action)", () => {
  it("réservée au propriétaire, hors supervision ; rien n'est envoyé sinon", async () => {
    banc.proprietaire = false;
    expect(await verifier({ numero: NUMERO })).toEqual({ erreur: "Accès refusé." });
    banc.proprietaire = true; banc.traversee = true;
    expect(await verifier({ numero: NUMERO })).toEqual({ erreur: "Accès refusé." });
    expect(banc.appels).toEqual([]);
    expect(banc.compteurs).toEqual([]);
  });

  it("numéro mal formé ou logement d'un autre espace : refus AVANT tout envoi à l'ADEME", async () => {
    expect((await verifier({ numero: "12345" })).erreur).toMatch(/13 caractères/);
    // La saisie est rendue au formulaire telle que tapée (bornée), pour corriger sans tout retaper.
    expect(await verifier({ numero: "2669E008119X", logement: LOT })).toMatchObject({ saisie: { numero: "2669E008119X", logement: LOT } });
    expect((await verifier({ numero: "x".repeat(500) })).saisie?.numero).toHaveLength(20);
    expect((await verifier({ numero: NUMERO, logement: "pas-un-uuid" })).erreur).toMatch(/Logement inconnu/);
    expect((await verifier({ numero: NUMERO, logement: LOT_AUTRE })).erreur).toMatch(/Logement inconnu/);
    expect(banc.appels).toEqual([]);
    // Une saisie refusée ne consomme pas la limite d'usage.
    expect(banc.compteurs).toEqual([]);
  });

  it("sans logement : le DPE officiel, sa validité au jour de Paris, aucune comparaison", async () => {
    const r = await verifier({ numero: " 2669 e 0081199 x " });
    expect(banc.appels).toEqual([NUMERO]);
    expect(r).toEqual({ saisie: { numero: NUMERO, logement: "" }, numero: NUMERO, resultat: { dpe: DPE, ancienNumero: null, remplacePar: null, valable: true, comparaison: null, donneesAu: "2026-11-25" } });
    banc.lecture = { etat: "trouve", dpe: { ...DPE, finValidite: "2026-11-28" }, remplacePar: null, donneesAu: null };
    expect((await verifier({ numero: NUMERO })).resultat?.valable).toBe(false);
  });

  it("avec un logement : compare au DPE retenu (le plus récent non archivé), classes différentes puis identiques", async () => {
    const differe = await verifier({ numero: NUMERO, logement: LOT });
    expect(differe.resultat?.comparaison).toEqual({ logementId: LOT, enregistre: { id: "d1", classe: "F", etabliLe: "2022-09-01", numero: null }, memeClasse: false, memeDate: false });
    banc.lecture = { etat: "trouve", dpe: { ...DPE, classe: "F", etabliLe: "2022-09-01" }, remplacePar: null, donneesAu: null };
    expect((await verifier({ numero: NUMERO, logement: LOT })).resultat?.comparaison).toMatchObject({ memeClasse: true, memeDate: true });
    // Logement sans DPE enregistré : dit, sans comparer.
    const tables = dossier(); tables.diagnostics = [];
    banc.base = baseSimulee(tables);
    expect((await verifier({ numero: NUMERO, logement: LOT })).resultat?.comparaison).toEqual({ logementId: LOT, enregistre: null, memeClasse: null, memeDate: null });
    // DPE enregistré sans classe (ou classe vide) : rien à comparer, jamais « les classes diffèrent » (relecture du 29/11).
    for (const classe of [null, ""]) {
      const sansClasse = dossier(); sansClasse.diagnostics[0].classe_dpe = classe;
      banc.base = baseSimulee(sansClasse);
      expect((await verifier({ numero: NUMERO, logement: LOT })).resultat?.comparaison).toMatchObject({ enregistre: { classe: null, etabliLe: "2022-09-01" }, memeClasse: null });
    }
  });

  it("DPE remplacé : le résultat est le DPE qui le remplace, l'ancien numéro est dit, la comparaison se fait avec le nouveau", async () => {
    const NOUVEAU = { ...DPE, numero: "2675E0004081B", classe: "F", etabliLe: "2026-01-02", remplace: NUMERO };
    banc.lecture = { etat: "remplace", par: NOUVEAU, donneesAu: "2026-11-25" };
    const r = await verifier({ numero: NUMERO, logement: LOT });
    expect(r.erreur).toBeUndefined();
    // Le champ garde le numéro tapé ; le résultat porte le nouveau.
    expect(r.saisie).toEqual({ numero: NUMERO, logement: LOT });
    expect(r.resultat).toMatchObject({ dpe: NOUVEAU, ancienNumero: NUMERO, remplacePar: null, valable: true, donneesAu: "2026-11-25", comparaison: { memeClasse: true, memeDate: false } });
  });

  it("limite d'usage par compte : une clé par compte, comptée seulement pour une saisie valable ; au-delà, rien n'est envoyé à l'ADEME", async () => {
    await verifier({ numero: NUMERO, logement: LOT });
    expect(banc.compteurs).toEqual([{ fonction: "autoriser_lien_mot_de_passe_cle", args: { p_cle: "verification-dpe-ademe:compte:compte-1", p_max: 60 } }]);
    expect(banc.appels).toEqual([NUMERO]);
    banc.appels = [];
    banc.limite = { data: false, error: null };
    expect(await verifier({ numero: NUMERO })).toEqual({ saisie: { numero: NUMERO, logement: "" }, numero: NUMERO, erreur: expect.stringMatching(/60 vérifications en une heure/) });
    // Compteur illisible ou clé de service absente : refus, jamais d'envoi sans limite.
    banc.limite = { data: null, error: { message: "panne" } };
    expect((await verifier({ numero: NUMERO })).erreur).toMatch(/n’est pas disponible pour l’instant/);
    banc.service = false;
    expect((await verifier({ numero: NUMERO })).erreur).toMatch(/n’est pas disponible pour l’instant/);
    expect(banc.appels).toEqual([]);
  });

  it("service en défaut ou numéro introuvable : un message clair, aucun résultat", async () => {
    banc.lecture = { etat: "indisponible" };
    expect(await verifier({ numero: NUMERO })).toEqual({ saisie: { numero: NUMERO, logement: "" }, numero: NUMERO, erreur: expect.stringMatching(/n’a pas répondu/) });
    banc.lecture = { etat: "introuvable", donneesAu: "2026-11-25" };
    const r = await verifier({ numero: NUMERO });
    expect(r.erreur).toContain(`Aucun DPE ne porte le numéro ${NUMERO} dans les données publiées par l’ADEME, mises à jour le 25/11/2026.`);
    // Les deux autres causes sont dites : DPE tout récent, DPE d'avant juillet 2021 (relecture du 29/11).
    expect(r.erreur).toMatch(/ces derniers jours peut ne pas être encore publié/);
    expect(r.erreur).toMatch(/avant juillet 2021/);
    banc.lecture = { etat: "introuvable", donneesAu: null };
    expect((await verifier({ numero: NUMERO })).erreur).toContain("dans les données publiées par l’ADEME. Vérifiez");
    expect(r.resultat).toBeUndefined();
  });

  it("le numéro enregistré avec le DPE du logement est rendu pour la comparaison (normalisé, jamais une valeur mal formée)", async () => {
    const tables = dossier(); tables.diagnostics[0].numero_dpe = NUMERO;
    banc.base = baseSimulee(tables);
    expect((await verifier({ numero: NUMERO, logement: LOT })).resultat?.comparaison?.enregistre).toMatchObject({ id: "d1", numero: NUMERO });
    tables.diagnostics[0].numero_dpe = "n'importe quoi";
    banc.base = baseSimulee(tables);
    expect((await verifier({ numero: NUMERO, logement: LOT })).resultat?.comparaison?.enregistre?.numero).toBeNull();
  });
});

// Décision du dirigeant du 29/11/2026 : « Oui, enregistre le numéro du DPE ». Attendus revus après la relecture indépendante.
describe("enregistrerNumeroDpe (action)", () => {
  const D1 = "33333333-3333-4333-8333-333333333333", D_ARCHIVE = "44444444-4444-4444-8444-444444444444", D_AUTRE = "55555555-5555-4555-8555-555555555555", D_ERP = "66666666-6666-4666-8666-666666666666", D_VOISIN = "77777777-7777-4777-8777-777777777777";
  const LOT_VOISIN = "88888888-8888-4888-8888-888888888888", AUTRE_NUMERO = "2575E2183562F";
  const tables = (): Record<string, Ligne[]> => ({
    diagnostics: [
      { ...o, id: D1, lot_id: LOT, type: "dpe", classe_dpe: "E", numero_dpe: null, archived_at: null },
      { ...o, id: D_ARCHIVE, lot_id: LOT, type: "dpe", classe_dpe: "G", numero_dpe: null, archived_at: "2022-09-02T10:00:00Z" },
      { ...o, id: D_ERP, lot_id: LOT, type: "erp", classe_dpe: null, numero_dpe: null, archived_at: null },
      // Un autre logement du MÊME espace, diagnostiqué le même jour avec la même classe.
      { ...o, id: D_VOISIN, lot_id: LOT_VOISIN, type: "dpe", classe_dpe: "E", numero_dpe: null, archived_at: null },
      { organization_id: "autre", id: D_AUTRE, lot_id: LOT_AUTRE, type: "dpe", classe_dpe: "E", numero_dpe: null, archived_at: null },
    ],
  });
  const geste = (champs: Record<string, string>) => enregistrerNumeroDpe("org", {}, formulaire({ diagnostic: D1, logement: LOT, numero: NUMERO, geste: "garder", ...champs }));
  const numeros = () => Object.fromEntries(((banc.base as BaseSimulee).tables.diagnostics as Ligne[]).map(d => [d.id, d.numero_dpe]));
  const poser = (surcharge: (t: Record<string, Ligne[]>) => void = () => {}, options = {}) => { const t = tables(); surcharge(t); banc.base = baseSimulee(t, { modifiables: ["diagnostics"], ...options }); };
  beforeEach(() => poser());

  it("réservée au propriétaire, hors supervision", async () => {
    banc.proprietaire = false;
    expect(await geste({})).toEqual({ erreur: "Accès refusé." });
    banc.proprietaire = true; banc.traversee = true;
    expect(await geste({})).toEqual({ erreur: "Accès refusé." });
    expect(numeros()[D1]).toBeNull();
  });

  it("« garder » : le numéro normalisé sur le DPE en vigueur du logement, sans aucun appel à l'ADEME", async () => {
    expect(await geste({ numero: " 2669 e 0081199 x " })).toEqual({ succes: `Numéro ${NUMERO} enregistré avec le DPE de ce logement.` });
    expect(numeros()).toEqual({ [D1]: NUMERO, [D_ARCHIVE]: null, [D_ERP]: null, [D_VOISIN]: null, [D_AUTRE]: null });
    expect(banc.appels).toEqual([]);
    expect(banc.compteurs).toEqual([]);
  });

  it("le diagnostic doit être celui du logement comparé : un DPE voisin, archivé, d'un autre type ou d'un autre espace ne reçoit rien", async () => {
    // Relecture du 29/11 : sans le logement, le DPE d'un voisin de l'espace pouvait recevoir le numéro.
    expect((await geste({ diagnostic: D_VOISIN })).erreur).toMatch(/le DPE de ce logement a changé/);
    expect((await geste({ diagnostic: D1, logement: LOT_VOISIN })).erreur).toMatch(/le DPE de ce logement a changé/);
    for (const id of [D_ARCHIVE, D_ERP, D_AUTRE]) expect((await geste({ diagnostic: id })).erreur).toMatch(/le DPE de ce logement a changé/);
    expect(Object.values(numeros()).every(n => n === null)).toBe(true);
  });

  it("saisie illisible : numéro mal formé, identifiants ou geste inconnus ; rien n'est écrit", async () => {
    const illisibles: Record<string, string>[] = [{ numero: "12345" }, { diagnostic: "pas-un-uuid" }, { logement: "" }, { geste: "ecraser" }, { geste: "" }, { geste: "remplacer" }, { geste: "retirer", ancien: "x" }];
    for (const faux of illisibles)
      expect((await geste(faux)).erreur, JSON.stringify(faux)).toMatch(/illisible/);
    expect(Object.values(numeros()).every(n => n === null)).toBe(true);
  });

  it("jamais d'écrasement silencieux : « garder » ne remplace pas un numéro déjà gardé", async () => {
    poser(t => { t.diagnostics[0].numero_dpe = AUTRE_NUMERO; });
    expect((await geste({})).erreur).toMatch(/le DPE de ce logement a changé/);
    expect(numeros()[D1]).toBe(AUTRE_NUMERO);
  });

  it("« remplacer » et « retirer » portent sur le numéro que le propriétaire a sous les yeux", async () => {
    poser(t => { t.diagnostics[0].numero_dpe = AUTRE_NUMERO; });
    // Le numéro a changé entre-temps (autre onglet) : refus, rien n'est écrit.
    expect((await geste({ geste: "remplacer", ancien: "2099Z0000000Z" })).erreur).toMatch(/le DPE de ce logement a changé/);
    expect(numeros()[D1]).toBe(AUTRE_NUMERO);
    expect(await geste({ geste: "remplacer", ancien: AUTRE_NUMERO })).toEqual({ succes: `Numéro ${NUMERO} enregistré avec le DPE de ce logement.` });
    expect(numeros()[D1]).toBe(NUMERO);
    expect(await geste({ geste: "retirer", ancien: NUMERO, numero: "" })).toEqual({ succes: "Numéro retiré du DPE de ce logement." });
    expect(numeros()[D1]).toBeNull();
  });

  it("refus de la base (abonnement suspendu, lecture seule…) : son message est rendu, pas « réessayez »", async () => {
    poser(() => {}, { modificationsEnErreur: { diagnostics: "Abonnement suspendu : la saisie est fermée." } });
    expect(await geste({})).toEqual({ erreur: "Abonnement suspendu : la saisie est fermée." });
    expect(numeros()[D1]).toBeNull();
  });
});
