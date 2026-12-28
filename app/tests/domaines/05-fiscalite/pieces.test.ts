import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { rapprocherPiece } from "@/domaines/05-fiscalite/pieces";

const organisationId = randomUUID();
const pieceId = randomUUID();
const dossierId = randomUUID();

for (const [type, piece, dossier] of [
  ["facture.validee", "facture_id", "intervention_id"],
  ["depot.restitue", "restitution_id", "bail_id"],
] as const) {
  const donnees = { [piece]: pieceId, [dossier]: dossierId };
  const fait = { id: randomUUID(), organization_id: organisationId, version: 1, type, donnees };
  const reference = { organisationId, evenementId: fait.id, type, pieceId, dossierId };

  test(type + " ne conserve qu'une référence, sans montant, écriture, qualification ni émission", () => {
    expect(rapprocherPiece(organisationId, fait, null)).toStrictEqual({ reference, nouvelle: true });
  });

  test(type + " reprend après panne et conserve le premier événement au double envoi", () => {
    const avantPanne = rapprocherPiece(organisationId, fait, null);
    const reprise = rapprocherPiece(organisationId, fait, null);
    expect(reprise).toStrictEqual(avantPanne);
    for (const id of [fait.id, randomUUID()]) {
      const connue = { ...reprise.reference, montant: 150 };
      expect(rapprocherPiece(organisationId, { ...fait, id }, connue)).toStrictEqual({ reference, nouvelle: false });
    }
  });

  test(type + " refuse une pièce déplacée, remplacée, une trace invalide et un autre type", () => {
    for (const ecart of [{ dossierId: randomUUID() }, { pieceId: randomUUID() }, { evenementId: "" }]) {
      expect(() => rapprocherPiece(organisationId, fait, { ...reference, ...ecart })).toThrow(/contradictoire/);
    }
    const autreType = type === "facture.validee" ? "depot.restitue" : "facture.validee";
    expect(() => rapprocherPiece(organisationId, fait, { ...reference, type: autreType })).toThrow(/contradictoire/);
  });

  test(type + " exige les deux références prévues, sans autre champ ni changement de version", () => {
    for (const ecart of [
      { type: "loyer.recu" }, { version: 2 }, { id: "invalide" },
      { type: type === "facture.validee" ? "depot.restitue" : "facture.validee" },
      { donnees: { [piece]: pieceId } }, { donnees: { [dossier]: dossierId } },
      { donnees: { ...donnees, [piece]: "invalide" } }, { donnees: { ...donnees, [dossier]: "" } },
      { donnees: { ...donnees, montant: "1000" } }, { donnees: { ...donnees, email: "exemple@exemple.invalid" } },
    ]) expect(() => rapprocherPiece(organisationId, { ...fait, ...ecart }, null)).toThrow(/hors contrat/);
  });

  test(type + " refuse une organisation étrangère au premier envoi et au rejeu", () => {
    const autre = randomUUID();
    expect(() => rapprocherPiece(autre, fait, null)).toThrow("Accès refusé.");
    expect(() => rapprocherPiece(organisationId, { ...fait, organization_id: autre }, reference)).toThrow("Accès refusé.");
    expect(() => rapprocherPiece(organisationId, fait, { ...reference, organisationId: autre })).toThrow("Accès refusé.");
  });
}
