import "server-only";
import { ajouterMois } from "@/lib/delai-conge-bailleur";
import type { ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import { controlerColocation, type DossierColocation } from "./colocation";

type Cible = Pick<DossierColocation, "organisationId" | "lotId" | "bailId">;
type Depart = Cible & { congeId: string; sortantId: string };

// Le serveur relit le bail avant le remplacement, le congé régulier
// du sortant et les actes en cours. Aucun motif sensible n'est nécessaire.
export type DossierSortant = {
  bail: DossierColocation;
  solidariteConvenue: boolean | null;
  conge: Depart & {
    preuveId: string;
    recuLe: string;
    effetLe: string;
    droitCommunVerifie: boolean;
  };
  remplacement: (Depart & {
    entrantId: string;
    avenantId: string;
    figureAuBailDepuis: string;
    inscriptionVerifiee: boolean;
  }) | null;
  cautions: readonly (Cible & { acteId: string; garantId: string; locataireId: string })[];
};

// Article 8-1 I et VI, https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000041587279/
// La borne concerne les nouvelles dettes. Ni clôture du bail, ni effacement
// des anciennes dettes, ni prolongation d'un engagement plus court.
export function suivreSortant(contexte: ContexteBail | null, dossier: DossierSortant) {
  const { bail, conge, remplacement, cautions } = dossier;
  const controle = controlerColocation(contexte, bail);
  const memeBail = (piece: Cible) => piece.organisationId === bail.organisationId
    && piece.bailId === bail.bailId && piece.lotId === bail.lotId;
  const titulaires = new Set(bail.locataires.map(l => l.personneId));
  if (!memeBail(conge) || !titulaires.has(conge.sortantId) || !cautions.every(memeBail)
    || (remplacement && (!memeBail(remplacement) || remplacement.congeId !== conge.congeId
      || remplacement.sortantId !== conge.sortantId))) {
    throw new Error("Accès refusé.");
  }
  if ("erreur" in controle) throw new Error(controle.erreur);
  if (controle.forme !== "commun") return { etat: "hors_bail_commun" as const };
  if (dossier.solidariteConvenue === false) return { etat: "sans_clause" as const };
  // Les cas particuliers, notamment l'article 8-2, suivent leur propre examen.
  // https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000037650864/
  if (dossier.solidariteConvenue !== true || conge.droitCommunVerifie !== true
    || !conge.congeId.trim() || !conge.preuveId.trim()
    || dateCivile(conge.recuLe) > dateCivile(conge.effetLe)) {
    throw new Error("Vérifiez la clause et la date d’effet du congé.");
  }

  const actes = new Set<string>();
  for (const c of cautions) {
    if (!c.acteId.trim() || actes.has(c.acteId) || !c.garantId.trim() || !titulaires.has(c.locataireId)) {
      throw new Error("Vérifiez la personne désignée dans chaque acte de cautionnement.");
    }
    actes.add(c.acteId);
  }
  const limite = ajouterMois(conge.effetLe, 6);
  dateCivile(limite);
  let fin = limite;
  if (remplacement) {
    const { entrantId, figureAuBailDepuis: inscription } = remplacement;
    dateCivile(inscription);
    if (remplacement.inscriptionVerifiee !== true || !remplacement.avenantId.trim()
      || !entrantId.trim() || titulaires.has(entrantId)) {
      throw new Error("Vérifiez l’inscription du nouveau colocataire au bail.");
    }
    // Une entrée pendant le préavis ne raccourcit pas ce dernier.
    if (inscription < limite) fin = inscription < conge.effetLe ? conge.effetLe : inscription;
  }
  return {
    etat: "bail_maintenu" as const,
    sortantId: conge.sortantId,
    finSolidarite: fin,
    cautions: cautions.filter(c => c.locataireId === conge.sortantId)
      .map(c => ({ acteId: c.acteId, garantId: c.garantId, finSolidarite: fin })),
  };
}
