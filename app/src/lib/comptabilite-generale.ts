import { neutraliserFormule } from "@/lib/csv-sur";
import { decouperDelimite } from "@/lib/releve-bancaire";

const ZERO = BigInt(0);
const CENT = BigInt(100);
const NUMERO_COMPTE = /^[1-7][0-9]{2}[A-Z0-9]{0,12}$/;

export const JOURNAUX_COMPTABLES = {
  AN: "À-nouveaux", AC: "Achats", VE: "Ventes", BQ: "Banque", OD: "Opérations diverses",
} as const;
export const REGIMES_COMPTABLES = {
  bic_reel: "Location meublée au réel", is: "Société à l’impôt sur les sociétés", agence: "Comptes propres de l’agence",
} as const;
export type ExerciceComptable = {
  id: string;
  person_id: string | null;
  siren: string;
  denomination: string;
  regime: keyof typeof REGIMES_COMPTABLES;
  debut: string;
  fin: string;
  demarrage: "creation" | "reprise" | "suite";
  clos_le: string | null;
};
export type LigneComptable = { compte: string; intitule: string; debit: number; credit: number };
export type EcritureComptable = {
  id: string;
  numero: number;
  journal: keyof typeof JOURNAUX_COMPTABLES;
  jour: string;
  jour_piece: string;
  reference_piece: string;
  document_id: string | null;
  libelle: string;
  lignes: LigneComptable[];
  valide_le: string;
  contre_ecriture_de: string | null;
};
export type Balance = { compte: string; intitule: string; debit: bigint; credit: bigint };

export function montantComptable(texte: string): number | null {
  const propre = texte.trim().replace(",", ".");
  if (!propre) return 0;
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(propre)) return null;
  return Math.round(Number(propre) * 100);
}

export function lireLignesComptables(lignes: string[][]): { lignes: LigneComptable[] } | { erreur: string } {
  const resultat: LigneComptable[] = [];
  for (const [i, [numero, libelle, montantDebit, montantCredit]] of lignes.entries()) {
    if ([numero, libelle, montantDebit, montantCredit].every(v => typeof v === "string" && !v.trim())) continue;
    const compte = (numero ?? "").trim().toUpperCase();
    const intitule = (libelle ?? "").trim();
    const debit = montantComptable(montantDebit ?? "");
    const credit = montantComptable(montantCredit ?? "");
    if (!NUMERO_COMPTE.test(compte) || intitule.length < 2 || intitule.length > 100
        || /[\u0000-\u001f|]/.test(intitule) || debit === null || credit === null || ((debit === 0) === (credit === 0))) {
      return { erreur: `Ligne ${i + 1} : vérifiez le compte (trois chiffres au début), son intitulé et le montant d’un seul côté.` };
    }
    resultat.push({ compte, intitule, debit, credit });
  }
  if (resultat.length < 2) return { erreur: "Saisissez au moins deux lignes." };
  if (resultat.reduce((total, l) => total + BigInt(l.debit) - BigInt(l.credit), ZERO) !== ZERO) {
    return { erreur: "Le total des débits doit égaler le total des crédits." };
  }
  return { lignes: resultat };
}

/** Une écriture, avec une ligne par compte et exactement les quatre colonnes du gabarit. */
export function lireCollageComptable(texte: string): string[][] | null {
  if (texte.length > 160_000) return null;
  const separateur = texte.split(/\r?\n/, 1)[0].includes("\t") ? "\t" : ";";
  const lignes = decouperDelimite(texte.replace(/^\uFEFF/, ""), separateur).filter(l => l.some(c => c.trim()));
  if (lignes[0]?.[0].trim().toLowerCase() === "compte") lignes.shift();
  return lignes.length <= 1000 && lignes.every(l => l.length === 4) ? lignes : null;
}

export function calculerBalance(ecritures: EcritureComptable[]): Balance[] {
  const comptes = new Map<string, Balance>();
  for (const ecriture of ecritures) {
    for (const l of ecriture.lignes) {
      const b = comptes.get(l.compte) ?? { compte: l.compte, intitule: l.intitule, debit: ZERO, credit: ZERO };
      b.debit += BigInt(l.debit);
      b.credit += BigInt(l.credit);
      comptes.set(l.compte, b);
    }
  }
  return [...comptes.values()].sort((a, b) => a.compte.localeCompare(b.compte));
}

export function calculerResultatComptable(balance: Balance[]) {
  const total = (classe: string) => balance.filter(b => b.compte.startsWith(classe))
    .reduce((s, l) => s + l.debit - l.credit, ZERO);
  const charges = total("6");
  const produits = -total("7");
  return { charges, produits, resultat: produits - charges };
}

export function chiffreComptable(cents: bigint | number, separateur = ","): string {
  const n = BigInt(cents);
  const absolu = n < ZERO ? -n : n;
  return `${n < ZERO ? "-" : ""}${absolu / CENT}${separateur}${String(absolu % CENT).padStart(2, "0")}`;
}

export function csvBalanceComptable(balance: Balance[]): string {
  const texte = (s: string) => `"${neutraliserFormule(s).replaceAll('"', '""')}"`;
  return "\uFEFF" + ["Compte;Intitulé;Total débit;Total crédit;Solde débiteur;Solde créditeur", ...balance.map(b => {
    const solde = b.debit - b.credit;
    return [texte(b.compte), texte(b.intitule), chiffreComptable(b.debit), chiffreComptable(b.credit),
      chiffreComptable(solde > ZERO ? solde : ZERO), chiffreComptable(solde < ZERO ? -solde : ZERO)].join(";");
  })].join("\r\n") + "\r\n";
}

const CHAMPS_FEC = [
  ["JournalCode", "Texte", "Code du journal"],
  ["JournalLib", "Texte", "Intitulé du journal"],
  ["EcritureNum", "Texte", "Numéro d’écriture, continu dans l’exercice et répété sur ses lignes"],
  ["EcritureDate", "Date", "Date de comptabilisation"],
  ["CompteNum", "Texte", "Numéro du compte"],
  ["CompteLib", "Texte", "Intitulé du compte"],
  ["CompAuxNum", "Texte", "Numéro de compte auxiliaire, vide dans ce fichier"],
  ["CompAuxLib", "Texte", "Intitulé du compte auxiliaire, vide dans ce fichier"],
  ["PieceRef", "Texte", "Référence de la pièce justificative"],
  ["PieceDate", "Date", "Date de la pièce justificative"],
  ["EcritureLib", "Texte", "Libellé de l’opération"],
  ["Debit", "Nombre", "Montant au débit en euros"],
  ["Credit", "Nombre", "Montant au crédit en euros"],
  ["EcritureLet", "Texte", "Code du lettrage, vide dans ce fichier"],
  ["DateLet", "Date", "Date du lettrage, vide dans ce fichier"],
  ["ValidDate", "Date", "Date de validation dans le fuseau Europe/Paris"],
  ["Montantdevise", "Nombre", "Montant en devise, vide dans ce fichier"],
  ["Idevise", "Texte", "Code de la devise étrangère, vide dans ce fichier"],
] as const;
const dateFec = (iso: string) => iso.slice(0, 10).replaceAll("-", "");
const jourParis = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date(iso));
const nomFec = (siren: string, fin: string) => `${siren}FEC${dateFec(fin)}`;

export function decrireFec(exercice: ExerciceComptable) {
  const nom = nomFec(exercice.siren, exercice.fin);
  const contenu = [
    `Description du fichier ${nom}.txt`,
    `Exercice du ${exercice.debut} au ${exercice.fin}`,
    "",
    "Texte UTF-8 sans marque d’ordre des octets. Enregistrements de longueur variable, terminés par CRLF.",
    "Dix-huit champs séparés par | (barre verticale). La première ligne contient les noms des champs.",
    "Dates au format AAAAMMJJ. Montants en euros, virgule décimale, sans séparateur de milliers.",
    "Les écritures suivent leur ordre de validation. Chaque ligne porte le numéro de l’écriture à laquelle elle appartient.",
    "",
    "Champs (nom · type · signification)",
    ...CHAMPS_FEC.map(champ => champ.join(" · ")),
    "",
    "Codes des journaux",
    ...Object.entries(JOURNAUX_COMPTABLES).map(([code, libelle]) => `${code} · ${libelle}`),
    "",
  ].join("\r\n");
  return { nom: `${nom}-description.txt`, contenu };
}

export function fabriquerFec(exercice: ExerciceComptable, ecritures: EcritureComptable[]) {
  if (!exercice.clos_le || !ecritures.length || !/^\d{9}$/.test(exercice.siren)) throw Error("Exercice à clôturer");
  const lignes: string[] = [CHAMPS_FEC.map(([nom]) => nom).join("|")];
  for (const [i, e] of ecritures.entries()) {
    const validation = jourParis(e.valide_le);
    if (e.numero !== i + 1 || e.jour < exercice.debut || e.jour > exercice.fin || validation < e.jour
        || (i > 0 && Date.parse(e.valide_le) < Date.parse(ecritures[i - 1].valide_le))
        || e.lignes.length < 2 || e.lignes.reduce((s, l) => s + BigInt(l.debit) - BigInt(l.credit), ZERO) !== ZERO) {
      throw Error("Ordre ou équilibre des écritures incohérent");
    }
    for (const l of e.lignes) {
      if (!NUMERO_COMPTE.test(l.compte)) throw Error("Numéro de compte incohérent");
      const champs = [
        e.journal, JOURNAUX_COMPTABLES[e.journal], String(e.numero), dateFec(e.jour), l.compte, l.intitule, "", "",
        e.reference_piece, dateFec(e.jour_piece), e.libelle, chiffreComptable(l.debit), chiffreComptable(l.credit), "", "",
        dateFec(validation), "", "",
      ];
      if (champs.some(c => /[\r\n\t|]/.test(c))) throw Error("Un libellé contient un séparateur");
      lignes.push(champs.join("|"));
    }
  }
  return { nom: `${nomFec(exercice.siren, exercice.fin)}.txt`, contenu: lignes.join("\r\n") + "\r\n" };
}
