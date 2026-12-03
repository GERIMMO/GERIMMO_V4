"use server";
import { jourValide } from "@/lib/presentation-document";
import { aujourdhuiParis } from "@/lib/ged";
import { resoudreDepotsFormulaire } from "@/lib/depot-direct";


import { sansJargon } from "@/lib/erreurs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifierGerant } from "@/lib/ged-acces";
import { valeursDuFormulaire } from "@/lib/formulaires";
import { abandonnerPieceGed, deposerFichierGed, preparerFichierGed } from "@/lib/ged-depot";
import { detecterMimeReel, TAILLE_MAX_DEPOT_OCTETS } from "@/lib/file-type";
import { estUuid } from "@/lib/identifiants";
import { lireDecimal, lireDecimalFacultatif } from "@/lib/saisie-montant";
import { baseEspace } from "@/lib/racine-espace";
import { mentionsRelues } from "@/lib/edl-mentions";

// Un relevé de compteur illisible se refuse en le disant (jamais « non renseigné »). Le message existait avant la
// lecture du texte tapé : il est gardé tel quel.
const MESSAGE_RELEVE_INVALIDE = "Relevé de compteur invalide.";

export type EtatEdl = {
  compteur?: { id: string; type: string; numero: string | null; releve: number | null };
  cle?: { id: string; libelle: string; nombre: number; reference: string | null };
  erreur?: string;
  succes?: string;
  // Saisie renvoyée en erreur pour que le formulaire la repose (recette 22/08) ; pour les mentions, aussi les valeurs
  // enregistrées en cas de succès (PA-EDL-11, 02/12/2026).
  valeurs?: Record<string, string>;
};

export async function enregistrerMentionsEdl(
  orgId: string, bailId: string, edlId: string, type: "entree" | "sortie",
  _etat: EtatEdl, formData: FormData
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur, valeurs };
  if (edl.signe) return { erreur: "Cet état des lieux est signé — ses mentions sont figées." };
  const texte = (nom: string) => String(formData.get(nom) ?? "").trim();
  const personnes = texte("personnes_presentes");
  const observations = texte("observations");
  if (!personnes || !observations) return { erreur: "Les personnes présentes et les observations sont obligatoires. Indiquez « Néant » si nécessaire.", valeurs };
  const maj: Record<string, unknown> = { personnes_presentes: personnes, observations };
  const date=texte("date_edl");
  if(date){if(!jourValide(date)||date>aujourdhuiParis())return {erreur:"Vérifiez la date de l’état des lieux : aujourd’hui ou une date passée.",valeurs};maj.date_edl=date;}

  if (type === "entree") {
    const detecteur = texte("detecteur_fumee_present");
    const assurance = texte("attestation_assurance_fournie");
    const etatDetecteur = texte("detecteur_fumee_etat");
    if (!detecteur || !assurance || !etatDetecteur) return { erreur: "Le détecteur de fumée, son état et l'attestation d'assurance sont obligatoires.", valeurs };
    maj.detecteur_fumee_present = detecteur === "oui";
    maj.detecteur_fumee_etat = etatDetecteur;
    maj.attestation_assurance_fournie = assurance === "oui";
  } else {
    const adresse = texte("adresse_restitution_depot");
    if (!adresse) return { erreur: "L’adresse du nouveau domicile ou du lieu d’hébergement du locataire est obligatoire.", valeurs };
    maj.adresse_restitution_depot = adresse;
  }
  const { data: enregistres, error } = await supabase.from("etats_des_lieux").update(maj)
    .eq("id", edlId).eq("bail_id", bailId).eq("organization_id", orgId).eq("etat", "brouillon")
    .select("id, date_edl, personnes_presentes, observations, detecteur_fumee_present, detecteur_fumee_etat, attestation_assurance_fournie, adresse_restitution_depot");
  if (error) return { erreur: sansJargon(error.message), valeurs };
  // Audit des gestes du 30/11 (P-3) : un état des lieux qui n'est pas de cet espace, ou qui n'est plus en préparation,
  // n'est pas modifié, sans erreur de la base. On relit la ligne écrite : rien d'écrit, pas de « Mentions enregistrées ».
  if (!enregistres?.length) return { erreur: "Les mentions n'ont pas pu être enregistrées : cet état des lieux est introuvable ou n'est plus en préparation. Rechargez la page.", valeurs };
  // Audit Codex du 02/12/2026 (PA-EDL-11) : les deux adresses de l'écran (propriétaire sous /espace, agence sous /agence)
  // sont rafraîchies, et la réponse rend les valeurs relues dans la ligne écrite : le formulaire, remis à zéro par React
  // après l'action, les affiche aussitôt, sélecteurs compris, sans attendre ni exiger un rechargement.
  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  revalidatePath(`/espace/${orgId}/baux/${bailId}/edl/${edlId}`);
  return { succes: "Mentions du document enregistrées.", valeurs: mentionsRelues(enregistres[0], type) };
}

// Créer un EDL (entrée ou sortie) pour un bail, puis générer sa grille.
export async function creerEdl(
  orgId: string,
  bailId: string,
  _etat: EtatEdl,
  formData: FormData
): Promise<EtatEdl> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const type = String(formData.get("type") ?? "entree");
  // Un EDL de sortie se prépare pendant le préavis (audit vie du bail 09/09) :
  // avant, il figeait un bail encore actif.
  if (type === "sortie") {
    const { data: bail } = await supabase
      .from("baux")
      .select("etat")
      .eq("id", bailId)
      .eq("organization_id", orgId)
      .maybeSingle();
    if (bail?.etat !== "preavis") {
      return {
        erreur:
          "Un état des lieux de sortie se prépare pendant le préavis — enregistrez d'abord le congé.",
      };
    }
  }
  const { data, error } = await supabase
    .from("etats_des_lieux")
    .insert({ organization_id: orgId, bail_id: bailId, type })
    .select("id")
    .single();
  if (error) return { erreur: `Création impossible : ${sansJargon(error.message)}` };

  const { error: erreurGrille } = await supabase.rpc("generer_grille_edl", { p_edl: data.id });
  if (erreurGrille) return { erreur: sansJargon(erreurGrille.message) };

  // Décision D27 : la grille du propriétaire direct s'ouvre sous /espace/<id>.
  redirect(`${baseEspace(orgId, role === "proprietaire_direct")}/baux/${bailId}/edl/${data.id}`);
}

// Régénérer la grille d'un EDL non signé depuis les pièces du lot (recette
// 22/08, scénario 4.5.3 : l'EDL créé avant la déclaration des pièces restait
// sur la grille générique — la RPC savait régénérer, aucun écran ne l'appelait).
export async function regenererGrilleEdl(
  orgId: string,
  bailId: string,
  edlId: string,
  _etat: EtatEdl,
  _formData: FormData
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  // Le refus d'un EDL signé reste celui de la base (« La grille ne se régénère pas sur un EDL signé ») : seul le
  // rattachement au bail de l'adresse est vérifié ici.
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur };

  const { data: nombre, error } = await supabase.rpc("generer_grille_edl", { p_edl: edlId });
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  return { succes: `Grille régénérée depuis les pièces du lot (${nombre} lignes).` };
}

// Enregistrer toute la grille (état + commentaire par ligne) tant que non
// signé. Si le formulaire porte `signer`, la signature suit l'enregistrement
// dans la même action (recette 21/08 : il fallait cliquer « Enregistrer »
// puis « Signer » — sinon la signature lisait la base non modifiée et
// refusait, sans que rien ne le dise).
export async function majGrilleEdl(
  orgId: string,
  bailId: string,
  edlId: string,
  _etat: EtatEdl,
  formData: FormData
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur };

  const { data: lignes, error: erreurLecture } = await supabase
    .from("edl_lignes")
    .select("id")
    .eq("edl_id", edlId)
    .eq("organization_id", orgId);

  // Une lecture manquée ne doit pas être transformée en sauvegarde vide,
  // ni laisser une signature porter sur l'ancienne grille enregistrée.
  if (erreurLecture)
    return { erreur: "Impossible de lire la grille. Votre saisie n’a pas été enregistrée ; réessayez." };
  if (!lignes?.length)
    return { erreur: "Grille vide ou inaccessible : générez-la avant de l’enregistrer." };
  if (lignes.some((l) => !formData.has(`etat_${l.id}`)))
    return { erreur: "La grille a changé depuis l’ouverture. Rechargez la page pour retrouver toutes les lignes avant de l’enregistrer." };

  const p_lignes = lignes.map((l) => {
    const etat = String(formData.get(`etat_${l.id}`) ?? "");
    const commentaire = String(formData.get(`commentaire_${l.id}`) ?? "").trim();
    return { id: l.id, etat: etat || null, commentaire: commentaire || null };
  });
  const signer = Boolean(formData.get("signer"));

  if (signer) {
    const { data: edl, error: erreurMentions } = await supabase
      .from("etats_des_lieux")
      .select("type, personnes_presentes, detecteur_fumee_present, detecteur_fumee_etat, attestation_assurance_fournie, adresse_restitution_depot, observations")
      .eq("id", edlId)
      .eq("organization_id", orgId)
      .maybeSingle();
    if (erreurMentions || !edl)
      return { erreur: "Impossible de vérifier les mentions obligatoires avant la signature." };
    const communsComplets = Boolean(edl.personnes_presentes?.trim() && edl.observations?.trim());
    const specifiquesComplets =
      edl.type === "entree"
        ? edl.detecteur_fumee_present !== null &&
          Boolean(edl.detecteur_fumee_etat?.trim()) &&
          edl.attestation_assurance_fournie !== null
        : Boolean(edl.adresse_restitution_depot?.trim());
    if (!communsComplets || !specifiquesComplets)
      return {
        erreur:
          "Complétez et enregistrez d’abord les mentions du document avant de signer l’état des lieux.",
      };
  }

  if (signer) {
    // Audit gestion du 29/09 : un clic de l'agent ne vaut pas signature. L'EDL
    // se fige sur PREUVE — l'état des lieux signé par les parties (art. 3-2
    // loi 89-462), ou le constat du commissaire de justice. La pièce monte
    // au Storage, sa fiche naît dans la transaction de la signature.
    const mode = String(formData.get("mode_signature") ?? "");
    if (mode !== "pdf_signe" && mode !== "constat_commissaire")
      return { erreur: "Indiquez la preuve de signature : état des lieux signé par les parties, ou constat de commissaire de justice." };
    const erreurDepotDirect = await resoudreDepotsFormulaire(supabase, formData);
    if (erreurDepotDirect) return { erreur: erreurDepotDirect };
    const fichier = formData.get("preuve_signature");
    if (!(fichier instanceof File) || fichier.size === 0)
      return { erreur: "Déposez l’état des lieux signé par les deux parties (ou le constat du commissaire de justice) : sans cette preuve, il ne peut pas être figé." };
    const prep = await preparerFichierGed(supabase, orgId, fichier);
    if (prep.erreur || !prep.fichier) return { erreur: prep.erreur ?? "Échec du dépôt de la preuve de signature." };
    const piece = prep.fichier;
    const { error: erreurSignature } = await supabase.rpc("enregistrer_grille_edl_avec_preuve", {
      p_edl: edlId,
      p_lignes,
      p_mode: mode,
      p_storage_path: piece.chemin,
      p_mime: piece.mime,
      p_taille: piece.taille,
      p_empreinte: piece.empreinte,
    });
    if (erreurSignature) {
      await abandonnerPieceGed(supabase, piece);
      return { erreur: sansJargon(erreurSignature.message) };
    }
    revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
    revalidatePath(`/agence/${orgId}/baux/${bailId}`);
    const base = "État des lieux signé — il est figé, avec sa preuve de signature.";
    return { succes: prep.avertissement ? `${base} ${prep.avertissement}` : base };
  }

  const { error } = await supabase.rpc("enregistrer_grille_edl", {
    p_edl: edlId,
    p_lignes,
    p_signer: false,
  });
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  return { succes: "Grille enregistrée." };
}

// Relevés et clés partent ensemble. Une lecture indisponible ne doit jamais
// transformer une partie de la saisie en tableau vide annoncé enregistré.
export async function enregistrerAnnexesEdl(
  orgId: string,
  bailId: string,
  edlId: string,
  _etat: EtatEdl,
  formData: FormData
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  // Le refus d'un EDL signé reste celui de enregistrer_annexes_edl : seul le rattachement au bail est vérifié ici.
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur, valeurs };
  const [compteurs, cles] = await Promise.all([
    supabase.from("edl_compteurs").select("id").eq("edl_id", edlId).eq("organization_id", orgId),
    supabase.from("edl_cles").select("id").eq("edl_id", edlId).eq("organization_id", orgId),
  ]);
  if (compteurs.error || cles.error) return {
    erreur: "Impossible de lire les relevés et les clés. Votre saisie n’a pas été enregistrée ; réessayez.",
    valeurs,
  };

  // Une ligne absente de ce formulaire a pu être ajoutée depuis son ouverture.
  // On ne la touche pas. Un relevé présent mais vidé conserve le sens NULL.
  const p_compteurs: { id: string; releve: number | null }[] = [];
  for (const l of compteurs.data ?? []) {
    if (!formData.has(`releve_${l.id}`)) continue;
    const brut = String(formData.get(`releve_${l.id}`) ?? "").trim();
    if (brut === "") {
      p_compteurs.push({ id: l.id, releve: null });
      continue;
    }
    // Lu sur le texte tel que tapé (« 1234,5 » vaut 1234,5) : champ en `type="text"`, jamais `type="number"` qui
    // donne 12345 à un navigateur non francophone (VER-TS-02).
    const lu = lireDecimal(brut);
    if ("erreur" in lu) return { erreur: MESSAGE_RELEVE_INVALIDE, valeurs };
    p_compteurs.push({ id: l.id, releve: lu.valeur });
  }

  // Une clé laissée sans nombre ne signifie pas zéro clé rendue : la ligne
  // reste inchangée. Son retrait demeure un geste distinct.
  const p_cles: { id: string; nombre: number }[] = [];
  for (const l of cles.data ?? []) {
    const brut = String(formData.get(`nombre_${l.id}`) ?? "").trim();
    if (brut === "") continue;
    const valeur = Number(brut);
    if (!Number.isFinite(valeur) || valeur < 0) return { erreur: "Nombre de clés invalide.", valeurs };
    p_cles.push({ id: l.id, nombre: Math.floor(valeur) });
  }

  const { error } = await supabase.rpc("enregistrer_annexes_edl", { p_edl: edlId, p_compteurs, p_cles });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  return { succes: "Relevés enregistrés." };
}

// PA-EDL-02 (audit Codex du 02/12/2026) : l'état des lieux désigné par l'adresse doit appartenir AU BAIL de l'adresse,
// dans cet espace. Sans cette garde, `/baux/B/edl/A` écrivait dans l'état des lieux A en le présentant sous le bail B, et
// la photo d'un élément de A était rattachée, dans les documents, au bail B. Chaque geste de l'écran passe par ici AVANT
// toute écriture : les identifiants de parent reçus de l'adresse ne sont jamais crus sur parole.
//
// Un EDL signé est figé : compteurs et clés compris (revue 23/08 — seules les lignes étaient verrouillées ; un onglet
// resté ouvert pouvait encore écrire). Le trigger en base est la vraie garde, l'état rendu ici donne un message propre.
// Une lecture en échec refuse le geste : elle ne vaut ni « non signé », ni « introuvable ».
const MSG_EDL_HORS_BAIL = "Cet état des lieux n’appartient pas à ce bail. Rien n’a été enregistré : rouvrez-le depuis la fiche de son bail.";
async function edlDuBail(
  supabase: Awaited<ReturnType<typeof verifierGerant>>["supabase"],
  orgId: string,
  bailId: string,
  edlId: string
): Promise<{ signe: boolean } | { erreur: string }> {
  if (!estUuid(edlId) || !estUuid(bailId)) return { erreur: MSG_EDL_HORS_BAIL };
  const { data, error } = await supabase
    .from("etats_des_lieux")
    .select("etat")
    .eq("id", edlId)
    .eq("bail_id", bailId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error) return { erreur: "L’état des lieux n’a pas pu être vérifié. Rien n’a été enregistré ; réessayez." };
  if (!data) return { erreur: MSG_EDL_HORS_BAIL };
  return { signe: data.etat === "signe" };
}
const MSG_EDL_FIGE = "Cet état des lieux est signé — il est figé, compteurs et clés compris.";

// Relevés de compteurs de l'EDL (eau, gaz, électricité).
export async function ajouterCompteur(
  orgId: string,
  bailId: string,
  edlId: string,
  _etat: EtatEdl,
  formData: FormData
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur, valeurs };
  if (edl.signe) return { erreur: MSG_EDL_FIGE };
  const type = String(formData.get("type") ?? "").trim();
  if (!type) return { erreur: "Choisissez le type de compteur.", valeurs };
  const numero = String(formData.get("numero") ?? "").trim() || null;
  // Relevé facultatif, lu sur le texte tel que tapé (« 1234,5 » vaut 1234,5) : champ en `type="text"` (VER-TS-02).
  const releveLu = lireDecimalFacultatif(formData.get("releve"));
  if ("erreur" in releveLu) return { erreur: MESSAGE_RELEVE_INVALIDE, valeurs };
  const compteur = { id: crypto.randomUUID(), type, numero, releve: releveLu.valeur };
  const { error } = await supabase.from("edl_compteurs").insert({
    ...compteur, edl_id: edlId, organization_id: orgId,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  return { succes: "Relevé de compteur ajouté.", compteur };
}

export async function supprimerCompteur(
  orgId: string,
  bailId: string,
  edlId: string,
  compteurId: string
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur };
  if (edl.signe) return { erreur: MSG_EDL_FIGE };
  // Le relevé doit être de CET état des lieux (PA-EDL-02) : celui d'un autre EDL du même bail ne se retire pas d'ici.
  const { data: retires, error } = await supabase
    .from("edl_compteurs")
    .delete()
    .eq("id", compteurId)
    .eq("edl_id", edlId)
    .eq("organization_id", orgId)
    .select("id");
  if (error) return { erreur: sansJargon(error.message) };
  // Audit des gestes du 30/11 (P-3) : aucune ligne retirée (relevé d'un autre espace, ou déjà retiré), pas de succès.
  if (!retires?.length) return { erreur: "Ce relevé n'a pas pu être retiré : il n'est plus dans cet état des lieux. Rechargez la page." };
  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  return { succes: "Relevé retiré." };
}

// Clés / badges remis (et restitution en sortie).
export async function ajouterCle(
  orgId: string,
  bailId: string,
  edlId: string,
  _etat: EtatEdl,
  formData: FormData
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur, valeurs };
  if (edl.signe) return { erreur: MSG_EDL_FIGE };
  const libelle = String(formData.get("libelle") ?? "").trim();
  if (!libelle) return { erreur: "Précisez le type de clé.", valeurs };
  const nombre = Math.max(0, Math.floor(Number(formData.get("nombre") ?? 1)) || 0);
  const reference = String(formData.get("reference") ?? "").trim() || null;
  const cle = { id: crypto.randomUUID(), libelle, nombre, reference };
  const { error } = await supabase.from("edl_cles").insert({
    ...cle, edl_id: edlId, organization_id: orgId,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  return { succes: "Clé ajoutée.", cle };
}

export async function supprimerCle(
  orgId: string,
  bailId: string,
  edlId: string,
  cleId: string
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur };
  if (edl.signe) return { erreur: MSG_EDL_FIGE };
  // La clé doit être de CET état des lieux (PA-EDL-02).
  const { data: retirees, error } = await supabase
    .from("edl_cles")
    .delete()
    .eq("id", cleId)
    .eq("edl_id", edlId)
    .eq("organization_id", orgId)
    .select("id");
  if (error) return { erreur: sansJargon(error.message) };
  // Audit des gestes du 30/11 (P-3) : aucune ligne retirée (clé d'un autre espace, ou déjà retirée), pas de succès.
  if (!retirees?.length) return { erreur: "Cette clé n'a pas pu être retirée : elle n'est plus dans cet état des lieux. Rechargez la page." };
  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  return { succes: "Clé retirée." };
}

// ── Photos de la grille (audit palier 1 du 22/11/2026, P2-01) ────────────────────────────────────────────────────────
// Une photo par élément, tant que l'état des lieux n'est pas signé. La photo est un document de l'espace (type
// « autre », rattaché au bail) ; la ligne ne garde que son identifiant. Le déclencheur `edl_lignes_fige_trg` fige la
// photo avec la ligne à la signature ; la clé étrangère refuse le document d'un autre espace.

async function ligneDeLEdl(
  supabase: Awaited<ReturnType<typeof verifierGerant>>["supabase"],
  orgId: string,
  edlId: string,
  ligneId: string
): Promise<{ id: string; libelle: string; piece: string | null; photo_document_id: string | null } | null> {
  if (!estUuid(ligneId) || !estUuid(edlId)) return null;
  const { data } = await supabase
    .from("edl_lignes")
    .select("id, libelle, piece, photo_document_id")
    .eq("id", ligneId)
    .eq("edl_id", edlId)
    .eq("organization_id", orgId)
    .maybeSingle();
  return (data as { id: string; libelle: string; piece: string | null; photo_document_id: string | null } | null) ?? null;
}

export async function joindrePhotoLigneEdl(
  orgId: string,
  bailId: string,
  edlId: string,
  ligneId: string,
  formData: FormData
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  // La photo est rattachée au bail de l'adresse : il doit être celui de l'état des lieux (PA-EDL-02).
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur };
  if (edl.signe) return { erreur: "Cet état des lieux est signé — ses photos sont figées." };
  const ligne = await ligneDeLEdl(supabase, orgId, edlId, ligneId);
  if (!ligne) return { erreur: "Élément introuvable dans cet état des lieux. Rechargez la page." };

  const fichier = formData.get("photo");
  if (!(fichier instanceof File) || fichier.size === 0) return { erreur: "Choisissez une photo." };
  if (fichier.size > TAILLE_MAX_DEPOT_OCTETS) return { erreur: `Photo trop lourde (${TAILLE_MAX_DEPOT_OCTETS / 1024 / 1024} Mo maximum).` };
  const mime = detecterMimeReel(new Uint8Array(await fichier.arrayBuffer()));
  if (mime !== "image/jpeg" && mime !== "image/png") return { erreur: "Une photo doit être une image JPEG ou PNG." };

  // Essai à blanc avant tout dépôt : on réécrit la valeur actuelle. La base refuse ici ce qu'elle refuserait après
  // (circuit de signature en cours, état des lieux signé entre-temps, espace fermé) : aucun fichier n'est déposé pour rien.
  const { data: essai, error: refus } = await supabase
    .from("edl_lignes")
    .update({ photo_document_id: ligne.photo_document_id })
    .eq("id", ligne.id)
    .eq("edl_id", edlId)
    .eq("organization_id", orgId)
    .select("id");
  if (refus) return { erreur: sansJargon(refus.message) };
  if (!essai?.length) return { erreur: "Vous ne pouvez pas modifier cet état des lieux." };

  const titre = `Photo d’état des lieux — ${ligne.piece ? `${ligne.piece} — ` : ""}${ligne.libelle}`.slice(0, 200);
  const depot = await deposerFichierGed(supabase, user, orgId, fichier, "autre", titre);
  // La même image déjà déposée dans l'espace : on rattache la pièce existante plutôt que d'en créer une seconde.
  const documentId = depot.documentId ?? depot.doublonId;
  if (!documentId) return { erreur: depot.erreur ?? "La photo n’a pas pu être déposée." };

  const { error: erreurLien } = await supabase.from("document_liens").upsert(
    { document_id: documentId, organization_id: orgId, entite: "bail", entite_id: bailId },
    { onConflict: "document_id,entite,entite_id", ignoreDuplicates: true }
  );
  if (erreurLien) return { erreur: "La photo est déposée dans Documents, mais son rattachement au bail a échoué. Réessayez." };

  const { data: maj, error } = await supabase
    .from("edl_lignes")
    .update({ photo_document_id: documentId })
    .eq("id", ligne.id)
    .eq("edl_id", edlId)
    .eq("organization_id", orgId)
    .select("id");
  if (error) return { erreur: sansJargon(error.message) };
  if (!maj?.length) return { erreur: "La photo n’a pas pu être rattachée à cet élément. Rechargez la page." };

  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  return { succes: ligne.photo_document_id ? "Photo remplacée." : "Photo ajoutée." };
}

export async function retirerPhotoLigneEdl(
  orgId: string,
  bailId: string,
  edlId: string,
  ligneId: string
): Promise<EtatEdl> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  // La photo est rattachée au bail de l'adresse : il doit être celui de l'état des lieux (PA-EDL-02).
  const edl = await edlDuBail(supabase, orgId, bailId, edlId);
  if ("erreur" in edl) return { erreur: edl.erreur };
  if (edl.signe) return { erreur: "Cet état des lieux est signé — ses photos sont figées." };
  const ligne = await ligneDeLEdl(supabase, orgId, edlId, ligneId);
  if (!ligne) return { erreur: "Élément introuvable dans cet état des lieux. Rechargez la page." };
  if (!ligne.photo_document_id) return { succes: "Aucune photo sur cet élément." };
  const { error } = await supabase
    .from("edl_lignes")
    .update({ photo_document_id: null })
    .eq("id", ligne.id)
    .eq("edl_id", edlId)
    .eq("organization_id", orgId);
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/baux/${bailId}/edl/${edlId}`);
  // La fiche d'un document ne se supprime pas : la photo reste dans les documents du bail, elle ne figure plus à l'état des lieux.
  return { succes: "Photo retirée de l’état des lieux. Le fichier reste dans les documents du bail." };
}
