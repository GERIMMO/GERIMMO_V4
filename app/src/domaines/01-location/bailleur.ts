import "server-only";
import { estBailleurSociete, type QualiteBailleur } from "@/lib/qualite-bailleur";
import { autoriseBail, type ContexteBail } from "./acces";

type Cible = { organisationId: string; bailId: string };
type Partie = Cible & { personneId: string; nom: string; adresse: string };
type Qualite = Exclude<QualiteBailleur, "Personne morale">;

// Dossier relu côté serveur à chaque étape. Le contrôle porte sur l'acte
// précis et sur tous les représentés, sans déduire un mandat de la connexion.
// Code civil, articles 1153, 815-3 et 1849. L'appréciation du pouvoir reste
// distincte du contrôle de sa portée effectué ici.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032041029
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006432378
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006444285
type Preuve = Cible & {
  version: string;
  compteId: string;
  signataireId: string;
  titulaires: readonly string[];
  preuveId: string;
  nature: "identite" | "representation";
  acte: "signer_bail" | "gestion";
  etat: "verifiee" | "en_attente" | "expiree" | "revoquee";
};

export type DossierBailleur = Cible & {
  version: string;
  qualite: Qualite;
  titulaires: readonly Partie[];
  representant: Partie | null;
  preuve: Preuve | null;
};

// Loi du 6 juillet 1989, article 3, identité et domicile ou siège.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000039369598
function identite(partie: Partie) {
  return { nom: partie.nom.trim(), adresse: partie.adresse.trim() };
}

function examiner(contexte: ContexteBail | null, dossier: DossierBailleur) {
  const { qualite, titulaires, representant, preuve, version } = dossier;
  const memeBail = (cible: Cible) => cible.organisationId === dossier.organisationId
    && cible.bailId === dossier.bailId;
  if (!contexte || !autoriseBail(contexte, dossier, "modifierBail")
    || titulaires.some(t => !memeBail(t)) || (representant && !memeBail(representant))
    || (preuve && !memeBail(preuve))) {
    throw new Error("Accès refusé");
  }

  const propre = qualite === "Personne physique";
  const indivision = qualite === "Indivision (personnes physiques)";
  const societe = qualite === "SCI" || qualite === "SCI familiale";
  const signataire = propre ? titulaires[0] : representant;
  const ids = new Set(titulaires.map(t => t.personneId));
  const incomplet = titulaires.some(t => !t.personneId.trim() || !t.nom.trim() || !t.adresse.trim());
  if ((!propre && !societe && !indivision) || !version.trim()
    || (indivision ? ids.size < 2 : ids.size !== 1)
    || ids.size !== titulaires.length || incomplet || (propre && representant)) {
    return { blocage: "Complétez la liste des bailleurs, leur identité et leur adresse pour cette version du bail." };
  }
  if (!signataire?.personneId.trim() || !signataire.nom.trim() || !signataire.adresse.trim()
    || (societe && ids.has(signataire.personneId))) {
    return { blocage: "Renseignez l’identité et l’adresse du représentant." };
  }
  const membre = titulaires.find(t => t.personneId === signataire.personneId);
  if (membre && (membre.nom !== signataire.nom || membre.adresse !== signataire.adresse)) {
    return { blocage: "Vérifiez l’identité du signataire dans la liste des bailleurs." };
  }

  // La liste identifie le périmètre de la preuve. Elle ne prescrit ni
  // unanimité des indivisaires ni nombre de signatures à recueillir.
  if (!preuve || !preuve.preuveId.trim() || preuve.etat !== "verifiee"
    || preuve.acte !== "signer_bail" || preuve.version !== version
    || preuve.nature !== (propre ? "identite" : "representation")
    || preuve.compteId !== contexte.compteId || preuve.signataireId !== signataire.personneId
    || preuve.titulaires.length !== ids.size || new Set(preuve.titulaires).size !== ids.size
    || preuve.titulaires.some(id => !ids.has(id))) {
    return { blocage: propre
      ? "Faites vérifier votre identité de bailleur pour cette version du bail."
      : "Faites vérifier le pouvoir de signer ce bail pour les titulaires indiqués." };
  }
  return { preuveId: preuve.preuveId, signataireId: signataire.personneId, version };
}

export function presenterBailleur(contexte: ContexteBail | null, dossier: DossierBailleur) {
  const resultat = examiner(contexte, dossier);
  return {
    qualite: dossier.qualite,
    societe: estBailleurSociete(dossier.qualite),
    titulaires: dossier.titulaires.map(identite),
    representant: dossier.representant ? identite(dossier.representant) : null,
    blocage: resultat.blocage ?? null,
  };
}

export type VueBailleur = ReturnType<typeof presenterBailleur>;

// À rappeler sur un dossier frais avant signature. La vue présentée au
// navigateur ne contient ni preuve ni autorisation réutilisable.
export function exigerPouvoirSignature(contexte: ContexteBail | null, dossier: DossierBailleur) {
  const resultat = examiner(contexte, dossier);
  if ("blocage" in resultat) throw new Error("Signature bloquée");
  return resultat;
}
