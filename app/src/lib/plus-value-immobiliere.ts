import { montantComptable } from "@/lib/comptabilite-generale";

type OptionFrais = "reels" | "forfait";
export type CessionImmobiliere = {
  achat: string; vente: string;
  mode: "nue" | "nue_amortie" | "lmnp" | "lmnp_residence_exclue";
  prixAchat: number; prixVente: number; chargesAcquereur: number; fraisVente: number;
  fraisAchat: number; modeFrais: OptionFrais;
  travaux: number; modeTravaux: OptionFrais;
  amortissementsAchat: number; amortissementsTravaux: number;
  reference: string;
};

const dateValide = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s < "1900-01-01" || s > "2099-12-31") return false;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const appliquerTaux = (centimes: number, points: number) =>
  Number((BigInt(centimes) * BigInt(points) + BigInt(5000)) / BigInt(10000));
const eurosFiscaux = (centimes: number) => Math.round(centimes / 100);

function anniversaire(date: string, annee: number) {
  const mois = Number(date.slice(5, 7)), jour = Number(date.slice(8, 10));
  const dernier = new Date(Date.UTC(annee, mois, 0)).getUTCDate();
  return `${annee}-${date.slice(5, 7)}-${String(Math.min(jour, dernier)).padStart(2, "0")}`;
}

// CGI art. 1609 nonies G. L’assiette ci-dessous est arrondie à l’euro pour le barème.
function taxeSupplementaire(assietteEuros: number) {
  if (assietteEuros <= 50000) return 0;
  const tranches = [
    { plafond: 60000, taux: 0.02, lissage: 0.05 },
    { plafond: 100000, taux: 0.02, lissage: 0 },
    { plafond: 110000, taux: 0.03, lissage: 0.10 },
    { plafond: 150000, taux: 0.03, lissage: 0 },
    { plafond: 160000, taux: 0.04, lissage: 0.15 },
    { plafond: 200000, taux: 0.04, lissage: 0 },
    { plafond: 210000, taux: 0.05, lissage: 0.20 },
    { plafond: 250000, taux: 0.05, lissage: 0 },
    { plafond: 260000, taux: 0.06, lissage: 0.25 },
  ];
  const t = tranches.find(({ plafond }) => assietteEuros <= plafond);
  return Math.round(t ? assietteEuros * t.taux - (t.plafond - assietteEuros) * t.lissage : assietteEuros * 0.06) * 100;
}

export function calculerPlusValueImmobiliere(s: CessionImmobiliere) {
  if (!dateValide(s.achat) || !dateValide(s.vente) || s.achat > s.vente
    || s.vente < "2025-01-01" || s.vente > "2026-12-31") {
    return { erreur: "Vérifiez les dates. Le calcul couvre les ventes de 2025 et 2026." };
  }
  const montants = [s.prixAchat, s.prixVente, s.chargesAcquereur, s.fraisVente, s.fraisAchat, s.travaux, s.amortissementsAchat, s.amortissementsTravaux];
  if (montants.some(n => !Number.isSafeInteger(n) || n < 0 || n > 999999999999) || !s.prixAchat || !s.prixVente
    || s.fraisVente > s.prixVente + s.chargesAcquereur || s.amortissementsAchat > s.prixAchat
    || s.amortissementsTravaux > s.travaux) {
    return { erreur: "Vérifiez les prix et les montants justifiés dans les actes ou les factures." };
  }
  const bissextile = s.achat.endsWith("-02-29") && s.vente.endsWith("-02-28");
  if (bissextile) return { erreur: "La vente tombe au voisinage d’un anniversaire du 29 février. Vérifiez le décompte de la durée avec le notaire." };
  const anneeVente = Number(s.vente.slice(0, 4));
  const anneeAchat = Number(s.achat.slice(0, 4));
  const annees = anneeVente - anneeAchat - Number(s.vente < anniversaire(s.achat, anneeVente));
  if (s.modeTravaux === "forfait" && s.vente <= anniversaire(s.achat, anneeAchat + 5)) {
    return { erreur: "Le forfait travaux de 15 % exige une détention de plus de cinq ans." };
  }
  const reductionApplicable = (s.mode === "lmnp" && s.vente >= "2025-02-16")
    || (s.mode === "nue_amortie" && s.vente >= "2026-02-21");
  if ((s.mode === "lmnp" || s.mode === "lmnp_residence_exclue") && s.vente === "2025-02-15") {
    return { erreur: "Cette cession est datée du 15 février 2025, à la transition de la réforme LMNP. Faites vérifier la date d’effet sur l’acte." };
  }
  if ((!reductionApplicable && s.amortissementsAchat > 0) || (s.modeTravaux === "forfait" && s.amortissementsTravaux > 0)
    || (s.mode === "nue" && s.amortissementsTravaux > 0) || (s.mode === "nue_amortie" && !reductionApplicable)) {
    return { erreur: "Vérifiez le régime, la date et la répartition des amortissements fiscaux." };
  }

  const frais = s.modeFrais === "forfait" ? appliquerTaux(s.prixAchat, 750) : s.fraisAchat;
  const travaux = s.modeTravaux === "forfait" ? appliquerTaux(s.prixAchat, 1500) : s.travaux - s.amortissementsTravaux;
  const cessionCorrigee = s.prixVente + s.chargesAcquereur - s.fraisVente;
  const acquisitionCorrigee = s.prixAchat + frais + travaux - s.amortissementsAchat;
  const brute = cessionCorrigee - acquisitionCorrigee;
  const exonerePetitPrix = s.prixVente + s.chargesAcquereur <= 1500000;
  const base = exonerePetitPrix ? 0 : Math.max(0, brute);
  const tranchesOrdinaires = Math.min(16, Math.max(0, annees - 5));
  const tauxIR = annees >= 22 ? 10000 : tranchesOrdinaires * 600;
  const tauxPS = annees >= 30 ? 10000 : tranchesOrdinaires * 165 + (annees >= 22 ? 160 + (annees - 22) * 900 : 0);
  const taxableIR = eurosFiscaux(appliquerTaux(base, 10000 - tauxIR));
  const taxablePS = eurosFiscaux(appliquerTaux(base, 10000 - tauxPS));
  const impot = appliquerTaux(taxableIR * 100, 1900);
  const prelevements = appliquerTaux(taxablePS * 100, 1720);
  const surtaxe = taxeSupplementaire(taxableIR);
  return { annees, tauxIR, tauxPS, frais, travaux, cessionCorrigee, acquisitionCorrigee, brute, exonerePetitPrix, reductionApplicable,
    taxableIR: taxableIR * 100, taxablePS: taxablePS * 100, impot, prelevements, surtaxe, total: impot + prelevements + surtaxe };
}

export function lireCessionImmobiliere(f: FormData) {
  const lire = (k: string) => String(f.get(k) ?? "").trim();
  if (lire("confirme") !== "oui") return { erreur: "Confirmez les conditions du calcul et les pièces." };
  const mode = lire("mode");
  const modeFrais = lire("modeFrais"), modeTravaux = lire("modeTravaux");
  const reference = lire("reference");
  if ((mode !== "nue" && mode !== "nue_amortie" && mode !== "lmnp" && mode !== "lmnp_residence_exclue")
    || (modeFrais !== "reels" && modeFrais !== "forfait") || (modeTravaux !== "reels" && modeTravaux !== "forfait")
    || reference.length < 3 || reference.length > 200 || /[\u0000-\u001f\u007f]/u.test(reference)) {
    return { erreur: "Indiquez le régime, les options et la référence des pièces." };
  }
  const [prixAchat, prixVente, chargesAcquereur, fraisVente, fraisAchat, travaux, amortissementsAchat, amortissementsTravaux] = [
    "prixAchat", "prixVente", "chargesAcquereur", "fraisVente", "fraisAchat", "travaux", "amortissementsAchat", "amortissementsTravaux",
  ].map(k => montantComptable(lire(k)));
  if (prixAchat === null || prixVente === null || chargesAcquereur === null || fraisVente === null || fraisAchat === null || travaux === null
    || amortissementsAchat === null || amortissementsTravaux === null) return { erreur: "Saisissez les montants en euros, avec au plus deux décimales." };
  const saisie = { achat: lire("achat"), vente: lire("vente"), mode, modeFrais, modeTravaux, prixAchat, prixVente, chargesAcquereur,
    fraisVente, fraisAchat, travaux, amortissementsAchat, amortissementsTravaux, reference } satisfies CessionImmobiliere;
  const calcul = calculerPlusValueImmobiliere(saisie);
  return "erreur" in calcul ? { erreur: calcul.erreur! } : { saisie, calcul };
}

export type CalculCessionImmobiliere = NonNullable<ReturnType<typeof lireCessionImmobiliere>["calcul"]>;

export function lignesCession(saisie: CessionImmobiliere, calcul: CalculCessionImmobiliere): [string, number][] {
  return [
    ["Prix de cession corrigé", calcul.cessionCorrigee], ["Frais d’acquisition retenus", calcul.frais],
    ["Travaux retenus après retraitements", calcul.travaux], ["Amortissements de l’acquisition réintégrés", saisie.amortissementsAchat],
    ["Prix d’acquisition corrigé", calcul.acquisitionCorrigee], ["Plus ou moins-value brute", calcul.brute],
    ["Base de l’impôt sur le revenu", calcul.taxableIR], ["Base des prélèvements sociaux", calcul.taxablePS],
    ["Impôt sur le revenu estimé", calcul.impot], ["Prélèvements sociaux estimés", calcul.prelevements],
    ["Taxe sur les plus-values élevées", calcul.surtaxe], ["Total estimé", calcul.total],
  ];
}
