import { TYPES_BAIL } from "./baux";
import { MOTIFS_CLOTURE } from "./incidents";
import { LIBELLES_MODE } from "./pointage-loyers";

// L'historique du lot sort de la base avec des CODES (voir `historique_du_lot` : « ni les montants ni les libellés de
// code ne sont mis en forme ici »). Audit des écrans du 05/12/2026 (n° 35 et n° 42 ; accord du dirigeant le 05/12 :
// « Oui, commence pendant que je transmets à Codex ») : « Incident clos — resolu », « Bail meuble pris d'effet »,
// « virement » et « Terme appelé » s'affichaient tels quels, chez le propriétaire comme chez le locataire.

type Evenement = { nature: string; titre: string; detail: string | null };

const BAIL_PRIS_D_EFFET = /^Bail (\S+) pris d'effet$/;

/** Le titre et le détail d'un événement de l'historique, en mots. Un code inconnu reste tel quel plutôt que perdu. */
export function habillerEvenement(e: Evenement): { titre: string; detail: string | null } {
  let { titre, detail } = e;
  const bail = e.nature === "bail" ? BAIL_PRIS_D_EFFET.exec(titre) : null;
  if (bail && TYPES_BAIL[bail[1]]) titre = `Bail ${TYPES_BAIL[bail[1]].toLowerCase()} pris d'effet`;
  if (e.nature === "appel" && titre === "Terme appelé") titre = "Échéance de loyer";
  if (e.nature === "incident" && titre === "Incident clos" && detail) detail = MOTIFS_CLOTURE[detail] ?? detail;
  if (e.nature === "encaissement" && detail) detail = LIBELLES_MODE[detail as keyof typeof LIBELLES_MODE] ?? detail;
  return { titre, detail };
}
