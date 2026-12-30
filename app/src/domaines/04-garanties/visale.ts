import "server-only";
import { estUuid } from "@/lib/identifiants";

// Contrôles indicatifs sur un seul profil fictif. La version d'entrée
// change dès que les caractéristiques du logement ou du profil changent.
type Portee = { organisationId:string; candidatureId:string; revision:number };
export type ProfilVisale = Portee & {
  ageRevolu: number | null;
  situationVerifiee: boolean | null;
  logementVerifie: boolean | null;
  zone: "ile-de-france" | "grande-agglomeration" | "reste" | null;
  etudiant: boolean | null;
  ressourcesVerifiees: boolean | null;
  calendrierVerifie: boolean | null;
  loyerChargesComprisesCentimes: number | null;
};

// On reçoit le plafond applicable à cette révision précise, jamais un
// plafond national par défaut. Le calcul historique sera contrôlé en 04-16.
export type BaremeVisale = Portee & {
  version:string;
  verifieLe:string;
  debut:string;
  finIncluse:string;
  plafondCentimes:number | null;
};

const source = "https://www.service-public.gouv.fr/particuliers/vosdroits/F33453";
const visaleReelleOuverte = false; // Profil et barèmes réels en attente de 00 et Q127.

function jour(date: string) {
  if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date) || date.startsWith("0000")) return false;
  const valeur = new Date(date + "T00:00:00Z");
  return Number.isFinite(valeur.getTime()) && valeur.toISOString().slice(0,10) === date;
}

function montant(valeur: number | null): valeur is number {
  return valeur !== null && Number.isSafeInteger(valeur) && valeur > 0;
}

function correspond(cible: Portee, objet: Portee) {
  return cible.organisationId === objet.organisationId && cible.candidatureId === objet.candidatureId
    && cible.revision === objet.revision;
}

export function examinerVisale(cible: Portee & { usage:"essai" | "reel"; jourParis:string },
  profil: ProfilVisale, bareme: BaremeVisale | null) {
  if (cible.usage !== "essai" && !(visaleReelleOuverte && cible.usage === "reel")) return null;
  if (!estUuid(cible.organisationId) || !estUuid(cible.candidatureId)
      || !Number.isSafeInteger(cible.revision) || cible.revision < 1 || !correspond(cible,profil)
      || (bareme && !correspond(cible,bareme))) return null;

  const date = cible.jourParis;
  const regle = bareme && jour(date) && jour(bareme.verifieLe) && bareme.verifieLe <= date
    && jour(bareme.debut) && jour(bareme.finIncluse) && bareme.debut <= date && date <= bareme.finIncluse
    && typeof bareme.version === "string" && bareme.version.trim() && montant(bareme.plafondCentimes)
    ? { version:bareme.version, verifieLe:bareme.verifieLe, plafondCentimes:bareme.plafondCentimes } : null;

  // F33453 et https://www.visale.fr/visale-pour-les-locataires/eligibilite/
  // 30 ans inclus. Les cas non modélisés, notamment les mineurs, restent à vérifier.
  const age = profil.ageRevolu;
  const majeur = age !== null && Number.isSafeInteger(age) && age >= 18;
  const situation = !majeur ? "indeterminee" : age <= 30 ? "non_requise"
    : profil.situationVerifiee === true ? "verifiee" : "a_verifier";
  const loyer = profil.loyerChargesComprisesCentimes;
  const controleLoyer = !regle || !montant(loyer) ? "indetermine"
    : loyer <= regle.plafondCentimes ? "respecte" : "depasse";

  const aVerifier: string[] = [];
  if (!regle) aVerifier.push("Barème applicable");
  if (!majeur) aVerifier.push("Âge et conditions particulières");
  if (situation === "a_verifier") aVerifier.push("Situation professionnelle");
  if (profil.logementVerifie !== true) aVerifier.push("Logement");
  if (!profil.zone || !["ile-de-france","grande-agglomeration","reste"].includes(profil.zone)) aVerifier.push("Zone du logement");
  if (typeof profil.etudiant !== "boolean") aVerifier.push("Statut étudiant");
  if (profil.ressourcesVerifiees !== true) aVerifier.push("Ressources");
  if (profil.calendrierVerifie !== true) aVerifier.push("Calendrier du bail");
  if (!montant(loyer)) aVerifier.push("Loyer charges comprises");

  // Un plafond dépassé concerne ce seul contrôle. Aucune décision sur la
  // personne, aucune couverture ou souscription ne découle du résultat.
  const resultat = aVerifier.length ? "indetermine" : controleLoyer === "depasse" ? "plafond_depasse" : "indicatif";
  return { resultat, situation, controleLoyer, aVerifier, regle, source } as const;
}

export type IndicationVisale = NonNullable<ReturnType<typeof examinerVisale>>;
