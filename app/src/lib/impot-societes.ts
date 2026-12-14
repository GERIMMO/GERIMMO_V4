import { montantComptable } from "@/lib/comptabilite-generale";

const JOURS_AN = BigInt(360);
const CENT = BigInt(100);
const ZERO = BigInt(0);
const PLAFOND_TAUX_REDUIT = BigInt(42_500);
const LIMITE_CA_CENTIMES = BigInt(1_000_000_000);
const SOURCE_IS = "https://bofip.impots.gouv.fr/bofip/2065-PGP.html/identifiant=BOI-IS-LIQ-20-20-20230621";

/** Mois civils complets plus jours résiduels sur 30, pour une seule période d’imposition. */
export function dureeFiscaleIS(debut: string, fin: string) {
  const date = (jour: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) return null;
    const d = new Date(`${jour}T00:00:00Z`);
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== jour ? null : d;
  };
  const a = date(debut), b = date(fin);
  if (!a || !b || b < a) return null;
  const aAnnee = a.getUTCFullYear(), aMois = a.getUTCMonth(), aJour = a.getUTCDate();
  const bAnnee = b.getUTCFullYear(), bMois = b.getUTCMonth(), bJour = b.getUTCDate();
  const anniversaire = new Date(Date.UTC(aAnnee + 1, aMois, aJour));
  if (b >= anniversaire) return null;
  if (b.getTime() + 86_400_000 === anniversaire.getTime()) return Number(JOURS_AN);
  const joursMois = (annee: number, mois: number) => new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();
  const moisCalendaires = (bAnnee - aAnnee) * 12 + bMois - aMois + 1;
  if (moisCalendaires === 1 && (aJour !== 1 || bJour !== joursMois(bAnnee, bMois))) return bJour - aJour + 1;
  const enDebut = aJour === 1 ? 30 : joursMois(aAnnee, aMois) - aJour + 1;
  const enFin = bJour === joursMois(bAnnee, bMois) ? 30 : bJour;
  return moisCalendaires === 1 ? 30 : (moisCalendaires - 2) * 30 + enDebut + enFin;
}

export function calculerImpotSocietes(resultatCentimes: bigint, duree: number, formulaire: FormData) {
  const ca = formulaire.get("ca");
  const verse = formulaire.get("acomptes");
  const capital = formulaire.get("capital");
  if (formulaire.get("confirme") !== "oui" || typeof ca !== "string" || !ca.trim() || typeof verse !== "string"
    || (capital !== "oui" && capital !== "non") || !Number.isInteger(duree) || duree < 1 || duree > Number(JOURS_AN)) return null;
  const chiffreAffaires = montantComptable(ca);
  const acompte = montantComptable(verse);
  if (chiffreAffaires === null || acompte === null || acompte % 100 !== 0 || resultatCentimes < ZERO) return null;

  const jours = BigInt(duree);
  const eligible = capital === "oui" && BigInt(chiffreAffaires) * JOURS_AN <= LIMITE_CA_CENTIMES * jours;
  const plafond = (PLAFOND_TAUX_REDUIT * jours + JOURS_AN / BigInt(2)) / JOURS_AN;
  const benefice = (resultatCentimes + BigInt(50)) / CENT;
  const baseReduite = eligible ? (benefice < plafond ? benefice : plafond) : ZERO;
  const baseNormale = benefice - baseReduite;
  const isBrut = (baseReduite * BigInt(15) + baseNormale * BigInt(25) + BigInt(50)) / CENT;
  const solde = isBrut - BigInt(acompte / 100);
  return { baseReduite, baseNormale, isBrut, solde, plafond, eligible, acompte: BigInt(acompte / 100), chiffreAffaires, duree };
}

export function lignesImpotSocietes(calcul: NonNullable<ReturnType<typeof calculerImpotSocietes>>) {
  return [
    ["2065 C1 · Bénéfice au taux de 15 %", calcul.baseReduite],
    ["2065 C1 · Bénéfice au taux de 25 %", calcul.baseNormale],
    ["2572 · IS brut estimé", calcul.isBrut],
    ["Acomptes versés", calcul.acompte],
    [calcul.solde < ZERO ? "Excédent estimé" : "Solde estimé à payer", calcul.solde < ZERO ? -calcul.solde : calcul.solde],
  ] as const;
}

export function csvImpotSocietes(calcul: NonNullable<ReturnType<typeof calculerImpotSocietes>>) {
  return "\uFEFF" + [
    ["Rubrique", "Valeur"],
    ["Durée fiscale en trentièmes de mois", calcul.duree],
    ["Chiffre d’affaires HT de l’exercice (€)", (calcul.chiffreAffaires / 100).toFixed(2).replace(".", ",")],
    ["Conditions du taux réduit satisfaites", calcul.eligible ? "Oui" : "Non"],
    ["Plafond du taux réduit (€)", calcul.plafond],
    ...lignesImpotSocietes(calcul).map(([libelle, n]) => [`${libelle} (€)`, n]),
    ["Modalités du taux réduit", SOURCE_IS],
  ].map(l => l.join(";")).join("\r\n");
}
