import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import { RAPPORT_INDICES_MIN, RAPPORT_INDICES_MAX } from "@/lib/outils/irl";

// Séries de valeurs, distinctes des séries de variations annuelles.
// https://www.insee.fr/fr/information/2862832
const series = { continent: "001515333", corse: "010760507", outreMer73: "010760509" } as const;

type Trimestre = { annee: number; trimestre: 1 | 2 | 3 | 4 };
export type Indice = Trimestre & { serie: string; centiemes: number; publieLe: string };
export type DossierIrl = {
  organisationId: string;
  bailId: string;
  etat: "actif" | "preavis" | "termine";
  regime: "nu" | "meuble" | "hors_perimetre";
  loyerHcCentimes: number;
  signeLe: string;
  debut: string;
  clause: { premiereRevision: string | null; reference: Trimestre | null } | null;
  territoire: keyof typeof series | null;
  dpe: "A" | "B" | "C" | "D" | "E" | "F" | "G" | null;
  // Dernière signature, reconduction ou renouvellement attesté. Null si inconnu.
  dernierContrat: string | null;
  echeance: string;
  derniereEcheanceAppliquee: string | null;
  aujourdhui: string;
  indices: readonly Indice[];
};

function anneeSuivante(jour: string, annees = 1) {
  const d = dateCivile(jour);
  d.setUTCFullYear(d.getUTCFullYear() + annees);
  const iso = d.toISOString().slice(0,10);
  // Ne pas substituer automatiquement le 1er mars à un 29 février.
  return iso.slice(4) === jour.slice(4) ? iso : null;
}

function retrouverIndices(d: DossierIrl, rang: number, serie: string) {
  const mesures = d.indices.filter(i => i.serie === serie);
  for (const i of mesures) {
    if (!Number.isInteger(i.annee) || i.annee < 1 || i.annee > 9999
      || ![1,2,3,4].includes(i.trimestre) || !Number.isSafeInteger(i.centiemes) || i.centiemes <= 0) return null;
    const parution = dateCivile(i.publieLe);
    if (parution.getUTCFullYear() < i.annee
      || (parution.getUTCFullYear() === i.annee && parution.getUTCMonth() < 3*i.trimestre)) return null;
  }
  const publies = mesures.filter(i => i.publieLe <= d.signeLe).sort((a,b) => b.publieLe.localeCompare(a.publieLe));
  const reference = d.clause?.reference;
  if (!reference && publies[0]?.publieLe === publies[1]?.publieLe) return null;
  const origine = reference ?? publies[0];
  const anneeSignature = dateCivile(d.signeLe).getUTCFullYear();
  if (!origine || origine.annee < anneeSignature - 1 || origine.annee > anneeSignature) return null;
  function mesure(annee: number) {
    const correspondances = mesures.filter(i => i.trimestre === origine.trimestre && i.annee === annee);
    return correspondances.length === 1 ? correspondances[0] : null;
  }
  const initial = mesure(origine.annee);
  const precedent = mesure(origine.annee + rang - 1);
  const nouveau = mesure(origine.annee + rang);
  if (!initial || !precedent || !nouveau || initial.publieLe > d.signeLe
    || precedent.publieLe >= nouveau.publieLe || nouveau.publieLe > d.aujourdhui) return null;
  const rapport = nouveau.centiemes / precedent.centiemes;
  // Contrôle de saisie du projet (Q71). Aucun plafonnement du résultat.
  if (rapport < RAPPORT_INDICES_MIN || rapport > RAPPORT_INDICES_MAX) return null;
  return { initial, precedent, nouveau, source: "https://www.insee.fr/fr/statistiques/serie/" + serie };
}

// Loi du 6 juillet 1989, articles 17-1 et 25-9, baux ordinaires du secteur privé.
// https://www.service-public.gouv.fr/particuliers/vosdroits/F1311
// https://www.service-public.gouv.fr/particuliers/vosdroits/F13723
// Le serveur fournit le contrat, le jour de Paris et l'historique INSEE complet.
// Le calcul ne touche ni le bail ni un appel. La demande effective relève de 28.
export function proposerRevision(contexte: ContexteBail | null, d: DossierIrl) {
  if (!autoriseBail(contexte,d,"modifierBail")) throw new Error("Accès refusé.");
  const actuel = d.loyerHcCentimes;
  function sansProposition(motif: string) {
    return { etat: "sans_proposition" as const, loyerHcCentimes: actuel, motif };
  }
  if (!Number.isSafeInteger(actuel) || actuel <= 0) throw new Error("Loyer hors charges invalide.");
  if (!d.clause) return sansProposition("Bail sans clause de révision annuelle. Le loyer reste inchangé.");
  if (d.etat !== "actif" || (d.regime !== "nu" && d.regime !== "meuble")) {
    return sansProposition("Bail hors du parcours de révision annuelle.");
  }
  const signature = dateCivile(d.signeLe);
  const debut = dateCivile(d.debut);
  const jour = dateCivile(d.aujourdhui);
  const echeance = dateCivile(d.echeance);
  const premiere = d.clause.premiereRevision ?? anneeSuivante(d.debut);
  const fin = anneeSuivante(d.echeance);
  if (!premiere || !fin || signature > debut || premiere <= d.debut || d.echeance < premiere) {
    return sansProposition("Dates du contrat à vérifier.");
  }
  const rang = 1 + echeance.getUTCFullYear() - dateCivile(premiere).getUTCFullYear();
  if (anneeSuivante(premiere,rang-1) !== d.echeance || jour < echeance) {
    return sansProposition("Échéance annuelle non atteinte ou différente du bail.");
  }
  if (d.aujourdhui >= fin) return sansProposition("Délai de cette révision dépassé.");
  if (d.derniereEcheanceAppliquee !== null) {
    const derniere = dateCivile(d.derniereEcheanceAppliquee);
    if (derniere >= echeance) return sansProposition("Échéance déjà appliquée.");
    if (d.derniereEcheanceAppliquee < premiere || d.derniereEcheanceAppliquee.slice(4) !== premiere.slice(4)) {
      return sansProposition("Historique des échéances à vérifier.");
    }
  }

  if (!d.territoire || !Object.hasOwn(series,d.territoire) || !d.dpe || !/^[A-G]$/.test(d.dpe)) {
    return sansProposition("Territoire ou diagnostic à vérifier.");
  }
  if (d.dpe === "F" || d.dpe === "G") {
    const seuil = d.territoire === "outreMer73" ? "2024-07-01" : "2022-08-24";
    if (d.signeLe >= seuil || (d.dernierContrat && dateCivile(d.dernierContrat) >= dateCivile(seuil))) {
      return sansProposition("Révision gelée pour ce logement classé F ou G.");
    }
    if (!d.dernierContrat || d.dernierContrat < d.signeLe) {
      return sansProposition("Vérifiez la dernière reconduction du contrat.");
    }
  }

  const indices = retrouverIndices(d,rang,series[d.territoire]);
  if (!indices) return sansProposition("Série d’indices à vérifier.");
  // Les indices sont en centièmes. Un seul arrondi, sur le loyer final en centimes.
  const numerateur = BigInt(actuel) * BigInt(indices.nouveau.centiemes);
  const denominateur = BigInt(indices.precedent.centiemes);
  const propose = Number((numerateur + denominateur / BigInt(2)) / denominateur);
  if (!Number.isSafeInteger(propose)) throw new Error("Loyer hors limites.");
  const limite = dateCivile(fin);
  limite.setUTCDate(limite.getUTCDate()-1);
  return {
    etat: "proposition" as const, loyerHcCentimes: actuel, propositionCentimes: propose,
    echeance: d.echeance, dateLimite: limite.toISOString().slice(0,10), ...indices,
  };
}
