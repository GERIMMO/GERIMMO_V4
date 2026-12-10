import type { Associe } from "./fiche";

export type AssocieDroits = { code: number; nom: string; pleine: number };
export type DemembrementSci = { nu: number; usufruitier: number; parts: number };
const DROITS = ["pleine", "nue", "usufruit"] as const;
export type CessionSci = {
  jour: string; cedant: number; acheteur: number; droit: typeof DROITS[number]; parts: number; acte: string;
};
export type DroitsSci = { associes: AssocieDroits[]; demembrements: DemembrementSci[]; cessions: CessionSci[]; total_parts: number; justification: string };
export type VersionDroitsSci = DroitsSci & { annee: number; version: number };

export function droitsCloture(dossier: DroitsSci) {
  const droits = new Map(dossier.associes.map(a => [a.code, { pleine: a.pleine, nue: 0, usufruit: 0 }]));
  for (const d of dossier.demembrements) {
    const nu = droits.get(d.nu);
    const usufruitier = droits.get(d.usufruitier);
    if (nu && usufruitier) {
      nu.nue += d.parts;
      usufruitier.usufruit += d.parts;
    }
  }
  return droits;
}

export function associesPourRevenusCourants(dossier: DroitsSci): Associe[] {
  const droits = droitsCloture(dossier);
  return dossier.associes.map(a => ({ nom: a.nom, parts: a.pleine + (droits.get(a.code)?.usufruit ?? 0) }));
}

const entier = (s: string) => /^\d{1,9}$/.test(s) ? Number(s) : -1;
const formeNombre = (s: string) => s.trim().replace(/\s/g, "");
const lignes = (formulaire: FormData, champs: string[]) => {
  const valeurs = champs.map(champ => formulaire.getAll(champ).map(v => typeof v === "string" ? v.trim() : ""));
  return valeurs[0].map((_, i) => valeurs.map(c => c[i] ?? ""));
};

function jourValide(jour: string, annee: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !jour.startsWith(`${annee}-`)) return false;
  const date = new Date(`${jour}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === jour;
}

export function lireDroitsSci(f: FormData, annee: number): { dossier: DroitsSci } | { erreur: string } {
  const total = formeNombre(String(f.get("total_parts") ?? ""));
  const justification = String(f.get("justification") ?? "").trim();
  if (!/^\d{1,10}$/.test(total) || Number(total) === 0 || justification.length < 6 || justification.length > 1800) {
    return { erreur: "Indiquez le capital en nombre de parts et les références des actes ou statuts." };
  }
  if (f.get("confirme_droits") !== "oui") return { erreur: "Confirmez les droits et les conditions du dossier 2072-S." };
  const dossier: DroitsSci = { associes: [], demembrements: [], cessions: [], total_parts: Number(total), justification };
  const participants = lignes(f, ["nom_droits", "pleine"]);
  const paires = lignes(f, ["nu", "usufruitier", "parts_demembrees"]);
  const transferts = lignes(f, ["jour_cession", "cedant", "acheteur", "droit", "parts_cedees", "acte"]);
  if (participants.length > 40 || paires.length > 80 || transferts.length > 100) return { erreur: "Le nombre de lignes dépasse la capacité de cette fiche." };
  for (const [i, [nom, pleine]] of participants.entries()) {
    if (!nom && !pleine) continue;
    if (nom.length < 2 || nom.length > 120 || /[\u0000-\u001f]/.test(nom) || entier(formeNombre(pleine || "0")) < 0) {
      return { erreur: `Vérifiez le nom et les parts en pleine propriété de la personne n° ${i + 1}.` };
    }
    dossier.associes.push({ code: i + 1, nom, pleine: entier(formeNombre(pleine || "0")) });
  }
  const codes = new Set(dossier.associes.map(a => a.code));
  if (codes.size < 2) return { erreur: "Indiquez au moins deux personnes pour cette répartition annuelle de SCI." };
  for (const [i, [nu, usufruitier, parts]] of paires.entries()) {
    if (!nu && !usufruitier && !parts) continue;
    if (!codes.has(entier(nu)) || !codes.has(entier(usufruitier)) || nu === usufruitier || entier(formeNombre(parts)) < 1) {
      return { erreur: `Vérifiez le nu-propriétaire, l’usufruitier et le nombre de parts du démembrement n° ${i + 1}.` };
    }
    dossier.demembrements.push({ nu: entier(nu), usufruitier: entier(usufruitier), parts: entier(formeNombre(parts)) });
  }
  const somme = dossier.associes.reduce((s, a) => s + a.pleine, 0) + dossier.demembrements.reduce((s, d) => s + d.parts, 0);
  if (somme !== dossier.total_parts) return { erreur: "Le total des parts en pleine propriété et des parts démembrées doit correspondre au capital." };
  for (const [i, [jour, cedant, acheteur, droit, parts, acte]] of transferts.entries()) {
    if (!jour && !cedant && !acheteur && !parts && !acte) continue;
    if (!jourValide(jour, annee) || !codes.has(entier(cedant)) || !codes.has(entier(acheteur)) || cedant === acheteur ||
      !DROITS.some(d => d === droit) || entier(formeNombre(parts)) < 1 || acte.length < 3 || acte.length > 120 || /[\u0000-\u001f]/.test(acte)) {
      return { erreur: `Vérifiez la date, les personnes, les droits et la référence d’acte de la cession n° ${i + 1}.` };
    }
    dossier.cessions.push({ jour, cedant: entier(cedant), acheteur: entier(acheteur), droit: droit as CessionSci["droit"], parts: entier(formeNombre(parts)), acte });
  }
  dossier.cessions.sort((a, b) => a.jour.localeCompare(b.jour));
  const droits = droitsCloture(dossier);
  for (const c of [...dossier.cessions].reverse()) {
    const acquereur = droits.get(c.acheteur)!;
    if (acquereur[c.droit] < c.parts) return { erreur: `La cession du ${c.jour} ne correspond pas aux droits détenus à la clôture et aux autres actes.` };
    acquereur[c.droit] -= c.parts;
    droits.get(c.cedant)![c.droit] += c.parts;
  }
  return { dossier };
}
