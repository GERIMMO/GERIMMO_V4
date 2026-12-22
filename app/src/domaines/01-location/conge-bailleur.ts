import "server-only";
import { ajouterMois, dateLimiteCongeBailleur, refusLogementAcheteOccupe } from "@/lib/delai-conge-bailleur";
import { alineasArticle15IIIntacts } from "@/lib/documents/modeles/article-15-ii";
import { estQualiteBailleur, type QualiteBailleur } from "@/lib/qualite-bailleur";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import type { RegimeBail } from "./regime";

type Cible = { organisationId: string; bailId: string };
type Destinataire = Cible & {
  personneId: string;
  nom: string;
  adresse: string;
  receptionPrevue: string;
  protection: "non_protege" | "exception_verifiee" | "relogement_verifie" | "a_verifier" | "protege";
};
type Lien = "bailleur" | "conjoint" | "partenaire_pacs" | "concubin_notoire"
  | "ascendant" | "descendant" | "associe" | "indivisaire" | "autre";

type Motif =
  | { nature: "reprise"; nom: string; adresse: string; lien: Lien; lienVerifie: boolean;
      lienDepuis: string | null; residencePrincipale: boolean; justification: string }
  | { nature: "vente"; preemption: "offre" | "non_applicable_verifiee" | "a_verifier";
      prixCentimes: number | null; conditions: string }
  | { nature: "motif_legitime"; faits: string; justificationVerifiee: boolean };

// Le banc reçoit de 00 les destinataires obligatoires (y compris les
// cotitulaires connus), les contrôles de protection et les pièces de ce bail.
// Aucun plafond de ressources ou pouvoir de signature déduit du formulaire.
export type ProjetCongeBailleur = Cible & {
  regime: RegimeBail["regime"];
  terme: string;
  auteurId: string;
  bailleur: string;
  adresseBailleur: string;
  designationLogement: string;
  qualite: QualiteBailleur | null;
  habilitationVerifiee: boolean;
  echeanceVerifiee: boolean;
  absenceSuspensionVerifiee: boolean;
  destinatairesRequis: string[];
  destinataires: Destinataire[];
  preparationLe: string;
  acquisition: { occupe: false } | { occupe: true; le: string } | null;
  notice: (Cible & { documentId: string; verifiee: boolean }) | null;
  motif: Motif | null;
};

function refuser(raison: string) {
  return { etat: "bloque" as const, raison };
}

function complets(...champs: string[]) {
  return champs.every(s => typeof s === "string" && s.trim() !== "");
}

function repriseAutorisee(
  qualite: QualiteBailleur, nu: boolean, motif: Extract<Motif, { nature: "reprise" }>, preparationLe: string,
) {
  if (motif.lienVerifie !== true || motif.residencePrincipale !== true || !complets(motif.nom, motif.adresse, motif.justification)) {
    return false;
  }
  // Article 13 en nu. Le banc n'étend pas cette possibilité à une
  // société en meublé (Q135). La qualité familiale est contrôlée par 00.
  if (qualite === "SCI familiale") return nu && motif.lien === "associe";
  if (qualite === "Indivision (personnes physiques)") return nu && motif.lien === "indivisaire";
  if (qualite !== "Personne physique") return false;
  if (motif.lien === "concubin_notoire" || motif.lien === "partenaire_pacs") {
    if (!motif.lienDepuis || dateCivile(motif.lienDepuis) > dateCivile(preparationLe)) return false;
    return motif.lien === "partenaire_pacs" || ajouterMois(motif.lienDepuis, 12) <= preparationLe;
  }
  return ["bailleur", "conjoint", "ascendant", "descendant"].includes(motif.lien);
}

// Projet pour relecture du bailleur. Aucune signature, notification ou mutation.
// Articles 13, 15 et 25-8, https://www.service-public.gouv.fr/particuliers/vosdroits/F929
export function preparerCongeBailleur(contexte: ContexteBail | null, d: ProjetCongeBailleur) {
  const etranger = (p: Cible) => p.organisationId !== d.organisationId || p.bailId !== d.bailId;
  if (!autoriseBail(contexte, d, "modifierBail") || contexte?.compteId !== d.auteurId
    || d.destinataires.some(etranger) || (d.notice && etranger(d.notice))) throw new Error("Accès refusé.");
  if (!estQualiteBailleur(d.qualite) || d.habilitationVerifiee !== true
    || !complets(d.bailleur, d.adresseBailleur, d.designationLogement)) {
    return refuser("Vérifiez le logement, le bailleur et le pouvoir de signer ce congé.");
  }
  if (!["nu", "meuble"].includes(d.regime) || d.echeanceVerifiee !== true
    || d.absenceSuspensionVerifiee !== true) return refuser("Vérifiez le régime, l’échéance et les suspensions.");
  const nu = d.regime === "nu";
  const mois = nu ? 6 : 3;
  const jour = dateCivile(d.preparationLe);
  const terme = dateCivile(d.terme);
  if (jour >= terme) return refuser("L’échéance du bail est atteinte.");
  // Le calendrier partagé exprime les années sur quatre chiffres, y
  // compris le mois qui suit une limite en fin d'année.
  if (jour.getUTCFullYear() < 1000 || terme.getUTCFullYear() >= 9999) return refuser("Dates hors limites.");
  const limite = dateLimiteCongeBailleur(d.terme, mois);
  const attendus = new Set(d.destinatairesRequis);
  if (!attendus.size || attendus.size !== d.destinatairesRequis.length) return refuser("Vérifiez les titulaires.");
  for (const p of d.destinataires) {
    if (!complets(p.personneId, p.nom, p.adresse) || !attendus.delete(p.personneId)) {
      return refuser("Destinataire incomplet, en double ou inattendu.");
    }
    if (!["non_protege", "exception_verifiee", "relogement_verifie"].includes(p.protection)) {
      return refuser("La protection d’un locataire reste à résoudre.");
    }
    if (dateCivile(p.receptionPrevue) < jour || p.receptionPrevue > limite) {
      return refuser("La réception prévue ne laisse pas le délai requis.");
    }
  }
  if (attendus.size) return refuser("Ajoutez tous les destinataires du congé.");

  const m = d.motif;
  if (!m) return refuser("Précisez le motif du congé.");
  let noticeId: string | null = null;
  if (nu && (m.nature === "vente" || m.nature === "reprise")) {
    if (!d.acquisition || typeof d.acquisition.occupe !== "boolean") return refuser("Précisez les conditions d’acquisition.");
    if (d.acquisition.occupe) {
      const le = d.acquisition.le;
      // Q104. Le banc ne rédige pas un congé à effet différé. Garder la
      // marge historique à la borne exacte, sans conclure à une interdiction.
      if (dateCivile(le) > jour || refusLogementAcheteOccupe(m.nature, le, d.terme)) {
        return refuser("Faites vérifier l’échéance applicable après l’achat du logement occupé.");
      }
    }
    if (d.notice?.verifiee !== true || !complets(d.notice.documentId)) return refuser("Joignez la notice vérifiée.");
    noticeId = d.notice.documentId;
  }

  let mention: string;
  let alineas: readonly string[] = [];
  if (m.nature === "reprise") {
    if (!repriseAutorisee(d.qualite, nu, m, d.preparationLe)) {
      return refuser("Vérifiez le bénéficiaire, le lien et le caractère réel et sérieux de la reprise.");
    }
    const lien = { bailleur: "bailleur", conjoint: "conjoint", partenaire_pacs: "partenaire de Pacs",
      concubin_notoire: "concubin notoire", ascendant: "ascendant", descendant: "descendant",
      associe: "associé", indivisaire: "indivisaire", autre: "" }[m.lien];
    mention = "Reprise pour résidence principale de " + m.nom + ", " + m.adresse + " (" + lien + "). " + m.justification;
  } else if (m.nature === "vente") {
    mention = "Congé pour vendre le logement libre de toute occupation.";
    if (nu) {
      const texte = alineasArticle15IIIntacts();
      if (m.preemption !== "offre" || !m.prixCentimes || !Number.isSafeInteger(m.prixCentimes)
        || m.prixCentimes <= 0 || !complets(m.conditions) || !texte) {
        return refuser("Vérifiez l’offre de vente, son prix, ses conditions et le droit de préemption.");
      }
      const prix = (m.prixCentimes / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
      mention += " Offre de vente au prix de " + prix + ". " + m.conditions;
      alineas = texte;
    } else if (m.preemption !== "non_applicable_verifiee") {
      return refuser("Vérifiez les droits de préemption applicables à cette vente.");
    }
  } else if (m.nature === "motif_legitime" && m.justificationVerifiee === true && complets(m.faits)) {
    mention = "Motif légitime et sérieux. " + m.faits;
  } else return refuser("Indiquez le motif et les faits vérifiés.");

  const lettres = d.destinataires.map(p => ({
    personneId: p.personneId, noticeId,
    texte: [
      "Projet de congé du bailleur", d.bailleur + " · " + d.adresseBailleur, p.nom + " · " + p.adresse,
      "Logement concerné · " + d.designationLogement,
      "Je vous donne congé à l’échéance du " + d.terme.split("-").reverse().join("/") + ".",
      mention, ...alineas, ...(noticeId ? ["Pièce jointe · Notice d’information"] : []),
    ].join("\n"),
  }));
  return { etat: "projet" as const, mois, limite, lettres };
}
