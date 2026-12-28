import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";

type Periode = { du: string; au: string };
type Cle = { part: number; total: number };

// Le service 00 apporte uniquement les postes récupérables vérifiés en 29.
// Une mesure est la part déjà affectée à ce bail sur la période indiquée,
// bornes incluses. Elle ne repasse ni par la clé du lot ni par le prorata.
export type ChargeAnnuelle = {
  organisationId: string;
  lotId: string;
  exercice: number;
  posteId: string;
  documentId: string | null;
  montantCentimes: number;
} & (
  | { repartition: "commune"; cle: Cle | null }
  | { repartition: "mesuree"; bailId: string; periode: Periode }
);

export type DossierCharges = {
  organisationId: string;
  bailId: string;
  lotId: string;
  exercice: number;
  mode: "provision" | "forfait";
  occupations: readonly { du: string; au: string | null }[];
  postes: readonly ChargeAnnuelle[];
  provisionsAppeleesCentimes: number;
  provisionsVerseesCentimes: number;
};

function jours({ du, au }: Periode) {
  const difference = dateCivile(au).getTime() - dateCivile(du).getTime();
  if (difference < 0) throw new RangeError("Période inversée.");
  return 1 + difference / 86_400_000;
}

// L'intersection de chaque occupation avec l'année conserve les trous.
// Fusionner seulement les intervalles contigus pour vérifier les mesures.
function periodesOccupees(d: DossierCharges, annee: Periode) {
  const periodes: Periode[] = [];
  for (const p of [...d.occupations].sort((a,b) => a.du.localeCompare(b.du))) {
    dateCivile(p.du);
    if (p.au !== null) jours({ du:p.du, au:p.au });
    const du = p.du < annee.du ? annee.du : p.du;
    const au = p.au === null || p.au > annee.au ? annee.au : p.au;
    if (du > au) continue;
    const derniere = periodes.at(-1);
    if (derniere && du <= derniere.au) throw new Error("Occupation comptée deux fois.");
    if (derniere && jours({ du:derniere.au, au:du }) === 2) derniere.au = au;
    else periodes.push({ du, au });
  }
  return periodes;
}

function montantValide(n: number) {
  return Number.isSafeInteger(n) && n >= 0;
}

// Convention de 01 pour les postes communs uniformes de l'année civile.
// Une seule division par poste. Arrondi au centime, demi-centime vers le haut.
function partCommune(montant: number, cle: Cle, occupes: number, exercice: number) {
  if (!montantValide(cle.part) || !montantValide(cle.total) || !cle.total || cle.part > cle.total) {
    throw new RangeError("Clé de répartition incohérente.");
  }
  const produit = BigInt(montant) * BigInt(cle.part) * BigInt(occupes);
  const diviseur = BigInt(cle.total) * BigInt(exercice);
  return Number((produit + diviseur / BigInt(2)) / diviseur);
}

// https://www.service-public.gouv.fr/particuliers/vosdroits/F947
// Simulation du décompte, sans appel ni mouvement de compte.
export function calculerPartAnnuelle(contexte: ContexteBail | null, d: DossierCharges) {
  if (!autoriseBail(contexte,d,"modifierBail") || !d.lotId.trim()) throw new Error("Accès refusé.");
  if (d.mode === "forfait") return { etat:"forfait" as const };
  if (d.mode !== "provision" || !Number.isInteger(d.exercice) || d.exercice < 1000 || d.exercice > 9999) {
    throw new Error("Mode de charges ou exercice invalide.");
  }
  const annee = { du:d.exercice+"-01-01", au:d.exercice+"-12-31" };
  const joursExercice = jours(annee);
  const periodes = periodesOccupees(d,annee);
  if (!periodes.length) return { etat:"hors_occupation" as const };
  const joursOccupes = periodes.reduce((s,p) => s + jours(p),0);
  const { provisionsVerseesCentimes: versees, provisionsAppeleesCentimes: appelees } = d;
  if (!montantValide(versees) || !montantValide(appelees) || versees > appelees) {
    throw new RangeError("Provisions à rapprocher.");
  }

  if (!d.postes.length) return { etat:"suspendu" as const, motif:"Aucun poste justifié." };
  const vus = new Set<string>();
  const lignes = [];
  let partCentimes = 0;
  for (const p of d.postes) {
    if (p.organisationId !== d.organisationId || p.lotId !== d.lotId || p.exercice !== d.exercice
      || (p.repartition === "mesuree" && p.bailId !== d.bailId)) throw new Error("Accès refusé.");
    if (!p.posteId.trim() || vus.has(p.posteId) || !montantValide(p.montantCentimes)) {
      throw new Error("Poste incohérent ou déjà compté.");
    }
    vus.add(p.posteId);
    if (!p.documentId?.trim()) return { etat:"suspendu" as const, motif:"Justificatif manquant." };
    let part: number;
    if (p.repartition === "commune") {
      if (!p.cle) return { etat:"suspendu" as const, motif:"Clé de répartition manquante." };
      part = partCommune(p.montantCentimes,p.cle,joursOccupes,joursExercice);
    } else if (p.repartition === "mesuree") {
      jours(p.periode);
      if (!periodes.some(o => o.du <= p.periode.du && o.au >= p.periode.au)) {
        return { etat:"suspendu" as const, motif:"Consommation à isoler sur les jours occupés." };
      }
      part = p.montantCentimes;
    } else throw new Error("Répartition inconnue.");
    partCentimes += part;
    if (!montantValide(partCentimes)) throw new RangeError("Total hors limites.");
    lignes.push({ ...p, partCentimes:part });
  }
  // Déduire les sommes versées. Le reliquat déjà au compte des loyers
  // reste suivi dans ce compte, sans devenir un second complément.
  const resteExerciceCentimes = partCentimes - versees;
  const impayesDejaSuivisCentimes = appelees - versees;
  return {
    etat:"calcule" as const, joursExercice, joursOccupes, periodes, lignes, partCentimes,
    provisionsAppeleesCentimes:appelees, provisionsVerseesCentimes:versees,
    resteExerciceCentimes, impayesDejaSuivisCentimes,
    ecartCentimes:resteExerciceCentimes - impayesDejaSuivisCentimes,
  };
}
