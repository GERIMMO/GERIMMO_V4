"use client";

import type { ReactNode } from "react";
import type { RappelLoyer } from "@/lib/rappels-loyers";
import { eurCourt } from "@/lib/montant-court";
import styles from "./tableau-bord.module.css";

/** Ouvre le suivi des loyers, plus bas sur la page, à la ligne de ce bail : la réponse et la relance y restent les mêmes. */
function ouvrirSuivi(appelId: string) {
  const ligne = document.getElementById(`suivi-${appelId}`);
  const volet = document.getElementById("suivi-prioritaire")?.closest("details");
  if (volet) volet.open = true;
  const cible = ligne ?? document.getElementById("suivi-prioritaire");
  cible?.scrollIntoView({ block: "center" });
  cible?.focus({ preventScroll: true });
}

export function LoyersARecevoir({ lignes, biens, lectureSeule, suite }: {
  lignes: RappelLoyer[]; biens: Record<string, string>; lectureSeule: boolean; suite?: ReactNode;
}) {
  return <>
    <ul className={styles.liste}>{lignes.map(l => {
      const du = l.dette_bail?.reste ?? Math.round((Number(l.montant_du) - Number(l.montant_couvert)) * 100) / 100;
      return <li key={l.appel_id} className={styles.ligne}>
        <div><b>{l.lot_nom}</b><small>{[biens[l.bail_id] ?? l.locataire, eurCourt(du)].filter(Boolean).join(", ")}</small></div>
        {!lectureSeule && <div className={styles.gestes}>
          {!l.plan_apurement_en_cours && <button type="button" className={styles.lien} onClick={() => ouvrirSuivi(l.appel_id)}>Relancer<span className="sr-only"> le loyer de {l.lot_nom}</span></button>}
          <button type="button" className={styles.bouton} onClick={() => ouvrirSuivi(l.appel_id)}>Reçu<span className="sr-only"> : loyer de {l.lot_nom}</span></button>
        </div>}
      </li>;
    })}</ul>
    {suite}
  </>;
}
