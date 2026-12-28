import { randomUUID } from "node:crypto";
import { bailDeTest, poolDeTest, url } from "./banc-paiement";
import { examinerBrouillon } from "@/socle/pieces-brouillon";
import { dansTransaction } from "@/socle/transaction";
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

test.skipIf(!url)("pièces SQL, droits relus et rapport courant du seul brouillon", async () => {
  const pool = poolDeTest();
  const compte = randomUUID();
  session.compte = compte;
  try {
    const actif = await bailDeTest(pool, compte);
    const autre = await bailDeTest(pool, randomUUID());
    const { organisationId } = actif;
    const bailId = randomUUID();
    const cibleBail = { organisationId, bailId };
    const { rows: [b] } = await pool.query(
      `insert into public.baux(id, organization_id, lot_id, type, etat, locataire_principal,
        loyer_hc, charges, date_conclusion_prevue, date_debut, encadrement_loyer)
       select $1, organization_id, lot_id, 'nu', 'brouillon', locataire_principal,
        800, 100, '2026-06-30', '2026-07-01', true from public.baux where id = $2 returning lot_id`,
      [bailId, actif.bailId],
    );
    const { rows: [immeuble] } = await pool.query(
      "update public.biens set annee_construction = 2005 where organization_id = $1 returning id", [organisationId],
    );
    await dansTransaction(pool, async db => {
      await db.query("select set_config('request.jwt.claims',$1,true)",
        [JSON.stringify({ sub: compte, role: "authenticated", aal: "aal2" })]);
      await db.query("set local role authenticated");
      await db.query(
        `insert into public.qualifications_diagnostics_lot(organization_id, lot_id, type, situation, date_installation)
         values ($1,$2,'gaz','absente',null), ($1,$2,'electricite','date_connue','2025-01-01')`,
        [organisationId, b.lot_id],
      );
    });
    const logement = { ...cibleBail, lotId: b.lot_id, bienId: immeuble.id };
    const complement = {
      ...logement, reference: { ...reference, ...cibleBail, lotId: b.lot_id }, risquesRequis: false,
      bruitRequis: false, encadrement: "applicable" as const, complementAdmissibleVerifie: false,
    };
    const lire = vi.fn(async () => complement);
    for (const demande of [actif, { ...cibleBail, organisationId: autre.organisationId }]) {
      await expect(examinerBrouillon(pool, demande, lire)).rejects.toThrow("Accès refusé");
    }
    session.compte = randomUUID();
    await expect(examinerBrouillon(pool, cibleBail, lire)).rejects.toThrow("Accès refusé");
    expect(lire).not.toHaveBeenCalled();
    session.compte = compte;
    await expect(examinerBrouillon(pool, cibleBail, async () => ({ ...complement, lotId: randomUUID() })))
      .rejects.toThrow("Accès refusé");
    const verifierBrouillon = () => examinerBrouillon(pool, cibleBail, lire);
    expect((await verifierBrouillon()).blocages).toEqual(["Diagnostic de performance énergétique à joindre."]);
    expect(lire).toHaveBeenCalledWith(compte, logement);

    const documentId = randomUUID();
    await pool.query(
      `insert into public.documents(id, organization_id, type, storage_path, mime_type, taille_octets, empreinte)
       values ($1,$2,'diagnostic',$2::uuid::text||'/'||$1::uuid::text||'.pdf','application/pdf',32,repeat('a',64))`,
      [documentId, organisationId],
    );
    await pool.query(
      `insert into public.diagnostics(organization_id, lot_id, type, date_realisation, date_expiration, classe_dpe, document_id)
       values ($1,$2,'dpe','2025-01-01','2034-12-31','C',$3)`, [organisationId, logement.lotId, documentId],
    );
    expect((await verifierBrouillon()).pieces).toEqual([]);
    await pool.query("update public.documents set verifie_le=now(), verifie_par=$1 where id=$2", [compte, documentId]);
    const attendu = {
      blocages: [], reference: { source: reference.source, du: reference.du, au: reference.au, plafondCentimes: 80000 },
      pieces: [{ type: "dpe", documentId, realiseLe: dpe.realiseLe, valableJusquAu: dpe.valableJusquAu }],
    };
    expect(await verifierBrouillon()).toEqual(attendu);
    expect(await verifierBrouillon()).toEqual(attendu);
    const divergence = await examinerBrouillon(pool, cibleBail, async () => ({
      ...complement, encadrement: "hors_zone", reference: null,
    }));
    expect(divergence.blocages.join(" ")).toMatch(/encadrement/);
    expect(divergence.pieces).toEqual([]);
    // Le bruit est une pièce du bien dont la référence est fournie à part.
    // Même avec un rattachement déclaré, une pièce étrangère ne doit jamais sortir.
    const bruitId = randomUUID();
    const avecBruit = () => examinerBrouillon(pool, cibleBail, async () => ({
      ...complement, bruitRequis: true,
      bruit: { documentId: bruitId, realiseLe: "2026-06-05", valableJusquAu: null },
    }));
    await pool.query(
      `insert into public.documents(id, organization_id, type, storage_path, mime_type, taille_octets, empreinte, verifie_le)
       values ($1,$2,'diagnostic',$2::uuid::text||'/'||$1::uuid::text||'.pdf','application/pdf',32,repeat('b',64),now())`,
      [bruitId, autre.organisationId],
    );
    const refus = await avecBruit();
    expect(refus.blocages.join(" ")).toMatch(/nuisances/);
    expect(refus.pieces).toEqual([]);
    await pool.query("update public.diagnostics set archived_at=now() where document_id=$1", [documentId]);
    expect((await verifierBrouillon()).pieces).toEqual([]);
  } finally {
    await pool.end();
  }
});
