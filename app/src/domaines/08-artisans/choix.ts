export type Travaux = {
  metier: "plomberie" | "chauffage" | "electricite" | "menuiserie" | "serrurerie" | "nuisibles" | "autre";
  nature: "entretien_courant" | "remplacement_equipement" | "clos_et_couvert" | "reseaux_encastres" | "gros_oeuvre";
};
// Seule la fin de l’absence en cours est utile au bailleur. Ne jamais
// transmettre les prochaines absences, les coordonnées ou la semaine type.
export type EntrepriseTrouvee = { id: string; nom: string; absentJusquAu: string | null };
export type Devis = { centimes: number; emisLe: string; valableJusquAu: string };
export type Proposition = Devis & { devisId: string; artisanId: string; entreprise: string; disponible: boolean };
export type Choix = Pick<Proposition, "devisId" | "artisanId" | "centimes"> & { confirme: boolean };

function dateReelle(jour: string) {
  if (typeof jour !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(jour)) return false;
  const date = new Date(jour + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === jour;
}

export function verifierDevis(d: Devis, demandeLe: string, jour: string) {
  if (!Number.isSafeInteger(d.centimes) || d.centimes < 1) throw new Error("Montant invalide.");
  if (![d.emisLe, d.valableJusquAu, demandeLe, jour].every(dateReelle)
    || d.emisLe < demandeLe || d.emisLe > jour || d.valableJusquAu < jour) {
    throw new Error("Dates invalides ou devis expiré.");
  }
}

export function verifierChoix(choix: Choix, actuel: Proposition) {
  if (choix.confirme !== true || !actuel.disponible || choix.devisId !== actuel.devisId
    || choix.artisanId !== actuel.artisanId || choix.centimes !== actuel.centimes) {
    throw new Error("Relisez et confirmez le devis disponible.");
  }
}
