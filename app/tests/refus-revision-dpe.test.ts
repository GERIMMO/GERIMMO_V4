import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expliquerRefusRevisionDpe } from "../src/lib/refus-revision-dpe";
import { sansJargon } from "../src/lib/erreurs";

/**
 * Révision refusée pour un logement classé F ou G (30/11/2026) : la base refuse quel que soit l'âge du bail ; le message
 * montré au bailleur donne la condition de date de la loi et dit que, pour un bail plus ancien, c'est une limite de Gerimmo.
 */
describe("révision refusée en classe F ou G : le message dit la loi et la limite de Gerimmo", () => {
  const BASE = (classe: string) => `Révision interdite : logement classé DPE ${classe} (passoire thermique, depuis 2022)`;

  it("message de la base pour F et pour G : condition de date, outre-mer, limite du service ; plus de « interdite » sans condition", () => {
    for (const classe of ["F", "G"]) {
      const m = expliquerRefusRevisionDpe(sansJargon(BASE(classe)));
      expect(m).toContain(`Révision refusée : le dernier DPE classe ce logement ${classe}.`);
      expect(m).toContain("signé, renouvelé ou reconduit tacitement depuis le 24 août 2022");
      expect(m).toContain("1er juillet 2024 en Guadeloupe, en Guyane, en Martinique, à La Réunion et à Mayotte");
      expect(m).toContain("ce refus est une limite de Gerimmo et non une interdiction de la loi");
      expect(m).not.toContain("Révision interdite");
      expect(m).not.toContain("passoire");
    }
  });

  it("tout autre message est rendu tel quel", () => {
    for (const autre of ["Révision refusée : ce bail est terminé, son loyer ne se révise plus", "Révision interdite : logement classé DPE E", "", "Accès refusé."]) expect(expliquerRefusRevisionDpe(autre)).toBe(autre);
  });

  it("le message de la base est toujours celui que la fonction reconnaît (dernière définition de la révision annuelle)", () => {
    const sql = readFileSync(path.resolve(__dirname, "../supabase/migrations/20260929120000_audit_baux_documents.sql"), "utf8");
    expect(sql).toContain("raise exception 'Révision interdite : logement classé DPE % (passoire thermique, depuis 2022)', v_dpe;");
  });

  it("l'action de révision et le formulaire passent par cette explication", () => {
    const action = readFileSync(path.resolve(__dirname, "../src/app/actions/loyers.ts"), "utf8");
    expect(action).toContain("expliquerRefusRevisionDpe(sansJargon(error.message))");
    const formulaire = readFileSync(path.resolve(__dirname, "../src/app/agence/[orgId]/baux/[bailId]/formulaire-loyers.tsx"), "utf8");
    expect(formulaire).not.toContain("interdite si DPE F/G");
    expect(formulaire).toContain("refusée si le dernier DPE classe le logement F ou G");
  });
});
