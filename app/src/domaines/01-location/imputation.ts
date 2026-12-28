import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";

type Cible = { organisationId: string; bailId: string };

export type Versement = Cible & {
  datePaiement: string;
  montantCentimes: number;
  appelDesigne: string | null;
};

// Le serveur fournit les dettes imputables, leurs dates et le rang d'intérêt
// du débiteur. Rang 1 en premier. Aucun intérêt n'est déduit du montant.
export type Dette = Cible & {
  appelId: string;
  dateNaissance: string;
  dateEcheance: string;
  rangInteret: number;
  resteCentimes: number;
};

type Affectation = { appelId: string; montantCentimes: number };

function ordreLexical(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Article 1342-10 du Code civil, source et périmètre dans SPEC.md de 01.
function comparer(a: Dette, b: Dette, paiement: Versement) {
  return Number(b.appelId === paiement.appelDesigne) - Number(a.appelId === paiement.appelDesigne)
    || Number(b.dateEcheance <= paiement.datePaiement) - Number(a.dateEcheance <= paiement.datePaiement)
    || a.rangInteret - b.rangInteret
    || ordreLexical(a.dateNaissance, b.dateNaissance);
}

// À égalité complète, partager au prorata. Les centimes indivisibles vont
// aux plus forts restes, puis à l'identifiant stable si les restes sont égaux.
function partager(groupe: Dette[], disponible: number): Affectation[] {
  const total = groupe.reduce((somme, d) => somme + BigInt(d.resteCentimes), BigInt(0));
  if (total <= BigInt(disponible)) {
    return groupe.map((d) => ({ appelId: d.appelId, montantCentimes: d.resteCentimes }));
  }
  const parts = groupe.map((d) => {
    const produit = BigInt(disponible) * BigInt(d.resteCentimes);
    return { appelId: d.appelId, montantCentimes: Number(produit / total), reste: produit % total };
  });
  const supplement = disponible - parts.reduce((somme, part) => somme + part.montantCentimes, 0);
  parts.sort((a, b) => Number(b.reste - a.reste) || ordreLexical(a.appelId, b.appelId));
  return parts.map(({ appelId, montantCentimes }, i) => ({
    appelId, montantCentimes: montantCentimes + (i < supplement ? 1 : 0),
  })).filter((part) => part.montantCentimes > 0);
}

export function imputerVersement(
  contexte: ContexteBail | null,
  paiement: Versement,
  dettes: readonly Dette[],
) {
  if (!autoriseBail(contexte, paiement, "enregistrerPaiement")
    || dettes.some((d) => d.organisationId !== paiement.organisationId || d.bailId !== paiement.bailId)) {
    throw new Error("Accès refusé.");
  }
  dateCivile(paiement.datePaiement);
  if (!Number.isSafeInteger(paiement.montantCentimes) || paiement.montantCentimes <= 0) {
    throw new RangeError("Versement invalide.");
  }

  const ids = new Set<string>();
  for (const dette of dettes) {
    dateCivile(dette.dateNaissance);
    dateCivile(dette.dateEcheance);
    if (!dette.appelId.trim() || ids.has(dette.appelId)
      || !Number.isSafeInteger(dette.rangInteret) || dette.rangInteret < 1
      || !Number.isSafeInteger(dette.resteCentimes) || dette.resteCentimes < 0) {
      throw new RangeError("Dette invalide ou dupliquée.");
    }
    ids.add(dette.appelId);
  }
  const ouvertes = dettes.filter((d) => d.resteCentimes > 0);
  if (paiement.appelDesigne !== null && !ouvertes.some((d) => d.appelId === paiement.appelDesigne)) {
    throw new RangeError("Appel désigné absent ou déjà soldé.");
  }

  ouvertes.sort((a, b) => comparer(a, b, paiement) || ordreLexical(a.appelId, b.appelId));
  let creditCentimes = paiement.montantCentimes;
  const affectations: Affectation[] = [];
  for (let i = 0; i < ouvertes.length && creditCentimes > 0;) {
    let fin = i + 1;
    while (fin < ouvertes.length && comparer(ouvertes[i], ouvertes[fin], paiement) === 0) fin++;
    for (const part of partager(ouvertes.slice(i, fin), creditCentimes)) {
      affectations.push(part);
      creditCentimes -= part.montantCentimes;
    }
    i = fin;
  }
  return { affectations, creditCentimes };
}
