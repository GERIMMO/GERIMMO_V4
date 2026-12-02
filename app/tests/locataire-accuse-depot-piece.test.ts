/**
 * L'accusé de dépôt d'une pièce demandée reste visible (audit « concurrent hostile » du 02/12/2026, complément de
 * Codex) : après le dépôt, la page ne relit plus la demande satisfaite ; la carte garde l'accusé du dépôt fait ici au
 * lieu de disparaître avec la ligne.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { etatDemandesPieces, type DemandePiece } from "@/app/locataire/[orgId]/documents/depot-piece";

const demande = (id: string, libelle: string): DemandePiece => ({ id, type: "autre", libelle, note: null, demandee_le: "2026-11-30T09:00:00Z", relancee_le: null });

describe("carte des pièces demandées", () => {
  it("la dernière pièce déposée laisse un accusé, pas une carte vide", () => {
    const piece = demande("a", "Justificatif de domicile");
    // Après le rafraîchissement, la page ne transmet plus la demande satisfaite.
    const etat = etatDemandesPieces([], [piece]);
    expect(etat.vide).toBe(false);
    expect(etat.titre).toBe("Pièce déposée");
    expect(etat.aDeposer).toBe(false);
    expect(etat.deposees.map((d) => d.libelle)).toEqual(["Justificatif de domicile"]);
  });
  it("une demande encore transmise par la page mais déjà déposée ici n'est pas proposée deux fois", () => {
    const a = demande("a", "Pièce A");
    const b = demande("b", "Pièce B");
    const etat = etatDemandesPieces([a, b], [a]);
    expect(etat.enAttente.map((d) => d.id)).toEqual(["b"]);
    expect(etat.titre).toBe("Une pièce vous est demandée");
    expect(etat.aDeposer).toBe(true);
  });
  it("sans demande ni dépôt, la carte ne s'affiche pas", () => {
    expect(etatDemandesPieces([], []).vide).toBe(true);
  });
  it("le dépôt prévient la carte dans la même transition que le rafraîchissement", () => {
    const source = readFileSync(join(process.cwd(), "src/app/locataire/[orgId]/documents/depot-piece.tsx"), "utf8");
    expect(source).toMatch(/if \(retour\.succes\) surDepot\?\.\(demande\)/);
    const page = readFileSync(join(process.cwd(), "src/app/locataire/[orgId]/documents/page.tsx"), "utf8");
    // La carte est montée sans condition : elle survit à la disparition de la dernière demande.
    expect(page).toContain("<DemandesPieces orgId={orgId} demandes={demandes} interlocuteur={qui} />");
    expect(page).not.toMatch(/demandes\.length > 0 && \(\s*<div className="loc-carte">/);
  });
});
