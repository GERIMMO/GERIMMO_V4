import "server-only";
import { construireBailMeuble, type LigneInventaire } from "@/lib/documents/modeles/bail-meuble";
import { ETATS_INVENTAIRE, mobilierDecretManquant } from "@/lib/inventaire-meuble";
import { Fusion } from "@/lib/documents/gabarit";
import type { ContexteBail } from "./acces";
import { preparerModele, terminerApercu, type ApercuBail, type Cible, type DossierModele } from "./modele-bail";

export type DossierMeuble = DossierModele & {
  // Le serveur fournit les lignes reliées au brouillon et, si nécessaire,
  // la vérification du statut de l'étudiant. Aucun justificatif dans l'aperçu.
  inventaire: (Cible & LigneInventaire & { lotId: string })[];
  etudiant: (Cible & { locataireId: string; verifie: boolean }) | null;
};

// Décret 2015-981, articles 1 et 2. Une catégorie est comptée une seule fois,
// à partir de la liste commune au formulaire et à l'ajout groupé.
// https://www.legifrance.gouv.fr/loda/id/JORFTEXT000030967884
// https://www.service-public.gouv.fr/particuliers/vosdroits/F34769
export function preparerInventaire(dossier: DossierMeuble, manquants: Set<string>) {
  const lignes: LigneInventaire[] = [];
  for (const [index, ligne] of dossier.inventaire.entries()) {
    if (ligne.organisationId !== dossier.organisationId || ligne.bailId !== dossier.bailId
      || ligne.lotId !== dossier.document.lot.id) throw new Error("Accès refusé");
    const { piece, quantite, etat, observation } = ligne;
    const designation = ligne.designation.trim();
    if (!designation) {
      manquants.add("Désignation du mobilier à la ligne " + (index + 1));
      continue;
    }
    if (!Number.isSafeInteger(quantite) || quantite < 1) {
      manquants.add("Quantité à vérifier pour « " + designation + " »");
      continue;
    }
    const etatConnu = ETATS_INVENTAIRE.find(e => e === etat) ?? null;
    if (!etatConnu || etatConnu === "mauvais") manquants.add("État à vérifier pour « " + designation + " »");
    lignes.push({ piece, designation, quantite, etat: etatConnu, observation });
  }
  for (const nom of mobilierDecretManquant(lignes.map(l => l.designation))) {
    manquants.add("Mobilier à vérifier — " + nom);
  }
  return lignes;
}

export function refusEtudiant(dossier: DossierMeuble) {
  const { etudiant, document } = dossier;
  if (etudiant && (etudiant.organisationId !== dossier.organisationId || etudiant.bailId !== dossier.bailId
    || etudiant.locataireId !== document.bail.locataire_principal)) throw new Error("Accès refusé");
  if (document.bail.meuble_etudiant && etudiant?.verifie !== true) {
    return { erreur: "Vérifiez la qualité d’étudiant pour le bail de neuf mois." };
  }
  return null;
}

// Annexe 2 du décret 2015-587 et articles 25-5 et 25-7 de la loi de 1989.
// https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000054393993/2026-11-20
// https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000028779185/
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000028779189
export function previsualiserBailMeuble(contexte: ContexteBail | null, dossier: DossierMeuble): ApercuBail {
  const projet = preparerModele(contexte, dossier, "meuble");
  if ("erreur" in projet) return projet;
  const { document, manquants, classe } = projet;
  const refus = refusEtudiant(dossier);
  if (refus) return refus;

  // Les lignes prévisualisées sont annexées au contrat lui-même. Cet aperçu
  // ne vaut pas constat contradictoire à la remise ou à la restitution des clés.
  const inventaire = preparerInventaire(dossier, manquants);
  const rendu = construireBailMeuble(document, { dpeClasse: classe, inventaire, f: new Fusion() });
  return terminerApercu(document.bail.meuble_etudiant ? "Bail meublé étudiant" : "Bail meublé", manquants, rendu);
}
