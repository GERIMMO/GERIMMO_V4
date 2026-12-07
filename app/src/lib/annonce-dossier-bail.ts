import { champsManquantsBail } from "@/lib/reperes-bail";
import { cibleChampBail } from "@/lib/documents/champs-bail-parcours";
import { CHAMPS_ETAPE_BAIL } from "@/lib/champs-etape-bail";
import type { PieceRecapitulativeBail, RecapitulatifPiecesBail } from "@/lib/recapitulatif-pieces-bail";
import { MARQUE } from "./marque";

// CE QUE DEMANDE LE BAIL, ANNONCÉ DÈS SA PREMIÈRE ÉTAPE (audit « concurrent hostile » du 01/12/2026).
//
// Le bailleur découvrait au récapitulatif « 7 informations à compléter », puis les pièces. Cette annonce reprend, sans
// rien recalculer à sa façon, les trois contrôles qui décident :
//  1. le PDF du bail : `verifierCompletudeBrouillonBail` (lib/documents/completude-brouillon-bail.ts), le même recensement
//     que la génération (`refusDocumentIncomplet`, lib/documents/completude.ts) — chaque mention du contrat type vide
//     bloque le PDF. Les manques sont rangés par rubrique avec la correspondance des pastilles (lib/reperes-bail.ts) ;
//  2. les pièces à joindre pour la signature : `lireRecapitulatifPiecesBail` (moment « signature ») ;
//  3. l'activation : `controler_mise_en_location` en base — mentions obligatoires (locataire principal, date d'entrée,
//     loyer hors charges), logement mis en location sans blocage (sauf bail déjà commencé), puis dépôt du contrat signé.
// Ce qui est déjà connu est marqué comme tel ; rien n'est inventé quand une lecture manque (« À vérifier »).

export type StatutAnnonce = "connu" | "a_fournir" | "a_verifier";
export type LigneAnnonceBail = { id: string; libelle: string; detail: string; statut: StatutAnnonce; etat: string; href?: string };
export type GroupeAnnonceBail = { id: "pdf" | "pieces" | "activation"; titre: string; lignes: LigneAnnonceBail[] };

/** Ce que la page sait de l'activation, lu côté serveur. */
export type ActivationAnnonceBail = {
  /** `mentionsObligatoiresManquantes` (lib/baux.ts) : les libellés mot pour mot de la base. */
  mentions: string[];
  /** Le logement peut-il être loué par ce bail ? `null` : lecture impossible. */
  logement: { pret: boolean; dejaEnCours: boolean; blocages: string[] } | null;
  /** Lien vers la mise en location, sur la fiche du logement. */
  logementHref?: string;
};

type RubriquePdf = "profil" | "proprietaires" | "locataire" | "contrat" | "logement" | "loyer" | "energie" | "inventaire" | "clauses";
const RUBRIQUES_PDF: { id: RubriquePdf; libelle: string; detail: string; href: string; toujours: boolean }[] = [
  { id: "profil", libelle: "Votre profil", detail: "Nom, adresse et e-mail imprimés en tête du contrat", href: "profil", toujours: true },
  { id: "proprietaires", libelle: "Propriétaire(s)", detail: "Identité, qualité et adresse, reprises du logement", href: "#titre-proprietaires-bail", toujours: true },
  { id: "locataire", libelle: "Locataire(s)", detail: "Identité, date et commune de naissance, adresse et e-mail", href: "#titre-locataires-bail", toujours: true },
  { id: "contrat", libelle: "Type de bail et dates", detail: "Date d’entrée et date prévue du contrat", href: "#etape-bail-1", toujours: true },
  { id: "logement", libelle: "Logement et bâtiment", detail: "Adresse, surface, pièces, chauffage et équipements", href: "#etape-bail-3", toujours: true },
  { id: "loyer", libelle: "Loyer et conditions financières", detail: "Loyer, charges, dépôt de garantie, échéance et révision", href: "#etape-bail-4", toujours: true },
  { id: "energie", libelle: "Performance énergétique", detail: "Classe du DPE et dépenses annuelles estimées, reprises du rapport", href: "#etape-bail-5", toujours: true },
  { id: "inventaire", libelle: "Inventaire du mobilier", detail: "Location meublée : les éléments imposés par le décret", href: "#inventaire", toujours: false },
  { id: "clauses", libelle: "Règles locales et clauses", detail: "Encadrement des loyers, servitude et clauses du contrat", href: "#etape-bail-6", toujours: true },
];
const ETAPE_VERS_RUBRIQUE: Record<string, RubriquePdf> = { bail: "contrat", logement: "logement", loyer: "loyer", documents: "energie", clauses: "clauses" };
const etapeDuChampBail = (nom: string) => Object.entries(CHAMPS_ETAPE_BAIL).find(([, champs]) => (champs as readonly string[]).includes(nom))?.[0];

/** Les rubriques de l'annonce concernées par une mention manquante du contrat. */
export function rubriquesDeMention(mention: string, locataireDesigne: boolean): RubriquePdf[] {
  if (/^jj\/mm\/aaaa$/i.test(mention.trim())) return ["locataire"];
  const rubriques = new Set<RubriquePdf>();
  const champs = champsManquantsBail([mention]);
  for (const champ of champs) {
    if (champ === "profil") rubriques.add("profil");
    // « adresse électronique » vaut pour les deux blocs ; sans locataire désigné, seul celui du propriétaire est imprimé.
    else if (champ.startsWith("proprietaire.")) rubriques.add("proprietaires");
    else if (champ.startsWith("locataire.")) { if (locataireDesigne || !champs.has("proprietaire.email")) rubriques.add("locataire"); }
    else if (champ === "chambre.plafond") rubriques.add("loyer");
    else if (/^(lot|bien|chambre)\./.test(champ)) rubriques.add("logement");
    else if (champ === "diagnostic.classe_dpe") rubriques.add("energie");
    else if (champ === "inventaire") rubriques.add("inventaire");
    else if (champ.startsWith("bail.")) { const etape = etapeDuChampBail(champ.slice(5)); if (etape) rubriques.add(ETAPE_VERS_RUBRIQUE[etape]); }
  }
  if (rubriques.size) return [...rubriques];
  // Libellé sans correspondance de pastille : la même cible que les liens du récapitulatif.
  const cible = cibleChampBail(mention, "org");
  if (/\/profil$/.test(cible.href)) return ["profil"];
  if (/inventaire/i.test(mention)) return ["inventaire"];
  if (cible.etape === "personnes") return [cible.href === "#titre-proprietaires-bail" ? "proprietaires" : "locataire"];
  return [ETAPE_VERS_RUBRIQUE[cible.etape] ?? "clauses"];
}

const accord = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

function lignesPdf(controle: { manquants: string[]; erreur?: string } | null, contexte: { locataireDesigne: boolean; meuble: boolean; profilHref: string }): LigneAnnonceBail[] {
  const comptes = new Map<RubriquePdf, number>();
  for (const mention of new Set(controle?.manquants ?? [])) {
    for (const rubrique of rubriquesDeMention(mention, contexte.locataireDesigne)) comptes.set(rubrique, (comptes.get(rubrique) ?? 0) + 1);
  }
  const indisponible = !controle || Boolean(controle.erreur);
  return RUBRIQUES_PDF.filter(r => r.toujours || (r.id === "inventaire" && (contexte.meuble || comptes.has("inventaire")))).map(r => {
    const manque = comptes.get(r.id) ?? 0;
    const href = r.href === "profil" ? contexte.profilHref : r.href;
    if (indisponible) return { id: `pdf-${r.id}`, libelle: r.libelle, detail: r.detail, statut: "a_verifier", etat: "À vérifier", href };
    // Sans locataire choisi, son identité et ses coordonnées ne sont qu'un seul geste : le choisir (CB-09).
    if (r.id === "locataire" && !contexte.locataireDesigne) return { id: "pdf-locataire", libelle: r.libelle, detail: r.detail, statut: "a_fournir", etat: "À choisir ou à créer · étape Personnes", href };
    return manque
      ? { id: `pdf-${r.id}`, libelle: r.libelle, detail: r.detail, statut: "a_fournir", etat: `${accord(manque, "information")} à compléter`, href }
      : { id: `pdf-${r.id}`, libelle: r.libelle, detail: r.detail, statut: "connu", etat: "Déjà renseigné" };
  });
}

/** Statut commun d'un ensemble de pièces : la pire l'emporte (à ajouter, puis à vérifier). */
function statutPieces(pieces: PieceRecapitulativeBail[]): StatutAnnonce {
  if (pieces.some(p => p.statut === "a_completer")) return "a_fournir";
  if (pieces.some(p => p.statut === "a_verifier")) return "a_verifier";
  return "connu";
}
function etatPieces(pieces: PieceRecapitulativeBail[], pluriel: boolean): string {
  const manquantes = pieces.filter(p => p.statut === "a_completer").map(p => p.titre);
  const aVerifier = pieces.filter(p => p.statut === "a_verifier").map(p => p.titre);
  if (manquantes.length) return pieces.length > 1 ? `À ajouter : ${manquantes.join(", ")}` : "À ajouter";
  if (aVerifier.length) return pieces.length > 1 ? `À vérifier : ${aVerifier.join(", ")}` : "À vérifier";
  return pluriel ? "Disponibles" : "Disponible";
}

function lignesPieces(recap: RecapitulatifPiecesBail): LigneAnnonceBail[] {
  // L'inventaire est une mention du contrat meublé : il figure déjà dans la partie « PDF du bail ».
  const signature = recap.pieces.filter(p => p.moment === "signature" && p.statut !== "non_concerne" && p.id !== "inventaire");
  const groupes: { id: string; libelle: string; detail: string; pieces: PieceRecapitulativeBail[] }[] = [
    { id: "diagnostics", libelle: "Diagnostics du logement", detail: "Rapports annexés au contrat", pieces: signature.filter(p => p.id.startsWith("diagnostic")) },
    { id: "notice", libelle: "Notice d’information", detail: `La notice officielle à déposer (signature électronique) et son résumé préparé par ${MARQUE.nom}`, pieces: signature.filter(p => p.id === "notice" || p.id === "notice-deposee") },
    { id: "reglement", libelle: "Règlement de copropriété", detail: "Extraits relatifs au lot et aux parties communes", pieces: signature.filter(p => p.id === "reglement") },
    { id: "cautionnement", libelle: "Actes de cautionnement", detail: "Un acte par garant", pieces: signature.filter(p => p.id.startsWith("cautionnement")) },
  ];
  const connues = new Set(groupes.flatMap(g => g.pieces));
  const autres = signature.filter(p => !connues.has(p));
  const lignes = [...groupes.filter(g => g.pieces.length), ...autres.map(p => ({ id: p.id, libelle: p.titre, detail: p.detail, pieces: [p] }))]
    .map(g => {
      const statut = statutPieces(g.pieces);
      return { id: `piece-${g.id}`, libelle: g.libelle, detail: g.detail, statut, etat: etatPieces(g.pieces, g.pieces.length > 1),
        ...(statut === "connu" ? {} : { href: g.pieces.find(p => p.statut !== "pret")?.href }) };
    });
  if (!lignes.length && recap.erreur) return [{ id: "piece-indisponible", libelle: "Pièces du bail", detail: recap.erreur, statut: "a_verifier", etat: "À vérifier", href: "#etape-bail-5" }];
  return lignes;
}

/** Le premier blocage se corrige, quand c'est possible, sans quitter le bail : les diagnostics se déposent à l'étape
 * Documents, les propriétaires se voient à l'étape Personnes, la surface à l'étape Logement. Sinon, la fiche du logement. */
function lienBlocage(blocages: string[], logementHref: string | undefined): string | undefined {
  const premier = blocages[0] ?? "";
  if (/DPE|ERP|diagnostic/i.test(premier)) return "#completer-dpe";
  if (/^Détention/i.test(premier)) return "#titre-proprietaires-bail";
  if (/^(Surface|Nom du lot)/i.test(premier)) return "#etape-bail-3";
  return logementHref;
}

function lignesActivation(activation: ActivationAnnonceBail): LigneAnnonceBail[] {
  const { mentions, logement } = activation;
  const lignes: LigneAnnonceBail[] = [
    mentions.length
      ? { id: "activation-mentions", libelle: "Mentions obligatoires", detail: "Locataire principal, date d’entrée et loyer hors charges", statut: "a_fournir", etat: mentions.join(" · "), href: "#etape-bail-1" }
      : { id: "activation-mentions", libelle: "Mentions obligatoires", detail: "Locataire principal, date d’entrée et loyer hors charges", statut: "connu", etat: "Renseignées" },
  ];
  // Décision B du 20/11/2026 : un bail déjà commencé s'active sans « mise en location » préalable ; ses diagnostics
  // manquants ne bloquent pas (bail_blocages_mise_en_location). La base reste seule juge au dépôt.
  const detailLogement = logement?.dejaEnCours
    ? "Bail déjà commencé : le DPE et l’état des risques ne bloquent pas l’activation"
    : "« Mettre en location » sur la fiche du logement : DPE valide, état des risques de moins de six mois, propriétaires à 100 %";
  lignes.push(!logement
    ? { id: "activation-logement", libelle: "Logement prêt à louer", detail: detailLogement, statut: "a_verifier", etat: "À vérifier", href: activation.logementHref }
    : logement.pret
      ? { id: "activation-logement", libelle: "Logement prêt à louer", detail: detailLogement, statut: "connu", etat: logement.dejaEnCours ? "Rien ne bloque" : "Mis en location" }
      : { id: "activation-logement", libelle: "Logement prêt à louer", detail: detailLogement, statut: "a_fournir", etat: logement.blocages.length ? logement.blocages.join(" · ") : "À mettre en location depuis la fiche du logement", href: lienBlocage(logement.blocages, activation.logementHref) });
  lignes.push({ id: "activation-signe", libelle: "Contrat signé par les parties", detail: "Déposé en PDF à la dernière étape : il active le bail et loue le logement", statut: "a_fournir", etat: "En fin de parcours", href: "#etape-bail-7" });
  return lignes;
}

/** L'annonce complète, dans l'ordre du parcours. */
export function annoncerDossierBail({ controle, pieces, activation, locataireDesigne, meuble, profilHref }: {
  controle: { manquants: string[]; erreur?: string } | null;
  pieces?: RecapitulatifPiecesBail;
  activation: ActivationAnnonceBail;
  locataireDesigne: boolean;
  meuble: boolean;
  profilHref: string;
}): GroupeAnnonceBail[] {
  const groupes: GroupeAnnonceBail[] = [{ id: "pdf", titre: "Pour produire le PDF du bail", lignes: lignesPdf(controle, { locataireDesigne, meuble, profilHref }) }];
  const lignes = pieces ? lignesPieces(pieces) : [];
  if (lignes.length) groupes.push({ id: "pieces", titre: "Pièces à joindre au contrat", lignes });
  groupes.push({ id: "activation", titre: "Pour activer le bail", lignes: lignesActivation(activation) });
  return groupes;
}

/** Le logement peut-il être loué par ce bail ? Les règles de `controler_mise_en_location`, lues en clair :
 * logement « disponible » (ou, pour une chambre, déjà loué par d'autres contrats), ou bail déjà commencé sur un logement
 * en préparation ; et aucun blocage (`bail_blocages_mise_en_location`). */
export function logementPretPourBail({ etatLot, chambre, dejaEnCours, blocages }: { etatLot: string | null | undefined; chambre: boolean; dejaEnCours: boolean; blocages: string[] }): boolean {
  const etatAdmis = etatLot === "disponible" || (chambre && (etatLot === "loue" || etatLot === "preavis")) || (dejaEnCours && etatLot === "brouillon");
  return etatAdmis && blocages.length === 0;
}
