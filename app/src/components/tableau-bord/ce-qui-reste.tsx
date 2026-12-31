"use client";

import { useState } from "react";
import { Euro } from "lucide-react";
import { eurCourt } from "@/lib/montant-court";
import type { FinancesAnnee } from "@/lib/tableau-bord-proprietaire";
import styles from "./tableau-bord.module.css";

const LETTRES = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const NOMS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Ce qui est entré moins ce qui est sorti, d'après le livre : le mois ou l'année, et les douze mois côte à côte. */
export function CeQuiReste({ finances, nomMois, annee, aEncaisser }: { finances: FinancesAnnee; nomMois: string; annee: string; aEncaisser: number }) {
  const [vue, voir] = useState<"mois" | "annee">("mois");
  const p = finances[vue];
  const reste = Math.round((p.recettes - p.depenses) * 100) / 100;
  const max = Math.max(1, ...finances.barres.flatMap(b => [b.recettes, b.depenses]));
  const hauteur = (n: number) => `${n > 0 ? Math.max(2, Math.round((n / max) * 100)) : 0}%`;
  return <section className={styles.carte} aria-labelledby="reste-titre">
    <header className={styles.entete}>
      <h2 id="reste-titre"><Euro size={24} aria-hidden="true" />Ce qu’il vous reste</h2>
      <div className={styles.bascule} role="group" aria-label="Période">
        <button type="button" aria-pressed={vue === "mois"} onClick={() => voir("mois")}>{nomMois}</button>
        <button type="button" aria-pressed={vue === "annee"} onClick={() => voir("annee")}>Année {annee}</button>
      </div>
    </header>
    <div className={styles.reste}>
      <div>
        <p className={styles.grandChiffre}>{eurCourt(reste)}</p>
        <p className={styles.sous}>{vue === "mois" && aEncaisser > 0 ? `${eurCourt(Math.round((reste + aEncaisser) * 100) / 100)} si tous les loyers rentrent` : "Encaissé moins dépensé"}</p>
        <dl className={styles.postes}>
          <div><dt>Encaissé</dt><dd data-ton="bon">{eurCourt(p.recettes)}</dd></div>
          {p.postes.map(d => <div key={d.libelle}><dt>{d.libelle}</dt><dd>− {eurCourt(d.montant)}</dd></div>)}
          {p.postes.length === 0 && <div><dt>Dépenses</dt><dd>Aucune enregistrée</dd></div>}
        </dl>
      </div>
      <figure className={styles.graphe}>
        <ol>{finances.barres.map((b, i) => <li key={i}>
          <span aria-hidden="true" className={styles.barres}><i style={{ height: hauteur(b.recettes) }} /><i style={{ height: hauteur(b.depenses) }} /></span>
          <small aria-hidden="true">{LETTRES[i]}</small>
          <span className="sr-only">{NOMS[i]} : encaissé {eurCourt(b.recettes)}, dépensé {eurCourt(b.depenses)}</span>
        </li>)}</ol>
        <figcaption><span><i />Encaissé</span><span><i />Dépensé</span></figcaption>
      </figure>
    </div>
  </section>;
}
