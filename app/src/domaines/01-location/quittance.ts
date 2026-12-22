import "server-only";
import { type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import { preparerRecus, type AppelPourPiece, type Imputation } from "./recu";

export type TermePourQuittance = AppelPourPiece & {
  du: string;
  au: string;
  loyerHcCentimes: number;
  chargesCentimes: number;
};

// Identités légales liées au bail par le serveur. Conserver une entrée vide
// pour une partie dont l'identité manque, sans la retirer du document.
export type Parties = {
  organisationId: string;
  bailId: string;
  bailleurs: readonly (string | null)[];
  adresseBailleur: string | null;
  locataires: readonly (string | null)[];
  adresseLogement: string | null;
};

export function euros(centimes: number) {
  const chiffres = String(centimes).padStart(3, "0");
  return `${Number(chiffres.slice(0, -2)).toLocaleString("fr-FR")},${chiffres.slice(-2)} €`;
}

function dateFr(iso: string) {
  return iso.split("-").reverse().join("/");
}

function incomplet(noms: readonly (string | null)[]) {
  return noms.length === 0 || noms.some((nom) => !nom?.trim());
}

// Une adresse sur plusieurs lignes ne doit pas modifier la structure de la pièce.
function surUneLigne(valeur: string) {
  return valeur.trim().replace(/\s+/gu, " ");
}

// Préparation en texte simple. L'archivage, le rendu et l'émission du fait
// passent par 00, une fois la pièce disponible.
export function preparerQuittance(
  contexte: ContexteBail | null,
  terme: TermePourQuittance,
  versements: readonly Imputation[],
  parties: Parties | null,
  dateEmission: string,
) {
  const bilan = preparerRecus(contexte, terme, versements);
  if (parties && (parties.organisationId !== terme.organisationId || parties.bailId !== terme.bailId)) {
    throw new Error("Accès refusé.");
  }
  if (bilan.resteCentimes > 0) return { ...bilan, etat: "non_solde", quittance: null } as const;

  const { du, au, loyerHcCentimes, chargesCentimes, montantDuCentimes } = terme;
  dateCivile(du);
  dateCivile(au);
  dateCivile(dateEmission);
  const mois = terme.periode.slice(0, 7);
  if (du > au || !du.startsWith(mois) || !au.startsWith(mois)
    || versements.some((v) => v.datePaiement > dateEmission)) {
    throw new RangeError("Dates de quittance incohérentes.");
  }
  if (![loyerHcCentimes, chargesCentimes].every((n) => Number.isSafeInteger(n) && n >= 0)
    || loyerHcCentimes + chargesCentimes !== montantDuCentimes) {
    throw new RangeError("Ventilation incohérente.");
  }

  if (!parties || incomplet(parties.bailleurs) || incomplet(parties.locataires)
    || !parties.adresseBailleur?.trim() || !parties.adresseLogement?.trim()) {
    return {
      ...bilan, etat: "en_attente", quittance: null,
      message: "Paiement conservé. Identités ou adresses à compléter pour la quittance.",
    } as const;
  }

  const texte = [
    "Quittance de loyer",
    `Émise le ${dateFr(dateEmission)}`,
    `Bailleur · ${surUneLigne(parties.bailleurs.join(", "))}`,
    `Adresse du bailleur · ${surUneLigne(parties.adresseBailleur)}`,
    `Locataires · ${surUneLigne(parties.locataires.join(", "))}`,
    `Logement · ${surUneLigne(parties.adresseLogement)}`,
    `Période du ${dateFr(du)} au ${dateFr(au)}`,
    `Loyer hors charges · ${euros(loyerHcCentimes)}`,
    `Charges · ${euros(chargesCentimes)}`,
    `Total reçu · ${euros(montantDuCentimes)}`,
    "Le bailleur atteste que le loyer et les charges de cette période ont été intégralement réglés.",
  ].join("\n");
  return {
    ...bilan, etat: "prete",
    quittance: {
      organisationId: terme.organisationId, bailId: terme.bailId, appelId: terme.appelId,
      dateEmission, du, au, loyerHcCentimes, chargesCentimes, montantDuCentimes, texte,
    },
  } as const;
}
