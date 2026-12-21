import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { session } from "./banc-signature";
import { bancDepart } from "./banc-depart";
import type { ArchiveDepot, PreuveDepot } from "@/domaines/01-location/restitution";
import {
  constaterReglement, etablirRestitution, exemplaireRestitution, justificatifRestitution,
  lireRestitution, livrerSortie, type SourceRestitution,
} from "@/socle/restitution-depot";

export async function bancRestitution(
  pool: Pool, signer = true, visite?: Awaited<ReturnType<typeof bancDepart>>,
) {
  const b = visite ?? await bancDepart(pool);
  const sha = await b.figer();
  await b.signer(b.attester(sha).preuveId);
  session.compte = b.locataire;
  const derniere = b.attester(sha).preuveId;
  const terminer = () => b.signer(derniere);
  if (signer) {
    await terminer();
    session.compte = b.bailleur;
  }
  const { rows: [bail] } = await pool.query("select locataire_principal from public.baux where id=$1", [b.c.bailId]);
  const cible = { ...b.c, edlId: b.visiteId, lotId: b.dossier.lotId };
  const elementId = b.grille.pieces[0].elements[0].id;
  const documentId = randomUUID();
  const ligneId = randomUUID();
  const archive: ArchiveDepot = {
    suivi: {
      dossier: {
        ...cible, depotRecuCentimes: 80000, entreeId: b.entree.dossier.visite.visiteId, conformite: "non_conforme",
        ecarts: [elementId], remise: { ...cible, le: b.jour, preuveId: randomUUID(), definitiveVerifiee: true },
        lignes: [{
          ...cible, ligneId, nature: "degradation", libelle: "Réparation du sol", coutCentimes: 12000,
          elementId, imputable: true, grille: { ...cible, reference: "grille", dureeMois: 120, ageMois: 30, lineaireVerifiee: true },
          validation: { ...cible, ligneId, documentId, compteId: b.bailleur, montantCentimes: 9000 },
          justificatif: { ...cible, documentId, verifiee: true, disponible: true },
        }],
      },
      loyerHcCentimes: 80000, collectif: false, accordSoldeImmediat: false, provision: null,
      initial: { solde: null, exceptionAdresse: null }, regularisation: { solde: null, exceptionAdresse: null },
    },
    pieces: [{ ...cible, documentId, communicable: true, texte: "Devis fictif du sol · 120 euros" }],
  };
  const preuves = new Map<string, PreuveDepot>();
  const source: SourceRestitution = {
    dossier: async () => archive,
    preuve: async (_, id) => preuves.get(id) ?? null,
  };
  function attestation(restitutionId: string, modif: Partial<PreuveDepot> = {}) {
    const p: PreuveDepot = {
      ...cible, restitutionId, preuveId: randomUUID(), reglementEffectifVerifie: true,
      beneficiaires: [bail.locataire_principal], le: b.jour, principalCentimes: 71000, majorationCentimes: 0,
      terme: "initial", ...modif,
    };
    preuves.set(p.preuveId, p);
    return p.preuveId;
  }
  const livrer = () => livrerSortie(pool, b.c.organisationId);
  const etablir = () => etablirRestitution(pool, b.c, source);
  const lire = () => lireRestitution(pool, b.c);
  const verser = (id: string) => constaterReglement(pool, b.c, source, id);
  const telecharger = (id?: string) => id ? justificatifRestitution(pool, b.c, id) : exemplaireRestitution(pool, b.c);
  return { b, terminer, cible, archive, documentId, source, livrer, etablir, lire, attestation, verser, telecharger };
}
