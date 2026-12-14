"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sansJargon } from "@/lib/erreurs";
import { envoyerSurFacebook, RefusFacebookCertain, retrouverPostFacebook } from "@/lib/facebook";
import { santeFacebook } from "@/lib/marketing-meta";
import { etatPageFacebook, RAISON_DIFFUSION_MASQUEE } from "@/lib/diffusion-facebook";
import { journaliserSupervision, JOURNAL_A_VERIFIER } from "@/lib/journal-supervision";
import { TACHES_SQL } from "@/lib/nom-arret-supervision";
import { MARQUE } from "@/lib/marque";

// Audit console 27/09 : chaque geste sur un article (proposer, modifier, faire
// paraître, retirer, refuser, diffuser sur Facebook) laisse sa ligne au
// journal d'audit, au nom du superviseur.
const trace = (ok: boolean) => (ok ? "" : JOURNAL_A_VERIFIER);

export type EtatPublication = {
  erreur?: string;
  succes?: string;
  valeurs?: Record<string, string>;
};

// Adresse lisible d'un article : « Réviser un loyer en 2026 » → « reviser-un-
// loyer-en-2026 ». Les accents sont dépliés (NFD) puis retirés, pour que l'URL
// reste stable même si le titre est réécrit avec d'autres diacritiques.
function versSlug(titre: string): string {
  return titre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

async function garderSuperAdmin() {
  const supabase = await createClient();
  const { data: estSuperAdmin } = await supabase.rpc("is_permanent_super_admin");
  return { supabase, autorise: Boolean(estSuperAdmin) };
}

/** Remplit la file : une proposition par veine dont le mois est venu. */
export async function genererPropositions(): Promise<EtatPublication> {
  const { supabase, autorise } = await garderSuperAdmin();
  if (!autorise) return { erreur: "Accès refusé." };

  const { data, error } = await supabase.rpc("proposer_publications");
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath("/admin/publications");
  const n = Number(data ?? 0);

  // D06 : un arrêt d'urgence (« global » ou « marketing ») retient le moteur, qui rend alors 0 comme s'il n'y avait rien
  // de neuf. Zéro est donc ambigu : on lit l'arrêt avant d'affirmer que la file est à jour. Les clés sont celles que la
  // base associe à la tâche planifiée (même table de correspondance), plus « global » qui les arrête toutes.
  if (n === 0) {
    const cles = ["global", ...TACHES_SQL["propositions-publication-hebdo"].cles];
    const { data: arrets, error: erreurArrets } = await supabase
      .from("supervision_arrets")
      .select("cle")
      .eq("arrete", true)
      .in("cle", cles);
    if (erreurArrets) {
      return { erreur: "Aucune proposition n’a été ajoutée. La liste des arrêts d’urgence n’a pas pu être lue : vérifiez « Relais et arrêts » avant de conclure que la file est à jour." };
    }
    if ((arrets ?? []).length > 0) {
      return { erreur: "Un arrêt d’urgence est en cours : rien n’a été proposé. Levez l’arrêt dans « Relais et arrêts » avant de relancer la recherche de sujets." };
    }
  }

  const journal = await journaliserSupervision(supabase, "publications_proposees", { propositions: n });
  return {
    succes:
      (n === 0
        ? "Aucun nouveau sujet ce mois-ci — la file est déjà à jour."
        : `${n} nouvelle${n > 1 ? "s" : ""} proposition${n > 1 ? "s" : ""} dans la file.`) + trace(journal),
  };
}

/** Enregistre le travail d'écriture sans rien publier. */
export async function enregistrerPublication(
  id: string,
  _etat: EtatPublication,
  formData: FormData
): Promise<EtatPublication> {
  const { supabase, autorise } = await garderSuperAdmin();
  if (!autorise) return { erreur: "Accès refusé." };

  const titre = String(formData.get("titre") ?? "").trim();
  const chapo = String(formData.get("chapo") ?? "").trim();
  const corps = String(formData.get("corps") ?? "").trim();
  const seo = String(formData.get("seo_description") ?? "").trim();
  const slugSaisi = String(formData.get("slug") ?? "").trim();
  const facebookTexte = String(formData.get("facebook_texte") ?? "").trim();
  const facebookImageUrl = String(formData.get("facebook_image_url") ?? "").trim();
  const valeurs = { titre, chapo, corps, seo_description: seo, slug: slugSaisi, facebook_texte: facebookTexte, facebook_image_url: facebookImageUrl };

  if (!titre) return { erreur: "Le titre est obligatoire.", valeurs };

  // Enregistrer un article PARU le laisse en ligne (audit 25/09, C17) : le
  // bouton principal dépubliait sans le dire. « Passer en brouillon » est un
  // geste distinct, explicite.
  // SP-10 (audit Codex du 02/12/2026) : une lecture du statut en échec valait « pas paru », et la mise à jour écrivait
  // « brouillon » : l'article quittait le Journal sous « Brouillon enregistré. ». Une lecture en échec, ou un article
  // disparu, refuse désormais la sauvegarde sans rien écrire.
  const { data: actuel, error: erreurLecture } = await supabase.from("publications").select("statut, slug").eq("id", id).maybeSingle();
  if (erreurLecture) {
    return { erreur: "Le statut de l’article n’a pas pu être lu : rien n’a été enregistré et l’article garde son statut. Réessayez dans un instant.", valeurs };
  }
  if (!actuel) return { erreur: "Cet article est introuvable : il a peut-être été supprimé. Rien n’a été enregistré.", valeurs };
  const paru = actuel.statut === "publiee";
  const passerEnBrouillon = formData.get("passer_en_brouillon") === "oui";
  const statut = paru && !passerEnBrouillon ? "publiee" : "brouillon";

  // La décision ci-dessus porte sur le statut LU : la mise à jour ne vaut que s'il n'a pas changé entre-temps (parution
  // ou retrait depuis un autre onglet). Le contrôle se fait dans la requête d'écriture elle-même (ligne verrouillée).
  const { data: ecrites, error } = await supabase
    .from("publications")
    .update({
      titre,
      chapo: chapo || null,
      corps: corps || null,
      seo_description: seo || null,
      slug: slugSaisi ? versSlug(slugSaisi) : versSlug(titre),
      facebook_texte: facebookTexte || null,
      facebook_image_url: facebookImageUrl || null,
      // Une proposition qu'on commence à écrire cesse d'être une proposition.
      statut,
    })
    .eq("id", id)
    .eq("statut", actuel.statut)
    .select("id");
  if (error) return { erreur: sansJargon(error.message), valeurs };
  if (!ecrites?.length) {
    return { erreur: "Le statut de cet article vient de changer (parution ou retrait depuis un autre écran) : rien n’a été enregistré. Rechargez la page, puis enregistrez de nouveau.", valeurs };
  }

  const journal = await journaliserSupervision(supabase, "publication_modifiee", { publication: id, statut });
  revalidatePath(`/admin/publications/${id}`);
  revalidatePath("/admin/publications");
  if (paru) {
    revalidatePath("/journal");
    revalidatePath("/agence/[orgId]", "page");
    revalidatePath("/");
    if (actuel.slug) revalidatePath(`/journal/${actuel.slug}`);
  }
  return { succes: (statut === "publiee" ? "Modifications enregistrées. L’article reste en ligne." : paru ? "Article passé en brouillon : il n’est plus dans le journal." : "Brouillon enregistré.") + trace(journal) };
}

/** Diffuse sur la Page Gerimmo l'article déjà paru, une seule fois. */
export async function publierPublicationFacebook(id: string): Promise<EtatPublication> {
  const { supabase, autorise } = await garderSuperAdmin();
  if (!autorise) return { erreur: "Accès refusé." };

  const { data: article, error: erreurLecture } = await supabase
    .from("publications")
    .select("titre, chapo, slug, statut, marketing_jour, image_empreinte, facebook_texte, facebook_image_url, facebook_post_id, origine")
    .eq("id", id)
    .maybeSingle();
  if (erreurLecture || !article) return { erreur: "Article introuvable." };
  if (article.statut !== "publiee" || !article.slug) return { erreur: `Faites d’abord paraître l’article dans le Journal ${MARQUE.nom}.` };
  if (article.facebook_post_id) return { succes: "Cet article est déjà publié sur Facebook." };
  // Décision du dirigeant du 25/11/2026 : « la diffusion Facebook est masquée tant que la Page n'est pas vérifiée ».
  // L'éditeur masque « Publier sur Facebook » hors Page « Relié » ; l'action refuse aussi, avec la même lecture que
  // l'écran (etatPageFacebook de santeFacebook), avant toute réservation, ligne de journal ou envoi.
  const page = etatPageFacebook(await santeFacebook());
  if (page !== "relie") return { erreur: RAISON_DIFFUSION_MASQUEE[page] };

  let reserve = false;
  const reserver = async () => {
    const reservation = await supabase.rpc('reserver_diffusion_facebook', {p_id:id,p_automatique:false});
    if (reservation.error || reservation.data !== true) throw new Error('La diffusion est déjà engagée ou suspendue. Vérifiez son état.');
    reserve = true;
  };
  const journal = await journaliserSupervision(supabase, "publication_facebook", { publication: id });
  if (!journal) return { erreur: "La diffusion doit être consignée avant son envoi." };

  try {
    const resultat = await envoyerSurFacebook({
      id,
      titre: article.titre,
      chapo: article.chapo,
      slug: article.slug,
      facebookTexte: article.facebook_texte,
      facebookImageUrl: article.facebook_image_url,
      origine: article.origine,
      ...(article.marketing_jour ? {afficheMarketing:{empreinte:article.image_empreinte}} : {}),
    }, reserver);
    const { error } = await supabase.from("publications").update({
      facebook_post_id: resultat.post_id,
      facebook_publie_le: new Date().toISOString(),
      facebook_erreur: null,
    }).eq("id", id);
    if (error) return { erreur: `Facebook a publié, mais ${MARQUE.nom} n’a pas pu enregistrer son identifiant. N’appuyez pas une seconde fois.` };
  } catch (erreur) {
    const message = erreur instanceof Error ? erreur.message.slice(0, 500) : "La publication Facebook a échoué.";
    if (reserve) {
      const suivi = await supabase.from("publications").update({
        facebook_erreur: message,
        ...(erreur instanceof RefusFacebookCertain ? { facebook_envoi_demarre_le: null } : {}),
      }).eq("id", id).is("facebook_post_id", null);
      if (suivi.error) return { erreur: "Le statut de diffusion doit être vérifié sur la Page." };
    }
    return { erreur: message };
  }

  revalidatePath(`/admin/publications/${id}`);
  return { succes: `${MARQUE.nom} a publié l’article sur sa Page Facebook.` + trace(journal) };
}

export async function resoudreDiffusionFacebook(id: string, tentative: string, formulaire: FormData): Promise<EtatPublication> {
  const {supabase, autorise} = await garderSuperAdmin();
  if (!autorise) return {erreur:"Accès refusé."};
  const {data:a,error} = await supabase.from("publications").select("titre,chapo,slug,facebook_texte,facebook_image_url,facebook_envoi_demarre_le,origine").eq("id",id).maybeSingle();
  if (error || !a || !a.slug || a.facebook_envoi_demarre_le !== tentative) return {erreur:"La tentative a changé. Rechargez la fiche."};
  let preuve: string | null;
  try {
    preuve = await retrouverPostFacebook({id,titre:a.titre,chapo:a.chapo,slug:a.slug,facebookTexte:a.facebook_texte,facebookImageUrl:a.facebook_image_url,origine:a.origine},tentative);
  } catch { return {erreur:"La Page Facebook est inaccessible. La tentative reste en vérification."}; }
  const absence = formulaire.get("absence") === "on";
  if (!preuve && !absence) return {erreur:`Aucune preuve certaine trouvée. Vérifiez la publication sur la Page ${MARQUE.nom}.`};
  const r = await supabase.rpc("resoudre_tentative_facebook",{p_id:id,p_tentative:tentative,p_post:preuve,p_constat:String(formulaire.get("constat") ?? "").trim()});
  if (r.error || r.data !== true) return {erreur:"Résolution impossible. Vérifiez le constat, le délai de dix minutes et votre authentification."};
  revalidatePath(`/admin/publications/${id}`);
  return {succes:preuve ? "Publication confirmée sur Facebook." : "Absence consignée. Une nouvelle diffusion demande votre accord."};
}

/**
 * Fait paraître l'article. La base a le dernier mot : le déclencheur
 * publication_prete_a_paraitre refuse tant qu'un « [[à compléter : … ]] »
 * subsiste. On laisse remonter son message tel quel — il nomme le passage
 * fautif, c'est exactement ce que l'auteur a besoin de lire.
 */
export async function publierPublication(id: string): Promise<EtatPublication> {
  const { supabase, autorise } = await garderSuperAdmin();
  if (!autorise) return { erreur: "Accès refusé." };

  const { data: pub } = await supabase
    .from("publications")
    .select("titre, slug")
    .eq("id", id)
    .maybeSingle();

  const slug = pub?.slug || versSlug(pub?.titre ?? "");
  const { error } = await supabase
    .from("publications")
    .update({
      statut: "publiee",
      slug,
    })
    .eq("id", id);
  if (error) return { erreur: sansJargon(error.message) };
  const journal = await journaliserSupervision(supabase, "publication_parue", { publication: id });

  revalidatePath("/admin/publications");
  revalidatePath("/admin/brief");
  revalidatePath("/journal");
  revalidatePath("/agence/[orgId]", "page");
  revalidatePath("/");
  // La page de l'article et le plan du site sont mis en cache une heure (revalidate = 3600) : un article retiré
  // puis republié resterait sinon en 404 jusqu'à l'heure suivante (audit du 19/10, lot mineurs, b).
  if (slug) revalidatePath(`/journal/${slug}`);
  revalidatePath("/sitemap.xml");
  return { succes: "Article paru — il est en ligne dans le journal." + trace(journal) };
}

/** Retire un article déjà paru, sans le détruire (archivage, RM « archiver plutôt que supprimer »). */
export async function retirerPublication(id: string): Promise<EtatPublication> {
  const { supabase, autorise } = await garderSuperAdmin();
  if (!autorise) return { erreur: "Accès refusé." };

  const { data: actuel } = await supabase.from("publications").select("slug").eq("id", id).maybeSingle();
  const { error } = await supabase
    .from("publications")
    .update({ statut: "archivee" })
    .eq("id", id);
  if (error) return { erreur: sansJargon(error.message) };
  const journal = await journaliserSupervision(supabase, "publication_retiree", { publication: id });

  revalidatePath("/admin/publications");
  revalidatePath("/admin/brief");
  revalidatePath("/journal");
  revalidatePath("/agence/[orgId]", "page");
  revalidatePath("/");
  // Sans quoi l'article retiré reste servi (200) jusqu'à une heure par le cache de sa propre page : le 404 que rend
  // journal/[slug] (`notFound()`) ne vaut qu'une fois la page revalidée. Le plan du site le citait aussi.
  if (actuel?.slug) revalidatePath(`/journal/${actuel.slug}`);
  revalidatePath("/sitemap.xml");
  return { succes: "Article retiré du journal — il reste consultable ici." + trace(journal) };
}

/** Écarte une proposition, avec son motif : la file garde la trace du refus. */
export async function refuserPublication(
  id: string,
  _etat: EtatPublication,
  formData: FormData
): Promise<EtatPublication> {
  const { supabase, autorise } = await garderSuperAdmin();
  if (!autorise) return { erreur: "Accès refusé." };

  const motif = String(formData.get("motif") ?? "").trim();
  if (!motif) {
    return { erreur: "Dites pourquoi : le motif évite qu'on repropose la même chose." };
  }

  const { error } = await supabase
    .from("publications")
    .update({ statut: "refusee", refus_motif: motif.slice(0, 500) })
    .eq("id", id);
  if (error) return { erreur: sansJargon(error.message) };
  const journal = await journaliserSupervision(supabase, "publication_refusee", { publication: id });

  revalidatePath("/admin/publications");
  revalidatePath("/admin/brief");
  return { succes: "Proposition écartée." + trace(journal) };
}
