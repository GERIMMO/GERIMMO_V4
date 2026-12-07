import Image from "next/image";
import { ORIGINES_PRODUCTION_ADMISES } from "@/lib/site";

// L'IMAGE D'UN ARTICLE DU JOURNAL (06/10/2026).
//
// L'illustration créée pour Facebook (JPEG 1536×1024, bucket public
// `marketing-visuels`) ne servait qu'à Facebook : ni en tête de l'article, ni
// sur les cartes du journal, ni dans l'aperçu de partage. Elle s'affiche
// désormais aux trois endroits, et un article sans image (ancien, ou saisi à
// la main) reçoit l'illustration de repli de la charte : jamais une zone vide.
// L'hôte Supabase est déclaré dans `next.config.ts` (images.remotePatterns).

export const IMAGE_REPLI_JOURNAL = "/illustrations/journal-repli.svg";

/** Les adresses du site lui-même : leurs images sont servies depuis `public/`, par un chemin relatif. */
const HOTES_DU_SITE = new Set(ORIGINES_PRODUCTION_ADMISES.flatMap(origine => {
  const hote = new URL(origine).hostname;
  return [hote, hote.replace(/^www\./, "")];
}));

/**
 * L'image d'un article, ou celle de repli ; `repli` dit laquelle.
 *
 * next/image ne sert une adresse absolue que si son hôte est déclaré (`images.remotePatterns`) : seul le Storage
 * Supabase l'est. Deux anciens articles portent l'adresse absolue d'une image du site
 * (chemin `/marketing/…`) : servie telle quelle, elle répondait 400 et laissait une image cassée sur le
 * journal (audit « concurrent hostile » du 01/12/2026). Une adresse du site devient donc un chemin relatif, et une
 * adresse d'un autre hôte reçoit le repli, plutôt qu'une image cassée.
 */
export function imageArticle(url: string | null | undefined): { src: string; repli: boolean } {
  const propre = url?.trim();
  if (!propre || !/^https:\/\//i.test(propre)) return { src: IMAGE_REPLI_JOURNAL, repli: true };
  let adresse: URL;
  try {
    adresse = new URL(propre);
  } catch {
    return { src: IMAGE_REPLI_JOURNAL, repli: true };
  }
  if (HOTES_DU_SITE.has(adresse.hostname.toLowerCase())) {
    return adresse.pathname.length > 1 ? { src: `${adresse.pathname}${adresse.search}`, repli: false } : { src: IMAGE_REPLI_JOURNAL, repli: true };
  }
  if (adresse.hostname.toLowerCase().endsWith(".supabase.co") && adresse.pathname.startsWith("/storage/v1/object/public/")) {
    return { src: propre, repli: false };
  }
  return { src: IMAGE_REPLI_JOURNAL, repli: true };
}

export function ImageJournal({
  url,
  titre,
  priorite = false,
  tailles = "(min-width: 1024px) 768px, 100vw",
  className = "",
}: {
  url: string | null | undefined;
  titre: string;
  /** En tête d'article : chargée tout de suite ; en vignette : différée. */
  priorite?: boolean;
  tailles?: string;
  className?: string;
}) {
  const image = imageArticle(url);
  return (
    <span className={`block overflow-hidden rounded-2xl border border-[var(--filet)] bg-[var(--creme)] ${className}`}>
      <Image
        src={image.src}
        alt={image.repli ? "" : titre}
        width={1536}
        height={1024}
        sizes={tailles}
        priority={priorite}
        loading={priorite ? "eager" : "lazy"}
        unoptimized={image.repli}
        className="aspect-[3/2] h-auto w-full object-cover"
      />
    </span>
  );
}
