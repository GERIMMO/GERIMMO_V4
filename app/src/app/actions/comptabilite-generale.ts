"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lireCleEnvoi } from "@/lib/cle-envoi";
import { lireSaisieAnnexes } from "@/lib/annexes-comptables";
import { millesimeLiasse } from "@/lib/millesimes-liasse";
import { JOURNAUX_COMPTABLES, lireCollageComptable, lireLignesComptables, montantComptable, REGIMES_COMPTABLES } from "@/lib/comptabilite-generale";
import { sansJargon } from "@/lib/erreurs";
import { verifierGerant } from "@/lib/ged-acces";
import { estUuid } from "@/lib/identifiants";
import { baseEspace, versRouteAgence } from "@/lib/racine-espace";
import { verifierDateDejaPassee } from "@/lib/saisie-montant";
import { lireSirenSociete } from "@/lib/qualite-bailleur";

export type EtatLivre = { erreur?: string; succes?: string };
const texte = (f: FormData, nom: string) => String(f.get(nom) ?? "").trim();
const erreurDuLivre = (erreur: { code?: string; message: string }) =>
  erreur.code === "P0001" ? sansJargon(erreur.message) : "L’opération comptable n’a pas abouti. Vérifiez la saisie ou réessayez.";

async function acces(orgId: string) {
  if (!estUuid(orgId)) return null;
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || (role !== "proprietaire_direct" && role !== "admin_agence")) return null;
  const estProprietaire = role === "proprietaire_direct";
  return { supabase, base: `${baseEspace(orgId, estProprietaire)}/comptabilite/generale` };
}

function actualiser(base: string, exercice?: string) {
  const chemins = new Set([base, versRouteAgence(base)]);
  for (const chemin of chemins) {
    revalidatePath(chemin);
    if (exercice) revalidatePath(`${chemin}/${exercice}`);
  }
}

export async function enregistrerAnnexesSimplifiees(orgId: string, exercice: string, version: number, _etat: EtatLivre, f: FormData): Promise<EtatLivre> {
  const contexte = await acces(orgId);
  if (!contexte || !estUuid(exercice)) return { erreur: "Accès refusé." };
  if (!Number.isInteger(version) || version < 0 || version >= 2147483647 || f.get("confirme_annexes") !== "oui") {
    return { erreur: "Confirmez les données retenues et les références du dossier." };
  }
  const { data: dates, error: erreurLecture } = await contexte.supabase.from("compta_exercices").select("fin")
    .eq("organization_id", orgId).eq("id", exercice).maybeSingle();
  const millesime = dates && millesimeLiasse(dates.fin);
  if (erreurLecture || !millesime) return { erreur: "Impossible de déterminer le millésime de cet exercice." };
  const annexes = lireSaisieAnnexes(f, millesime);
  if (!annexes || Buffer.byteLength(JSON.stringify(annexes), "utf8") > 140000) {
    return { erreur: "Vérifiez les cases obligatoires, le détail du capital, les taux et les références du dossier." };
  }
  const { error } = await contexte.supabase.rpc("preparer_annexes_simplifiees", {
    p_org: orgId, p_exercice: exercice, p_version: version, p_donnees: annexes, p_confirme: true,
  });
  if (error) return { erreur: erreurDuLivre(error) };
  actualiser(contexte.base, exercice);
  for (const base of new Set([contexte.base, versRouteAgence(contexte.base)])) {
    revalidatePath(`${base}/${exercice}/annexes`);
  }
  return { succes: "Annexes enregistrées." };
}

export async function ouvrirExercice(orgId: string, _etat: EtatLivre, f: FormData): Promise<EtatLivre> {
  const contexte = await acces(orgId);
  if (!contexte) return { erreur: "Accès refusé." };
  const regime = texte(f, "regime");
  const personne = texte(f, "personne") || null;
  if (!Object.hasOwn(REGIMES_COMPTABLES, regime) || (personne !== null && !estUuid(personne))) return { erreur: "Vérifiez l’entité et son régime." };
  let siren: string | null;
  try { siren = lireSirenSociete(texte(f, "siren")); }
  catch { return { erreur: "Le SIREN doit comporter neuf chiffres." }; }
  if (!siren) return { erreur: "Indiquez le SIREN de l’entité." };
  const debut = texte(f, "debut");
  const fin = texte(f, "fin");
  if (!debut || !fin || verifierDateDejaPassee(debut) || !/^\d{4}-\d{2}-\d{2}$/.test(fin) || fin < debut) {
    return { erreur: "Vérifiez les dates de début et de fin de l’exercice." };
  }
  const { data, error } = await contexte.supabase.rpc("ouvrir_exercice_comptable", {
    p_org: orgId, p_personne: personne, p_siren: siren, p_regime: regime, p_debut: debut, p_fin: fin, p_reprise: texte(f, "reprise") === "oui",
  });
  if (error || !estUuid(data)) return { erreur: error ? erreurDuLivre(error) : "Impossible d’ouvrir l’exercice." };
  actualiser(contexte.base);
  redirect(`${contexte.base}/${data}`);
}

export async function enregistrerEcritureGenerale(orgId: string, exercice: string, f: FormData): Promise<EtatLivre> {
  const contexte = await acces(orgId);
  if (!contexte || !estUuid(exercice)) return { erreur: "Accès refusé." };
  const cle = lireCleEnvoi(f.get("cle_envoi"));
  if ("erreur" in cle) return cle;
  const journal = texte(f, "journal");
  const jour = texte(f, "jour");
  const jourPiece = texte(f, "jour_piece");
  const document = texte(f, "document") || null;
  if (!Object.hasOwn(JOURNAUX_COMPTABLES, journal) || !jour || !jourPiece || verifierDateDejaPassee(jour)
      || verifierDateDejaPassee(jourPiece) || (document !== null && !estUuid(document))) return { erreur: "Vérifiez le journal, les dates et le justificatif." };
  if (texte(f, "confirme") !== "oui") return { erreur: "Confirmez la vérification des lignes et de la pièce." };

  const collage = texte(f, "collage");
  const colonnes = ["compte", "intitule", "debit", "credit"].map(nom => f.getAll(nom).map(String));
  const lignesSaisies = collage ? lireCollageComptable(collage) : colonnes[0].map((_, i) => colonnes.map(c => c[i] ?? ""));
  if (!lignesSaisies || lignesSaisies.length > (journal === "AN" ? 1000 : 100)) return { erreur: "Vérifiez le nombre de lignes et les quatre colonnes du gabarit." };
  const lecture = lireLignesComptables(lignesSaisies);
  if ("erreur" in lecture) return lecture;
  const { error } = await contexte.supabase.rpc("valider_ecriture_comptable", {
    p_org: orgId, p_exercice: exercice, p_id: cle.cle, p_journal: journal, p_jour: jour, p_jour_piece: jourPiece,
    p_reference: texte(f, "reference"), p_document: document, p_libelle: texte(f, "libelle"), p_lignes: lecture.lignes,
  });
  if (error) return { erreur: erreurDuLivre(error) };
  actualiser(contexte.base, exercice);
  return { succes: "Écriture validée." };
}

export async function extournerEcritureGenerale(orgId: string, exercice: string, ecriture: string, f: FormData): Promise<EtatLivre> {
  const contexte = await acces(orgId);
  if (!contexte || !estUuid(exercice) || !estUuid(ecriture)) return { erreur: "Accès refusé." };
  const cle = lireCleEnvoi(f.get("cle_envoi"));
  if ("erreur" in cle) return cle;
  const jour = texte(f, "jour");
  if (!jour || verifierDateDejaPassee(jour)) return { erreur: "Vérifiez la date de correction." };
  const { error } = await contexte.supabase.rpc("extourner_ecriture_comptable", {
    p_org: orgId, p_exercice: exercice, p_ecriture: ecriture, p_id: cle.cle, p_jour: jour, p_motif: texte(f, "motif"),
  });
  if (error) return { erreur: erreurDuLivre(error) };
  actualiser(contexte.base, exercice);
  return { succes: "Contre-écriture validée." };
}

export async function enregistrerSortieComptable(orgId: string, exercice: string, f: FormData): Promise<EtatLivre> {
  const contexte = await acces(orgId);
  if (!contexte || !estUuid(exercice)) return { erreur: "Accès refusé." };
  const cle = lireCleEnvoi(f.get("cle_envoi"));
  if ("erreur" in cle) return cle;
  const jour = texte(f, "jour");
  const jourPiece = texte(f, "jour_piece");
  const document = texte(f, "document") || null;
  const nature = texte(f, "nature");
  if (!jour || !jourPiece || verifierDateDejaPassee(jour) || verifierDateDejaPassee(jourPiece) ||
      (document !== null && !estUuid(document)) || (nature !== "cession" && nature !== "rebut")) {
    return { erreur: "Vérifiez les dates, le type de sortie et le justificatif." };
  }
  if (texte(f, "confirme") !== "oui") return { erreur: "Confirmez les soldes de l’immobilisation à la date de sortie." };
  const [brut, amortissements, depreciation, prixHt, tva] =
    ["valeur_brute", "amortissements", "depreciation", "prix_ht", "tva"].map(champ => montantComptable(texte(f, champ)));
  if (brut === null || amortissements === null || depreciation === null || prixHt === null || tva === null) {
    return { erreur: "Indiquez les montants au centime près." };
  }
  const { error } = await contexte.supabase.rpc("comptabiliser_sortie_immobilisation", {
    p_org: orgId, p_exercice: exercice, p_id: cle.cle, p_jour: jour, p_jour_piece: jourPiece,
    p_piece: texte(f, "piece"), p_document: document, p_actif: texte(f, "actif"), p_libelle: texte(f, "libelle"),
    p_nature: nature, p_compte: texte(f, "compte").toUpperCase(), p_compte_amort: texte(f, "compte_amort").toUpperCase() || null,
    p_compte_depreciation: texte(f, "compte_depreciation").toUpperCase() || null, p_valeur_brute: brut,
    p_amortissements: amortissements, p_depreciation: depreciation, p_prix_ht: prixHt, p_tva: tva, p_confirme: true,
  });
  if (error) return { erreur: erreurDuLivre(error) };
  actualiser(contexte.base, exercice);
  return { succes: "Sortie comptabilisée." };
}

export async function fermerExercice(orgId: string, exercice: string, _etat: EtatLivre, f: FormData): Promise<EtatLivre> {
  const contexte = await acces(orgId);
  if (!contexte || !estUuid(exercice)) return { erreur: "Accès refusé." };
  const { error } = await contexte.supabase.rpc("cloturer_exercice_comptable", {
    p_org: orgId, p_exercice: exercice, p_confirme: texte(f, "confirme") === "oui",
  });
  if (error) return { erreur: erreurDuLivre(error) };
  actualiser(contexte.base, exercice);
  return { succes: "Exercice clôturé." };
}

export async function consignerRetraitements(orgId: string, exercice: string, version: number, _etat: EtatLivre, f: FormData): Promise<EtatLivre> {
  const contexte = await acces(orgId);
  if (!contexte || !estUuid(exercice) || !Number.isSafeInteger(version) || version < 0) return { erreur: "Accès refusé." };
  const reintegrations = montantComptable(texte(f, "reintegrations"));
  const deductions = montantComptable(texte(f, "deductions"));
  const deficits = montantComptable(texte(f, "deficits"));
  if (reintegrations === null || deductions === null || deficits === null) return { erreur: "Vérifiez les montants au centime près." };
  const { error } = await contexte.supabase.rpc("preparer_resultat_fiscal_comptable", {
    p_org: orgId, p_exercice: exercice, p_version: version, p_reintegrations: reintegrations,
    p_deductions: deductions, p_deficits: deficits, p_justification: texte(f, "justification"),
    p_confirme: texte(f, "confirme") === "oui",
  });
  if (error) return { erreur: erreurDuLivre(error) };
  actualiser(contexte.base, exercice);
  return { succes: "Retraitements enregistrés." };
}
