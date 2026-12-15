import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { verifierAvantEffet } from "@/lib/controle-effets";
import { etatPageFacebook } from "@/lib/diffusion-facebook";
import { publierPhotoFacebook, promotionsFacebookEnLigne, rapprocherPhotoFacebook, mesurerPhotoFacebook, RefusPhotoFacebook } from "@/lib/facebook";
import { LANCEMENT_GRATUIT } from "@/lib/lancement";
import { santeFacebook } from "@/lib/marketing-meta";
import { configurationZohoSign } from "@/lib/zoho-sign";
import { creneauxPromotions, jourLocal, type HorairesPromotion } from "./calendrier";
import { composerPromotion, erreurTextePromotion, texteAvecLien, themeDisponible, THEMES, type GabaritPromotion } from "./contenu";
import { jpegPromotion } from "./visuel";

export type ReglagesPromotions = HorairesPromotion & { actif: boolean; direct: boolean; validation: boolean; version: number };
export type Promotion = {
  id: string; jour: string; programmee_le: string; theme: string; titre: string; texte: string; texte_groupe: string;
  gabarit: GabaritPromotion; variante_visuelle: number; gratuit: boolean; modifiee: boolean; revision: number;
  statut: "brouillon" | "prete" | "en_cours" | "publiee" | "simulee" | "a_reprendre" | "a_verifier" | "echec" | "annulee";
  valide_le: string | null; tentatives: number; reprise_le: string | null; envoi_demarre_le: string | null; message_envoye: string | null;
  facebook_post_id: string | null; publiee_le: string | null; erreur: string | null; interactions: number | null; mesure_le: string | null;
  dernier_essai_le: string | null; groupe_partage_le: string | null;
};
type Alerte = "validation" | "facebook" | "groupe";
const EDITABLES = ["brouillon", "prete", "echec", "a_reprendre"];
const MINUTE = 60_000;

export function capacitesPromotions() {
  return {
    gratuit: LANCEMENT_GRATUIT,
    // Une connexion technique seule ne prouve pas l'ouverture commerciale.
    signature: process.env.THIRA_PROMOTION_SIGNATURE === "1" && configurationZohoSign()?.environnement === "production",
  };
}

export async function lireReglagesPromotions(db: SupabaseClient) {
  const [promotions, articles] = await Promise.all([
    db.from("marketing_promotions_reglages").select("actif,direct,validation,version,jour_1,jour_2,heure_1,heure_2").eq("singleton", true).single(),
    db.from("marketing_reglages").select("jours_semaine,heure_paris,actif").eq("singleton", true).single(),
  ]);
  if (promotions.error || articles.error) throw new Error("Les horaires de communication ne sont pas disponibles.");
  return { promotions: promotions.data as ReglagesPromotions, articles: articles.data as { jours_semaine: number[]; heure_paris: number; actif: boolean } };
}

export async function lireInscriptionsPromotions(db: SupabaseClient) {
  const { data, error } = await db.rpc("compter_inscriptions_promotions");
  if (error) return null;
  return new Map(((data ?? []) as { promotion_id: string; page: number; groupe: number }[]).map(r => [r.promotion_id, { page: Number(r.page), groupe: Number(r.groupe) }]));
}

export async function historiquePromotions(db: SupabaseClient, exclure?: string) {
  const [posts, inscriptions] = await Promise.all([
    db.from("marketing_promotions").select("id,theme,texte,interactions").neq("statut", "annulee").order("programmee_le", { ascending: false }).limit(50),
    lireInscriptionsPromotions(db),
  ]);
  if (posts.error) throw new Error("L’historique des sujets ne peut pas être vérifié.");
  return (posts.data ?? []).filter(p => p.id !== exclure).map(p => ({
    ...p, inscriptions: (inscriptions?.get(p.id)?.page ?? 0) + (inscriptions?.get(p.id)?.groupe ?? 0),
  }));
}

export async function modifierPromotion(db: SupabaseClient, p: Promotion, changements: Record<string, unknown>, statuts = EDITABLES) {
  const { data, error } = await db.from("marketing_promotions").update({ ...changements, modifie_le: new Date().toISOString() })
    .eq("id", p.id).eq("revision", p.revision).in("statut", statuts).select("id").maybeSingle();
  if (error) throw new Error("La publication ne peut pas être enregistrée.");
  return Boolean(data);
}

async function alerte(db: SupabaseClient, id: string, type: Alerte) {
  const { error } = await db.from("marketing_promotions_alertes").upsert({ promotion_id: id, type }, { onConflict: "promotion_id,type", ignoreDuplicates: true });
  if (error) throw new Error("L’alerte ne peut pas être enregistrée.");
}

export async function alertesPromotionsOuvertes(db: SupabaseClient) {
  const { count } = await db.from("marketing_promotions_alertes").select("promotion_id", { head: true, count: "exact" }).is("lue_le", null);
  return count ?? 0;
}

async function cloreAlertesEnvoi(db: SupabaseClient, id: string) {
  const { error } = await db.from("marketing_promotions_alertes").update({ lue_le: new Date().toISOString() })
    .eq("promotion_id", id).in("type", ["facebook", "validation"]).is("lue_le", null);
  if (error) console.error("[promotions] Une alerte résolue doit être relue.");
}

export async function preparerPromotions(db: SupabaseClient, maintenant = new Date()) {
  const { promotions, articles } = await lireReglagesPromotions(db);
  const creneaux = creneauxPromotions(promotions, articles.jours_semaine, maintenant);
  const creneauxDuJour = creneauxPromotions(promotions, articles.jours_semaine,
    new Date(Date.parse(`${jourLocal(maintenant)}T00:00:00Z`)), 1);
  const dates = new Map([...creneauxDuJour, ...creneaux].map(c => [c.jour, c.programmee_le]));
  const { data, error } = await db.from("marketing_promotions").select("*").gte("jour", jourLocal(maintenant)).order("jour").limit(45);
  if (error) throw new Error("Le calendrier promotionnel ne peut pas être lu.");
  const existants = new Map(((data ?? []) as Promotion[]).map(p => [p.jour, p]));
  const historique = await historiquePromotions(db);
  for (const p of existants.values()) {
    if (p.tentatives > 0 || !EDITABLES.includes(p.statut)) continue;
    const date = dates.get(p.jour);
    if (!date) await modifierPromotion(db, p, { statut: "annulee", revision: p.revision + 1 });
    else if (Date.parse(date) !== Date.parse(p.programmee_le)) await modifierPromotion(db, p, { programmee_le: date, revision: p.revision + 1 });
  }
  let prepares = 0;
  for (const creneau of creneaux) {
    const p = existants.get(creneau.jour);
    if (p && (p.statut !== "annulee" || p.tentatives !== 0)) continue;
    const contenu = composerPromotion(creneau.jour, historique, capacitesPromotions());
    if (!contenu) continue;
    const id = p?.id ?? randomUUID();
    if (p) {
      if (!await modifierPromotion(db, p, { ...contenu, ...creneau, statut: "brouillon", valide_le: null, modifiee: false, revision: p.revision + 1 }, ["annulee"])) continue;
    } else {
      const { data: cree, error: e } = await db.from("marketing_promotions").upsert({ id, ...creneau, ...contenu }, { onConflict: "jour", ignoreDuplicates: true }).select("id");
      if (e) throw new Error("La préparation d’un créneau a échoué.");
      if (!cree?.length) continue;
    }
    historique.unshift({ id, theme: contenu.theme, texte: contenu.texte, inscriptions: 0, interactions: null });
    prepares++;
  }
  return prepares;
}

const ETAT_INDISPONIBLE = "La Page Facebook doit être reliée et autorisée dans les réglages.";
const ETAT_INCERTAIN = "Facebook n’a pas confirmé le résultat. Vérifiez la Page avant toute décision.";

async function echecAvantEnvoi(db: SupabaseClient, p: Promotion, raison: string) {
  const tentatives = p.tentatives + 1;
  await modifierPromotion(db, p, { tentatives, erreur: raison, statut: tentatives === 3 ? "echec" : "a_reprendre",
    reprise_le: new Date(Date.now() + 30 * MINUTE).toISOString(), revision: p.revision + 1 });
  await alerte(db, p.id, "facebook");
  return raison;
}

export async function diffuserPromotion(db: SupabaseClient, p: Promotion, reglages: ReglagesPromotions, manuel: boolean) {
  const capacites = capacitesPromotions();
  const theme = THEMES.find(t => t.id === p.theme);
  if (!EDITABLES.includes(p.statut)) return "Cette promotion est déjà traitée ou attend un rapprochement.";
  if (!theme || !themeDisponible(theme, capacites, p.jour) || p.gratuit !== capacites.gratuit || erreurTextePromotion(p.texte, capacites.gratuit) || erreurTextePromotion(p.texte_groupe, capacites.gratuit)) {
    await modifierPromotion(db, p, { statut: "echec", valide_le: null, erreur: "L’offre ou la disponibilité a changé. Régénérez le texte et vérifiez-le.", revision: p.revision + 1 });
    await alerte(db, p.id, "facebook");
    return "L’offre ou la disponibilité a changé. Régénérez le texte.";
  }
  if ((reglages.validation || p.modifiee) && !p.valide_le) {
    await alerte(db, p.id, "validation");
    return "Validation requise.";
  }
  const message = texteAvecLien(p.texte, p.id, "page");
  if (!reglages.direct || !promotionsFacebookEnLigne()) {
    const rendu = await jpegPromotion(p).catch(() => null);
    if (!rendu) return echecAvantEnvoi(db, p, "Le visuel de simulation n’a pas pu être généré.");
    if (await modifierPromotion(db, p, { statut: "simulee", message_envoye: message, erreur: null, revision: p.revision + 1 })) {
      await cloreAlertesEnvoi(db, p.id);
      await alerte(db, p.id, "groupe");
      return "Simulation enregistrée. Aucun appel de publication à Facebook.";
    }
    return "Le créneau a changé. Actualisez le calendrier.";
  }
  if (!reglages.actif || p.tentatives >= 3) return "L’envoi réel est en pause ou nécessite une décision.";
  await verifierAvantEffet(db, "marketing");
  if (etatPageFacebook(await santeFacebook()) !== "relie") return echecAvantEnvoi(db, p, ETAT_INDISPONIBLE);
  const image = await jpegPromotion(p).catch(() => null);
  if (!image) return echecAvantEnvoi(db, p, "Le visuel n’a pas pu être généré.");
  let reservee = false;
  try {
    const identifiant = await publierPhotoFacebook(message, image, async () => {
      const { data, error } = await db.rpc("reserver_promotion_facebook", {
        p_id: p.id, p_revision: p.revision, p_version: reglages.version, p_message: message, p_manuel: manuel,
      });
      if (error || data !== true) throw new Error("Réservation indisponible.");
      reservee = true;
    });
    if (!await modifierPromotion(db, p, { statut: "publiee", facebook_post_id: identifiant, publiee_le: new Date().toISOString() }, ["en_cours"])) throw new Error(ETAT_INCERTAIN);
    await cloreAlertesEnvoi(db, p.id);
    await alerte(db, p.id, "groupe");
    return "Photo publiée sur la Page Facebook.";
  } catch (e) {
    if (!reservee) return e instanceof RefusPhotoFacebook ? echecAvantEnvoi(db, p, ETAT_INDISPONIBLE) : "Le créneau a changé ou un arrêt est actif.";
    if (e instanceof RefusPhotoFacebook) {
      const reprise = e.transitoire && p.tentatives + 1 < 3;
      const erreur = reprise ? "Refus Meta temporaire. Une nouvelle tentative est programmée." : "Meta a refusé la publication. Vérifiez la Page et les autorisations.";
      await modifierPromotion(db, p, { statut: reprise ? "a_reprendre" : "echec", erreur, envoi_demarre_le: null,
        reprise_le: reprise ? new Date(Date.now() + (p.tentatives + 1) * 30 * MINUTE).toISOString() : null }, ["en_cours"]);
      await alerte(db, p.id, "facebook");
      return erreur;
    }
    await modifierPromotion(db, p, { statut: "a_verifier", erreur: ETAT_INCERTAIN }, ["en_cours"]);
    await alerte(db, p.id, "facebook");
    return ETAT_INCERTAIN;
  }
}

export async function rapprocherPromotion(db: SupabaseClient, p: Promotion) {
  if (!p.envoi_demarre_le || !p.message_envoye || !["a_verifier", "en_cours"].includes(p.statut)) return false;
  if (Date.now() - Date.parse(p.envoi_demarre_le) < 10 * MINUTE && p.statut === "en_cours") return false;
  const preuve = await rapprocherPhotoFacebook(p.message_envoye, p.envoi_demarre_le).catch(() => null);
  if (preuve) {
    if (await modifierPromotion(db, p, { statut: "publiee", facebook_post_id: preuve, publiee_le: p.envoi_demarre_le, erreur: null }, ["en_cours", "a_verifier"])) {
      await cloreAlertesEnvoi(db, p.id);
      await alerte(db, p.id, "groupe");
      return true;
    }
  } else {
    await modifierPromotion(db, p, { statut: "a_verifier", erreur: ETAT_INCERTAIN }, ["en_cours"]);
    await alerte(db, p.id, "facebook");
  }
  return false;
}

export async function traiterPromotions(db: SupabaseClient) {
  try {
    const { promotions: r, articles } = await lireReglagesPromotions(db);
    if (!r.actif) return Response.json({ preparees: 0, publiees: 0 });
    await verifierAvantEffet(db, "marketing");
    const preparees = await preparerPromotions(db);
    const maintenant = new Date();
    const { data, error } = await db.from("marketing_promotions").select("*").in("statut", ["brouillon", "prete", "a_reprendre", "en_cours", "a_verifier"])
      .lte("programmee_le", maintenant.toISOString()).order("programmee_le", { ascending: false }).limit(18);
    if (error) throw new Error("La file promotionnelle ne peut pas être lue.");
    let publiees = 0;
    let traites = 0;
    for (const p of (data ?? []) as Promotion[]) {
      if (p.statut === "en_cours" || p.statut === "a_verifier") {
        if (traites++ < 2 && await rapprocherPromotion(db, p)) publiees++;
        continue;
      }
      if (articles.jours_semaine.includes(new Date(`${p.jour}T12:00:00Z`).getUTCDay() || 7) ||
        maintenant.getTime() - Date.parse(p.programmee_le) > 24 * 60 * MINUTE) {
        await modifierPromotion(db, p, { statut: "annulee", erreur: "Créneau dépassé ou réservé aux articles.", revision: p.revision + 1 });
        continue;
      }
      if ((!p.reprise_le || Date.parse(p.reprise_le) <= maintenant.getTime()) && traites < 2) {
        traites++;
        if (await diffuserPromotion(db, p, r, false) === "Photo publiée sur la Page Facebook.") publiees++;
      }
    }
    if (r.direct && promotionsFacebookEnLigne() && !traites) {
      const hier = new Date(Date.now() - 24 * 60 * MINUTE).toISOString();
      const { data: publieesMeta } = await db.from("marketing_promotions").select("id,facebook_post_id")
        .eq("statut", "publiee").gte("publiee_le", new Date(Date.now() - 90 * 24 * 60 * MINUTE).toISOString())
        .or(`mesure_le.is.null,mesure_le.lt.${hier}`).order("mesure_le", { ascending: true, nullsFirst: true }).limit(2);
      for (const p of publieesMeta ?? []) {
        const interactions = await mesurerPhotoFacebook(p.facebook_post_id).catch(() => null);
        await db.from("marketing_promotions").update({ interactions, mesure_le: maintenant.toISOString() }).eq("id", p.id);
      }
    }
    return Response.json({ preparees, publiees });
  } catch {
    return Response.json({ erreur: "La mission promotionnelle attend une vérification." }, { status: 503 });
  }
}
