import type { ValeursParcoursBail } from "./champs-etape-bail";
import { formaterDate } from "./ged";

/** Un bail terminé ou en préavis du lot, tel que le lisent commencerBail et la page du bail pour préparer une
 * relocation (décision du 27/10, CB-08) : chaque `select` reste un littéral dans son fichier (contrôle des embeds). */
export type BailPrecedent = {
  id: string;
  chambre_id: string | null;
  type: string;
  date_debut: string | null;
  date_fin: string | null;
  date_sortie_reelle: string | null;
  loyer_hc: number | null;
  charges: number | null;
  charges_mode: string | null;
  jour_echeance: number | null;
  paiement_echeance: string | null;
  revision_irl: boolean | null;
  irl_trimestre: string | null;
  irl_valeur: number | null;
};

/** Conditions reprises en relocation. Le nouveau bail a sa propre date pour établir l’IRL de référence. */
const CONDITIONS_REPRISES = ["loyer_hc", "charges", "charges_mode", "jour_echeance", "paiement_echeance", "revision_irl"] as const;

/** L’affichage signale aussi la référence IRL déjà reprise par une ancienne version du formulaire. */
export const CHAMPS_LOYER_REPRIS = [...CONDITIONS_REPRISES, "irl_trimestre", "irl_valeur"] as const;

/** Fin d’occupation connue (sortie réelle, sinon terme), à défaut le début : sert à désigner le bail le plus récent. */
const finOccupation = (bail: BailPrecedent) => bail.date_sortie_reelle ?? bail.date_fin ?? bail.date_debut ?? "";

/** Le bail précédent le plus récent du lot entier, ou de la même chambre pour une colocation à baux individuels :
 * un bail de chambre n’est jamais repris pour le lot entier, ni l’inverse. Les baux sont déjà filtrés (terminés ou en préavis). */
export function bailPrecedentDuLot<T extends BailPrecedent>(baux: readonly T[], chambreId: string | null = null): T | null {
  return baux.filter(bail => (bail.chambre_id ?? null) === chambreId)
    .sort((a, b) => finOccupation(b).localeCompare(finOccupation(a)) || b.id.localeCompare(a.id))[0] ?? null;
}

export type SortieDeLocation = Pick<BailPrecedent, "chambre_id" | "date_fin" | "date_sortie_reelle">;

/** Même périmètre que controler_mise_en_location : un bail du logement entier occupe toutes les chambres. */
export function premiereEntreePossible(sorties: readonly SortieDeLocation[], chambreId: string | null) {
  let minimum: string | undefined;
  for (const sortie of sorties) {
    if (chambreId && sortie.chambre_id && sortie.chambre_id !== chambreId) continue;
    const date = sortie.date_sortie_reelle ?? sortie.date_fin;
    if (date && (!minimum || date > minimum)) minimum = date;
  }
  return minimum;
}

/** Valeurs proposées au nouveau brouillon. Le type n’est repris que s’il est nu ou meublé ; un bail nu garde des
 * provisions sur charges, le forfait n’étant ouvert qu’à la colocation ou au meublé (contrat type, section IV.B). */
export function valeursReprisesDuBail(precedent: BailPrecedent, typeParDefaut: "nu" | "meuble"): ValeursParcoursBail {
  const reprises: ValeursParcoursBail = { type: precedent.type === "nu" || precedent.type === "meuble" ? precedent.type : typeParDefaut };
  for (const nom of CONDITIONS_REPRISES) if (precedent[nom] != null) reprises[nom] = precedent[nom];
  if (reprises.type === "nu" && reprises.charges_mode === "forfait") reprises.charges_mode = "provision";
  return reprises;
}

/** « du 01/09/2023 au 31/08/2026 » ; sans fin connue (préavis en cours), « depuis le 01/09/2023 ». */
export function periodeBailPrecedent(precedent: BailPrecedent): string {
  const fin = precedent.date_sortie_reelle ?? precedent.date_fin;
  if (!precedent.date_debut) return fin ? `jusqu’au ${formaterDate(fin)}` : "";
  return fin ? `du ${formaterDate(precedent.date_debut)} au ${formaterDate(fin)}` : `depuis le ${formaterDate(precedent.date_debut)}`;
}
