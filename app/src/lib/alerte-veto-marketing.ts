import { empreinteCourriel } from "./courriels-durables";
import { ArretSupervision } from "./controle-effets";
// L'ALERTE DE VETO (06/10/2026) : le superviseur voit le post la veille.
//
// Un e-mail avec l'aperçu (titre, texte Facebook, visuel, source) et un lien
// vers l'écran marketing, où vivent les quatre gestes : publier maintenant,
// modifier, reporter, refuser. Les gestes ne passent jamais par un lien
// d'e-mail : ils exigent la session du superviseur (MFA).
// La décision du point du matin est posée par ailleurs (point-du-matin.ts),
// à chaque réassemblage.

import type { SupabaseClient } from "@supabase/supabase-js";
import { envoyerEmail } from "./email";
import { adresseDuSite, ORIGINE_DEFINITIVE_SITE } from "./site";
import { formaterDateHeureLongueParis } from "./heure-paris";
import { messageFacebookDiffuse, textePrepareFacebook } from "./apercu-post-facebook";

export type ApercuPost = {
  id: string;
  titre: string;
  chapo: string | null;
  /** Adresse de l'article : sans elle, aucun message ne peut être montré (repli : le texte préparé seul). */
  slug: string | null;
  /** `publications.origine` : « ia » termine le post par la mention (lib/facebook.ts). */
  origine: "ia" | "manuel" | null;
  facebook_texte: string | null;
  facebook_image_url: string | null;
  programmee_pour: string;
  veille: boolean;
  rattrapage: boolean;
  validation_obligatoire: boolean;
};

function echapper(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Reprise du lot L4 (26/11/2026) : l'aperçu du courriel montrait le texte préparé seul. Il montre le message que la
// mission enverra (lien de l'article et, pour un article d'origine « ia », la mention), comme la fenêtre de veto de la
// console (lib/apercu-post-facebook.ts) ; sans adresse d'article, le même repli qu'elle. L'empreinte `apercu` du
// contexte ne change pas : la base la recalcule sur ces quatre champs (20261116201223_alertes_direction_et_reports.sql).
export function htmlAlerteVeto(post: ApercuPost, lienEcran: string): string {
  const quand = formaterDateHeureLongueParis(post.programmee_pour);
  const consigne = post.validation_obligatoire
    ? "La validation est obligatoire : ce post ne partira pas sans votre accord."
    : `Sans geste de votre part, il part automatiquement le ${quand}.`;
  return `
<div style="font-family:Figtree,Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f2352">
  <p style="font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#53617a;margin:0 0 8px">${post.rattrapage ? "Post préparé en rattrapage" : post.veille ? "Post de veille préparé" : "Post préparé"}</p>
  <h1 style="font-size:22px;line-height:1.25;margin:0 0 12px">${echapper(post.titre)}</h1>
  <p style="margin:0 0 16px;color:#53617a">Parution prévue le <strong>${echapper(quand)}</strong>. ${echapper(consigne)}</p>
  ${post.facebook_image_url ? `<img src="${echapper(post.facebook_image_url)}" alt="${echapper(post.titre)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border-radius:12px;margin:0 0 16px">` : ""}
  <p style="font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#53617a;margin:0 0 6px">Texte Facebook</p>
  <p style="white-space:pre-wrap;margin:0 0 16px;line-height:1.5">${echapper(messageFacebookDiffuse(post) ?? textePrepareFacebook(post))}</p>
  <p style="margin:0 0 20px">
    <a href="${echapper(lienEcran)}" style="display:inline-block;background:#2457f5;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:600">Publier maintenant, modifier, reporter ou refuser</a>
  </p>
  <p style="font-size:13px;color:#53617a;margin:0">Les gestes se font dans la console, avec votre session. Rien ne part depuis cet e-mail.</p>
</div>`;
}

/** Envoie l'alerte au superviseur permanent ; préserve les arrêts de supervision, absorbe les erreurs ordinaires. */
export async function alerterSuperviseurDuPost(db: SupabaseClient, post: ApercuPost, avantEffet?: () => Promise<void>): Promise<{ envoye: boolean; motif?: string }> {
  try {
    const { data: email, error } = await db.rpc("email_superviseur_permanent");
    if (error || typeof email !== "string" || !email) return { envoye: false, motif: "Adresse du superviseur introuvable." };
    const site = adresseDuSite() ?? ORIGINE_DEFINITIVE_SITE;
    const lien = `${site}/admin/marketing#veto`;
    await avantEffet?.();
    const res = await envoyerEmail({ circuit:"lib/alerte-veto-marketing",
      contexteMetier:{type:"alerte_direction",categorie:"veto",id:post.id,parution:post.programmee_pour,
        validation:post.validation_obligatoire,apercu:empreinteCourriel([post.titre,post.chapo,post.facebook_texte,post.facebook_image_url].map(t=>t??"").join("\u001f"))},
      avantEnvoi: avantEffet,
      to: email,
      subject: `À relire avant parution : ${post.titre.slice(0, 90)}`,
      html: htmlAlerteVeto(post, lien),
      cleIdempotence: `veto-${post.id}-${post.programmee_pour.slice(0, 16)}`,
    });
    return res.erreur ? { envoye: false, motif: res.erreur } : { envoye: true };
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    return { envoye: false, motif: e instanceof Error ? e.message : "Envoi impossible." };
  }
}
