import { estReprisAuDecompte } from "@/lib/loyers-parc-mois";

type Ligne = { statut: string; montant_du: number; montant_couvert: number; quittance_id: string | null; est_quittance: boolean | null; email_envoye_at: string | null };
export type QuittancesDuMois = { loyers: number; etablies: number; envoyees: number; attendus: number; aEtablir: number };

/** Où en sont les quittances du mois. Un reçu de paiement partiel n'est pas une quittance. Pure. */
export function compterQuittances(lignes: readonly Ligne[]): QuittancesDuMois {
  const dues = lignes.filter(l => l.statut !== "non_du" && !estReprisAuDecompte(l));
  const quittances = dues.filter(l => l.quittance_id && l.est_quittance);
  const attendus = dues.filter(l => Number(l.montant_couvert) < Number(l.montant_du)).length;
  return { loyers: dues.length, etablies: quittances.length, envoyees: quittances.filter(l => l.email_envoye_at).length,
    attendus, aEtablir: Math.max(0, dues.length - attendus - quittances.length) };
}

/** « 17 quittances établies sur 22 loyers, dont 12 envoyées par e-mail. » Pure. */
export function phraseQuittances({ loyers, etablies, envoyees, aEtablir }: QuittancesDuMois): string {
  if (etablies === 0 && aEtablir > 0) return `${aEtablir} loyer${aEtablir > 1 ? "s reçus" : " reçu"} en entier, quittance${aEtablir > 1 ? "s" : ""} à établir.`;
  if (etablies === 0) return `Aucune quittance établie pour l’instant, sur ${loyers} loyer${loyers > 1 ? "s" : ""}.`;
  const s = etablies > 1 ? "s" : "";
  const envoi = envoyees === 0 ? "aucune envoyée par e-mail" : envoyees === etablies ? `${etablies > 1 ? "toutes envoyées" : "envoyée"} par e-mail` : `dont ${envoyees} envoyée${envoyees > 1 ? "s" : ""} par e-mail`;
  return `${etablies} quittance${s} établie${s} sur ${loyers} loyer${loyers > 1 ? "s" : ""}, ${envoi}.`;
}
