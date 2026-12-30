import type { ReactNode } from "react";
import Link from "next/link";
import { MarqueGerimmo } from "@/components/marque-gerimmo";
// La feuille de la vitrine porte aussi les portes d'entrée (titre à la taille commune, promesse, messages).
import "@/app/vitrine.css";
import { MARQUE } from "@/lib/marque";

/**
 * Gabarit commun des quatre PORTES D'ENTRÉE : connexion, inscription, mot de
 * passe oublié, nouveau mot de passe.
 *
 * Elles se répartissaient en deux castes (constat de l'état des lieux du
 * 2026-09-11) : connexion et inscription avaient le panneau encre, la promesse
 * et la mention mono ; les deux pages de mot de passe étaient des cartes nues
 * centrées, d'un autre gabarit, avec un autre niveau de titre. Or ce sont les
 * mêmes écrans pour l'utilisateur — et celui qui a perdu son mot de passe est
 * précisément celui qu'il ne faut pas laisser douter du site où il se trouve.
 *
 * Le panneau encre ne s'affiche qu'à partir de `lg` : sur téléphone et tablette, la marque
 * passe au-dessus du formulaire, comme avant.
 *
 * Design System « Maison » (20/11) : le h1 prend la taille commune des espaces (`--titre-1`, vitrine.css) et la
 * promesse du panneau est dessinée par une seule classe (`auth-promesse`, police des titres).
 */
export function CoquilleAuth({
  promesse,
  sousPromesse,
  benefices,
  mention,
  titre,
  chapo,
  largeur = "340px",
  texteLisible = false,
  children,
}: {
  /** La phrase du panneau encre — ce que le produit fait, pas ce que la page demande. */
  promesse: string;
  sousPromesse: string;
  benefices?: readonly string[];
  /** Mention mono en bas de panneau. */
  mention: string;
  /** Titre du formulaire (le h1 de la page). */
  titre: string;
  chapo?: ReactNode;
  largeur?: string;
  texteLisible?: boolean;
  children: ReactNode;
}) {
  return (
    <main className={`coquille-auth grid min-h-full flex-1 lg:grid-cols-[1.05fr_1fr] ${texteLisible ? "texte-lisible" : ""}`}>
      <div className="panneau-marque hidden flex-col justify-between p-13 text-[var(--sur-marque)] lg:flex">
        {/* La marque ramène à la vitrine (24/09), comme sur la vitrine, le
            journal et les pages légales : c'était ici le seul logo inerte. */}
        <Link href="/" aria-label={`${MARQUE.nom} — accueil`} className="inline-flex min-h-11 items-center self-start">
          <MarqueGerimmo surEncre />
        </Link>
        <div>
          {/* Le panneau porte la promesse, pas le titre de la page : deux h1
              dans un même document se disputeraient la structure. */}
          <p className="auth-promesse">{promesse}</p>
          {benefices ? (
            <ul className="mt-6 max-w-[26em] space-y-4 text-[length:var(--pas-corps)] leading-relaxed text-[var(--sur-marque)]/90">
              {benefices.map(benefice => <li key={benefice} className="flex gap-3"><span aria-hidden="true">✓</span><span>{benefice}</span></li>)}
            </ul>
          ) : <p className="mt-3.5 max-w-[26em] text-[length:var(--pas-corps)] leading-relaxed text-[var(--sur-marque)]/80">{sousPromesse}</p>}
        </div>
        {/* Pleine opacité (24/09) : à 70 %, sur la zone claire de la photo,
            c'était le texte le moins lisible de la page. */}
        <p className="mono-discret text-[var(--sur-marque)]">{mention}</p>
      </div>

      <div className="flex min-w-0 items-center justify-center p-4 min-[300px]:p-6 sm:p-8">
        <div className="w-full" style={{ maxWidth: largeur }}>
          <div className="ambiance-marque-auth mb-6 lg:hidden">
            {/* Sur le fond clair du formulaire, le logo doré se pose dans la tuile bleu nuit (D28 A, DES-A-10) :
                nu, il se lisait à ≈ 1,5:1 sur le tout premier écran de connexion. */}
            <Link href="/" aria-label={`${MARQUE.nom} — accueil`} className="inline-flex min-h-11 items-center rounded-xl">
              <MarqueGerimmo tuile />
            </Link>
            <span className="ambiance-repere" aria-hidden="true" />
          </div>
          <h1>{titre}</h1>
          {chapo && (
            <p className="mt-1.5 mb-5 text-sm leading-relaxed text-muted-foreground">{chapo}</p>
          )}
          {benefices && <ul className="mb-5 space-y-2 text-sm text-muted-foreground lg:hidden">{benefices.map(benefice => <li key={benefice} className="flex gap-2"><span aria-hidden="true" className="text-primary">✓</span><span>{benefice}</span></li>)}</ul>}
          {children}
        </div>
      </div>
    </main>
  );
}
