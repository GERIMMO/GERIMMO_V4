"use server";

import { revalidatePath } from "next/cache";
import { verifierGerant } from "@/lib/ged-acces";
import { sansJargon } from "@/lib/erreurs";
import { cleBienImport, cleDoublonImport, cleLotImport, COLONNES, lireCsv, type LigneImport } from "@/lib/import-parc";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { ROLES_RESPONSABLES } from "@/lib/ged";

export type ResultatLigne = {
  ligne: number;
  statut: "ok" | "erreur" | "doublon";
  message: string;
  bien_id: string | null;
  lot_id: string | null;
  bail_id: string | null;
  existant?: "bien" | "lot";
};

export type EtatImport = {
  erreur?: string;
  /** Confirme uniquement la saisie du formulaire de correction. */
  succes?: boolean;
  /** Le contenu du fichier, reposé pour que « Importer » n'exige pas un second dépôt. */
  contenu?: string;
  /** Nom du fichier lu, pour que l'écran dise sur quoi il travaille. */
  fichier?: string;
  controle?: boolean;
  resultats?: ResultatLigne[];
  inconnues?: string[];
  correspondancesIndisponibles?: boolean;
  manquantes?: string[];
};

// Taille plafonnée : au-delà, ce n'est plus un parc, c'est un incident.
// 2 Mo laissent passer plusieurs milliers de lignes.
const TAILLE_MAX = 2 * 1024 * 1024;
const LIGNES_MAX = 5000;

/** Les correspondances sont des indications. La base décide du rattachement à l’écriture. */
async function lireParcExistant(supabase: Awaited<ReturnType<typeof verifierGerant>>["supabase"], orgId: string) {
  const [biens, lots] = await Promise.all([
    lireToutesLesPages((debut, fin) => supabase.from("biens")
      .select("id, nom, address_line1, address_line2, postal_code, city, archived_at", { count: "exact" })
      .eq("organization_id", orgId).order("id").range(debut, fin), ligne => ligne.id),
    lireToutesLesPages((debut, fin) => supabase.from("lots").select("id, bien_id, nom", { count: "exact" })
      .eq("organization_id", orgId).order("id").range(debut, fin), ligne => ligne.id),
  ]);
  if (!biens.lignes || !lots.lignes) return null;
  const biensParCle = new Map<string, string | null>();
  for (const bien of biens.lignes) {
    const cle = cleBienImport({
      bien: bien.nom, adresse: bien.address_line1, adresse2: bien.address_line2,
      code_postal: bien.postal_code, ville: bien.city,
    });
    biensParCle.set(cle, biensParCle.has(cle) || bien.archived_at ? null : bien.id);
  }
  const lotsParBien = new Map<string, Set<string>>();
  for (const lot of lots.lignes) {
    const noms = lotsParBien.get(lot.bien_id) ?? new Set<string>();
    noms.add(cleLotImport(lot.nom));
    lotsParBien.set(lot.bien_id, noms);
  }
  return (ligne: LigneImport): ResultatLigne["existant"] => {
    const bien = biensParCle.get(cleBienImport(ligne));
    if (!bien) return;
    return lotsParBien.get(bien)?.has(cleLotImport(ligne.lot)) ? "lot" : "bien";
  };
}

/**
 * Contrôler puis importer un parc.
 *
 * Deux passes DÉLIBÉRÉMENT séparées : on ne fait pas basculer un parc entier
 * sur un fichier qu'on n'a pas regardé. La première n’écrit rien et rend, ligne
 * par ligne, ce qui passera et ce qui coince ; la seconde écrit, et rend le même
 * tableau avec ce qui a réellement été créé.
 */
export async function importerParc(
  orgId: string,
  etat: EtatImport,
  formData: FormData
): Promise<EtatImport> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || !role || !ROLES_RESPONSABLES.includes(role)) {
    return { erreur: "Réservé au responsable de l'organisation : un import engage tout le parc." };
  }

  const bascule = formData.get("bascule") !== null;
  if (bascule && etat.controle !== true) {
    return { erreur: "Contrôlez le fichier avant de lancer l’import." };
  }
  const correction = formData.get("corriger") !== null;
  // Le fichier au premier passage, son contenu contrôlé ensuite.
  let contenu = correction || bascule ? etat.contenu ?? "" : String(formData.get("contenu") ?? "");
  let fichier = etat.fichier ?? "";
  const depose = bascule || correction ? null : formData.get("fichier");
  if (depose instanceof File && depose.size > 0) {
    if (depose.size > TAILLE_MAX) {
      return { erreur: `Fichier trop lourd (${Math.round(depose.size / 1024)} ko) — 2 Mo au maximum.` };
    }
    contenu = await depose.text();
    fichier = depose.name;
  }
  if (!contenu.trim()) return { erreur: "Déposez un fichier CSV." };

  if (Buffer.byteLength(contenu) > TAILLE_MAX) return { erreur: "Fichier trop lourd — 2 Mo au maximum." };

  const lecture = lireCsv(contenu);
  if ("erreur" in lecture) return { erreur: lecture.erreur, fichier };
  if (lecture.manquantes.length > 0) {
    return {
      erreur: `Colonnes obligatoires absentes : ${lecture.manquantes.join(", ")}.`,
      contenu,
      fichier,
      inconnues: lecture.inconnues,
    };
  }
  if (lecture.lignes.length === 0) {
    return { erreur: "Le fichier ne contient aucune ligne sous l'en-tête.", contenu, fichier };
  }
  if (lecture.lignes.length > LIGNES_MAX) {
    return {
      erreur: `${lecture.lignes.length} lignes : découpez le fichier, ${LIGNES_MAX} au maximum par import.`,
      fichier,
    };
  }

  const numeroCorrige = formData.get("corriger");
  const ligneCorrigee = correction
    ? lecture.lignes.find((_, index) => String(index + 1) === numeroCorrige)
    : undefined;
  if (ligneCorrigee && !bascule) {
    for (const [cle] of COLONNES) {
      const valeur = formData.get(`correction-${cle}`);
      if (typeof valeur === "string") ligneCorrigee[cle] = valeur.trim().replace(/[\r\n]+/g, " ");
    }
    const cles = COLONNES.map(([cle]) => cle);
    contenu = [
      cles.join(";"),
      ...lecture.lignes.map((ligne) => cles.map((cle) =>
        `"${(ligne[cle] ?? "").replace(/"/g, '""')}"`
      ).join(";")),
    ].join("\n");
    if (Buffer.byteLength(contenu) > TAILLE_MAX) {
      return { ...etat, erreur: "Le fichier corrigé dépasse 2 Mo. Réduisez la correction ou découpez le fichier." };
    }
  }

  const uniques: { ligne: number; valeurs: LigneImport }[] = [];
  const doublons: ResultatLigne[] = [];
  const premieresLignes = new Map<string, number>();
  for (const [index, valeurs] of lecture.lignes.entries()) {
    const ligne = index + 1;
    const identite = cleDoublonImport(valeurs);
    const premiere = premieresLignes.get(identite);
    if (premiere !== undefined) {
      doublons.push({
        ligne, statut: "doublon", message: `Identique à la ligne ${premiere}.`,
        bien_id: null, lot_id: null, bail_id: null,
      });
    } else {
      premieresLignes.set(identite, ligne);
      uniques.push({ ligne, valeurs });
    }
  }

  const { data, error } = await supabase.rpc("importer_parc", {
    p_org: orgId,
    p_lignes: uniques.map(({ valeurs }) => valeurs),
    p_controle_seulement: !bascule,
  });
  if (error) return { erreur: sansJargon(error.message), contenu, fichier };

  const correspondance = bascule ? undefined : await lireParcExistant(supabase, orgId);
  if (bascule) {
    revalidatePath(`/agence/${orgId}/parc`);
    revalidatePath(`/agence/${orgId}`);
  }
  return {
    contenu,
    fichier,
    controle: !bascule,
    ...(correction ? { succes: true } : {}),
    resultats: [
      ...((data ?? []) as ResultatLigne[]).map((r) => {
        const { ligne, valeurs } = uniques[r.ligne - 1];
        return { ...r, ligne, existant: r.statut === "ok" ? correspondance?.(valeurs) : undefined };
      }),
      ...doublons,
    ].sort((a, b) => a.ligne - b.ligne),
    correspondancesIndisponibles: correspondance === null,
    inconnues: depose instanceof File && depose.size > 0 ? lecture.inconnues : etat.inconnues ?? lecture.inconnues,
  };
}
