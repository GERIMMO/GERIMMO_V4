import { beforeEach, expect, test, vi } from "vitest";
import { controlerPieces, type DossierPieces } from "@/domaines/01-location/pieces";
import { examinerPiecesBail, type SourcePieces } from "@/socle/pieces-bail";

const session = vi.hoisted(() => ({ compte: "" }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({
    data: { user: session.compte ? { id: session.compte } : null }, error: null,
  }) } }),
}));

const cible = { organisationId: "ici", bailId: "bail" };
const titulaire = { compteId: "alice", organisationId: cible.organisationId, role: "proprietaire_direct" } as const;
const contexte = {
  compteId: titulaire.compteId,
  adhesion: { ...titulaire, statut: "active" } as const,
  lien: { ...titulaire, bailId: cible.bailId },
};
const lot = { ...cible, lotId: "logement", bienId: "immeuble" };
const dpe = {
  ...lot, type: "dpe", documentId: "diagnostic", classeDpe: "C",
  realiseLe: "2025-01-01", valableJusquAu: "2034-12-31", validiteVerifiee: true,
} as const;
const reference = {
  ...cible, lotId: lot.lotId, source: "Arrêté fictif 2026", du: "2026-01-01", au: "2026-12-31", plafondCentimes: 80000,
};
const bail: DossierPieces = {
  ...lot, signatureLe: "2026-06-30", codePostal: "75001", anneeConstruction: 2005,
  risquesRequis: false, bruitRequis: false,
  installations: [
    { type: "gaz", situation: "absente", date_installation: null },
    { type: "electricite", situation: "date_connue", date_installation: "2025-01-01" },
  ],
  pieces: [dpe], encadrement: "applicable", reference, loyerHcCentimes: 80000,
  complementCentimes: 0, justification: "", complementAdmissibleVerifie: false,
};

const verifier = (ecart: Partial<DossierPieces>) => controlerPieces(contexte, { ...bail, ...ecart }).blocages;
const source = (dossier: DossierPieces): SourcePieces => ({
  droits: vi.fn(async () => contexte),
  dossierAutorise: vi.fn(async () => dossier),
});
beforeEach(() => { session.compte = titulaire.compteId; });

test("seuls les justificatifs exigés et leurs références datées sont remis au bailleur", async () => {
  const origine = source({ ...bail, pieces: [dpe, { ...dpe, type: "gaz", documentId: "hors-dossier" }] });
  expect(await examinerPiecesBail(origine, cible)).toEqual({
    blocages: [],
    pieces: [{ type: "dpe", documentId: "diagnostic", realiseLe: "2025-01-01", valableJusquAu: "2034-12-31" }],
    reference: { source: reference.source, du: reference.du, au: reference.au, plafondCentimes: 80000 },
  });
  expect(origine.droits).toHaveBeenCalledWith("alice", cible);
  expect(origine.dossierAutorise).toHaveBeenCalledWith("alice", cible);
});

test("dossier incomplet, chaque justificatif requis est nommé et aucune pièce partielle ne sort", async () => {
  const origine = source({
    ...bail, anneeConstruction: 1948, risquesRequis: true, bruitRequis: true,
    installations: [
      { type: "gaz", situation: "plus_15_ans", date_installation: null },
      { type: "electricite", situation: "plus_15_ans", date_installation: null },
    ],
  });
  const resultat = await examinerPiecesBail(origine, cible);
  expect(resultat.pieces).toEqual([]);
  expect(resultat.reference).toBeNull();
  expect(resultat.blocages).toHaveLength(5);
  for (const nom of ["plomb", "gaz", "électricité", "risques", "nuisances"]) {
    expect(resultat.blocages.join(" ")).toContain(nom);
  }
});

test("un rapport du bien peut justifier le zonage, jamais le DPE de son lot", async () => {
  const erp = { ...dpe, type: "erp", lotId: null, documentId: "etat", realiseLe: "2026-04-01", valableJusquAu: "2026-09-30" } as const;
  expect(verifier({ risquesRequis: true, pieces: [dpe, erp] })).toEqual([]);
  expect(() => verifier({ pieces: [{ ...dpe, lotId: null }] })).toThrow("Accès refusé");
});

test.each([
  [[], /à joindre/],
  [[dpe, dpe], /double/],
  [[{ ...dpe, documentId: "" }], /à joindre/],
  [[{ ...dpe, validiteVerifiee: false }], /à vérifier/],
  [[{ ...dpe, realiseLe: "2026-07-01" }], /à vérifier/],
  [[{ ...dpe, valableJusquAu: "2026-06-29" }], /expiré/],
  [[{ ...dpe, valableJusquAu: null }], /validité/],
  [[{ ...dpe, realiseLe: "2019-01-01" }], /Renouvelez/],
  [[{ ...dpe, classeDpe: "H" }], /classe énergétique/],
] as const)("rapport inutilisable %#", (pieces, raison) => {
  expect(verifier({ pieces }).join(" ")).toMatch(raison);
});

test.each(["gaz", "electricite", "erp", "plomb"] as const)("la date saisie ne prolonge pas un rapport %s", type => {
  const piece = { ...dpe, documentId: type, type, plombAuSeuilOuPlus: true,
    realiseLe: type === "erp" ? "2025-12-30" : "2020-06-30" };
  const ecart = {
    anneeConstruction: type === "plomb" ? 1948 : 2000, risquesRequis: type === "erp",
    installations: bail.installations.map(i => i.type === type
      ? { ...i, situation: "plus_15_ans" as const, date_installation: null } : i),
    pieces: [dpe, piece],
  };
  expect(verifier({ ...ecart, signatureLe: "2026-06-29" })).toEqual([]);
  expect(verifier(ecart).join(" ")).toMatch(/renouveler/);
});

test("seul un résultat plomb vérifié sous le seuil permet de conserver un ancien constat sans échéance", () => {
  const piece = { ...dpe, type: "plomb", documentId: "constat", realiseLe: "2016-01-01", valableJusquAu: null } as const;
  expect(verifier({ anneeConstruction: 1948, pieces: [dpe, piece] }).join(" ")).toMatch(/résultat/);
  expect(verifier({ anneeConstruction: 1948, pieces: [dpe, { ...piece, plombAuSeuilOuPlus: false }] })).toEqual([]);
});

test("la date, le territoire et les obligations inconnues ne donnent pas un accord implicite", () => {
  expect(verifier({ signatureLe: "2026-02-29" }).join(" ")).toMatch(/date/);
  expect(verifier({ signatureLe: "2024-12-31" }).join(" ")).toMatch(/historique/);
  expect(verifier({ codePostal: "97133" }).join(" ")).toMatch(/territoire/);
  expect(verifier({ installations: [], risquesRequis: null, bruitRequis: null, anneeConstruction: null })).toHaveLength(5);
});

test.each([
  ["75001", "G", "2025-01-01"], ["69001", "F", "2028-01-01"], ["33000", "E", "2034-01-01"],
  ["97100", "G", "2028-01-01"], ["97200", "F", "2031-01-01"],
])("calendrier énergétique %s, classe %s à partir du %s", (codePostal, classeDpe, signatureLe) => {
  const dossier = { codePostal, signatureLe, pieces: [{ ...dpe, classeDpe }],
    encadrement: "hors_zone", reference: null } as const;
  expect(verifier(dossier).join(" ")).toMatch(/Classe .* incompatible/);
  if (signatureLe > "2025-01-01") {
    const veille = new Date(signatureLe);
    veille.setUTCDate(veille.getUTCDate() - 1);
    expect(verifier({ ...dossier, signatureLe: veille.toISOString().slice(0, 10) })).toEqual([]);
  }
});

test.each([
  { reference: null }, { reference: { ...reference, du: "2026-07-01" } },
  { reference: { ...reference, au: "2026-06-29" } }, { reference: { ...reference, source: "" } },
  { reference: { ...reference, plafondCentimes: NaN } }, { encadrement: "a_verifier" },
] as const)("un arrêté inapplicable ne justifie pas le loyer %#", ecart => {
  expect(verifier(ecart).join(" ")).toMatch(/arrêté/);
});

test("un centime de trop, un motif seul ou une classe F ne suffisent pas à justifier un complément", () => {
  const complement = { loyerHcCentimes: 80001, complementCentimes: 1, justification: "Caractéristique vérifiée",
    complementAdmissibleVerifie: true };
  expect(verifier({ loyerHcCentimes: 80001 }).join(" ")).toMatch(/plafond/);
  expect(verifier(complement)).toEqual([]);
  expect(verifier({ ...complement, justification: " " }).join(" ")).toMatch(/justifiez/);
  expect(verifier({ ...complement, complementAdmissibleVerifie: false }).join(" ")).toMatch(/justifiez/);
  expect(verifier({ ...complement, loyerHcCentimes: 80000 }).join(" ")).toMatch(/majoré/);
  expect(verifier({ ...complement, pieces: [{ ...dpe, classeDpe: "F" }] }).join(" ")).toMatch(/interdit/);
  expect(verifier({ ...complement, complementCentimes: -1 }).join(" ")).toMatch(/Vérifiez/);
});

test("R4, aucun chargement avant la session, l’adhésion et le lien au bail", async () => {
  const origine = source(bail);
  for (const compte of ["", "autre"]) {
    session.compte = compte;
    await expect(examinerPiecesBail(origine, cible)).rejects.toThrow("Accès refusé");
  }
  session.compte = "alice";
  origine.droits = async () => ({ ...contexte, adhesion: { ...contexte.adhesion, statut: "inactive" } });
  await expect(examinerPiecesBail(origine, cible)).rejects.toThrow("Accès refusé");
  origine.droits = async () => ({ ...contexte, lien: null });
  await expect(examinerPiecesBail(origine, cible)).rejects.toThrow("Accès refusé");
  for (const role of ["garant", "locataire"] as const) {
    origine.droits = async () => ({ ...contexte,
      adhesion: { ...contexte.adhesion, role }, lien: { ...contexte.lien, role } });
    await expect(examinerPiecesBail(origine, cible)).rejects.toThrow("Accès refusé");
  }
  expect(origine.dossierAutorise).not.toHaveBeenCalled();
});

test("R4, le remplacement du bail, d’une pièce ou de l’arrêté ne révèle aucune information", async () => {
  for (const ecart of [{ organisationId: "ailleurs" }, { bailId: "autre" }, { lotId: "autre" }]) {
    const dossiers = [
      { ...bail, ...ecart },
      { ...bail, pieces: [{ ...dpe, ...ecart }] },
      { ...bail, reference: { ...reference, ...ecart } },
    ];
    for (const dossier of dossiers) {
      await expect(examinerPiecesBail(source(dossier), cible)).rejects.toThrow("Accès refusé");
    }
  }
  expect(() => verifier({ pieces: [{ ...dpe, bienId: "ailleurs" }] })).toThrow("Accès refusé");
});
