"use client";

import { useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { NavigationParcours, type EtapeParcours } from "./navigation-parcours";
import { SuiviEnregistrement } from "@/lib/contexte-enregistrement";
import { messageDuChamp } from "@/lib/message-champ";
import styles from "./presentation-parcours.module.css";

/** Les panneaux restent montés : changer d’étape ne réinitialise aucun champ.
 * Les champs masqués restent soumis ; une erreur native ouvre leur panneau. */
export function EtapesSaisie({ titre, etapes, contenus, conclusion, activer = true, enregistrerAvantSuite = false }: {
  titre: string;
  enregistrerAvantSuite?: boolean;
  etapes: EtapeParcours[];
  contenus: ReactNode[];
  conclusion?: ReactNode;
  activer?: boolean;
}) {
  const notifierParent = useContext(SuiviEnregistrement);
  const attente = useRef(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const [etape, setEtape] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  // Un lien vers un réglage ouvre son panneau, quelle que soit l’ancre.
  // Les champs restent montés : une navigation ne perd aucune saisie.
  useEffect(() => {
    if (!activer) return;
    let ouverture: number | undefined, defilement: number | undefined;
    function ouvrirAncre(hash = window.location.hash) {
      if (!hash) return;
      let ancre: string;
      try { ancre = decodeURIComponent(hash.slice(1)); } catch { return; }
      const cible = document.getElementById(ancre);
      const panneau = cible?.closest<HTMLElement>("[data-panneau]");
      if (!cible || !panneau || !root.current?.contains(panneau)) return;
      const index = Number(panneau.dataset.panneau);
      if (!Number.isInteger(index)) return;
      if (ouverture !== undefined) cancelAnimationFrame(ouverture);
      if (defilement !== undefined) cancelAnimationFrame(defilement);
      ouverture = requestAnimationFrame(() => {
        setErreur("");
        setEtape(index);
        defilement = requestAnimationFrame(() => {
          document.getElementById(id)?.focus({ preventScroll: true });
          cible.scrollIntoView({ block: "start" });
        });
      });
    }
    const suivreAncre = () => ouvrirAncre();
    function suivreLien(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const lien = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!lien || lien.target === "_blank" || lien.hasAttribute("download")) return;
      const url = new URL(lien.href, window.location.href);
      // Next Link ne déclenche pas toujours hashchange, ni un lien vers la
      // même ancre déjà présente dans l’URL après un changement d’étape.
      if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search) ouvrirAncre(url.hash);
    }
    suivreAncre();
    window.addEventListener("hashchange", suivreAncre);
    window.addEventListener("popstate", suivreAncre);
    document.addEventListener("click", suivreLien);
    return () => {
      if (ouverture !== undefined) cancelAnimationFrame(ouverture);
      if (defilement !== undefined) cancelAnimationFrame(defilement);
      window.removeEventListener("hashchange", suivreAncre);
      window.removeEventListener("popstate", suivreAncre);
      document.removeEventListener("click", suivreLien);
    };
  }, [activer, id]);
  function changer(i: number) {
    if (attente.current) return;
    setErreur("");
    setEtape(i);
    requestAnimationFrame(() => {
      document.getElementById(id)?.focus({ preventScroll: true });
      root.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
  }
  function suivant() {
    const panneau = root.current?.querySelector(`[data-panneau="${etape}"]`);
    // Les assistants imbriqués dans un formulaire vérifient le panneau courant.
    const formulaire = root.current?.closest("form");
    const invalide = formulaire ? panneau?.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:invalid, select:invalid, textarea:invalid") : null;
    if (invalide) { invalide.reportValidity(); return; }
    const aSauver = enregistrerAvantSuite ? panneau?.querySelector<HTMLFormElement>("form[data-etape-enregistrement]") : null;
    if (aSauver) {
      if (!aSauver.reportValidity()) return;
      attente.current = true;
      setEnCours(true);
      aSauver.requestSubmit();
      return;
    }
    changer(etape + 1);
  }
  if (!activer) return <>{contenus}{conclusion}</>;
  return <SuiviEnregistrement.Provider value={!enregistrerAvantSuite ? notifierParent : (succes = true) => {
    const avancer = attente.current;
    attente.current = false;
    setEnCours(false);
    if (succes && avancer) changer(etape + 1);
  }}><div ref={root} className={`${styles.presentation} space-y-5 scroll-mt-24`} onKeyDown={event => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement && root.current?.closest("form") && etape < etapes.length - 1) { event.preventDefault(); suivant(); }
  }} onInvalidCapture={event => {
    event.preventDefault();
    const cible = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const premier = (cible.form ?? root.current)?.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:invalid, select:invalid, textarea:invalid");
    const panneau = premier?.closest<HTMLElement>("[data-panneau]");
    if (premier) setErreur(messageDuChamp(premier));
    if (panneau) { setEtape(Number(panneau.dataset.panneau)); requestAnimationFrame(() => { premier?.focus(); }); }
  }}>
    <NavigationParcours titre={titre} label={`Étapes : ${titre}`} etapes={etapes} etape={etape} changer={changer} />
    <div data-corps-etapes className={`${styles.corpsEtapes} p-4 sm:p-6`}>
      {/* Lot D du visuel (17/12) : le numéro d’étape ne se lit qu’une fois, « Étape 1 sur 4 », dans la navigation au-dessus. */}
      <h2 id={id} tabIndex={-1} className="mt-1 text-xl">{etapes[etape].titre}</h2>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">{etapes[etape].detail}</p>
      {erreur && <p role="alert" className="mb-4 text-sm text-destructive">{erreur}</p>}
      {contenus.map((contenu, i) => <div key={i} data-panneau={i} hidden={i !== etape} className="space-y-4">{contenu}</div>)}
      <div className={`${styles.piedEtapes} mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--filet)] pt-4`}>
        {etape > 0 ? <button type="button" className="btn-secondaire" onClick={() => changer(etape - 1)}>Précédent</button> : <span />}
        {etape < etapes.length - 1 ? <button type="button" className="btn-or" disabled={enCours} onClick={suivant}>{enCours ? "Enregistrement…" : "Suivant →"}</button> : conclusion}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Vos saisies restent en place entre les étapes, pendant que cette page est ouverte.</p>
    </div>
  </div></SuiviEnregistrement.Provider>;
}
