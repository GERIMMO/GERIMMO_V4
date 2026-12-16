"use client";

import Link from "next/link";
import styles from "./console-direction.module.css";
import { Suspense, createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { premierPlan } from "@/lib/use-fenetre-modale";
import { usePathname, useSearchParams } from "next/navigation";
import { GROUPES_SUPERVISION, RUBRIQUES, ongletActif, ongletsDeLaPage, rubriqueActive } from "@/lib/rubriques-supervision";
import { Menu, X, Search } from "lucide-react";
import { iconeRubrique } from "@/components/titre-ecran";

// L'icône d'une entrée est celle du titre des pages où elle mène (audit visuel du 15/12/2026, lot B) : une seule table,
// celle de TitreEcran, au lieu de deux qui divergeaient (portefeuille contre graphique pour « Abonnements et finances »,
// mégaphone contre journal pour « Marketing et contenus »).

// Le plan de la console vit dans lib/rubriques-supervision.ts (26/09).

// 25/09 (audit C26) : au téléphone, trois barres se superposaient avant le
// contenu (logo, « Menu supervision », recherche/alertes). Le bouton du menu
// vit désormais DANS la barre haute ; le panneau s'ouvre dessous. L'état est
// partagé par ce contexte entre le bouton (bandeau) et le panneau.
const MenuSupervision = createContext<{
  ouvert: boolean;
  bouton: RefObject<HTMLButtonElement | null>;
  basculer: () => void;
  fermer: () => void;
}>({ ouvert: false, bouton: { current: null }, basculer: () => {}, fermer: () => {} });

export function MenuSupervisionProvider({ children }: { children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const surTouche = (evenement: KeyboardEvent) => {
      const commande = bouton.current;
      if (evenement.key !== "Escape" || evenement.defaultPrevented || !commande?.getClientRects().length) return;
      const origine = evenement.target;
      const panneau = document.getElementById("menu-supervision");
      if (!(origine instanceof Node) || (!commande.contains(origine) && !panneau?.contains(origine))) return;
      if (premierPlan() || document.querySelector('.menu-compte-bouton[aria-expanded="true"]')) return;
      evenement.preventDefault();
      setOuvert(false);
      commande.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", surTouche);
    return () => document.removeEventListener("keydown", surTouche);
  }, [ouvert]);
  return <MenuSupervision.Provider value={{ ouvert, bouton, basculer: () => setOuvert((o) => !o), fermer: () => setOuvert(false) }}>{children}</MenuSupervision.Provider>;
}

/** Le bouton du menu, posé dans la barre haute ; visible sous 900 px seulement (classe commune). */
export function BoutonMenuSupervision() {
  const { ouvert, bouton, basculer } = useContext(MenuSupervision);
  return <button ref={bouton} type="button" className="admin-menu-mobile w-auto! shrink-0" aria-label={ouvert ? "Fermer le menu" : "Menu supervision"} aria-expanded={ouvert} aria-controls="menu-supervision" onClick={basculer}>{ouvert ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}<span className="max-[360px]:sr-only">{ouvert ? "Fermer" : "Menu"}</span></button>;
}

/** La colonne latérale : toujours là sur ordinateur ; au téléphone, seulement quand le menu est ouvert (un seul menu dans la page). */
export function ColonneSupervision({ children }: { children: ReactNode }) {
  const { ouvert } = useContext(MenuSupervision);
  return <aside id="menu-supervision" className={`admin-late min-[901px]:col-start-1 min-[901px]:row-start-1 min-[901px]:row-span-2 max-[900px]:row-start-2${ouvert ? "" : " max-[900px]:hidden!"}`}>{children}</aside>;
}

function Groupes({ artisansEnAttente, decisions, auClic }: { artisansEnAttente: number | null; decisions: number | null; auClic?: () => void }) {
  const chemin = usePathname();
  const recherche = useSearchParams().toString();
  const active = rubriqueActive(chemin, recherche);
  const liste = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const navigation = liste.current?.closest<HTMLElement>(".admin-nav");
    const lien = liste.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!navigation || !lien || getComputedStyle(navigation).overflowY !== "auto") return;
    const cadre = navigation.getBoundingClientRect();
    const position = lien.getBoundingClientRect();
    if (position.top < cadre.top || position.bottom > cadre.bottom) navigation.scrollTop += position.top - cadre.top - 8;
  }, [active?.cle]);
  const compte = { artisans: artisansEnAttente, decisions };
  // Le groupe actif reste ouvert ; les compteurs restent visibles dans le titre du groupe.
  return <div ref={liste} className="admin-menu-groupes" key={`${chemin}?${recherche}`} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) auClic?.(); }}>
    {GROUPES_SUPERVISION.map(groupe => {
      const rubriques = groupe.cles.map(cle => RUBRIQUES.find(r => r.cle === cle)!);
      const badges = rubriques.filter(r => r.badge).map(r => compte[r.badge!]);
      const inconnu = badges.some(n => n === null);
      const nombre = badges.reduce<number>((total, n) => total + (n ?? 0), 0);
      return <details key={groupe.libelle} className={styles.groupe} open={rubriques.some(r => r.cle === active?.cle)}>
        <summary>{groupe.libelle}{(inconnu || nombre > 0) && <span className="coquille-badge">{inconnu ? "À vérifier" : nombre}</span>}</summary>
        {rubriques.map((r) => {
      const n = r.badge ? compte[r.badge] : 0;
      const Icone = iconeRubrique(r.ecran);
      return <Link key={r.cle} href={r.href} prefetch={false} className="admin-nav-lien" aria-current={active?.cle === r.cle ? "page" : undefined}>
        <Icone size={18} strokeWidth={1.7} aria-hidden="true" /><span>{r.libelle}</span>
        {n === null && <span className="coquille-badge ml-auto">À vérifier</span>}
        {n !== null && n > 0 && <span className="coquille-badge ml-auto" aria-label={r.badge === "artisans" ? `${n} artisan${n > 1 ? "s" : ""} à valider` : `${n} sujet${n > 1 ? "s" : ""} à traiter`}>{n}</span>}
      </Link>;
    })}</details>;
    })}
  </div>;
}

/** La navigation de la colonne latérale (ordinateur). */
export function NavAdmin({ artisansEnAttente = 0, decisions = 0 }: { artisansEnAttente?: number | null; decisions?: number | null }) {
  const { bouton, fermer } = useContext(MenuSupervision);
  return <div className="admin-menu-conteneur">
    {/* Au téléphone, la recherche vit dans le menu (audit C26) ; la fenêtre est celle de la barre haute. Le menu se
        replie : le focus passe d'abord au bouton du menu, où la recherche le rendra en se fermant (audit #264, TRV-02). */}
    <button type="button" className="admin-nav-lien min-[901px]:hidden" onClick={() => { bouton.current?.focus(); fermer(); window.dispatchEvent(new Event("gerimmo:ouvrir-recherche")); }}><Search size={18} aria-hidden="true" /><span>Rechercher un client ou un dossier…</span></button>
    <Groupes artisansEnAttente={artisansEnAttente} decisions={decisions} auClic={fermer} />
  </div>;
}

// Les compteurs des onglets (artisans à valider, décisions) sont lus par la mise en page de la console ; les onglets,
// posés par chaque page sous son titre (lot B du visuel, 15/12/2026), les retrouvent ici.
const CompteursSupervision = createContext<{ artisansEnAttente: number | null; decisions: number | null }>({ artisansEnAttente: 0, decisions: 0 });

export function CompteursSupervisionProvider({ artisansEnAttente, decisions, children }: { artisansEnAttente: number | null; decisions: number | null; children: ReactNode }) {
  return <CompteursSupervision.Provider value={{ artisansEnAttente, decisions }}>{children}</CompteursSupervision.Provider>;
}

/**
 * LES ONGLETS DE LA RUBRIQUE (26/09). La rangée liste les pages de la rubrique courante ; rien pour une rubrique d'une
 * seule page. Audit visuel du 15/12/2026, lot B : la rangée était au-dessus du titre, sur deux ou trois lignes au
 * téléphone (160 à 220 px avant le titre). Chaque page la pose désormais sous son en-tête (OngletsRubrique), et une
 * fiche (organisation, compte, article) n'en affiche plus : son lien de retour mène à la liste (ongletsDeLaPage).
 */
export function OngletsSupervision(props: { artisansEnAttente?: number | null; decisions?: number | null }) {
  const compteurs = useContext(CompteursSupervision);
  const artisansEnAttente = props.artisansEnAttente === undefined ? compteurs.artisansEnAttente : props.artisansEnAttente;
  const decisions = props.decisions === undefined ? compteurs.decisions : props.decisions;
  const chemin = usePathname();
  const recherche = useSearchParams().toString();
  const rangee = useRef<HTMLDivElement>(null);
  // Au téléphone, la rangée d'onglets défile : l'onglet actif est ramené dans
  // la vue à chaque changement de page (audit console 27/09) — « Relais en mon
  // absence » ou « Développement territorial » restaient hors écran.
  useEffect(() => {
    const courant = rangee.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!courant || !rangee.current || rangee.current.scrollWidth <= rangee.current.clientWidth) return;
    // scrollLeft plutôt que scrollIntoView : la page ne saute pas verticalement.
    const r = rangee.current;
    const gauche = courant.getBoundingClientRect().left - r.getBoundingClientRect().left + r.scrollLeft;
    r.scrollLeft = gauche - (r.clientWidth - courant.offsetWidth) / 2;
  }, [chemin, recherche]);
  const rubrique = ongletsDeLaPage(chemin, recherche);
  if (!rubrique) return null;
  const actif = ongletActif(chemin, recherche);
  const compte = { artisans: artisansEnAttente, decisions };
  return <nav className="admin-onglets" aria-label={`Pages de la rubrique ${rubrique.libelle}`}>
    <div ref={rangee} className="admin-onglets-interieur">
      {rubrique.onglets.map((o) => {
        const n = o.badge ? compte[o.badge] : 0;
        return <Link key={o.href} href={o.href} className="admin-onglet" aria-current={actif?.href === o.href ? "page" : undefined}>
          {o.libelle}
          {n === null && <span className="coquille-badge ml-2">À vérifier</span>}
          {n !== null && n > 0 && <span className="coquille-badge ml-2" aria-hidden>{n}</span>}
        </Link>;
      })}
    </div>
  </nav>;
}

/** La rangée d'onglets, posée par une page de la console juste sous son en-tête. */
export function OngletsRubrique() {
  return <Suspense fallback={null}><OngletsSupervision /></Suspense>;
}
