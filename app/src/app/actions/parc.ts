"use server";
import { estTypeLot, natureLotDuBien } from "@/lib/type-lot";
import { isDeepStrictEqual } from "node:util";
import { resoudreDepotsFormulaire } from "@/lib/depot-direct";


import { sansJargon } from "@/lib/erreurs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifierGerant } from "@/lib/ged-acces";
import { deLEspaceDeGestion } from "@/lib/libelles";
import { deposerFichierGed } from "@/lib/ged-depot";
import { aujourdhuiParis, formaterDate, motifLitteral } from "@/lib/ged";
import { piecesHabituelles } from "@/lib/pieces";
import { valeursDuFormulaire } from "@/lib/formulaires";
import { normaliserNumeroDpe } from "@/lib/renovation/ademe";
import { estUuid } from "@/lib/identifiants";
import { verifierAnneeConstruction, verifierSurface } from "@/lib/validation-fiches";
import { erreurSaisieAdresseBien, verifierAdresseBien, type ChampErreurAdresseBien } from "@/lib/validation-adresse-bien";
import { erreurDuChamp, lireDecimal, lireDecimalFacultatif } from "@/lib/saisie-montant";
import {
  TYPES_BIEN,
  TYPES_DIAGNOSTIC,
  TYPES_NON_DECOUPABLES,
  ETATS_LOT,
} from "@/lib/parc";
import { baseEspace } from "@/lib/racine-espace";
import { erreurEcheanceDpe } from "@/lib/documents-bail";
import { QUALITES_BAILLEUR, estBailleurSociete, estQualiteBailleur, lireSirenSociete, normaliserQualiteBailleur } from "@/lib/qualite-bailleur";
import { estCleSirenValide, MESSAGE_CLE_SIREN_INVALIDE } from "@/lib/identifiants-entreprise";
import { lireIdentifiantFiscalLogement } from "@/lib/identifiant-fiscal-logement";
import { deduireZoneTendueBien } from "@/lib/zone-tendue-commune";
import { nomCommuneNormalise } from "@/lib/reseau";

export type EtatParc = {
  erreur?: string;
  champErreur?: "surface_m2" | "surface_carrez" | "identifiant_fiscal" | ChampErreurAdresseBien;
  succes?: string;
  repriseHref?: string;
  doublonBien?: string;
  creationConfirmeeHref?: string;
  // Création de fiche réussie, mais détention refusée : reprendre cette
  // fiche précise sans en créer une seconde lors de la correction.
  personneCreee?: { id: string; nom: string; prenom: string | null };
  // Saisie renvoyée en erreur pour que le formulaire la repose (recette 22/08)
  valeurs?: Record<string, string>;
  // Dépôt d'un diagnostic refusé parce que le MÊME rapport est déjà rangé : la pièce existante, que l'écran
  // propose d'utiliser pour ce lot (ou ce bien) au lieu de la déposer en double (X07, PROP-11).
  // `type` : « autre » ou « courrier » quand le même fichier a d'abord été rangé dans Documents sans être déclaré comme
  // rapport (DOC-02) — l'écran le dit, et la pièce sera reclassée en « Diagnostic » par la base.
  pieceExistante?: { id: string; titre: string | null; type?: string };
};

// Code INSEE choisi dans le formulaire du bien, ou rien.
function communeSaisie(formData: FormData): string | null {
  const v = String(formData.get("commune_insee") ?? "").trim();
  return /^[0-9AB]{5}$/.test(v) ? v : null;
}

type ResultatCreationBien = { bien_id: string; lot_unique_id: string | null; saisie_differente: boolean };

/** Une demande déjà enregistrée se reprend en lecture ; elle ne peut pas recréer le bien. */
async function lireRepriseCreationBien(
  supabase: Awaited<ReturnType<typeof verifierGerant>>["supabase"],
  orgId: string,
  compte: string,
  creation: string,
  saisie: Record<string, unknown>,
): Promise<ResultatCreationBien | null> {
  const { data: bien, error } = await supabase.from("biens")
    .select("id, creation_requete").eq("organization_id", orgId).eq("created_by", compte)
    .eq("creation_cle", creation).maybeSingle();
  if (error) throw error;
  if (!bien) return null;

  const { data: lots, error: erreurLots } = await supabase.from("lots").select("id")
    .eq("organization_id", orgId).eq("bien_id", bien.id).neq("etat", "archive").limit(2);
  if (erreurLots) throw erreurLots;
  // Le zonage enregistré est issu du référentiel, pas de la saisie du gérant.
  const saisieEnregistree = { ...bien.creation_requete };
  delete saisieEnregistree.zone_tendue;
  return {
    bien_id: bien.id,
    lot_unique_id: lots?.length === 1 ? lots[0].id : null,
    saisie_differente: !isDeepStrictEqual(saisieEnregistree, saisie),
  };
}

export async function creerBien(
  orgId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const valeurs = valeursDuFormulaire(formData);
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé.", valeurs };
  const base = baseEspace(orgId, role === "proprietaire_direct"); // décision D27
  const nom = String(formData.get("nom") ?? "").trim();
  const type = String(formData.get("type") ?? "");
  const adresse1 = String(formData.get("address_line1") ?? "").trim();
  const adresse2 = String(formData.get("address_line2") ?? "").trim();
  const codePostal = String(formData.get("postal_code") ?? "").trim();
  const ville = String(formData.get("city") ?? "").trim();
  const adresse = { address_line1: adresse1, postal_code: codePostal, city: ville };
  const annee = String(formData.get("annee_construction") ?? "").trim();
  const surface = String(formData.get("surface_m2") ?? "").trim();
  const pieces = String(formData.get("pieces") ?? "").trim();
  const partiesCommunes = String(formData.get("parties_communes") ?? "").trim();
  const accesTic = String(formData.get("acces_tic") ?? "").trim();

  if (!nom) return { erreur: "La référence du bien est obligatoire.", valeurs };
  if (!(type in TYPES_BIEN)) return { erreur: "Type de bien invalide.", valeurs };
  const erreurAdresse = erreurSaisieAdresseBien(adresse);
  if (erreurAdresse) return { ...erreurAdresse, valeurs };
  if (!annee || !Number.isInteger(Number(annee)) || Number(annee) < 1000 || Number(annee) > 2100) {
    return { erreur: "L’année de construction est obligatoire pour déterminer les mentions et diagnostics du logement.", valeurs };
  }
  const refusBien = verifierAnneeConstruction(Number(annee), new Date().getFullYear());
  if (refusBien) return { erreur: refusBien, valeurs };
  if (!partiesCommunes || !accesTic) {
    return { erreur: "Les parties communes et l’accès aux technologies sont obligatoires. Indiquez « Néant » si nécessaire.", valeurs };
  }
  // Questionnaire progressif : un bien divisé arrive avec sa liste de lots.
  // Le serveur transmet une seule demande atomique, incluant tous les lots.
  type LotSaisi = { nom?: string; surface?: string; pieces?: string; type_lot?: string };
  let lotsSaisis: LotSaisi[] = [];
  const lotsBrut = String(formData.get("lots") ?? "").trim();
  if (lotsBrut) {
    try {
      const parse = JSON.parse(lotsBrut);
      if (!Array.isArray(parse) || parse.some(l => !l || typeof l !== "object" || Array.isArray(l))) {
        return { erreur: "Liste des lots illisible.", valeurs };
      }
      lotsSaisis = parse as LotSaisi[];
    } catch {
      return { erreur: "Liste des lots illisible.", valeurs };
    }
  }
  if ((TYPES_NON_DECOUPABLES as readonly string[]).includes(type) && lotsSaisis.length > 1) {
    return {
      erreur: `Un bien de type « ${TYPES_BIEN[type]} » est déjà l’unité locative : il ne se découpe pas en lots.`,
      valeurs,
    };
  }
  const lotsAValider = lotsSaisis.length > 0 ? lotsSaisis : [{ surface, pieces }];
  // La surface se lit sur le texte tel que tapé (« 45,5 » vaut 45,5) : le champ est en `type="text"`, jamais
  // `type="number"` qui donne 455 à un navigateur non francophone (VER-TS-02). Illisible, elle est refusée en le disant.
  const typeParDefaut = natureLotDuBien(type);
  const lotsPourCreation = [];
  for (const lot of lotsAValider) {
    const nature = lot.type_lot || typeParDefaut;
    if (!estTypeLot(nature)) return { erreur: "Choisissez un type de lot proposé.", valeurs };
    const lue = lireDecimalFacultatif(String(lot.surface ?? ""));
    if ("erreur" in lue) return { erreur: erreurDuChamp("Surface du lot", lue.erreur), valeurs };
    const surface = lue.valeur;
    const piecesSaisies = nature === "logement" ? String(lot.pieces ?? "").trim() : "";
    const pieces = piecesSaisies ? Number(piecesSaisies) : null;
    if ((surface !== null && surface <= 0) || (pieces !== null && (!Number.isInteger(pieces) || pieces < 1))) {
      return { erreur: "Indiquez une surface positive et un nombre de pièces entier.", valeurs };
    }
    if (nature === "logement" && (surface === null || pieces === null)) {
      return { erreur: "La surface habitable et le nombre de pièces sont obligatoires pour chaque logement.", valeurs };
    }
    if (lot.nom !== undefined && typeof lot.nom !== "string") return { erreur: "Vérifiez le nom du lot.", valeurs };
    const refus = surface !== null && verifierSurface(surface, "La surface d’un lot");
    if (refus) return { erreur: refus, valeurs };
    lotsPourCreation.push({ nom: lot.nom?.trim() || null, surface_m2: surface, pieces: nature === "logement" ? pieces : null,
      ...(nature !== typeParDefaut ? { type_lot: nature } : {}) });
  }

  const creation = String(formData.get("creation_id") ?? _etat.valeurs?.creation_id ?? "");
  if (!estUuid(creation)) {
    return { erreur: "La référence de cette demande manque. Rechargez le formulaire avant de créer le bien.", valeurs };
  }
  valeurs.creation_id = creation;
  const commune = communeSaisie(formData);
  const saisie = {
    nom, type, ...adresse, address_line2: adresse2 || null, annee_construction: Number(annee),
    copropriete: formData.get("copropriete") === "on",
    parties_communes: partiesCommunes, acces_tic: accesTic, commune_insee: commune,
    lots: lotsPourCreation,
  };
  let resultat: ResultatCreationBien;
  try {
    const reprise = await lireRepriseCreationBien(supabase, orgId, user.id, creation, saisie);
    if (reprise) {
      resultat = reprise;
    } else {
      const refusAdresse = await verifierAdresseBien(adresse);
      if (refusAdresse) return { ...refusAdresse, valeurs };

      const zoneTendue = await deduireZoneTendueBien(supabase, codePostal, ville, commune);
      const { data, error } = await supabase.rpc("creer_bien_verifie", {
        p_distinct_de: formData.get("distinct_de") || null,
        p_org: orgId, p_creation: creation, p_saisie: { ...saisie, zone_tendue: zoneTendue },
      });
      if (!error && data?.doublon_id) {
        return { erreur: "Un bien de même nom existe déjà à cette adresse dans votre espace.", valeurs,
          repriseHref: `${base}/parc/${data.doublon_id}`, doublonBien: data.doublon_id };
      }
      if (error || !data?.bien_id) {
        return { erreur: `La création n’a pas pu être confirmée : ${sansJargon(error?.message ?? "réponse indisponible")}. Vos saisies sont conservées. Réessayez pour reprendre la même demande.`, valeurs };
      }
      resultat = data;
    }
  } catch {
    return { erreur: "La confirmation est indisponible. Vos saisies sont conservées. Réessayez pour reprendre la même demande.", valeurs };
  }
  const bienId = resultat.bien_id;
  const lotUniqueId = resultat.lot_unique_id;
  const destination = lotUniqueId
    ? `${base}/parc/${bienId}/lots/${lotUniqueId}${formData.get("parcours") === "1" ? "?parcours=1&etape=lot" : ""}`
    : `${base}/parc/${bienId}`;
  if (resultat.saisie_differente) {
    return { erreur: "Cette demande a déjà créé le bien avec les saisies précédentes. Vos nouvelles saisies restent dans ce formulaire. Ouvrez le dossier enregistré pour y reporter vos modifications.", valeurs, repriseHref: destination };
  }

  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");

  // Confirmation explicite pour effacer le brouillon uniquement après commit.
  if (formData.get("confirmation_creation") === "1") return { succes: "Lot enregistré.", creationConfirmeeHref: destination };
  redirect(destination);
}

export async function modifierBien(
  orgId: string,
  bienId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const nom = String(formData.get("nom") ?? "").trim();
  const annee = String(formData.get("annee_construction") ?? "").trim();
  const adresse1 = String(formData.get("address_line1") ?? "").trim();
  const codePostal = String(formData.get("postal_code") ?? "").trim();
  const ville = String(formData.get("city") ?? "").trim();
  const adresse = { address_line1: adresse1, postal_code: codePostal, city: ville };
  if (!nom) return { erreur: "La référence du bien est obligatoire.", valeurs };
  if (!annee || !Number.isInteger(Number(annee)) || Number(annee) < 1000 || Number(annee) > 2100) {
    return { erreur: "L’année de construction est obligatoire.", valeurs };
  }
  const refusBien = verifierAnneeConstruction(Number(annee), new Date().getFullYear());
  if (refusBien) return { erreur: refusBien, valeurs };

  const { data: actuel, error: erreurLecture } = await supabase.from("biens")
    .select("address_line1, postal_code, city, zone_tendue, updated_at").eq("id", bienId).eq("organization_id", orgId).maybeSingle();
  if (erreurLecture) return { erreur: "L’adresse enregistrée n’a pas pu être lue. Réessayez.", valeurs };
  if (!actuel) return { erreur: "Ce bien n’a pas pu être modifié : il est introuvable dans cet espace. Rechargez la page.", valeurs };

  const adresseModifiee = adresse1 !== actuel.address_line1.trim()
    || codePostal !== actuel.postal_code.trim() || ville !== actuel.city.trim();
  if (adresseModifiee) {
    const refusAdresse = erreurSaisieAdresseBien(adresse) ?? await verifierAdresseBien(adresse);
    if (refusAdresse) return { ...refusAdresse, valeurs };
  }
  const commune = communeSaisie(formData);
  const zonage = await deduireZoneTendueBien(supabase, codePostal, ville, commune);
  const memeCommune = actuel.postal_code.trim() === codePostal && nomCommuneNormalise(actuel.city) === nomCommuneNormalise(ville);
  const zoneTendue = zonage ?? (memeCommune ? actuel.zone_tendue : null);

  // L'adresse est verrouillée en base si un lot est loué (trigger RM-0.5.1)
  const { data: modifies, error } = await supabase
    .from("biens")
    .update({
      nom,
      ...(adresseModifiee ? adresse : {}),
      address_line2: String(formData.get("address_line2") ?? "").trim() || null,
      annee_construction: Number(annee),
      copropriete: formData.get("copropriete") === "on",
      zone_tendue: zoneTendue,
      // Commune du réseau : posée si choisie ; sinon la base garde celle déjà
      // confirmée tant qu'elle reste cohérente avec l'adresse (audit 29/09).
      ...(commune ? { commune_insee: commune } : {}),
      // Désignation du bail (art. 3 loi 89-462) — saisis en édition seulement
      parties_communes: String(formData.get("parties_communes") ?? "").trim() || null,
      acces_tic: String(formData.get("acces_tic") ?? "").trim() || null,
    })
    .eq("id", bienId)
    .eq("organization_id", orgId)
    .eq("updated_at", actuel.updated_at)
    .select("id");
  if (error) return { erreur: sansJargon(error.message), valeurs };
  if (!modifies?.length) return { erreur: "Le bien a changé entre-temps. Rechargez la page avant de réessayer.", valeurs };

  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/parc/${bienId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: "Bien mis à jour.", valeurs };
}

export async function modifierLot(
  orgId: string,
  bienId: string,
  lotId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const nom = String(formData.get("nom") ?? "").trim();
  // Tantième lu sur le texte tel que tapé (« 125,5 » vaut 125,5) : champ en `type="text"` (VER-TS-02).
  const tantiemeLu = lireDecimalFacultatif(formData.get("tantieme"));
  if ("erreur" in tantiemeLu) return { erreur: erreurDuChamp("Tantième", tantiemeLu.erreur), valeurs };
  if (!nom) return { erreur: "Le nom du lot est obligatoire.", valeurs };

  const lotLu = await supabase.from("lots").select("type_lot,identifiant_fiscal")
    .eq("id", lotId).eq("bien_id", bienId).eq("organization_id", orgId).maybeSingle();
  if (lotLu.error || !lotLu.data) return { erreur: "Ce lot n’est pas accessible.", valeurs };
  const nature = String(formData.get("type_lot") ?? lotLu.data.type_lot);
  if (!estTypeLot(nature)) return { erreur: "Choisissez un type de lot proposé.", valeurs };
  const habitation = nature === "logement";

  const fiscalSaisi = String(formData.get("identifiant_fiscal") ?? "");
  const fiscalRenseigne = fiscalSaisi.trim() !== "";
  let identifiantFiscal: string | undefined;
  if (habitation || fiscalRenseigne) {
    const fiscalLu = lireIdentifiantFiscalLogement(fiscalSaisi);
    // Une ancienne valeur identique à la base ne bloque pas la modification d'un autre champ.
    const conserverFiscal = fiscalRenseigne && ("erreur" in fiscalLu || fiscalLu.valeur !== fiscalSaisi)
      && lotLu.data.identifiant_fiscal?.trim() === fiscalSaisi.trim();
    if (!conserverFiscal) {
      if ("erreur" in fiscalLu) return { erreur: fiscalLu.erreur, champErreur: "identifiant_fiscal", valeurs };
      identifiantFiscal = fiscalLu.valeur;
    }
  }

  for (const champ of habitation ? ["description", "chauffage", "eau_chaude", "locaux_privatifs"] : []) {
    if (!String(formData.get(champ) ?? "").trim()) {
      return { erreur: "Renseignez tous les champs du logement destinés au bail. Indiquez « Néant » lorsqu’un élément ne s’applique pas.", valeurs };
    }
  }
  if (habitation && formData.has("surface_m2") && !String(formData.get("surface_m2") ?? "").trim()) {
    return { erreur: "La surface habitable est obligatoire.", champErreur: "surface_m2", valeurs };
  }
  if (habitation && formData.has("pieces") && !String(formData.get("pieces") ?? "").trim()) {
    return { erreur: "Le nombre de pièces est obligatoire.", valeurs };
  }

  // Surface, Carrez et pièces sont verrouillées en base si le lot est loué
  // (trigger RM-0.5.1) : le formulaire les désactive alors, elles sont donc
  // absentes du FormData — on ne les inclut que si elles sont soumises, pour
  // que renommer/décrire un lot loué reste possible.
  const maj: Record<string, unknown> = {
    nom,
    meuble: formData.get("meuble") === "on",
    etage: String(formData.get("etage") ?? "").trim() || null,
    description: String(formData.get("description") ?? "").trim() || null,
    tantieme: tantiemeLu.valeur,
    // Désignation du bail (art. 3 loi 89-462) : chauffage, eau chaude, accessoires
    chauffage: String(formData.get("chauffage") ?? "").trim() || null,
    eau_chaude: String(formData.get("eau_chaude") ?? "").trim() || null,
    locaux_privatifs: String(formData.get("locaux_privatifs") ?? "").trim() || null,
  };
  if (formData.has("type_lot")) maj.type_lot = nature;
  if (identifiantFiscal !== undefined) maj.identifiant_fiscal = identifiantFiscal;
  for (const champ of ["surface_m2", "surface_carrez", "pieces"] as const) {
    if (!formData.has(champ)) continue;
    if (champ === "pieces") {
      const valeur = String(formData.get(champ) ?? "").trim();
      maj[champ] = valeur ? Number(valeur) : null;
      continue;
    }
    // Les surfaces se lisent sur le texte tel que tapé (« 45,5 » vaut 45,5) : champs en `type="text"`, jamais
    // `type="number"` qui donne 455 à un navigateur non francophone (VER-TS-02).
    const estCarrez = champ === "surface_carrez";
    const nomSurface = estCarrez ? "Surface Carrez" : "Surface habitable";
    const saisie = String(formData.get(champ) ?? "").trim();
    const negative = saisie.startsWith("-");
    const lue = negative ? lireDecimal(saisie.slice(1)) : lireDecimalFacultatif(saisie);
    if ("erreur" in lue) return { erreur: erreurDuChamp(nomSurface, lue.erreur), champErreur: champ, valeurs };
    maj[champ] = lue.valeur;
    if (lue.valeur !== null) {
      // Le minimum que le champ numérique portait (min 0,01) : le serveur le dit, la base le garde aussi.
      if (negative || lue.valeur === 0) {
        return { erreur: estCarrez ? "La surface Carrez doit être positive." : "La surface doit être positive.", champErreur: champ, valeurs };
      }
      const refus = verifierSurface(lue.valeur, estCarrez ? "La surface Carrez" : "La surface habitable");
      if (refus) return { erreur: refus, champErreur: champ, valeurs };
    }
  }
  const { error } = await supabase
    .from("lots")
    .update(maj)
    .eq("id", lotId)
    .eq("organization_id", orgId);
  if (error) return { erreur: sansJargon(error.message), valeurs };

  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: "Lot mis à jour." };
}

// Machine à états (module 0) : la transition est validée en base par trigger ;
// le passage brouillon → disponible revérifie tous les blocages de location.
export async function changerEtatLot(
  orgId: string,
  bienId: string,
  lotId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const cible = String(formData.get("etat") ?? "");
  if (!(cible in ETATS_LOT)) return { erreur: "État inconnu." };

  const { error } = await supabase
    .from("lots")
    .update({ etat: cible })
    .eq("id", lotId)
    .eq("organization_id", orgId);
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  revalidatePath(`/agence/${orgId}/parc/${bienId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  revalidatePath(`/agence/${orgId}`);
  return { succes: `Lot passé en « ${ETATS_LOT[cible]} ».` };
}

// Découpage (parcours 0.3) : nouveaux lots héritant des propriétaires actifs,
// clé invalidée, lots disponibles renvoyés en brouillon — tout est fait en base.
export async function decouperBien(
  orgId: string,
  bienId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  // Un appartement ou un parking ne se découpe pas (retour recette S2)
  const { data: bien } = await supabase
    .from("biens")
    .select("type")
    .eq("id", bienId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!bien) return { erreur: "Bien introuvable." };
  if ((TYPES_NON_DECOUPABLES as readonly string[]).includes(bien.type)) {
    return {
      erreur: `Un bien de type « ${TYPES_BIEN[bien.type]} » ne se découpe pas en lots.`,
    };
  }

  const noms = formData.getAll("lot_nom").map((n) => String(n).trim());
  const surfaces = formData.getAll("lot_surface").map((s) => String(s).trim());
  const types = formData.getAll("lot_type");
  const pieces = formData.getAll("lot_pieces");
  // La surface, facultative, se lit sur le texte tel que tapé (« 45,5 » vaut 45,5) : champ en `type="text"`, jamais
  // `type="number"` qui donne 455 à un navigateur non francophone (VER-TS-02). Vide, elle reste vide pour la base.
  const lots: { nom: string; surface_m2: number | ""; type_lot?: string; pieces?: number | null }[] = [];
  for (const [i, nom] of noms.entries()) {
    if (nom.length === 0) continue;
    const lue = lireDecimalFacultatif(surfaces[i] ?? "");
    if ("erreur" in lue) return { erreur: erreurDuChamp("Surface d’un lot", lue.erreur) };
    if (lue.valeur !== null && lue.valeur <= 0) return { erreur: "La surface d’un lot doit être supérieure à zéro." };
    const nature = String(types[i] || natureLotDuBien(bien.type));
    if (!estTypeLot(nature)) return { erreur: "Choisissez un type de lot proposé." };
    const nombrePieces = String(pieces[i] ?? "").trim() ? Number(pieces[i]) : null;
    if (types.length && nature === "logement" && (lue.valeur === null || !nombrePieces || !Number.isInteger(nombrePieces) || nombrePieces < 1)) {
      return { erreur: "Indiquez la surface et les pièces de chaque logement." };
    }
    lots.push({ nom, surface_m2: lue.valeur ?? "", type_lot: nature, pieces: nature === "logement" ? nombrePieces : null });
  }
  if (lots.length === 0) return { erreur: "Renseigner au moins un lot à créer." };

  const { error } = await supabase.rpc("decouper_bien", {
    p_bien: bienId,
    p_lots: lots,
  });
  if (error) return { erreur: `Découpage impossible : ${sansJargon(error.message)}` };

  revalidatePath(`/agence/${orgId}/parc/${bienId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return {
    succes: `${lots.length} lot(s) créé(s) — la clé de répartition est à (re)valider.`,
  };
}

export async function ajouterDetention(
  orgId: string,
  bienId: string,
  lotId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  // Quote-part lue sur le texte tel que tapé (« 33,5 » vaut 33,5) : champ en `type="text"`, jamais `type="number"`
  // qui donne 335 à un navigateur non francophone (VER-TS-02). Vide, elle ne passe pas la borne ci-dessous.
  const quotePartBrute = String(formData.get("quote_part") ?? "").trim();
  const quotePartLue = quotePartBrute ? lireDecimal(quotePartBrute) : { valeur: 0 };
  if ("erreur" in quotePartLue) return { erreur: erreurDuChamp("Quote-part", quotePartLue.erreur), valeurs };
  const quotePart = quotePartLue.valeur;
  const dateDebut = String(formData.get("date_debut") ?? "");
  if (!(quotePart > 0 && quotePart <= 100)) {
    return { erreur: "La quote-part doit être comprise entre 0 et 100.", valeurs };
  }

  // Propriétaire : une personne existante, ou une fiche minimale créée à la
  // volée (les fiches complètes arrivent au S3)
  let personId = String(formData.get("person_id") ?? "");
  let personneCreee: EtatParc["personneCreee"];
  if (personId === "nouvelle") {
    // Pop-up « le propriétaire n'existe pas » (recette 08/08) : fiche créée à
    // la volée avec le rôle propriétaire mandant — mêmes règles que
    // l'assistant : nom, prénom et email obligatoires, email unique.
    const nom = String(formData.get("nouveau_nom") ?? "").trim();
    const prenom = String(formData.get("nouveau_prenom") ?? "").trim();
    const email = String(formData.get("nouveau_email") ?? "").trim();
    const dateNaissance = String(formData.get("nouveau_date_naissance") ?? "").trim();
    const communeNaissance = String(formData.get("nouveau_commune_naissance") ?? "").trim();
    const adresse = String(formData.get("nouveau_adresse") ?? "").trim();
    const codePostal = String(formData.get("nouveau_code_postal") ?? "").trim();
    const ville = String(formData.get("nouveau_ville") ?? "").trim();
    // La qualité se choisit dans la liste fermée : la déduire d'un prénom vide faisait
    // d'une SCI familiale une « Personne morale », donc un bail nu de 6 ans au lieu de 3
    // (lib/qualite-bailleur.ts). Sans choix, seule une fiche avec prénom reste une
    // personne physique, comme le veut estPersonnePhysique (audit #264, FL-04).
    const qualiteLue = normaliserQualiteBailleur(String(formData.get("nouveau_qualite") ?? "")) ?? (prenom ? "Personne physique" : null);
    if (!qualiteLue) return { erreur: "Choisissez la qualité du nouveau propriétaire (personne physique, SCI familiale, indivision, société…).", valeurs };
    if (!estQualiteBailleur(qualiteLue)) return { erreur: `Qualité inconnue : choisissez parmi ${QUALITES_BAILLEUR.join(", ")}.`, valeurs };
    if (qualiteLue === "Personne physique" && !prenom) return { erreur: "Le prénom du propriétaire est obligatoire pour une personne physique.", valeurs };
    if (!nom) return { erreur: "Le nom du nouveau propriétaire est obligatoire.", valeurs };
    if (!email) return { erreur: "L’adresse e-mail du propriétaire est obligatoire.", valeurs };
    if (!adresse || !codePostal || !ville) return { erreur: "L’adresse complète du propriétaire est obligatoire.", valeurs };
    if (prenom && (!dateNaissance || !communeNaissance)) return { erreur: "La date et la commune de naissance du propriétaire sont obligatoires.", valeurs };
    let siren: string | null = null;
    if (estBailleurSociete(qualiteLue)) {
      try { siren = lireSirenSociete(formData.get("nouveau_siren")); }
      catch { return { erreur: "Le SIREN doit comporter neuf chiffres.", valeurs }; }
      if (siren && !estCleSirenValide(siren)) return { erreur: MESSAGE_CLE_SIREN_INVALIDE, valeurs };
    }
    // Même règle que l'annuaire et l'index de la base (SCI-2, 19/11) : une société peut porter l'adresse de la
    // personne physique qui la gère ; deux fiches de même nature, jamais.
    const { data: memeEmail } = await supabase
      .from("persons")
      .select("id, qualite")
      .eq("organization_id", orgId)
      .ilike("email", motifLitteral(email))
      .is("archived_at", null);
    if (((memeEmail ?? []) as { qualite?: string | null }[]).some((p) => estBailleurSociete(p.qualite) === estBailleurSociete(qualiteLue))) {
      return {
        erreur:
          `Cette adresse e-mail est déjà portée par une fiche ${deLEspaceDeGestion(role)} — choisissez la personne existante dans la liste.`,
        valeurs,
      };
    }
    const { data: personne, error: erreurPersonne } = await supabase
      .from("persons")
      .insert({ organization_id: orgId, nom, prenom: prenom || null, email, date_naissance: dateNaissance || null, commune_naissance: communeNaissance || null, address_line1: adresse, postal_code: codePostal, city: ville, qualite: qualiteLue, ...(siren ? { siren } : {}) })
      .select("id, nom, prenom")
      .single();
    if (erreurPersonne) return { erreur: sansJargon(erreurPersonne.message), valeurs };
    personId = personne.id;
    personneCreee = personne;
    revalidatePath(`/agence/${orgId}/personnes`);
    revalidatePath(`/agence/${orgId}/personnes/${personId}`);
  }
  if (!personId) return { erreur: "Choisir un propriétaire.", valeurs };

  // La somme des quote-parts actives ≤ 100 % est garantie par trigger (RM-0.2.1)
  const { error } = await supabase.from("detentions").insert({
    lot_id: lotId,
    organization_id: orgId,
    person_id: personId,
    quote_part: quotePart,
    ...(dateDebut ? { date_debut: dateDebut } : {}),
  });
  if (error) {
    if (personneCreee) {
      revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
      revalidatePath(`/agence/${orgId}/parc/${bienId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
      return {
        erreur: `La fiche propriétaire a été créée, mais la détention n’a pas été enregistrée : ${sansJargon(error.message)} Corrigez la détention puis réessayez avec cette fiche.`,
        valeurs: { ...valeurs, person_id: personneCreee.id },
        personneCreee,
      };
    }
    return { erreur: sansJargon(error.message), valeurs };
  }

  // Les blocages « détention » s'affichent aussi sur la fiche bien, le parc et
  // le tableau de bord : mêmes chemins que changerEtatLot.
  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  revalidatePath(`/agence/${orgId}/parc/${bienId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  revalidatePath(`/agence/${orgId}`);
  return { succes: "Détention enregistrée." };
}

// Fin de détention (RM-0.2.3) : jamais de suppression, on pose date_fin —
// les rapports passés restent justes.
export async function cloreDetention(
  orgId: string,
  bienId: string,
  lotId: string,
  detentionId: string
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const aujourdhui = aujourdhuiParis();

  // Recette 08/08 : clore une détention qui n'a pas encore commencé posait
  // date_fin < date_debut — la contrainte SQL claquait en jargon. Une
  // détention future ne se clôt pas : c'est une erreur de saisie, on la
  // supprime.
  const { data: detention } = await supabase
    .from("detentions")
    .select("date_debut, date_fin")
    .eq("id", detentionId)
    .eq("organization_id", orgId)
    .maybeSingle();
  // Audit des gestes du 30/11 (P-3) : une détention qui n'est pas (ou plus) de cet espace, ou déjà close, n'est pas
  // « close » une seconde fois : la mise à jour ne toucherait aucune ligne, sans erreur de la base.
  if (!detention) return { erreur: "Cette détention est introuvable dans cet espace. Rechargez la page." };
  if (detention.date_fin) return { erreur: "Cette détention est déjà close." };
  if (detention.date_debut > aujourdhui) {
    return {
      erreur:
        "Cette détention n’a pas encore débuté : elle ne peut pas être close. " +
        "S’il s’agit d’une erreur de saisie, utilisez « Corriger » (suppression).",
    };
  }

  const { data: closes, error } = await supabase
    .from("detentions")
    .update({ date_fin: aujourdhui })
    .eq("id", detentionId)
    .eq("organization_id", orgId)
    .is("date_fin", null)
    .select("id");
  if (error) return { erreur: sansJargon(error.message) };
  // Close entre la lecture et l'écriture (second clic, autre onglet) : rien n'a été écrit par cet envoi.
  if (!closes?.length) return { erreur: "Cette détention est déjà close." };

  // Mêmes chemins que changerEtatLot : le blocage « détention » peut renaître
  // sur la fiche bien, le parc et le tableau de bord.
  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  revalidatePath(`/agence/${orgId}/parc/${bienId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  revalidatePath(`/agence/${orgId}`);
  return { succes: "Détention close." };
}

// Corriger une erreur de saisie : supprime la détention (en base, uniquement si
// le lot n'a aucun bail — sinon RM-0.2.4 : on clôt, on ne supprime pas).
export async function supprimerDetention(
  orgId: string,
  bienId: string,
  lotId: string,
  detentionId: string
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const { error } = await supabase.rpc("supprimer_detention", { p_detention: detentionId });
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: "Détention corrigée (supprimée)." };
}

// Rouvrir une détention close par erreur (clore accidentel). Garde-fou somme
// ≤ 100 % + trace horodatée en base (audit_log).
export async function rouvrirDetention(
  orgId: string,
  bienId: string,
  lotId: string,
  detentionId: string
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  // Audit des gestes du 30/11 (P-2) : « Rouvrir » sur une détention qui n'est pas close ne rouvre rien. La base n'écrit
  // plus de trace dans ce cas (20261130140000) ; l'action ne dit plus « Détention rouverte. ».
  const { data: detention } = await supabase
    .from("detentions")
    .select("date_fin")
    .eq("id", detentionId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!detention) return { erreur: "Cette détention est introuvable dans cet espace. Rechargez la page." };
  if (!detention.date_fin) return { erreur: "Cette détention est déjà ouverte : rien n’a été modifié." };

  const { error } = await supabase.rpc("rouvrir_detention", { p_detention: detentionId });
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: "Détention rouverte." };
}

export async function deposerDiagnostic(
  orgId: string,
  bienId: string,
  lotId: string | null,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const type = String(formData.get("type") ?? "");
  const realisation = String(formData.get("date_realisation") ?? "");
  const expiration = String(formData.get("date_expiration") ?? "");
  const diagnostiqueur = String(formData.get("diagnostiqueur") ?? "").trim();

  const referentiel = TYPES_DIAGNOSTIC[type];
  if (!referentiel) return { erreur: "Type de diagnostic invalide.", valeurs };
  if (!realisation) return { erreur: "La date de réalisation est obligatoire.", valeurs };
  if (referentiel.validite_mois != null && !expiration) return { erreur: "La date d’expiration de ce diagnostic est obligatoire.", valeurs };
  const erreurEcheance = erreurEcheanceDpe(type, realisation, expiration);
  if (erreurEcheance) return { erreur: erreurEcheance, valeurs };
  // DOC-07 : un CREP qui relève du plomb doit dater de moins de six ans à la signature du bail (art. R. 1334-11 du
  // code de la santé publique) : son échéance n'est plus facultative.
  if (type === "plomb" && formData.get("plomb_resultat") === "presence" && !expiration) {
    return { erreur: "Un constat qui relève du plomb vaut six ans pour la location : indiquez son échéance.", valeurs };
  }

  // Numéro du DPE : `null` (champ vide ou autre diagnostic), le numéro normalisé, ou `undefined` s'il est mal formé. Lu
  // ici, avant tout dépôt de fichier, et refusé aussitôt.
  const numeroSaisi = type === "dpe" ? String(formData.get("numero_dpe") ?? "").trim() : "";
  const numeroDpe = numeroSaisi ? normaliserNumeroDpe(numeroSaisi) ?? undefined : null;
  if (numeroDpe === undefined) return { erreur: "Le numéro du DPE compte 13 caractères : quatre chiffres, une lettre, sept chiffres, une lettre (exemple : 2669E0081199X). Laissez le champ vide si vous ne l’avez pas.", valeurs };

  // Rattachement bien OU lot selon la nature du diagnostic (RM-0.6.2) ;
  // le dépôt archive l'ancien du même type et lève seul le blocage (RM-0.8.5)
  const auLot = referentiel.niveau === "lot";
  if (auLot && !lotId) {
    return { erreur: "Ce diagnostic se rattache à un lot : le déposer depuis la fiche lot.", valeurs };
  }

  const ceNiveau = auLot ? "ce lot" : "ce bien";
  let documentId: string;
  let avertissement: string | undefined;
  let pieceReutilisee: string | null = null;
  let pieceReclassee = false;

  // X07 (PROP-11) : un diagnostic collectif (DPE d'un immeuble) vaut pour plusieurs lots avec LE MÊME rapport.
  // « Utiliser cette pièce » rattache le diagnostic de ce lot à la pièce déjà rangée : aucun nouveau dépôt,
  // aucune nouvelle fiche document. La pièce se relit sous les droits de l'utilisateur (accès par ligne) ET
  // filtrée sur l'organisation ; la base interdit en plus un diagnostic qui pointe vers la pièce d'une autre
  // organisation (clé étrangère « même organisation »).
  const pieceDemandee = String(formData.get("piece_existante") ?? "").trim();
  if (pieceDemandee) {
    const piece = estUuid(pieceDemandee) ? await lirePieceDiagnostic(supabase, orgId, pieceDemandee) : null;
    if (!piece) {
      return { erreur: "Cette pièce n’est plus disponible dans votre dossier. Choisissez à nouveau le rapport à déposer.", valeurs };
    }
    if (piece.misADisposition) return { erreur: REFUS_PIECE_PARTAGEE, valeurs };
    let dejaUtilisee = supabase
      .from("diagnostics")
      .select("id")
      .eq("organization_id", orgId)
      .eq("document_id", piece.id)
      .eq("type", type)
      .is("archived_at", null);
    dejaUtilisee = auLot ? dejaUtilisee.eq("lot_id", lotId) : dejaUtilisee.eq("bien_id", bienId);
    const { data: usages } = await dejaUtilisee.limit(1);
    if (usages && usages.length > 0) {
      return { erreur: `Cette pièce est déjà utilisée pour ${ceNiveau} : rien à ajouter.`, valeurs };
    }
    documentId = piece.id;
    pieceReutilisee = piece.titre ?? "sans titre";
    pieceReclassee = piece.type !== "diagnostic";
  } else {
    // PDF du rapport OBLIGATOIRE (arbitrage 2026-08-01) : le diagnostic est annexé
    // au bail, on exige son rapport dès le dépôt. Déposé dans la GED (type réel
    // vérifié, anti-doublon, accès tracés) et lié au diagnostic.
    const erreurDepotDirect = await resoudreDepotsFormulaire(supabase, formData);
    if (erreurDepotDirect) return { erreur: erreurDepotDirect };
    const fichier = formData.get("fichier");
    if (!(fichier instanceof File) || fichier.size === 0) {
      return { erreur: "Le rapport (PDF) du diagnostic est obligatoire : il est annexé au bail.", valeurs };
    }
    const depot = await deposerFichierGed(
      supabase,
      user,
      orgId,
      fichier,
      "diagnostic",
      `${referentiel.libelle} — ${formaterDate(realisation)}`
    );
    if (depot.erreur || !depot.documentId) {
      // Le même rapport est déjà rangé : si c'est bien un rapport de diagnostic de cette organisation, on le
      // propose (« Utiliser cette pièce pour ce lot ») au lieu de laisser l'utilisateur dans une impasse.
      const offre = depot.doublonId ? await lirePieceDiagnostic(supabase, orgId, depot.doublonId) : null;
      if (offre?.misADisposition) return { erreur: REFUS_PIECE_PARTAGEE, valeurs };
      return {
        erreur: depot.erreur ?? "Échec du dépôt du fichier.",
        valeurs,
        ...(offre ? { pieceExistante: { id: offre.id, titre: offre.titre, type: offre.type } } : {}),
      };
    }
    documentId = depot.documentId;
    avertissement = depot.avertissement;
  }

  // Classe énergétique (DPE uniquement) — sert au blocage « classe G interdite »
  const classe = String(formData.get("classe_dpe") ?? "").trim().toUpperCase();
  const classeDpe = type === "dpe" && /^[A-G]$/.test(classe) ? classe : null;

  const { error } = await supabase.from("diagnostics").insert({
    organization_id: orgId,
    bien_id: auLot ? null : bienId,
    lot_id: auLot ? lotId : null,
    type,
    date_realisation: realisation,
    date_expiration: expiration || null,
    diagnostiqueur: diagnostiqueur || null,
    document_id: documentId,
    classe_dpe: classeDpe,
    // La clé n'est écrite que si un numéro est saisi : un dépôt sans numéro ne dépend pas de la colonne.
    ...(numeroDpe ? { numero_dpe: numeroDpe } : {}),
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  for (const racine of ["agence", "espace"]) {
    revalidatePath(`/${racine}/${orgId}/parc/${bienId}`);
    if (lotId) revalidatePath(`/${racine}/${orgId}/parc/${bienId}/lots/${lotId}`);
    revalidatePath(`/${racine}/${orgId}/parc`);
    revalidatePath(`/${racine}/${orgId}/documents`);
    revalidatePath(`/${racine}/${orgId}/baux`, "layout");
  }
  if (pieceReutilisee !== null) {
    return { succes: `${referentiel.libelle} enregistré pour ${ceNiveau} avec la pièce déjà déposée (« ${pieceReutilisee} »), sans copie supplémentaire.${pieceReclassee ? " Elle est désormais classée en « Diagnostic » dans vos documents." : ""}` };
  }
  const base = `${referentiel.libelle} déposé.`;
  return { succes: avertissement ? `${base} ${avertissement}` : base };
}

// Un rapport de diagnostic vivant de CETTE organisation, relu sous les droits de l'utilisateur (un agent restreint
// ne voit pas les pièces hors de son portefeuille). `null` : introuvable, d'une autre organisation, d'un autre
// type (pièce d'identité, quittance…) ou effacé.
// DOC-02 : le même rapport d'abord rangé dans Documents en « Autre » ou « Courrier » (seuls types proposés au dépôt
// libre, avec les pièces personnelles) ou joint au bail comme annexe (« Autre ») s'utilise aussi : sinon l'anti-doublon
// le refuse sans issue. La base le reclasse en « Diagnostic » dans la transaction du diagnostic, pour qu'il suive la
// conservation des diagnostics (fin de gestion du bien) et non celle d'un document quelconque.
// Un courrier mis à disposition du locataire n'est pas proposé : reclassé, il quitterait son espace (seuls les
// quittances et courriers partagés y figurent). Le refus dit comment faire ; la base le refuse aussi
// (reclasser_rapport_diagnostic).
const TYPES_PIECE_DIAGNOSTIC = ["diagnostic", "autre", "courrier"];
const REFUS_PIECE_PARTAGEE =
  "Ce fichier est déjà dans vos documents et mis à disposition de votre locataire : le déclarer comme rapport de diagnostic le retirerait de son espace. Si c’est voulu, retirez d’abord la mise à disposition (Documents, fiche du document : « Retirer de son espace »), puis déposez-le à nouveau ici.";
async function lirePieceDiagnostic(
  supabase: Awaited<ReturnType<typeof verifierGerant>>["supabase"],
  orgId: string,
  documentId: string
): Promise<{ id: string; titre: string | null; type: string; misADisposition: boolean } | null> {
  const { data } = await supabase
    .from("documents")
    .select("id, titre, type, partage_le")
    .eq("id", documentId)
    .eq("organization_id", orgId)
    .in("type", TYPES_PIECE_DIAGNOSTIC)
    .is("purged_at", null)
    .maybeSingle();
  if (!data) return null;
  const type = data.type as string;
  return {
    id: data.id as string,
    titre: (data.titre as string | null) ?? null,
    type,
    misADisposition: type !== "diagnostic" && data.partage_le != null,
  };
}

// Pièces du lot : la vraie liste (Séjour, Chambre 1…) qui sert à générer la
// grille d'état des lieux pièce par pièce (le champ lots.pieces reste le compteur).
export async function ajouterPieceLot(
  orgId: string,
  bienId: string,
  lotId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const nom = String(formData.get("nom") ?? "").trim();
  if (!nom) return { erreur: "Le nom de la pièce est obligatoire.", valeurs };
  // La colonne `ordre` restait nulle : les pièces remontaient alors par ordre
  // alphabétique, « Chambre » avant « Entrée ». On ajoute à la suite.
  const { error } = await supabase
    .from("lot_pieces")
    .insert({ lot_id: lotId, organization_id: orgId, nom, ordre: await prochainOrdre(supabase, lotId) });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: `Pièce « ${nom} » ajoutée.` };
}

async function prochainOrdre(
  supabase: Awaited<ReturnType<typeof verifierGerant>>["supabase"],
  lotId: string
): Promise<number> {
  const { data } = await supabase
    .from("lot_pieces")
    .select("ordre")
    .eq("lot_id", lotId)
    .order("ordre", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  return ((data?.ordre as number | null) ?? -1) + 1;
}

// Proposer les pièces habituelles plutôt que la page blanche. L'agent qui doit
// tout écrire à la main saute l'étape, et la grille d'état des lieux retombe sur
// sept lignes génériques — un document qui tient mal face à une contestation.
export async function proposerPiecesLot(
  orgId: string,
  bienId: string,
  lotId: string
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const { data: lot } = await supabase
    .from("lots")
    .select("pieces")
    .eq("id", lotId)
    .eq("organization_id", orgId)
    .maybeSingle();

  const { data: existantes } = await supabase
    .from("lot_pieces")
    .select("nom")
    .eq("lot_id", lotId);
  const deja = new Set(
    ((existantes ?? []) as { nom: string }[]).map((p) => p.nom.toLocaleLowerCase("fr"))
  );

  const depart = await prochainOrdre(supabase, lotId);
  const aCreer = piecesHabituelles(lot?.pieces as number | null)
    .filter((nom) => !deja.has(nom.toLocaleLowerCase("fr")))
    .map((nom, i) => ({ lot_id: lotId, organization_id: orgId, nom, ordre: depart + i }));

  if (aCreer.length === 0)
    return { succes: "Ces pièces sont déjà là — ajustez la liste si besoin." };

  const { error } = await supabase.from("lot_pieces").insert(aCreer);
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return {
    succes: `${aCreer.length} pièces proposées. Retirez celles qui n’existent pas, ajoutez les autres.`,
  };
}

export async function supprimerPieceLot(
  orgId: string,
  bienId: string,
  lotId: string,
  pieceId: string
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const { data: retirees, error } = await supabase
    .from("lot_pieces")
    .delete()
    .eq("id", pieceId)
    .eq("organization_id", orgId)
    .select("id");
  if (error) return { erreur: sansJargon(error.message) };
  // Audit des gestes du 30/11 (P-3) : aucune ligne retirée (pièce d'un autre espace, ou déjà retirée), pas de succès.
  if (!retirees?.length) return { erreur: "Cette pièce n’a pas pu être retirée : elle n’est plus dans la liste de ce logement. Rechargez la page." };
  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: "Pièce retirée." };
}

// Informations pratiques du logement/immeuble (destinées au locataire) :
// consignes libres saisies par le gérant, une fiche par bien (upsert).
export async function enregistrerInfosPratiques(
  orgId: string,
  bienId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const champ = (nom: string) => {
    const v = String(formData.get(nom) ?? "").trim();
    return v || null;
  };
  // Audit des gestes du 30/11 (P-1) : la fiche se range sous l'espace de SON bien. Sans ce contrôle, l'identifiant du
  // bien d'un autre espace créait sa fiche sous celui-ci : le locataire de l'autre espace la lisait, et son gérant ne
  // pouvait plus enregistrer la sienne. La base le refuse aussi (clé étrangère (bien, espace), 20261130140000).
  const { data: bien, error: erreurBien } = await supabase
    .from("biens")
    .select("id")
    .eq("id", bienId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (erreurBien) return { erreur: sansJargon(erreurBien.message), valeurs };
  if (!bien) return { erreur: "Ce bien est introuvable dans cet espace. Rechargez la page.", valeurs };
  const { error } = await supabase.from("bien_infos_pratiques").upsert(
    {
      bien_id: bienId,
      organization_id: orgId,
      sortie_poubelles: champ("sortie_poubelles"),
      local_poubelles: champ("local_poubelles"),
      gardien: champ("gardien"),
      travaux: champ("travaux"),
      stationnement: champ("stationnement"),
      autres: champ("autres"),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "bien_id" }
  );
  if (error) return { erreur: sansJargon(error.message), valeurs };

  revalidatePath(`/agence/${orgId}/parc/${bienId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: "Informations pratiques enregistrées." };
}

// Clé de répartition (parcours 0.4) : validation stricte (= 100,00 exactement,
// tous les lots actifs couverts) et immuabilité assurées en base.
export async function validerCle(
  orgId: string,
  bienId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const mode = String(formData.get("mode") ?? "surface");
  const lotIds = formData.getAll("ligne_lot_id").map(String);
  const pourcentages = formData.getAll("ligne_pourcentage").map(String);
  // Chaque pourcentage est lu sur le texte tel que tapé (« 33,5 » vaut 33,5) : le champ est en `type="text"`, jamais
  // `type="number"` qui donne 335 à un navigateur non francophone (VER-TS-02). Un champ vide ou illisible est refusé,
  // plus lu « 0 » : la base valide ensuite le 100,00 exact.
  const lignes: { lot_id: string; pourcentage: number }[] = [];
  for (const [i, lot_id] of lotIds.entries()) {
    const lue = lireDecimal(pourcentages[i] ?? "");
    if ("erreur" in lue) return { erreur: erreurDuChamp("Pourcentage d’un lot", lue.erreur) };
    lignes.push({ lot_id, pourcentage: lue.valeur });
  }

  const { error } = await supabase.rpc("valider_cle_repartition", {
    p_bien: bienId,
    p_mode: mode,
    p_lignes: lignes,
    p_date_effet: String(formData.get("date_effet") || aujourdhuiParis()),
    p_categorie: String(formData.get("categorie_fourniture") ?? "") || null,
  });
  if (error) return { erreur: `Validation impossible : ${sansJargon(error.message)}` };

  revalidatePath(`/agence/${orgId}/parc/${bienId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: "Clé de répartition validée." };
}

// Liste fermée des équipements (RM-0.5.5) : le catalogue est géré par l'admin
// agence (la politique RLS refuse l'insert aux agents).
export async function ajouterEquipementCatalogue(
  orgId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const nom = String(formData.get("nom") ?? "").trim();
  if (!nom) return { erreur: "Le nom de l’équipement est obligatoire.", valeurs };

  const { error } = await supabase
    .from("equipements_catalogue")
    .insert({ organization_id: orgId, nom });
  if (error) {
    return {
      erreur:
        error.code === "23505"
          ? "Cet équipement existe déjà."
          : error.code === "42501"
            ? "Le catalogue est géré par l’admin de l’agence."
            : sansJargon(error.message),
      valeurs,
    };
  }

  revalidatePath(`/agence/${orgId}/parc`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: "Équipement ajouté au catalogue." };
}

export async function definirEquipementsLot(
  orgId: string,
  bienId: string,
  lotId: string,
  _etat: EtatParc,
  formData: FormData
): Promise<EtatParc> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const retenus = formData.getAll("equipement_id").map(String);
  // Purge + réinsertion dans une seule transaction côté base : un insert
  // refusé ne laisse plus le lot sans équipements (audit vie du bail 09/09).
  const { error } = await supabase.rpc("definir_equipements_lot", {
    p_lot: lotId,
    p_equipements: retenus,
  });
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath(`/agence/${orgId}/parc/${bienId}/lots/${lotId}`);
  revalidatePath(`/agence/${orgId}/baux`, "layout");
  return { succes: "Équipements du lot enregistrés." };
}
