import { lireDecimal } from "@/lib/saisie-montant";
import { millesime2044 } from "./lignes";

/** Tableau 450 ordinaire, sans revenu déclaré au quotient ni correction d'une imputation antérieure. */
export function calculerReports2044(annee: number, resultat420: number, deficit4BB: number, formulaire: FormData) {
  if (!millesime2044(annee)?.verifie || !Number.isSafeInteger(resultat420)
    || !Number.isSafeInteger(deficit4BB) || deficit4BB < 0 || (resultat420 >= 0 && deficit4BB !== 0)
    || (resultat420 < 0 && deficit4BB > -resultat420) || formulaire.get("confirme") !== "oui") return null;

  let beneficeRestant = Math.max(0, resultat420);
  let total451 = 0;
  let montantExpire = 0;
  const lignes = [];
  for (let origine = annee - 10; origine < annee; origine++) {
    const valeur = formulaire.get(String(origine));
    if (typeof valeur !== "string") return null;
    const brut = valeur.trim().replace(/[ \u00a0\u202f]/g, "");
    if (!/^\d{0,12}$/.test(brut)) return null;
    const lu = lireDecimal(brut || "0");
    if ("erreur" in lu) return null;
    const soldeAvant = lu.valeur;
    const impute = Math.min(beneficeRestant, soldeAvant);
    beneficeRestant -= impute;
    total451 += soldeAvant;
    const expire = origine === annee - 10;
    if (expire) montantExpire = soldeAvant - impute;
    lignes.push({ origine, soldeAvant, impute, soldeApres: expire ? null : soldeAvant - impute });
  }
  lignes.push({ origine: annee, soldeAvant: null, impute: null, soldeApres: deficit4BB });
  return { annee, resultat420, total451, beneficeRestant, montantExpire, lignes };
}

export function csvReports2044(reports: NonNullable<ReturnType<typeof calculerReports2044>>) {
  return "\uFEFF" + [
    ["Année d’origine", "A - Solde avant (€)", "B - Imputé (€)", "C - Solde à reporter (€)", "Déficit expiré (€)"],
    ...reports.lignes.map((l, index) => [l.origine, l.soldeAvant, l.impute, l.soldeApres, index === 0 ? reports.montantExpire : ""]),
    [],
    ["Ligne 420 et case 4BA si bénéfice", reports.resultat420 > 0 ? reports.resultat420 : ""],
    ["Ligne 451 et case 4BD", reports.total451],
    ["Bénéfice après imputation", reports.beneficeRestant],
  ].map(l => l.join(";")).join("\r\n");
}
