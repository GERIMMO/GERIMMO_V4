import { contexte } from "../../fixtures/contexte-document";
import type { DossierModele } from "@/domaines/01-location/modele-nu";

export const cible = { organisationId: "organisation-test", bailId: "b1" };
const proprietaire = { compteId: "compte", organisationId: cible.organisationId, role: "proprietaire_direct" } as const;
export const acces = {
  compteId: proprietaire.compteId,
  adhesion: { ...proprietaire, statut: "active" } as const,
  lien: { ...proprietaire, ...cible },
};

export function brouillon(): DossierModele {
  const d = contexte();
  const { organisationId } = cible;
  return {
    ...cible,
    cadre: "prive_principal",
    document: {
      organisation: { ...d.organisation, id: organisationId },
      bail: { ...d.bail, organisationId, lotId: d.lot.id, precedente_location: "recente", precedent_loyer_revise: true,
        date_conclusion_prevue: "2026-12-01", date_debut: "2027-01-01", date_fin: "2029-12-31" },
      lot: { ...d.lot, organisationId, bienId: d.bien.id },
      bien: { ...d.bien, organisationId },
      bailleurs: d.bailleurs.map(p => ({ ...p, ...cible })),
      locataires: d.locataires.map(p => ({ ...p, ...cible })),
      garants: [],
    },
    dpe: { ...cible, lotId: d.lot.id, classe: "C" },
    annexes: { notice: true, dossierTechnique: true, extraitCopropriete: true },
  };
}
