import { adresseDuSite, estOrigineProductionAdmise, ORIGINE_DEFINITIVE_SITE, ORIGINES_PRODUCTION_ADMISES } from "@/lib/site";
import { MENTION_IA_ARTICLE, type OrigineArticle } from "@/components/mention-ia-article";
import { MARQUE } from "./marque";

export class RefusFacebookCertain extends Error {}

export type PublicationFacebook = {
  id?: string;
  post_id?: string;
};

export type ArticleFacebook = {
  id?: string;
  titre: string;
  chapo: string | null;
  slug: string;
  facebookTexte: string | null;
  facebookImageUrl: string | null;
  /** `publications.origine` : le post d'un article d'origine « ia » se termine par la mention (reprise du 24/11, M3). */
  origine: OrigineArticle;
  afficheMarketing?: {empreinte:string|null};
};

export function texteFacebook(article: ArticleFacebook): string {
  return texteFacebookPourLeSite(article, adresseDuSite() ?? ORIGINE_DEFINITIVE_SITE);
}

function texteFacebookPourLeSite(article: ArticleFacebook, site: string): string {
  const url = `${site}/journal/${article.slug}${article.id ? "#gerimmo-" + encodeURIComponent(article.id) : ""}`;
  const introduction = article.facebookTexte?.trim() ||
    `${article.titre}\n\n${article.chapo?.trim() || `Un nouvel article du Journal ${MARQUE.nom}.`}`;
  // Reprise du 24/11/2026 (M3) : un post est une publication à part entière, lue sans ouvrir l'article. Celui d'un
  // article rédigé avec l'aide de l'IA se termine donc par la même mention que l'article ; un article écrit à la main, non.
  const mention = article.origine === "ia" ? `\n\n${MENTION_IA_ARTICLE}` : "";
  const pied = `\n\nLire l’article : ${url}${mention}`;
  if (pied.length > 5000) throw new Error("Lien de publication trop long.");
  return introduction.slice(0, 5000 - pied.length).replace(/[\uD800-\uDBFF]$/, "") + pied;
}

function baseGraph(): string {
  const version = process.env.META_GRAPH_API_VERSION?.trim();
  return version
    ? `https://graph.facebook.com/${version.replace(/^\/+/, "")}`
    : "https://graph.facebook.com";
}

export function messageMetaLisible(erreur: unknown, defaut = "Meta n’a pas accepté la demande."): string {
  const brut = erreur instanceof Error
    ? erreur.message
    : erreur && typeof erreur === "object"
      ? (erreur as { error?: { message?: string } }).error?.message
      : typeof erreur === "string" ? erreur : "";
  const message = brut?.trim() ?? "";
  if (/ads_management|ads_read|ad account owner/i.test(message)) {
    return `Le compte est relié, mais les autorisations Meta Ads restent à accorder à ${MARQUE.nom} dans Meta Business.`;
  }
  if (/access token|oauth|session has expired|invalid token/i.test(message)) {
    return `L’autorisation Meta a expiré ou n’est plus valide. Renouvelez la connexion de ${MARQUE.nom} dans Meta Business.`;
  }
  if (/permission|permissions error/i.test(message)) {
    return `Meta refuse encore cette action : vérifiez les autorisations accordées à ${MARQUE.nom} dans Meta Business.`;
  }
  return message && !/^\(#?\d+\)/.test(message) ? message : defaut;
}

function messageMeta(erreur: unknown): string {
  return messageMetaLisible(erreur, "Meta n’a pas accepté la publication.");
}

async function jetonPourLaPage(pageId: string, jeton: string): Promise<string> {
  // Un jeton d'utilisateur système Meta lit correctement la Page mais doit être
  // échangé contre son jeton de Page avant d'écrire. Si l'environnement porte
  // déjà un jeton de Page, l'appel peut ne rien retourner : on le conserve.
  try {
    const url = new URL(`${baseGraph()}/me/accounts`);
    url.searchParams.set("fields", "id,access_token");
    url.searchParams.set("access_token", jeton);
    const reponse = await fetch(url, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (!reponse.ok) return jeton;
    const resultat = await reponse.json() as { data?: Array<{ id?: string; access_token?: string }> };
    return resultat.data?.find((p) => p.id === pageId)?.access_token?.trim() || jeton;
  } catch {
    return jeton;
  }
}

export class RefusPhotoFacebook extends Error {
  constructor(public readonly transitoire: boolean) { super("Meta a explicitement refusé la photo."); }
}

/** Une préproduction et un poste local ne peuvent jamais faire ce POST. */
export function promotionsFacebookEnLigne(env: NodeJS.ProcessEnv = process.env) {
  return env.VERCEL === "1" && env.VERCEL_ENV === "production" && env.GERIMMO_MODE === "commercial" &&
    env.NEXT_PUBLIC_SITE_URL === ORIGINE_DEFINITIVE_SITE && env.GERIMMO_PREPRODUCTION_VALIDEE !== "1" &&
    env.GERIMMO_PILOTE_LIMITE !== "true";
}

export async function publierPhotoFacebook(message: string, image: Uint8Array, avantEffet: () => Promise<void>): Promise<string> {
  if (!promotionsFacebookEnLigne()) throw new RefusPhotoFacebook(false);
  const page = process.env.META_FACEBOOK_PAGE_ID?.trim();
  const secret = process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
  if (!page || !secret || !/^\d+$/.test(page) || image.length > 9_000_000) throw new RefusPhotoFacebook(false);
  const jeton = await jetonPourLaPage(page, secret);
  const body = new FormData();
  body.set("source", new Blob([new Uint8Array(image)], { type: "image/jpeg" }), "thira.jpg");
  body.set("caption", message);
  body.set("published", "true");
  await avantEffet();
  const reponse = await fetch(`${baseGraph()}/${page}/photos`, {
    method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body, redirect: "error", signal: AbortSignal.timeout(30_000),
  });
  const resultat = await reponse.json().catch(() => null) as { post_id?: string; error?: { code?: number } } | null;
  const code = resultat?.error?.code ?? 0;
  const retentable = [4, 17, 32, 613].includes(code);
  if (!reponse.ok && reponse.status < 500 && (retentable || [100, 190, 200, 324, 368].includes(code))) {
    throw new RefusPhotoFacebook(retentable);
  }
  if (!reponse.ok || !resultat?.post_id?.startsWith(page + "_")) throw new Error("La confirmation de la publication reste à rapprocher.");
  return resultat.post_id;
}

export async function rapprocherPhotoFacebook(message: string, depuis: string) {
  const page = process.env.META_FACEBOOK_PAGE_ID?.trim();
  const secret = process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
  if (!promotionsFacebookEnLigne() || !page || !secret || !/^\d+$/.test(page) || !Number.isFinite(Date.parse(depuis))) return null;
  const url = new URL(`${baseGraph()}/${page}/published_posts`);
  url.searchParams.set("fields", "id,message");
  url.searchParams.set("since", String(Math.floor(Date.parse(depuis) / 1000) - 1));
  url.searchParams.set("limit", "100");
  const r = await fetch(url, { headers: { Authorization: `Bearer ${await jetonPourLaPage(page, secret)}` }, cache: "no-store", signal: AbortSignal.timeout(12_000), redirect: "error" });
  if (!r.ok) return null;
  const liste = await r.json() as { data?: { id: string; message?: string }[]; paging?: { next?: string } };
  const preuve = liste.data?.filter(p => p.message === message && p.id.startsWith(page + "_"));
  return !liste.paging?.next && preuve?.length === 1 ? preuve[0].id : null;
}

export async function mesurerPhotoFacebook(id: string) {
  const page = process.env.META_FACEBOOK_PAGE_ID?.trim();
  const secret = process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
  if (!promotionsFacebookEnLigne() || !page || !secret || !/^\d+_\d+$/.test(id) || !id.startsWith(page + "_")) return null;
  const url = new URL(`${baseGraph()}/${id}`);
  url.searchParams.set("fields", "reactions.limit(0).summary(true),comments.limit(0).summary(true)");
  const r = await fetch(url, { headers: { Authorization: `Bearer ${await jetonPourLaPage(page, secret)}` }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000) });
  if (!r.ok) return null;
  const d = await r.json();
  const reactions = d.reactions?.summary?.total_count, commentaires = d.comments?.summary?.total_count;
  return Number.isSafeInteger(reactions) && Number.isSafeInteger(commentaires) && reactions >= 0 && commentaires >= 0 ? Math.min(reactions + commentaires, 2147483647) : null;
}

export async function envoyerSurFacebook(article: ArticleFacebook, avantEffet?: () => Promise<void>): Promise<PublicationFacebook> {
  // Même si un secret de production est ajouté par erreur à une démonstration,
  // celle-ci ne doit jamais pouvoir publier sur la Page réelle.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    throw new Error("La publication Facebook est réservée au site en ligne. Cette version sert aux essais.");
  }
  const pageId = process.env.META_FACEBOOK_PAGE_ID?.trim();
  const jeton = process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
  if (!pageId || !jeton) {
    throw new RefusFacebookCertain(`La connexion Facebook de ${MARQUE.nom} n’est pas encore configurée.`);
  }

  if (article.afficheMarketing) {
    const empreinte=article.afficheMarketing.empreinte;
    const origine=process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/,"");
    const url=origine && `${origine}/storage/v1/object/public/marketing-visuels/${article.id}/${empreinte}.jpg`;
    if (!origine || !empreinte || !/^[a-f0-9]{64}$/.test(empreinte) || !article.id || article.facebookImageUrl !== url) {
      throw new RefusFacebookCertain(`L’affiche doit être conservée dans ${MARQUE.nom} et correspondre à la version validée.`);
    }
  }
  const jetonPage = await jetonPourLaPage(pageId, jeton);
  const message = texteFacebook(article);
  const image = article.facebookImageUrl?.trim();
  const chemin = image ? "photos" : "feed";
  const donnees = new URLSearchParams({ access_token: jetonPage });
  if (image) {
    if (!/^https:\/\//i.test(image)) throw new Error("Le visuel Facebook doit utiliser une adresse HTTPS publique.");
    donnees.set("url", image);
    donnees.set("caption", message);
  } else {
    donnees.set("message", message);
    const site = adresseDuSite() ?? ORIGINE_DEFINITIVE_SITE;
    donnees.set("link", `${site}/journal/${article.slug}`);
  }

  await avantEffet?.();
  const reponse = await fetch(`${baseGraph()}/${encodeURIComponent(pageId)}/${chemin}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: donnees,
    signal: AbortSignal.timeout(30_000),
  });
  const resultat = (await reponse.json().catch(() => null)) as PublicationFacebook | null;
  // Seul un refus explicite avec une erreur Graph reconnue libère la réservation.
  // Un timeout, une réponse de proxy ou une absence d’identifiant reste incertaine.
  const code = (resultat as {error?:{code?:number}} | null)?.error?.code;
  if (!reponse.ok && reponse.status < 500 && [4,17,32,190,200,613].includes(code ?? -1)) {
    throw new RefusFacebookCertain(messageMeta(resultat));
  }
  if (!reponse.ok || !resultat) throw new Error(messageMeta(resultat));
  const identifiant = resultat.post_id || resultat.id;
  if (!identifiant) throw new Error("Meta a répondu sans identifiant de publication.");
  return { ...resultat, post_id: identifiant };
}

/** Le flux de la Page ne donne qu'une preuve positive. Une absence ne libère jamais un envoi. */
export async function retrouverPostFacebook(article: ArticleFacebook, depuis: string): Promise<string | null> {
  const page = process.env.META_FACEBOOK_PAGE_ID?.trim();
  const secret = process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
  if (!page || !secret || !Number.isFinite(Date.parse(depuis))) return null;
  const url = new URL(baseGraph() + "/" + encodeURIComponent(page) + "/published_posts");
  url.searchParams.set("fields", "id,message");
  url.searchParams.set("since", String(Math.floor(Date.parse(depuis) / 1000) - 1));
  url.searchParams.set("limit", "100");
  const response = await fetch(url, {headers:{Authorization:"Bearer "+await jetonPourLaPage(page,secret)},cache:"no-store",signal:AbortSignal.timeout(15000)});
  if (!response.ok) return null;
  const feed = await response.json() as {data?:{id:string;message?:string}[];paging?:{next?:string}};
  // Un envoi parti juste avant la reprise du 24/11 (M3) ne porte pas la mention : on le reconnaît aussi, pour ne
  // jamais publier deux fois le même article.
  // Une publication en attente de rapprochement peut aussi dater d’avant le changement d’adresse.
  const site = adresseDuSite() ?? ORIGINE_DEFINITIVE_SITE;
  const origines = estOrigineProductionAdmise(site) ? ORIGINES_PRODUCTION_ADMISES : [site];
  const messages = origines.flatMap(origine => [
    texteFacebookPourLeSite(article, origine), texteFacebookPourLeSite({ ...article, origine: "manuel" }, origine),
  ]);
  const correspondances = feed.data?.filter(post=>post.message!==undefined && messages.includes(post.message) && post.id.startsWith(page+"_"));
  return article.id && !feed.paging?.next && correspondances?.length===1 ? correspondances[0].id : null;
}
