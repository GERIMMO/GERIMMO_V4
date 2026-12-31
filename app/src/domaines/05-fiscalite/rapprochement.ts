import "server-only";

export type Fait = {
  id: string;
  organization_id: string;
  type: string;
  version: number;
  donnees: Record<string, string>;
};

// Données privées vérifiées par le socle. Le message v1 reste limité aux deux références.
export type Versement = {
  organisationId: string;
  encaissementId: string;
  bailId: string;
  lotId: string;
  datePaiement: string;
  montantCentimes: number;
};

export type LigneJournal = {
  organisationId: string;
  ecritureId: string;
  encaissementId: string | null;
  bailId: string | null;
  lotId: string | null;
  categorie: string;
  sens: "recette" | "depense";
  contreEcritureDe: string | null;
  datePiece: string;
  dateImputation: string;
  montantCentimes: number;
};

export type Rapprochement = Versement & { ecritureId: string; dateImputation: string };

export const uuid = (id: string) => typeof id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);

export function dateValide(jour: string) {
  if (typeof jour !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(jour) || jour.startsWith("0000")) return false;
  const date = new Date(jour + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === jour;
}

export function rapprocherLoyer(
  organisationId: string,
  fait: Fait,
  versement: Versement,
  journal: readonly LigneJournal[],
  connu: Rapprochement | null,
) {
  if (fait.organization_id !== organisationId || versement.organisationId !== organisationId
    || journal.some(l => l.organisationId !== organisationId)
    || (connu !== null && connu.organisationId !== organisationId)) {
    throw new Error("Accès refusé.");
  }

  const d = fait.donnees;
  if (fait.type !== "loyer.recu" || fait.version !== 1 || !d || typeof d !== "object" || Array.isArray(d)
    || Object.keys(d).length !== 2 || !Object.hasOwn(d, "bail_id") || !Object.hasOwn(d, "encaissement_id")
    || ![organisationId, fait.id, d.bail_id, d.encaissement_id, versement.lotId].every(uuid)) {
    throw new Error("Versement hors contrat.");
  }
  const { encaissementId, bailId, lotId, montantCentimes, datePaiement } = versement;
  if (d.encaissement_id !== encaissementId || d.bail_id !== bailId || !dateValide(datePaiement)
    || !Number.isSafeInteger(montantCentimes) || montantCentimes <= 0) {
    throw new Error("Versement à vérifier.");
  }

  // Deux règlements le même jour peuvent être identiques. Ne jamais les rapprocher
  // par le montant ou la date seuls, ni créer de recette si le journal est incomplet.
  const recettes = journal.filter(l => l.encaissementId === encaissementId && l.categorie === "loyer"
    && l.sens === "recette" && l.contreEcritureDe === null);
  const ligne = recettes[0];
  if (recettes.length !== 1 || !uuid(ligne.ecritureId) || ligne.bailId !== bailId || ligne.lotId !== lotId
    || ligne.montantCentimes !== montantCentimes || ligne.datePiece !== datePaiement
    || !dateValide(ligne.dateImputation)) {
    throw new Error("Écriture de loyer absente, ambiguë ou incohérente.");
  }

  const { ecritureId, dateImputation } = ligne;
  const lien: Rapprochement = {
    organisationId, encaissementId, bailId, lotId, datePaiement, montantCentimes, ecritureId, dateImputation,
  };
  if (connu !== null) {
    for (const champ of Object.keys(lien) as (keyof Rapprochement)[]) {
      if (connu[champ] !== lien[champ]) throw new Error("Rapprochement contradictoire.");
    }
    return { lien, emission: null };
  }

  // La livraison de 00 persistera ensemble le lien et le fait, sous cette même clé de reprise.
  return { lien, emission: { type: "ecriture.creee" as const, cle: ecritureId, donnees: { ecriture_id: ecritureId } } };
}
