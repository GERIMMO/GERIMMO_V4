"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import styles from "./parcours-chantier.module.css";

type Action = { id: string; titre: string; contenu: ReactNode };
export function ParcoursChantier({ etape, actions }: {
  etape: { action: string | null; titre: string; detail: string };
  actions: Action[];
}) {
  const principale = actions.find(a => a.id === etape.action)?.id ?? null;
  const [selection, setSelection] = useState<string | null>(principale);
  const active = actions.some(a => a.id === selection) ? selection : principale;
  const secondaires = actions.filter(a => a.id !== principale);
  const titre = useRef<HTMLHeadingElement>(null);
  function choisir(id: string | null) {
    setSelection(id);
    requestAnimationFrame(() => titre.current?.focus({ preventScroll: false }));
  }
  // Audit Codex du 02/12/2026 (LA-05) : le bandeau était une région nommée par son titre, et le panneau de l'action
  // active une région nommée par le titre de cette action, le plus souvent le même (« Fixer le rendez-vous ») : deux
  // repères du même nom. Le bandeau n'est plus une région : son titre reste un h2, atteint par la liste des titres,
  // et le panneau de l'action reste la seule région, nommée par son action.
  return <div className={styles.parcours}>
    <div className={styles.etape} data-etape-chantier>
      <p className={styles.repere}>{active !== principale ? "Autre action" : "Étape suivante"}</p>
      <h2 id="etape-suivante-chantier" ref={titre} tabIndex={-1}>
        {active && active !== principale ? actions.find(a => a.id === active)?.titre : etape.titre}
      </h2>
      {active === principale && <p>{etape.detail}</p>}
      {active !== principale && <button type="button" className={styles.retour} onClick={() => choisir(principale)}><ArrowLeft size={16} aria-hidden="true" />Revenir à l’étape suivante</button>}
    </div>
    {/* Masquer, sans démonter : texte, fichier et écran de relecture sont conservés. */}
    {actions.map(action => <section key={action.id} data-action-chantier={action.id}
      hidden={active !== action.id} aria-label={action.titre} className={styles.action}>
      {action.contenu}
    </section>)}
    {secondaires.length > 0 && <details className={styles.secondaires}>
      <summary>Autres actions <ChevronDown size={18} aria-hidden="true" /></summary>
      <div className={styles.choix}>{secondaires.map(action => <button key={action.id} type="button"
        aria-pressed={active === action.id} onClick={() => choisir(action.id)}>{action.titre}</button>)}</div>
    </details>}
  </div>;
}
