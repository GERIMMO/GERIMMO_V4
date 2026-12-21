export type Signalement = {
  organisationId: string;
  lotId: string;
  bailId: string | null;
  cle: string;
  auteur: "locataire" | "bailleur";
  titre: string;
  description: string;
  urgent: boolean;
  photoId: string | null;
};

export type ApercuIncident = Pick<Signalement, "titre" | "description" | "urgent"> & {
  photoPrivee: string | null;
};

export type Qualification = {
  imputation: "bailleur" | "locataire" | "tiers";
  justification: string;
};

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const identifiant = (v: string) => typeof v === "string" && uuid.test(v);

function texte(v: string, limite: number) {
  if (typeof v !== "string" || v.trim().length > limite || v.includes("\0")) {
    throw new Error("Texte invalide ou trop long.");
  }
  return v.trim();
}

// L’identité et le bail effectif sont vérifiés séparément par le serveur.
export function preparerSignalement(s: Signalement): Signalement {
  if (![s.organisationId, s.lotId, s.cle].every(identifiant)
    || (s.bailId !== null && !identifiant(s.bailId))
    || (s.photoId !== null && !identifiant(s.photoId))
    || typeof s.urgent !== "boolean" || (s.auteur !== "locataire" && s.auteur !== "bailleur")) {
    throw new Error("Signalement incomplet.");
  }
  const titre = texte(s.titre, 120);
  if (s.auteur === "locataire" && (!s.bailId || !s.photoId)) throw new Error("Photo et bail requis.");
  if (s.auteur === "bailleur" && !titre) throw new Error("Titre requis.");
  return {
    organisationId: s.organisationId, lotId: s.lotId, cle: s.cle, auteur: s.auteur, bailId: s.bailId,
    titre, description: texte(s.description, 2000), urgent: s.urgent, photoId: s.photoId,
  };
}

export function preparerQualification(q: Qualification): Qualification {
  const justification = texte(q.justification, 1000);
  if (!justification || !["bailleur", "locataire", "tiers"].some(v => q.imputation === v)) {
    throw new Error("Précisez et justifiez l’imputation.");
  }
  return { imputation: q.imputation, justification };
}
