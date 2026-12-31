"use client";

import { useState } from "react";
import { eurCourt } from "@/lib/montant-court";
import commun from "@/components/liste-fiche.module.css";
import styles from "./finances.module.css";

export type ChiffresPeriode = { recettes: number; depenses: number };

/** En tête de Finances : ce qui est entré, sorti, resté, et ce que doivent les locataires (maquette du 30/12/2026). */
export function ChiffresFinances({ nomMois, annee, mois, total, du }: {
  nomMois: string; annee: number;
  /** null : le livre n'a pas pu être lu. */
  mois: ChiffresPeriode | null; total: ChiffresPeriode | null;
  /** Les loyers en retard à ce jour : ils ne dépendent pas de la période. null : lecture en échec. */
  du: { montant: number; baux: number } | null;
}) {
  const [periode, choisir] = useState<"mois" | "annee">("mois");
  const lu = periode === "mois" ? mois : total;
  const reste = lu ? Math.round((lu.recettes - lu.depenses) * 100) / 100 : null;
  return <section className={styles.chiffres} aria-label={`Vos finances en bref, ${periode === "mois" ? `${nomMois} ${annee}` : `année ${annee}`}`}>
    <dl aria-live="polite">
      <div><dt>Encaissé</dt><dd data-ton="bon">{lu ? eurCourt(lu.recettes) : "Non lu"}</dd></div>
      <div><dt>Dépensé</dt><dd>{lu ? eurCourt(lu.depenses) : "Non lu"}</dd></div>
      <div><dt>Il vous reste</dt><dd data-ton={reste !== null && reste < 0 ? "urgent" : "suite"}>{reste === null ? "Non lu" : eurCourt(reste)}</dd></div>
      <div><dt>Encore dû par vos locataires</dt><dd data-ton={du && du.montant > 0 ? "urgent" : undefined}>{du === null ? "Non lu" : du.montant > 0
        ? <a href="#impayes">{eurCourt(du.montant)}<span className="sr-only">, voir {du.baux > 1 ? `les ${du.baux} locataires` : "le locataire"} en retard</span></a> : "Rien"}</dd></div>
    </dl>
    <div className={commun.filtres} role="group" aria-label="Période">
      <button type="button" aria-pressed={periode === "mois"} onClick={() => choisir("mois")}>{nomMois[0].toUpperCase() + nomMois.slice(1)}</button>
      <button type="button" aria-pressed={periode === "annee"} onClick={() => choisir("annee")}>Année {annee}</button>
    </div>
  </section>;
}
