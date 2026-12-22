export type Reponse = { accepte: true } | { accepte: false; motif: string };
export type CompteRendu = {
  travaux: string;
  cause: string;
  causeDifferente: boolean;
  centimes: number;
  photoId: string;
};

function texte(t: string, limite: number) {
  if (typeof t !== "string" || !t.trim() || t.trim().length > limite || t.includes("\0")) {
    throw new Error("Précision requise.");
  }
  return t.trim();
}

export function lireReponse(r: Reponse) {
  if (r.accepte === true) return { reponse: "acceptee", motif: null };
  if (r.accepte === false) return { reponse: "refusee", motif: texte(r.motif, 500) };
  throw new Error("Décision requise.");
}

export function preparerRapport(r: CompteRendu): CompteRendu {
  if (typeof r.causeDifferente !== "boolean" || !Number.isSafeInteger(r.centimes) || r.centimes <= 0
    || typeof r.photoId !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(r.photoId)) {
    throw new Error("Vérifiez la cause, le montant final et la photo après travaux.");
  }
  return {
    travaux: texte(r.travaux, 2000), cause: texte(r.cause, 1000), causeDifferente: r.causeDifferente,
    centimes: r.centimes, photoId: r.photoId,
  };
}
