import "server-only";
import { lireCleEnvoi } from "@/lib/cle-envoi";
import { evaluerEncaissement } from "@/lib/garde-encaissement";
import { lireMontant } from "@/lib/saisie-montant";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";

type Bail = { organisationId: string; bailId: string };
type Ligne = { periode: string; dateEcheance: string; du: number; couvert: number };
export type DossierLoyers = Bail & {
  logement: string;
  aujourdhui: string;
  appels: (Bail & Ligne)[];
};

type Mode = "virement" | "cheque" | "prelevement" | "especes" | "autre";
export type Saisie = {
  cle: string;
  datePaiement: string;
  mode: string;
  montant: string;
  confirmation?: number;
};

type Paiement = Bail & Pick<Saisie, "cle" | "datePaiement"> & { montantCentimes: number; mode: Mode };
type Part = { periode: string | null; montantCentimes: number };
type Inscrire = (paiement: Paiement) => Promise<{ dossier: DossierLoyers; repartition: (Bail & Part)[] }>;

// Le serveur fournit le contexte et le bail à chaque appel. Aucun identifiant
// de personne, d'organisation ou de bail à envoyer au formulaire.
export function loyersBailleur(contexte: ContexteBail | null, dossier: DossierLoyers) {
  if (!autoriseBail(contexte, dossier, "enregistrerPaiement")
    || dossier.appels.some((a) => a.bailId !== dossier.bailId || a.organisationId !== dossier.organisationId)) {
    throw new Error("Accès refusé.");
  }
  const appels = dossier.appels.map(({ periode, dateEcheance, du, couvert }) => {
    if (!Number.isSafeInteger(du) || !Number.isSafeInteger(couvert) || couvert < 0 || couvert > du) {
      throw new Error("Échéancier incohérent.");
    }
    return { periode, dateEcheance, du, couvert };
  });
  return { logement: dossier.logement, aujourdhui: dossier.aujourdhui, appels };
}

export type VueLoyers = ReturnType<typeof loyersBailleur>;
export type ReponsePaiement =
  | { erreur: string }
  | { confirmation: number; message: string }
  | { vue: VueLoyers; recuCentimes: number; repartition: Part[] };

// Les montants des appels et de la répartition restent en centimes.
// Le résultat visible est relu après écriture, y compris lors d'une reprise.
export async function saisirPaiement(
  contexte: ContexteBail | null, dossier: DossierLoyers, saisie: Saisie, inscrire: Inscrire,
): Promise<ReponsePaiement> {
  const { appels } = loyersBailleur(contexte, dossier);
  const cle = lireCleEnvoi(saisie.cle);
  if ("erreur" in cle) return cle;
  const lu = lireMontant(saisie.montant);
  if ("erreur" in lu) return lu;
  const { datePaiement, mode } = saisie;
  try {
    dateCivile(datePaiement);
  } catch {
    return { erreur: "Indiquez une date de paiement valide." };
  }
  if (datePaiement > dossier.aujourdhui) return { erreur: "La date du paiement ne peut pas être future." };
  if (mode !== "virement" && mode !== "cheque" && mode !== "prelevement" && mode !== "especes" && mode !== "autre") {
    return { erreur: "Choisissez un mode de paiement." };
  }
  if (!appels.length) return { erreur: "Aucune échéance sur ce bail." };

  const montantCentimes = Math.round(lu.montant * 100);
  const garde = evaluerEncaissement(lu.montant, appels.map(({ du, couvert }) =>
    ({ montant_du: du / 100, montant_couvert: couvert / 100 })));
  if (garde.confirmationRequise && saisie.confirmation !== montantCentimes) {
    return { confirmation: montantCentimes, message: garde.confirmation.message };
  }
  const { organisationId, bailId } = dossier;
  const resultat = await inscrire({ organisationId, bailId, cle: cle.cle, montantCentimes, datePaiement, mode });
  const vue = loyersBailleur(contexte, resultat.dossier);
  const repartition = resultat.repartition.map((part) => {
    if (part.organisationId !== organisationId || part.bailId !== bailId) throw new Error("Accès refusé.");
    return { periode: part.periode, montantCentimes: part.montantCentimes };
  });
  if (repartition.some((p) => !Number.isSafeInteger(p.montantCentimes) || p.montantCentimes <= 0)
    || repartition.reduce((total, p) => total + p.montantCentimes, 0) !== montantCentimes) {
    throw new Error("Répartition incohérente.");
  }
  return { vue, recuCentimes: montantCentimes, repartition };
}
