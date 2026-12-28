import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { verifierPerimetreModele, type Cible, type DossierModele } from "./modele-bail";
import { assemblerPage, cadreSignature, echapper, eur, Fusion, montantEnLettres, section,
  titre, type DocumentAssemble } from "@/lib/documents/gabarit";
import { adresseLogement, adressePersonne, nomPersonne, referenceCourte, referenceDuContenu } from "@/lib/documents/modeles/communs";
import { RESILIATION_CAUTION_DUREE_INDETERMINEE } from "@/lib/documents/modeles/cautionnement";
import { regleColocationSolidarite } from "@/lib/documents/modeles/mentions-location";
import { mentionCautionConforme, texteMentionCaution } from "@/lib/mention-caution";
import { estQualiteBailleur } from "@/lib/qualite-bailleur";
import { jourValide } from "@/lib/presentation-document";
import { rendrePdf } from "@/lib/documents/rendu";

type IdentiteActe = Cible & { acteId: string; garantId: string; version: string };
export type DossierCaution = DossierModele & {
  // Données vérifiées côté serveur pour ce seul engagement de personne physique.
  choix: IdentiteActe & {
    empreinteBail: string;
    forme: "simple" | "solidaire";
    plafondCentimes: number;
    personnePhysique: boolean;
    autreGarantie: "aucune" | "interdit" | "cumul_permis" | null;
    statut: "etudiant_non_boursier" | "etudiant_boursier" | "apprenti" | "autre" | null;
    locataireId: string;
  };
  copieBail: (Cible & { version: string; document: DocumentAssemble }) | null;
};

export type Engagement = IdentiteActe & {
  acte: DocumentAssemble;
  bail: DocumentAssemble;
  locataire: string;
  mention: string;
  plafond: string;
  forme: "simple" | "solidaire";
};

function memeBail(a: Cible, b: Cible) {
  return a.organisationId === b.organisationId && a.bailId === b.bailId;
}

// Loi du 6 juillet 1989, art. 22-1. Une exception légale ne lève pas
// une interdiction du contrat d'assurance. Le dépôt n'est pas une assurance.
// https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000044073458
function verifierAdmissibilite({ choix, document }: DossierCaution) {
  if (choix.personnePhysique !== true || !document.bailleurs.length
    || document.bailleurs.some(b => !estQualiteBailleur(b.qualite))) return "Vérifiez la caution physique et la qualité du bailleur.";
  const societe = document.bailleurs.some(b => b.qualite === "SCI" || b.qualite === "Personne morale");
  if (societe && choix.statut !== "etudiant_non_boursier") {
    return "Ce bailleur doit vérifier que le locataire est étudiant sans bourse de l’enseignement supérieur.";
  }
  if (choix.autreGarantie === "aucune") return null;
  const exception = choix.statut === "etudiant_boursier" || choix.statut === "etudiant_non_boursier" || choix.statut === "apprenti";
  if (choix.autreGarantie !== "cumul_permis" || !exception) return "Cumul des garanties incompatible ou à vérifier.";
  return null;
}

// Article 8-1 VI et article 2297 du Code civil. Acte distinct pour une
// personne nommément désignée. La mention attendue n'est jamais préremplie.
// https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000041587279/2026-03-11
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044071230
export function preparerActeCaution(contexte: ContexteBail | null, dossier: DossierCaution): Engagement | { erreur: string } {
  verifierPerimetreModele(contexte, dossier);
  const { choix, copieBail, document } = dossier;
  const { bail, bien, lot, garants, locataires, bailleurs } = document;
  const { acteId, garantId, version, forme, plafondCentimes, locataireId } = choix;
  if (!memeBail(dossier, choix) || !acteId.trim() || !version.trim()
    || (copieBail && (!memeBail(dossier, copieBail) || copieBail.version !== version))) throw new Error("Accès refusé");
  if (dossier.cadre !== "prive_principal" || document.organisation.type !== "proprietaire_direct"
    || !["nu", "meuble", "colocation"].includes(bail.type) || !["brouillon", "actif"].includes(bail.etat)) {
    return { erreur: "Vérifiez le régime et l’état du bail." };
  }
  const refus = verifierAdmissibilite(dossier);
  if (refus) return { erreur: refus };
  const caution = garants.find(p => p.id === garantId);
  const couvert = locataires.find(p => p.id === locataireId);
  if (!caution || !couvert || !bail.locataire_principal || caution.garant_de !== couvert.id
    || locataires.some(p => p.id === caution.id)) return { erreur: "Identifiez précisément la caution et le locataire garanti." };
  if (!copieBail || copieBail.document.manquants.length || !copieBail.document.html.trim()
    || !choix.empreinteBail.trim() || choix.empreinteBail !== copieBail.document.empreinte
    || copieBail.document.reference !== referenceCourte("BAIL", bail.id)) return { erreur: "Joignez la copie complète du bail." };
  if ((forme !== "simple" && forme !== "solidaire") || !Number.isSafeInteger(plafondCentimes)
    || plafondCentimes <= 0 || plafondCentimes > 99_999_999) return { erreur: "Vérifiez la forme et le plafond de l’acte." };
  if (!jourValide(bail.date_debut) || !(bail.loyer_hc && Number.isFinite(bail.loyer_hc) && bail.loyer_hc > 0)
    || bail.charges == null || !Number.isFinite(bail.charges) || bail.charges < 0 || typeof bail.revision_irl !== "boolean"
    || (bail.revision_irl && (!bail.irl_trimestre?.trim() || !bail.irl_valeur || !Number.isFinite(bail.irl_valeur) || bail.irl_valeur <= 0))) {
    return { erreur: "Vérifiez la date, le loyer, les charges et les conditions de révision." };
  }
  if ([caution, couvert].some(p => !p.nom.trim() || !p.prenom?.trim())
    || [caution, couvert, bien, ...bailleurs].some(p => !p.address_line1?.trim() || !p.postal_code?.trim() || !p.city?.trim())
    || bailleurs.some(p => !p.nom.trim())) return { erreur: "Complétez les identités et les adresses." };

  const locataire = nomPersonne(couvert)!;
  // La mention ne reprend que le nom et les prénoms. Deux homonymes
  // resteraient ambigus à la lecture, même si leurs identifiants diffèrent.
  const normaliser = (nom: string) => nom.normalize("NFC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("fr");
  if (locataires.some(p => p.id !== couvert.id && normaliser(nomPersonne(p) ?? "") === normaliser(locataire))) {
    return { erreur: "Précisez les prénoms pour distinguer les locataires homonymes." };
  }
  const nom = nomPersonne(caution)!;
  const plafond = montantEnLettres(plafondCentimes / 100) + " (" + eur(plafondCentimes / 100) + ")";
  const mention = texteMentionCaution({ caution: nom, locataires: locataire, plafond, solidaire: forme === "solidaire" });
  if (mention.length > 1000) return { erreur: "Vérifiez la longueur de la mention." };
  const revision = bail.revision_irl
    ? "Révision annuelle à la date anniversaire du contrat selon la variation de l’IRL, trimestre "
      + bail.irl_trimestre + ", valeur " + bail.irl_valeur!.toLocaleString("fr-FR") + "."
    : "Le bail ne prévoit pas de révision annuelle du loyer.";
  const reference = referenceDuContenu("CAUT", acteId, { version, garantId, locataireId, mention, bail: copieBail.document.empreinte });
  const bailleur = bailleurs.map(p => nomPersonne(p) + ", " + adressePersonne(p)).join(" / ");
  const f = new Fusion();
  const corps = `
    ${titre("Projet d’acte de cautionnement", "Cautionnement " + forme, ["Loi du 6 juillet 1989, article 22-1"])}
    ${section("Les parties et le logement")}
    <p>Bailleur — ${echapper(bailleur)}</p>
    <p>Caution — ${echapper(nom)}, ${echapper(adressePersonne(caution)!)}</p>
    <p>Locataire garanti — ${echapper(locataire)}, ${echapper(adressePersonne(couvert)!)}</p>
    <p>${echapper(adresseLogement(lot, bien))} · ${echapper(copieBail.document.reference)} · effet le ${f.date(bail.date_debut)}</p>
    <p>Loyer mensuel hors charges — ${eur(bail.loyer_hc)}. Charges — ${eur(bail.charges)}. ${echapper(revision)}</p>
    ${section("Étendue et durée")}
    <p>Cautionnement ${forme} à durée indéterminée. Plafond, principal et accessoires compris — ${echapper(plafond)}.</p>
    <p>${RESILIATION_CAUTION_DUREE_INDETERMINEE}</p>
    ${bail.type === "colocation" && !bail.locataires_epoux_pacses && locataires.length > 1
      ? "<p>" + regleColocationSolidarite("la solidarité du colocataire garanti et l’engagement de sa caution prennent", "ils s’éteignent") + "</p>" : ""}
    ${section("Mention à apposer personnellement par la caution")}
    <p>${echapper(mention)}</p>
    <p>Un exemplaire du contrat de location est remis à la caution. Date à compléter à la signature.</p>
    ${cadreSignature("La caution", echapper(nom))}${cadreSignature("Le bailleur", echapper(bailleur))}
  `;
  const acte = assemblerPage({ f, titreDocument: "Projet d’acte de cautionnement", nomPied: "Cautionnement", reference, corps });
  return { organisationId: dossier.organisationId, bailId: dossier.bailId, acteId, garantId, version,
    locataire, forme, plafond, mention, acte, bail: copieBail.document };
}

// Adaptateur serveur. Chaque appel relit la session, l'adhésion, le lien du
// garant à cet acte et la version courante. Rien de cela ne vient de la page.
export type RelireEngagement = () => Promise<{
  contexte: ContexteBail | null;
  lien: (IdentiteActe & { compteId: string; actif: boolean }) | null;
  engagement: Engagement;
}>;

// Deux actes peuvent porter le même numéro de version. L'écran doit encore
// correspondre à l'acte et aux deux exemplaires relus côté serveur.
function versionAffichee(e: Engagement) {
  return JSON.stringify([e.acteId, e.version, e.acte.empreinte, e.bail.empreinte]);
}

async function relireAutorise(relire: RelireEngagement, version?: string) {
  const { contexte, lien, engagement } = await relire();
  if (!contexte || !autoriseBail(contexte, engagement, "lireBail") || contexte.adhesion?.role !== "garant"
    || !engagement.garantId.trim() || !engagement.acteId.trim() || !engagement.version.trim()
    || !lien || lien.actif !== true || lien.compteId !== contexte.compteId || !memeBail(lien, engagement)
    || lien.garantId !== engagement.garantId || lien.acteId !== engagement.acteId
    || lien.version !== engagement.version || (version !== undefined && versionAffichee(engagement) !== version)) {
    throw new Error("Accès refusé");
  }
  return engagement;
}

export async function lireEngagement(relire: RelireEngagement) {
  const e = await relireAutorise(relire);
  return { locataire: e.locataire, forme: e.forme, plafond: e.plafond, mention: e.mention, version: versionAffichee(e),
    bail: e.bail.html, acte: e.acte.html };
}
export type VueGarant = Awaited<ReturnType<typeof lireEngagement>>;

export async function copierEngagement(relire: RelireEngagement, version: string, piece: "bail" | "acte") {
  if (!version || (piece !== "acte" && piece !== "bail")) throw new Error("Accès refusé");
  const e = await relireAutorise(relire, version);
  return rendrePdf(e[piece]);
}

// Contrôle préalable uniquement. La tâche 22 doit le refaire sur la mention
// effectivement apposée au moment de la signature et conserver les preuves.
export async function verifierMentionGarant(relire: RelireEngagement, version: string, saisie: unknown) {
  if (!version) throw new Error("Accès refusé");
  const e = await relireAutorise(relire, version);
  return mentionCautionConforme(e.mention, saisie);
}
