"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { verifierGerant } from "@/lib/ged-acces";
import { deposerFichierGed } from "@/lib/ged-depot";
import { chargerMarque } from "@/lib/marque-organisation-serveur";
import { appliquerMarqueDocument } from "@/lib/documents/marque";
import { rendrePdf, copieDeTravail } from "@/lib/documents/rendu";
import { MODELES, type CodeModele, type Modele } from "@/lib/documents/modeles";
import { CATALOGUE_DOCUMENTS } from "@/lib/documents/catalogue";
import { refusDocumentIncomplet } from "@/lib/documents/completude";
import type { EmetteurEnTete } from "@/lib/documents/gabarit";
import { versRouteAgence } from "@/lib/racine-espace";

export type EtatGeneration = {
  erreur?: string;
  succes?: string;
  documentId?: string;
  // La liste honnête de ce qui est resté en libellé dans le PDF
  manquants?: string[];
  // Les rattachements du document — le résolveur « où renseigner » s'en sert
  liens?: { entite: "bail" | "personne" | "lot" | "mandat"; entiteId: string }[];
  // Phase 3, lot 46 (T19) : l'origine de l'en-tête imprimé (détenteurs du lot ou espace), pour que l'adresse et la commune
  // manquantes mènent à l'écran qui les corrige.
  emetteur?: EmetteurEnTete;
  // Phase 3, lot 48 (U04) : les manquants vides dans l'en-tête seulement (même libellé qu'au corps d'un contrat).
  seulementEnTete?: string[];
  // Reprise du lot 48 (U04, U06) : les manquants vides dans le bloc du bailleur d'un contrat ou d'un acte.
  videsBailleur?: string[];
};

// Les droits et l’assemblage sont vérifiés à chaque demande. Seul le rendu
// simultané d'un contenu identique pour le même dossier peut être partagé.
const rendusEnCours = new Map<string, Promise<Uint8Array>>();

function rendrePourDossier(orgId: string, code: CodeModele, cibleId: string, doc: Parameters<typeof rendrePdf>[0]) {
  const cle = createHash("sha256").update(JSON.stringify([orgId, code, cibleId, doc.html, doc.piedHtml])).digest("hex");
  const enCours = rendusEnCours.get(cle);
  if (enCours) return enCours;
  const rendu = rendrePdf(doc).finally(() => rendusEnCours.delete(cle));
  rendusEnCours.set(cle, rendu);
  return rendu;
}

// Générer un document PDF (sprint « Documents-0 ») : assembler le HTML depuis
// la base, contrôler que chaque champ obligatoire est alimenté, puis seulement
// rendre le PDF et le ranger en GED. Un document incomplet ne doit jamais
// devenir une pièce partageable ou signable.
// `options` : les choix du geste qui ne sont pas des données de fiche —
// le motif d'un congé, l'objet d'un avenant, le garant d'un cautionnement.
export async function genererDocument(
  orgId: string,
  code: CodeModele,
  cibleId: string,
  cheminRetour: string,
  options?: Record<string, string>
): Promise<EtatGeneration> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  // Typé Modele : un assembleur peut déclarer moins de paramètres (les
  // options sont facultatives), l'appel à 4 arguments reste valide
  if (!Object.hasOwn(MODELES, code)) return { erreur: "Modèle de document inconnu." };
  if (["cloture_mensuelle", "recap_fiscal_agence", "rapport_gestion", "bordereau_versement", "facture_honoraires"].includes(code) && role !== "admin_agence" && role !== "proprietaire_direct") return { erreur: "Ce document global est réservé au responsable de l’organisation." };
  // PA-MANDAT-07, suite (03/12/2026) : les mandats sont gérés par l'administrateur de l'agence (la base refuse à l'agent
  // toute écriture sur `mandats` et `mandat_lignes`). Leurs documents — contrat, avenants, résiliation — aussi : joué par
  // l'agent, « Mandat PDF » rangeait un PDF dans Documents puis échouait à le rattacher au mandat, au mandant et aux lots
  // (pièce orpheline, invisible de lui). Refus avant toute lecture ou tout dépôt.
  if (role === "agent" && CATALOGUE_DOCUMENTS.some((e) => e.code === code && e.cible === "mandat")) {
    return { erreur: "Les documents du mandat sont préparés par l’administrateur de l’agence." };
  }
  const modele: Modele = MODELES[code];
  if (!modele) return { erreur: "Modèle de document inconnu." };

  try {
    const assemblage = await modele.assembler(supabase, orgId, cibleId, options);
    if ("erreur" in assemblage) return { erreur: assemblage.erreur };

    const refus = refusDocumentIncomplet(assemblage.document);
    if (refus) {
      return {
        ...refus,
        liens: assemblage.liens,
        ...(assemblage.document.emetteur ? { emetteur: assemblage.document.emetteur } : {}),
        ...(assemblage.document.seulementEnTete ? { seulementEnTete: assemblage.document.seulementEnTete } : {}),
        ...(assemblage.document.videsBailleur ? { videsBailleur: assemblage.document.videsBailleur } : {}),
      };
    }

    const documentMarque = appliquerMarqueDocument(assemblage.document, await chargerMarque(supabase, orgId));
    const octets = await rendrePourDossier(orgId, code, cibleId, documentMarque);
    copieDeTravail(`${code}-${cibleId.slice(0, 8)}.pdf`, octets);

    const fichier = new File([octets as BlobPart], `${assemblage.nomFichier}.pdf`, {
      type: "application/pdf",
    });
    const depot = await deposerFichierGed(
      supabase,
      user,
      orgId,
      fichier,
      modele.typeGed,
      assemblage.titreGed,
      { genereServeur: true }
    );
    // Un nouvel essai doit aussi réparer les liens si le premier dépôt a
    // enregistré le PDF mais échoué au rattachement au dossier.
    const documentId = depot.documentId ?? depot.doublonId;
    const reutilise = !depot.documentId && Boolean(depot.doublonId);
    if (!documentId) {
      return { erreur: depot.erreur ?? "Échec du rangement en GED." };
    }

    // Rattachements : le dépôt GED lie déjà à l'organisation ; on ajoute les
    // objets métier (bail, personne, lot) pour la navigation documentaire.
    if (assemblage.liens.length > 0) {
      const { error: erreurLiens } = await supabase.from("document_liens").upsert(
        assemblage.liens.map((l) => ({
          document_id: documentId,
          organization_id: orgId,
          entite: l.entite,
          entite_id: l.entiteId,
        })),
        { onConflict: "document_id,entite,entite_id", ignoreDuplicates: true }
      );
      if (erreurLiens) {
        revalidatePath(`/agence/${orgId}/documents`);
        return { documentId, erreur: "Le PDF a été enregistré dans Documents, mais son rattachement au dossier a échoué. Ouvrez le document pour corriger ses liens avant de le partager." };
      }
    }

    // Décision D27 : l'écran qui demande le PDF peut être sous /espace/<id> (propriétaire direct) ; la route à revalider
    // est celle des dossiers.
    const retourRoute = versRouteAgence(cheminRetour);
    revalidatePath(retourRoute.startsWith(`/agence/${orgId}/`) ? retourRoute : `/agence/${orgId}/documents`);
    revalidatePath(`/agence/${orgId}/documents`);
    return {
      documentId,
      manquants: [],
      liens: assemblage.liens,
      succes: reutilise
        // Reprise du lot 53 (W35) : « <titre> : … ». Un titre de classement daté (« Mise en demeure de payer — 24/11/2026 »)
        // se lisait « … — 24/11/2026 généré — … ». Un titre qui dit déjà « (généré, … » ne le redit pas (lot 50, reprise).
        ? `${assemblage.titreGed} : déjà disponible, le PDF existant est rattaché à ce dossier.`
        : `${assemblage.titreGed} : ${/\(généré/.test(assemblage.titreGed) ? "" : "PDF généré — "}tous les champs sont renseignés et le PDF est rangé dans Documents.${
        assemblage.avertissement ? ` Attention : ${assemblage.avertissement}` : ""
      }`,
    };
  } catch (e) {
    // Les refus métier sont retournés avant ce catch ; ce qui l'atteint est
    // technique (moteur PDF, stockage, réseau). Audit 09/09 : l'écran ne doit
    // jamais montrer un chemin serveur ni un message de dépendance — on
    // journalise tout sous une référence et on parle métier.
    const ref = `DOC-${Date.now().toString(36).toUpperCase()}`;
    console.error(`[documents] génération ${code} en échec (${ref})`, e);
    return {
      erreur: `La génération du document a échoué (réf. ${ref}). Réessayez dans un instant ; si cela persiste, transmettez la référence au support.`,
    };
  }
}
