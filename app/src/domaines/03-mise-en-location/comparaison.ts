import "server-only";
import { estUuid } from "@/lib/identifiants";
import { GROUPES_DECRET } from "@/lib/pieces-decret-2015";

// Seules les références fictives et les valeurs nécessaires au calcul
// arrivent ici. Ni pièces, ni identité, ni provenance des ressources.
type Perimetre = { organisationId: string; offreId: string };
export type CadreComparaison = Perimetre & {
  usage: "essai" | "reel";
  proprietaireAutorise: boolean;
  totalChargesComprisesCentimes: number | null;
};
type Ressource = { id: string; mensuelCentimes: number | null };
export type DossierComparaison = Perimetre & {
  candidatureId: string;
  revision: number;
  ressourcesJustifiees: readonly Ressource[] | null;
  necessaires: readonly string[] | null;
  satisfaites: readonly string[] | null;
};
type Fraction = { numerateur: number; denominateur: number };
type Indicateurs = {
  candidatureId: string;
  revision: number;
  couverture: Fraction | null;
  completude: Fraction | null;
};
type Complet = Indicateurs & { couverture: Fraction; completude: Fraction };

const comparaisonReelleOuverte = false; // Q127, candidatures fictives uniquement.

function montant(valeur: number | null): valeur is number {
  return valeur !== null && Number.isSafeInteger(valeur) && valeur >= 0;
}

function couverture(ressources: DossierComparaison["ressourcesJustifiees"], total: number | null) {
  if (!montant(total) || total === 0 || !ressources?.length) return null;
  const dejaComptees = new Map<string, number>();
  let somme = 0;
  for (const { id, mensuelCentimes } of ressources) {
    if (!estUuid(id) || !montant(mensuelCentimes)) return null;
    const cle = id.toLowerCase();
    const precedent = dejaComptees.get(cle);
    // Deux justificatifs d'une même ressource ne doublent pas son montant.
    if (precedent !== undefined) {
      if (precedent !== mensuelCentimes) return null;
      continue;
    }
    somme += mensuelCentimes;
    if (!Number.isSafeInteger(somme)) return null;
    dejaComptees.set(cle, mensuelCentimes);
  }
  return { numerateur: somme, denominateur: total };
}

function completude({ necessaires, satisfaites }: DossierComparaison) {
  if (!necessaires?.length || !satisfaites) return null;
  const requises = new Set(necessaires);
  // Les alternatives validées portent la même rubrique et ne donnent aucun bonus.
  const acquises = new Set(satisfaites);
  let nombre = 0;
  for (const rubrique of requises) {
    if (!Object.hasOwn(GROUPES_DECRET.I, rubrique)) return null;
    if (acquises.has(rubrique)) nombre++;
  }
  return { numerateur: nombre, denominateur: requises.size };
}

// Comparer avant toute division, y compris au-delà de la précision de Number.
function decroissant(a: Fraction, b: Fraction) {
  const gauche = BigInt(a.numerateur) * BigInt(b.denominateur);
  const droite = BigInt(b.numerateur) * BigInt(a.denominateur);
  return gauche > droite ? -1 : gauche < droite ? 1 : 0;
}

function comparer(a: Complet, b: Complet) {
  return decroissant(a.couverture, b.couverture) || decroissant(a.completude, b.completude);
}

// Convention de comparaison de 03, sans seuil ni décision automatique.
// Le serveur fournit une seule révision active par candidature de l'offre.
export function comparerCandidatures(cadre: CadreComparaison, dossiers: readonly DossierComparaison[]) {
  if (cadre.usage !== "essai" && !(comparaisonReelleOuverte && cadre.usage === "reel")) return null;
  if (cadre.proprietaireAutorise !== true || !estUuid(cadre.organisationId) || !estUuid(cadre.offreId)) return null;

  const vus = new Set<string>();
  const comparables: Complet[] = [];
  const aCompleter: Indicateurs[] = [];
  for (const dossier of dossiers) {
    const { candidatureId, revision } = dossier;
    if (dossier.organisationId !== cadre.organisationId || dossier.offreId !== cadre.offreId
        || !estUuid(candidatureId) || vus.has(candidatureId.toLowerCase())
        || !Number.isSafeInteger(revision) || revision < 1) return null;
    vus.add(candidatureId.toLowerCase());

    const ratio = couverture(dossier.ressourcesJustifiees, cadre.totalChargesComprisesCentimes);
    const pieces = completude(dossier);
    const ligne = { candidatureId, revision, couverture: ratio, completude: pieces };
    if (ratio && pieces) comparables.push({ ...ligne, couverture: ratio, completude: pieces });
    else aCompleter.push(ligne);
  }

  comparables.sort(comparer);
  let rang = 0;
  const classes = comparables.map((ligne, index) => {
    if (index === 0 || comparer(ligne, comparables[index - 1]) !== 0) rang = index + 1;
    return { ...ligne, rang };
  });
  return { classes, aCompleter };
}

export type Comparaison = NonNullable<ReturnType<typeof comparerCandidatures>>;
