import { montantComptable } from "@/lib/comptabilite-generale";
import type { MillesimeLiasse } from "@/lib/millesimes-liasse";

function estDateIso(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < "1800-01-01" || v > "2100-12-31") return false;
  const date = new Date(`${v}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === v;
}

export const GROUPES_2033_E = [
  { titre: "Chiffre d’affaires CVAE", total: "106", postes: [
    ["108", "Ventes de produits, de prestations et de marchandises"], ["118", "Redevances de concessions, brevets et licences"],
    ["119", "Plus-values de cession rattachées à l’activité normale et courante"],
  ] },
  { titre: "Autres produits retenus", total: "144", postes: [
    ["115", "Autres produits de gestion courante et plus-values de cession hors activité courante"],
    ["143", "Production immobilisée à hauteur des charges déductibles"], ["113", "Subventions d’exploitation et abandons de créance éligibles"],
    ["111", "Variation positive des stocks"], ["153", "Rentrées sur créances amorties rattachées à l’exploitation"],
  ] },
  { titre: "Charges retenues", total: "152", postes: [
    ["121", "Achats"], ["145", "Variation négative des stocks"], ["125", "Services extérieurs hors loyers et redevances"],
    ["310", "Loyers et redevances déductibles"], ["133", "Taxes déductibles"], ["148", "Autres charges de gestion courante déductibles"],
    ["128", "Charges de la production immobilisée"], ["135", "Fraction déductible des amortissements"],
    ["150", "Moins-values de cession d’immobilisations corporelles ou incorporelles"],
  ] },
] as const;

export const AUTRES_2033_E = [
  ["117", "Valeur ajoutée après exonérations de plein droit"],
  ["022", "Chiffre d’affaires de référence CVAE, ajusté à douze mois s’il y a lieu"],
  ["026", "Chiffre d’affaires du groupe économique"],
] as const;
export const EFFECTIFS_2033_E = [
  ["376", "Effectif moyen"], ["657", "Dont apprentis"], ["651", "Dont salariés handicapés"], ["861", "Affectés à l’activité artisanale"],
  ["023", "Effectifs au sens de la CVAE"],
] as const;
type Poste = readonly [string, string];
export function groupes2033E(millesime: MillesimeLiasse = 2026) {
  return GROUPES_2033_E.map((g): { titre: string; total: string; postes: Poste[] } => {
    const postes: Poste[] = [...g.postes];
    if (millesime < 2026 && g.total === "106") postes.push(["105", "Refacturations de frais par transfert de charges"]);
    if (millesime < 2026 && g.total === "144") postes.push(["116", "Transferts de charges déductibles"]);
    return { ...g, postes: millesime === 2026 ? postes : postes.map(([k, libelle]): Poste => {
      if (k === "115") return [k, "Autres produits de gestion courante"];
      if (k === "113") return [k, "Subventions d’exploitation"];
      if (k === "150") return [k, "Moins-values sur cessions rattachées à l’activité normale et courante"];
      return [k, libelle];
    }) };
  });
}
const montants2033E = (millesime: MillesimeLiasse) => [...groupes2033E(millesime).flatMap(g => g.postes), ...AUTRES_2033_E];

export type Capital = { nature: "physique" | "morale"; nom: string; prenoms: string; usage: string; titre: string;
  forme: string; siren: string; adresse: string; codePostal: string; commune: string; pays: string; naissance: string;
  communeNaissance: string; departementNaissance: string; paysNaissance: string; parts: number };
export type Filiale = { nom: string; forme: string; siren: string; adresse: string; codePostal: string; commune: string; pays: string; taux: number };
export type AnnexesComptables = {
  cvae: { mode: "neant" | "calcul" | "mono" | "multi"; cases: Record<string, number>; debut: string; fin: string; cessation: string };
  societe: boolean; capital: Capital[]; filiales: Filiale[]; justification: string;
};
export const MAX_LIGNES_CAPITAL = 150;
export const COLONNES_CAPITAL = [
  ["nature", "Type (physique ou morale)"], ["nom", "Nom ou dénomination"], ["parts", "Nombre de parts"],
  ["adresse", "Adresse"], ["codePostal", "Code postal"], ["commune", "Commune"], ["pays", "Pays"],
  ["forme", "Forme juridique"], ["siren", "SIREN français"], ["titre", "Titre (M ou MME)"], ["prenoms", "Prénoms"], ["usage", "Nom d’usage"],
  ["naissance", "Date de naissance (AAAA-MM-JJ)"], ["communeNaissance", "Commune de naissance"],
  ["departementNaissance", "Département de naissance"], ["paysNaissance", "Pays de naissance"],
] as const;
export const COLONNES_FILIALES = [
  ["nom", "Dénomination"], ["forme", "Forme juridique"], ["taux", "% de détention"], ["adresse", "Adresse"],
  ["codePostal", "Code postal"], ["commune", "Commune"], ["pays", "Pays"], ["siren", "SIREN français"],
] as const;

const texte = (v: unknown, max = 180) => typeof v === "string" && v.length <= max && !/[\u0000-\u001f\u007f]/u.test(v) ? v.trim() : null;
const entier = (v: unknown, max = 999999999999) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= max;
const francais = (pays: string | null) => pays !== null && /^(fr|fra|france)$/i.test(pays);
const sirenValide = (siren: string | null, pays: string | null) => siren !== null && (siren === "" ? !francais(pays) : /^[0-9]{9}$/.test(siren) && siren !== "000000000");
const dictionnaire = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function champsLigne(v: Record<string, unknown>, colonnes: ReadonlyArray<readonly [string, string]>, numero: string) {
  const champs = Object.fromEntries(colonnes.filter(([k]) => k !== numero).map(([k]) => [k, texte(v[k])]));
  return Object.values(champs).includes(null) ? null : champs as Record<string, string>;
}

export function lireAnnexesComptables(v: unknown, millesime: MillesimeLiasse = 2026): AnnexesComptables | null {
  if (!dictionnaire(v) || !dictionnaire(v.cvae) || !dictionnaire(v.cvae.cases)
      || typeof v.societe !== "boolean" || !Array.isArray(v.capital) || !Array.isArray(v.filiales)) return null;
  const { mode, debut, fin, cessation } = v.cvae;
  if (mode !== "neant" && mode !== "calcul" && mode !== "mono" && mode !== "multi") return null;
  if (typeof debut !== "string" || typeof fin !== "string" || typeof cessation !== "string"
      || (mode === "mono" && (!estDateIso(debut) || !estDateIso(fin)))
      || (!!debut !== !!fin) || (debut && (!estDateIso(debut) || !estDateIso(fin) || debut > fin))
      || (cessation && !estDateIso(cessation))) return null;
  const justification = texte(v.justification, 1200);
  if (!justification || justification.length < 6 || v.capital.length > MAX_LIGNES_CAPITAL || v.filiales.length > MAX_LIGNES_CAPITAL
      || (v.societe ? v.capital.length === 0 : v.capital.length !== 0 || v.filiales.length !== 0)) return null;
  const codes = [...montants2033E(millesime), ...EFFECTIFS_2033_E].map(([k]) => k);
  const cases: Record<string, number> = {};
  for (const [k, x] of Object.entries(v.cvae.cases)) {
    if (!codes.some(code => code === k) || (!entier(x) && !(k === "117" && typeof x === "number" && entier(-x)))) return null;
    cases[k] = x as number;
  }
  if ((mode === "neant" && (Object.values(cases).some(Boolean) || debut || fin || cessation))
      || ((mode === "mono" || mode === "multi") && !Object.hasOwn(cases, "117"))
      || (mode === "mono" && !["022", "023"].every(k => Object.hasOwn(cases, k)))
      || ["657", "651", "861"].some(k => (cases[k] ?? 0) > (cases["376"] ?? 0))) return null;
  const capital: Capital[] = [];
  for (const row of v.capital) {
    if (!dictionnaire(row) || !entier(row.parts, 1000000000) || row.parts === 0) return null;
    const r = champsLigne(row, COLONNES_CAPITAL, "parts");
    if (!r || !r.nom || !r.adresse || !r.commune || !r.pays) return null;
    if (r.nature === "morale") {
      if (!r.forme || !sirenValide(r.siren, r.pays)) return null;
    } else if (r.nature !== "physique" || !r.prenoms || !["M", "MME"].includes(r.titre)
      || !estDateIso(r.naissance) || !r.communeNaissance || !r.paysNaissance) return null;
    capital.push({ ...r, parts: row.parts } as Capital);
  }
  const filiales: Filiale[] = [];
  for (const row of v.filiales) {
    if (!dictionnaire(row) || !entier(row.taux, 10000) || (row.taux as number) < 1000) return null;
    const r = champsLigne(row, COLONNES_FILIALES, "taux");
    if (!r || !r.nom || !r.forme || !r.adresse || !r.commune || !r.pays || !sirenValide(r.siren, r.pays)) return null;
    filiales.push({ ...r, taux: row.taux } as Filiale);
  }
  const identite = (p: Capital | Filiale) => p.siren || JSON.stringify([p.nom, p.adresse, p.commune, p.pays,
    "naissance" in p ? p.naissance : "", "prenoms" in p ? p.prenoms : ""]).toLowerCase();
  if (new Set(capital.map(identite)).size !== capital.length || new Set(filiales.map(identite)).size !== filiales.length) return null;
  return { cvae: { mode, cases, debut, fin, cessation }, societe: v.societe, capital, filiales, justification };
}

export function calculerAnnexesComptables(a: AnnexesComptables, millesime: MillesimeLiasse = 2026) {
  const cases = a.cvae.cases;
  const totaux = groupes2033E(millesime).map(g => ({ code: g.total, titre: g.titre, montant: g.postes.reduce((s, [k]) => s + (cases[k] ?? 0), 0) }));
  const valeurAjoutee = totaux[0].montant + totaux[1].montant - totaux[2].montant;
  const physiques = a.capital.filter(c => c.nature === "physique");
  const morales = a.capital.filter(c => c.nature === "morale");
  const nombreParts = (lignes: Capital[]) => lignes.reduce((s, c) => s + c.parts, 0);
  const total = nombreParts(a.capital);
  const declarables = (lignes: Capital[]) => lignes.filter(c => c.parts * 10 >= total)
    .map(c => ({ ...c, taux: total ? Math.round((c.parts / total) * 10000) : 0 }));
  return { totaux, valeurAjoutee, total, physiques: declarables(physiques), morales: declarables(morales),
    effectifsCapital: [["901", morales.length], ["902", nombreParts(morales)], ["903", physiques.length], ["904", nombreParts(physiques)],
      ["905", a.capital.length], ["906", total]] as const };
}

export function lignesCsvAnnexes(a: AnnexesComptables, millesime: MillesimeLiasse = 2026): (string | bigint)[][] {
  const c = calculerAnnexesComptables(a, millesime);
  const l: (string | bigint)[][] = [["2033-E · Effectifs et valeur ajoutée"], ["Justificatifs", a.justification]];
  if (a.cvae.mode === "neant") l.push(["Néant confirmé"]);
  else {
    for (const g of groupes2033E(millesime)) for (const [k, titre] of g.postes) l.push([k, titre, BigInt(a.cvae.cases[k] ?? 0)]);
    for (const t of c.totaux) l.push([t.code, t.titre, BigInt(t.montant)]);
    l.push(["137", "Valeur ajoutée produite", BigInt(c.valeurAjoutee)]);
    for (const [k, titre] of AUTRES_2033_E) if (Object.hasOwn(a.cvae.cases, k)) l.push([k, titre, BigInt(a.cvae.cases[k])]);
    for (const [k, titre] of EFFECTIFS_2033_E) if (Object.hasOwn(a.cvae.cases, k)) l.push([k, titre, String(a.cvae.cases[k])]);
    if (a.cvae.mode === "mono") l.push(["020", "Mono-établissement confirmé"], ["024", a.cvae.debut], ["016", a.cvae.fin]);
    if (a.cvae.cessation) l.push(["Cessation", a.cvae.cessation]);
  }
  if (a.societe) {
    l.push(["2033-F · Composition du capital"]);
    for (const [k, n] of c.effectifsCapital) if (millesime !== 2024 || (k !== "905" && k !== "906")) l.push([k, String(n)]);
    l.push([...COLONNES_CAPITAL.map(([, libelle]) => libelle), "% de détention"]);
    for (const x of [...c.morales, ...c.physiques]) l.push([...COLONNES_CAPITAL.map(([k]) => String(x[k])), `${(x.taux / 100).toFixed(2)} %`]);
    l.push(["2033-G · Filiales et participations"], ["905", String(a.filiales.length)]);
    l.push(COLONNES_FILIALES.map(([, libelle]) => libelle));
    for (const x of a.filiales) l.push(COLONNES_FILIALES.map(([k]) => k === "taux" ? `${(x.taux / 100).toFixed(2)} %` : x[k]));
  }
  return l;
}

export function lireSaisieAnnexes(f: FormData, millesime: MillesimeLiasse = 2026) {
  const chaine = (k: string) => String(f.get(k) ?? "").trim();
  const cases: Record<string, number | null> = {};
  for (const [k] of montants2033E(millesime)) {
    const valeur = chaine(k);
    if (!valeur) continue;
    const negatif = k === "117" && valeur.startsWith("-");
    const centimes = montantComptable(negatif ? valeur.slice(1) : valeur);
    cases[k] = centimes === null ? null : negatif ? -centimes : centimes;
  }
  for (const [k] of EFFECTIFS_2033_E) if (chaine(k)) cases[k] = /^\d{1,8}$/.test(chaine(k)) ? Number(chaine(k)) : null;
  const lignes = (nom: string, colonnes: ReadonlyArray<readonly [string, string]>, numero: string) => chaine(nom).split(/\r?\n/)
    .filter(l => l.trim()).map(l => {
      const cellules = l.split("\t");
      if (cellules.length > colonnes.length) return null;
      return Object.fromEntries(colonnes.map(([k], index) => {
        const valeur = (cellules[index] ?? "").trim();
        return [k, k !== numero ? valeur : k === "parts"
          ? /^\d{1,10}$/.test(valeur) ? Number(valeur) : null : valeur ? montantComptable(valeur) : null];
      }));
    });
  return lireAnnexesComptables({
    cvae: { mode: chaine("mode"), cases, debut: chaine("debut"), fin: chaine("fin"), cessation: chaine("cessation") },
    societe: chaine("societe") === "oui", capital: lignes("capital", COLONNES_CAPITAL, "parts"), filiales: lignes("filiales", COLONNES_FILIALES, "taux"),
    justification: chaine("justification"),
  }, millesime);
}
