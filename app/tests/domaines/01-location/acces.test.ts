import { describe, expect, it } from "vitest";
import { autoriseBail, type ContexteBail } from "@/domaines/01-location/acces";

const cible = { organisationId: "A", bailId: "bail-1" };
const titulaire = { compteId: "alice", organisationId: "A", role: "proprietaire_direct" } as const;
const adhesion = { ...titulaire, statut: "active" } as const;
const lien = { ...titulaire, bailId: cible.bailId };
const contexte = { compteId: "alice", adhesion, lien };
const operations = ["lireBail", "modifierBail", "lireLoyers", "enregistrerPaiement"] as const;

describe("Droits du bail en gestion directe", () => {
  it.each([
    ["proprietaire_direct", [true, true, true, true]],
    ["locataire", [true, false, true, false]],
    ["garant", [true, false, false, false]],
  ] as const)("limite les opérations du rôle %s", (role, droits) => {
    const acteur = { ...contexte, adhesion: { ...adhesion, role }, lien: { ...lien, role } };
    expect(operations.map((op) => autoriseBail(acteur, cible, op))).toEqual(droits);
  });

  const refus: Record<string, ContexteBail | null> = {
    "session absente": null,
    "adhésion absente": { ...contexte, adhesion: null },
    "adhésion inactive": { ...contexte, adhesion: { ...adhesion, statut: "inactive" } },
    "lien absent": { ...contexte, lien: null },
    "compte différent": { ...contexte, compteId: "bob" },
    "lien emprunté": { ...contexte, lien: { ...lien, compteId: "bob" } },
    "adhésion empruntée": { ...contexte, adhesion: { ...adhesion, compteId: "bob" } },
    "rôles incompatibles": { ...contexte, lien: { ...lien, role: "garant" } },
    "lien étranger": { ...contexte, lien: { ...lien, organisationId: "B" } },
    "adhésion étrangère du même compte": { ...contexte, adhesion: { ...adhesion, organisationId: "B" } },
  };

  it.each(Object.entries(refus))("refuse toute opération si %s", (_, acteur) => {
    for (const op of operations) expect(autoriseBail(acteur, cible, op)).toBe(false);
  });

  it.each(["", "  "])("refuse des identifiants vides même s'ils concordent (%j)", (vide) => {
    const sansCompte = {
      compteId: vide,
      adhesion: { ...adhesion, compteId: vide },
      lien: { ...lien, compteId: vide },
    };
    const sansOrganisation = {
      ...contexte,
      adhesion: { ...adhesion, organisationId: vide },
      lien: { ...lien, organisationId: vide },
    };
    const sansBail = { ...contexte, lien: { ...lien, bailId: vide } };
    for (const op of operations) {
      expect(autoriseBail(sansCompte, cible, op)).toBe(false);
      expect(autoriseBail(sansOrganisation, { ...cible, organisationId: vide }, op)).toBe(false);
      expect(autoriseBail(sansBail, { ...cible, bailId: vide }, op)).toBe(false);
    }
  });

  it.each(["", "agent", "super_admin", "toString", undefined])("refuse le rôle brut %s", (role) => {
    const brut = { ...contexte, adhesion: { ...adhesion, role }, lien: { ...lien, role } };
    for (const op of operations) expect(autoriseBail(brut as ContexteBail, cible, op)).toBe(false);
  });

  it("réévalue le bail et l'organisation à chaque appel du même compte", () => {
    for (const op of operations) {
      expect(autoriseBail(contexte, cible, op)).toBe(true);
      expect(autoriseBail(contexte, { ...cible, bailId: "bail-2" }, op)).toBe(false);
      expect(autoriseBail(contexte, { ...cible, organisationId: "B" }, op)).toBe(false);
    }
  });
});

it("ne transporte pas les droits de bailleur vers une organisation où le compte est garant", () => {
  const autreBail = { organisationId: "B", bailId: "bail-2" };
  const garant = { compteId: "alice", organisationId: "B", role: "garant" } as const;
  const autreContexte: ContexteBail = {
    compteId: contexte.compteId,
    adhesion: { ...garant, statut: "active" },
    lien: { ...garant, bailId: autreBail.bailId },
  };

  expect(autoriseBail(autreContexte, autreBail, "lireBail")).toBe(true);
  for (const op of ["lireLoyers", "enregistrerPaiement"] as const) {
    expect(autoriseBail(contexte, cible, op)).toBe(true);
    expect(autoriseBail(autreContexte, autreBail, op)).toBe(false);
    expect(autoriseBail({ ...autreContexte, adhesion }, autreBail, op)).toBe(false);
  }
});
