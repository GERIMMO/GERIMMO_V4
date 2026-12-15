"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { clientDeService } from "@/lib/supabase/service";
import { promotionsFacebookEnLigne } from "@/lib/facebook";
import { verifierAvantEffet } from "@/lib/controle-effets";
import { heurePromotionValide } from "@/lib/promotions/calendrier";
import { composerPromotion, erreurTextePromotion, GABARITS, tropSimilaire, UUID_PROMOTION } from "@/lib/promotions/contenu";
import { capacitesPromotions, diffuserPromotion, historiquePromotions, lireReglagesPromotions, modifierPromotion, preparerPromotions, rapprocherPromotion, type Promotion } from "@/lib/promotions/service";
import { jpegPromotion } from "@/lib/promotions/visuel";

type Etat = { erreur?: string; succes?: string };
const PAGE = "/admin/marketing/promotions";
const EDITABLES = ["brouillon", "prete", "a_reprendre", "echec"];
const JOURS = [1, 2, 3, 4, 5, 6, 7];

async function serviceAutorise() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_permanent_super_admin");
  // Seules ces actions vérifiées peuvent écrire dans la file et réserver un envoi.
  return data === true ? clientDeService() : null;
}

function retour(succes: string) {
  revalidatePath(PAGE);
  return { succes };
}

export async function reglerPromotions(_: Etat, donnees: FormData): Promise<Etat> {
  const db = await serviceAutorise();
  if (!db) return { erreur: "Supervision permanente et double vérification requises." };
  try {
    const { promotions, articles } = await lireReglagesPromotions(db);
    const jour_1 = JOURS.find(j => String(j) === donnees.get("jour_1"));
    const jour_2 = JOURS.find(j => String(j) === donnees.get("jour_2"));
    const heure_1 = String(donnees.get("heure_1") ?? ""), heure_2 = String(donnees.get("heure_2") ?? "");
    if (!jour_1 || !jour_2 || jour_1 === jour_2 || articles.jours_semaine.includes(jour_1) || articles.jours_semaine.includes(jour_2)) {
      return { erreur: "Choisissez deux jours différents parmi les jours libres du Journal." };
    }
    if (!heurePromotionValide(heure_1) || !heurePromotionValide(heure_2)) return { erreur: "Choisissez des horaires de 6 h à 22 h 55, par pas de cinq minutes." };
    const direct = donnees.get("direct") === "on";
    if (direct && (!promotionsFacebookEnLigne() || (!promotions.direct && donnees.get("confirmer") !== "on"))) {
      return { erreur: "L’envoi réel doit être confirmé depuis la version en production." };
    }
    const version = promotions.version;
    if (donnees.get("version") !== String(version)) return { erreur: "Les réglages ont changé. Actualisez la page." };
    const { data, error } = await db.from("marketing_promotions_reglages").update({
      actif: donnees.get("actif") === "on", direct, validation: donnees.get("validation") === "on",
      jour_1, jour_2, heure_1, heure_2, version: version + 1, dernier_appel_le: null, modifie_le: new Date().toISOString(),
    }).eq("singleton", true).eq("version", version).select("version").maybeSingle();
    if (error || !data) return { erreur: "Les réglages ont changé ou n’ont pas pu être enregistrés." };
    return retour("Réglages promotionnels enregistrés.");
  } catch { return { erreur: "Les réglages n’ont pas pu être vérifiés." }; }
}

export async function preparerCalendrierPromotions(_: Etat, _donnees: FormData): Promise<Etat> {
  const db = await serviceAutorise();
  if (!db) return { erreur: "Supervision permanente et double vérification requises." };
  try {
    const nombre = await preparerPromotions(db);
    return retour(nombre ? `${nombre} promotions ajoutées au calendrier.` : "Le calendrier est à jour.");
  } catch { return { erreur: "Le calendrier n’a pas pu être préparé." }; }
}

export async function gererPromotion(_: Etat, donnees: FormData): Promise<Etat> {
  const db = await serviceAutorise();
  if (!db) return { erreur: "Supervision permanente et double vérification requises." };
  const id = String(donnees.get("id") ?? "");
  const operation = donnees.get("operation");
  if (!UUID_PROMOTION.test(id)) return { erreur: "Promotion introuvable." };
  try {
    const { data, error } = await db.from("marketing_promotions").select("*").eq("id", id).maybeSingle();
    if (error || !data) return { erreur: "Promotion introuvable." };
    const p = data as Promotion;
    if (donnees.get("revision") !== String(p.revision)) return { erreur: "La promotion a changé. Actualisez la page." };
    if (operation === "partage") {
      if (!await modifierPromotion(db, p, { groupe_partage_le: new Date().toISOString(), revision: p.revision + 1 }, ["publiee", "simulee", "brouillon", "prete"])) return { erreur: "La promotion a changé." };
      await db.from("marketing_promotions_alertes").update({ lue_le: new Date().toISOString() }).eq("promotion_id", id).eq("type", "groupe");
      return retour("Partage manuel noté.");
    }
    if (operation === "rapprocher") return await rapprocherPromotion(db, p)
      ? retour("La publication a été retrouvée sur la Page.") : { erreur: "Aucune preuve positive. La réservation reste active." };
    if (!EDITABLES.includes(p.statut)) return { erreur: "Cette promotion est terminée ou attend la vérification d’un envoi." };
    const revision = p.revision + 1;
    const caps = capacitesPromotions();
    if (operation === "simuler") {
      await jpegPromotion(p);
      if (!await modifierPromotion(db, p, { dernier_essai_le: new Date().toISOString(), revision })) return { erreur: "La promotion a changé." };
      return retour("Texte et JPEG vérifiés en simulation. La programmation reste disponible.");
    }
    if (operation === "publier") {
      const { promotions } = await lireReglagesPromotions(db);
      if (!promotions.direct || !promotionsFacebookEnLigne() || donnees.get("confirmation") !== "on") return { erreur: "Confirmez l’envoi immédiat depuis la production activée." };
      await verifierAvantEffet(db, "marketing");
      const message = await diffuserPromotion(db, p, promotions, true);
      return message.startsWith("Photo publiée") ? retour(message) : { erreur: message };
    }
    let changements: Record<string, unknown> = { revision };
    if (operation === "texte") {
      const texte = String(donnees.get("texte") ?? "").trim(), texte_groupe = String(donnees.get("texte_groupe") ?? "").trim();
      const invalide = erreurTextePromotion(texte, caps.gratuit) ?? erreurTextePromotion(texte_groupe, caps.gratuit);
      if (invalide) return { erreur: invalide };
      if ((await historiquePromotions(db, p.id)).slice(0, 8).some(h => tropSimilaire(h.texte, texte))) return { erreur: "Cette version est trop proche d’une autre promotion récente." };
      changements = { ...changements, texte, texte_groupe, modifiee: true, valide_le: null, statut: "brouillon", gratuit: caps.gratuit, erreur: null, tentatives: 0 };
    } else if (operation === "regenerer") {
      const contenu = composerPromotion(p.jour, await historiquePromotions(db, p.id), caps, revision, p.theme);
      if (!contenu) return { erreur: "Aucun autre sujet suffisamment différent n’est disponible." };
      changements = { ...changements, ...contenu, modifiee: false, valide_le: null, statut: "brouillon", erreur: null, tentatives: 0 };
    } else if (operation === "visuel") {
      const gabarit = GABARITS.find(g => g === donnees.get("gabarit"));
      if (!gabarit || (gabarit === "gratuit" && !caps.gratuit)) return { erreur: "Choisissez un modèle compatible avec l’offre." };
      changements = { ...changements, gabarit, variante_visuelle: (p.variante_visuelle + 38) % 360, valide_le: null, statut: "brouillon", erreur: null };
    } else if (operation === "valider") {
      if (p.gratuit !== caps.gratuit || erreurTextePromotion(p.texte, caps.gratuit) || erreurTextePromotion(p.texte_groupe, caps.gratuit)) return { erreur: "L’offre ou le contenu a changé. Régénérez le texte avant de valider." };
      changements = { ...changements, valide_le: new Date().toISOString(), statut: "prete" };
    } else return { erreur: "Action inconnue." };
    if (!await modifierPromotion(db, p, changements)) return { erreur: "La promotion a changé pendant l’enregistrement." };
    if (operation === "valider") await db.from("marketing_promotions_alertes").update({ lue_le: new Date().toISOString() }).eq("promotion_id", id).eq("type", "validation");
    return retour("Promotion mise à jour.");
  } catch { return { erreur: "Cette action n’a pas pu être confirmée." }; }
}
