import "server-only";
import type { ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import { examinerFacture, type DetailFacture, type ReferenceFacture } from "./facture";
import { calculerPartAnnuelle, type ChargeAnnuelle, type DossierCharges } from "./prorata";

type Ventilation = {
  posteId: string;
  // Copie limitée au poste, expurgée et approuvée par la source du banc.
  copie: { documentId: string; communicable: boolean; texte: string };
} & (
  | { repartition: "commune"; cle: { part: number; total: number } }
  | { repartition: "mesuree"; bailId: string }
);

export type Justification = {
  detail: DetailFacture;
  ventilations: Ventilation[];
};

export type DonneesDecompte = Omit<DossierCharges,"postes"> & {
  factures: Justification[];
};

export function preparerDecompte(
  contexte: ContexteBail, dossier: DonneesDecompte, references: ReadonlyMap<string,ReferenceFacture>,
) {
  const { factures, ...bail } = dossier;
  const postes: ChargeAnnuelle[] = [];
  const libelles = new Map<string,string>();
  const exclus: { libelle: string; motif: string }[] = [];
  const pieces: Record<string,string> = {};
  const vues = new Set<string>();
  for (const { detail,ventilations } of factures) {
    const ref = references.get(detail.factureId);
    if (!ref || vues.has(detail.factureId)) throw new Error("Facture absente ou déjà utilisée.");
    vues.add(detail.factureId);
    const resultat = examinerFacture(contexte,bail,ref,detail);
    if (resultat.etat !== "ventilee") throw new Error("Postes à justifier.");
    if (detail.du < bail.exercice+"-01-01" || detail.au > bail.exercice+"-12-31") {
      throw new Error("Dépense à isoler sur l'exercice.");
    }
    const repartitions = new Map(ventilations.map(v => [v.posteId,v]));
    if (repartitions.size !== ventilations.length) throw new Error("Ventilation en double.");
    for (const ligne of resultat.lignes) {
      const { posteId,libelle,montantCentimes,documentId } = ligne;
      if (ligne.statut === "exclu") {
        exclus.push({ libelle, motif:ligne.motif });
        continue;
      }
      const v = repartitions.get(posteId);
      if (!documentId || !v || v.copie?.documentId !== documentId || v.copie.communicable !== true
        || !v.copie.texte.trim() || (Object.hasOwn(pieces,documentId) && pieces[documentId] !== v.copie.texte)) {
        throw new Error("Copie communicable manquante ou incohérente.");
      }
      repartitions.delete(posteId);
      pieces[documentId] = v.copie.texte;
      libelles.set(posteId,libelle);
      const commun = { posteId,documentId,montantCentimes,exercice:bail.exercice,
        organisationId:detail.organisationId, lotId:detail.lotId };
      if (v.repartition === "commune") {
        postes.push({ ...commun, repartition:"commune", cle:v.cle });
      } else if (v.repartition === "mesuree") {
        postes.push({ ...commun, repartition:"mesuree", bailId:v.bailId, periode:{ du:detail.du, au:detail.au } });
      } else throw new Error("Répartition inconnue.");
    }
    if (repartitions.size) throw new Error("Ventilation sans poste récupérable.");
  }
  const calcul = calculerPartAnnuelle(contexte,{ ...bail, postes });
  if (calcul.etat !== "calcule") throw new Error("Décompte indisponible.");
  const lignes = calcul.lignes.map(p => ({
    libelle:libelles.get(p.posteId)!, documentId:p.documentId!,
    montantCentimes:p.montantCentimes, partCentimes:p.partCentimes,
    repartition:p.repartition === "commune"
      ? { methode:"commune" as const, part:p.cle!.part, total:p.cle!.total }
      : { methode:"mesuree" as const, du:p.periode.du, au:p.periode.au },
  }));
  return { detail:{ ...calcul, exercice:bail.exercice, lignes, exclus }, pieces };
}

type Detail = ReturnType<typeof preparerDecompte>["detail"];

// Convention du banc pour les mois calendaires. En fin de mois, borner
// au dernier jour existant, sans glisser au mois d'après.
function ajouterMois(jour: string, mois: number) {
  const date = dateCivile(jour);
  const quantieme = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth()+mois+1,0);
  date.setUTCDate(Math.min(quantieme,date.getUTCDate()));
  return date.toISOString().slice(0,10);
}

// Article 23 de la loi du 6 juillet 1989. Le départ des deux délais est
// la communication du décompte. Aucun débit ne découle de cet affichage.
// https://www.service-public.gouv.fr/particuliers/vosdroits/F947
export function daterDecompte(detail: Detail, envoyeLe: string, jour: string) {
  if (dateCivile(jour) < dateCivile(envoyeLe)) throw new Error("Communication future.");
  const aPartirDu = ajouterMois(envoyeLe,1);
  const accessiblesJusquAu = ajouterMois(envoyeLe,6);
  return {
    ...detail, envoyeLe, aPartirDu, accessiblesJusquAu,
    piecesDisponibles:jour <= accessiblesJusquAu,
    // La suite de 32 reçoit une proposition seulement après le délai.
    complementProposableCentimes:jour >= aPartirDu && detail.ecartCentimes > 0 ? detail.ecartCentimes : null,
  };
}

export type VueDecompte = ReturnType<typeof daterDecompte>;
