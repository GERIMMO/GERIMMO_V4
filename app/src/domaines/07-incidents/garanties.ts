export const durees = { achevement: 1, biennale: 2, decennale: 10 } as const;
export type Famille = keyof typeof durees;
export const intitules: Record<Famille,string> = {
  achevement: "Parfait achèvement · 1 an",
  biennale: "Bon fonctionnement · 2 ans minimum",
  decennale: "Décennale · 10 ans",
};
export type RepereGarantie = { famille: Famille; reception: string; echeance: string };
export type DepotGarantie = { famille: "aucune" } | (RepereGarantie & { fichier: File });
export type ListeGaranties = { aucune: boolean; lignes: RepereGarantie[] };
export type SuiviGaranties = {
  dossier: ListeGaranties | null;
  precedent: { aucune: boolean; lignes: string[] } | null;
};

function jourValide(jour: string) {
  if (typeof jour !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(jour)) return false;
  const date = new Date(jour+"T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10) === jour;
}

// Préremplissage d’essai, modifiable selon la pièce. Utiliser des dates
// civiles et le dernier jour de février pour une année sans 29 février.
export function suggererEcheance(famille: Famille, reception: string) {
  if (!Object.hasOwn(durees,famille) || !jourValide(reception)) return "";
  const an = Number(reception.slice(0,4))+durees[famille];
  if (an > 9999) return "";
  const date = an+reception.slice(4);
  return jourValide(date) ? date : an+"-02-28";
}

export function verifierGarantie(depot: DepotGarantie, aujourdHui: string) {
  if (depot.famille === "aucune" && Object.keys(depot).length === 1) return;
  if (depot.famille === "aucune" || !Object.hasOwn(durees,depot.famille)
    || !jourValide(depot.reception) || !jourValide(depot.echeance)
    || depot.reception > aujourdHui || depot.echeance <= depot.reception) throw new Error("Dates de garantie invalides.");
}

export function situerRecidive(liste: ListeGaranties, jour: string) {
  return {
    aucune: liste.aucune,
    lignes: liste.lignes.map(({ famille, reception, echeance }) => {
      const repere = jour < reception ? "avant la réception" : jour < echeance ? "avant le repère"
        : jour === echeance ? "le jour du repère" : "après le repère";
      return intitules[famille]+" · "+repere+" ("+(jour < reception ? reception : echeance)+")";
    }),
  };
}
