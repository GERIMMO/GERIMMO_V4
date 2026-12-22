export type Localisation = { piece: string; element: string };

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
  localisation?: Localisation;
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

// Le nom du lot n’est jamais une clé. Les deux libellés complètent son identifiant.
export function localisationIncident(valeur?: Localisation) {
  if (valeur === undefined) return;
  if (!valeur || Object.keys(valeur).some(cle => cle !== "piece" && cle !== "element")) {
    throw new Error("Localisation invalide.");
  }
  const normaliser = (libelle: string) => texte(libelle,80).normalize("NFC").toLocaleLowerCase("fr-FR").replace(/\s+/gu," ");
  const piece = normaliser(valeur.piece);
  const element = normaliser(valeur.element);
  if (!piece && !element) return;
  if (!piece || !element) throw new Error("Indiquez la pièce et l’élément ou laissez les deux champs vides.");
  return { piece, element };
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
  const localisation = localisationIncident(s.localisation);
  if (s.auteur === "locataire" && (!s.bailId || !s.photoId)) throw new Error("Photo et bail requis.");
  if (s.auteur === "bailleur" && !titre) throw new Error("Titre requis.");
  return {
    organisationId: s.organisationId, lotId: s.lotId, cle: s.cle, auteur: s.auteur, bailId: s.bailId,
    titre, description: texte(s.description, 2000), urgent: s.urgent, photoId: s.photoId,
    ...(localisation && { localisation }),
  };
}

export function preparerQualification(q: Qualification): Qualification {
  const justification = texte(q.justification, 1000);
  if (!justification || !["bailleur", "locataire", "tiers"].some(v => q.imputation === v)) {
    throw new Error("Précisez et justifiez l’imputation.");
  }
  return { imputation: q.imputation, justification };
}
