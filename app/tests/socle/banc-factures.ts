import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { missionTest } from "./banc-missions";
import type { Mission } from "@/socle/confirmation-intervention";
import type { PhotoTravaux } from "@/socle/rapport-mission";
import { deposerFacture, examinerFacture, traiterFacture, type Justificatifs } from "@/socle/factures-missions";
import type { DecisionFacture } from "@/domaines/08-artisans/facture";

// Le coffre fictif de 00 répond pour un seul document vérifié.
export function pieceFacture(mission: Mission, auteurId: string, photo: PhotoTravaux, centimes = 11000) {
  const documentId = randomUUID();
  const contenu = Buffer.from("%PDF-1.7\n% Facture de recette " + documentId + "\n%%EOF");
  const document = { ...mission, documentId, auteurId, centimes, prive: true, verifie: true, contenu };
  const pieces: Justificatifs = { photo, facture: async (_, id) => id === documentId ? document : null };
  return { documentId, document, pieces };
}

export async function factureTest(pool: Pool) {
  const t = await missionTest(pool);
  await t.repondre({ accepte: true });
  await t.planifier();
  await t.commencer();
  await t.finir();
  const version = (centimes?: number) => {
    const p = pieceFacture(t.mission, t.a.compte, t.depot, centimes);
    const deposer = () => deposerFacture(pool, t.mission, p.documentId, p.pieces);
    const examiner = () => examinerFacture(pool, t.mission, p.pieces);
    const traiter = (d: DecisionFacture) => traiterFacture(pool, t.mission, d, p.pieces);
    return { ...p, deposer, examiner, traiter };
  };
  return { ...t, version };
}
