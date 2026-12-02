import { eur } from "@/lib/ged";

export function resumeTranchesPlan(nombre: number, tranches: readonly { montant: number | string }[]): string {
  const libelle = `${nombre} tranche${nombre > 1 ? "s" : ""}`;
  const montant = tranches[0]?.montant;
  if (tranches.length !== nombre || montant === undefined) {
    return `${libelle} prévue${nombre > 1 ? "s" : ""}`;
  }
  if (tranches.every((tranche) => Number(tranche.montant) === Number(montant))) {
    return `${libelle} de ${eur(montant)}`;
  }
  return `${libelle}, montants détaillés ci-dessous`;
}
