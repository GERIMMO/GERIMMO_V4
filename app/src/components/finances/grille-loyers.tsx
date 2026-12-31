"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Minus } from "lucide-react";
import { MOIS, type LigneGrille } from "@/lib/loyers-annee";
import { eurCourt } from "@/lib/montant-court";
import styles from "./finances.module.css";

const COURTS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
const LIGNES_VISIBLES = 10;

/** Le tableau du mois est dans des cartes repliées : Safari ne les ouvre pas toujours en suivant un lien d'ancre. */
function ouvrirLoyersDuMois() {
  for (let e = document.getElementById("loyers-du-mois")?.parentElement; e; e = e.parentElement) {
    if (e instanceof HTMLDetailsElement) e.open = true;
  }
}

/** Douze carrés par locataire (maquette du 30/12/2026). Un carré mène aux paiements du bail, où le loyer s'enregistre. */
export function GrilleLoyers({ base, annee, lignes, illisibles, quittances = null }: {
  base: string; annee: number; lignes: LigneGrille[]; illisibles: number[];
  /** « Envoyer les quittances de décembre » : mène au tableau du mois, où l'envoi se prépare. */
  quittances?: string | null;
}) {
  const [tout, montrerTout] = useState(false);
  // Arrivée depuis Documents (« Relire et envoyer les quittances ») : la carte du mois s'ouvre et vient à l'écran.
  useEffect(() => {
    if (window.location.hash !== "#quittances-du-mois") return;
    ouvrirLoyersDuMois();
    document.getElementById("loyers-du-mois")?.scrollIntoView();
  }, []);
  const visibles = tout ? lignes : lignes.slice(0, LIGNES_VISIBLES);
  return <section aria-labelledby="titre-grille-loyers" className={styles.grille}>
    <header>
      <div><h2 id="titre-grille-loyers">Loyers reçus en {annee}</h2><p>Un carré ouvre les paiements du bail, où vous enregistrez le loyer reçu.</p></div>
      <ul aria-hidden="true"><li data-etat="recu"><i />Reçu</li><li data-etat="partiel"><i />Reçu en partie</li><li data-etat="attendu"><i />Attendu</li></ul>
    </header>
    {illisibles.length > 0 && <p role="alert" className="err">Les loyers de {illisibles.map(i => MOIS[i].toLowerCase()).join(", ")} n’ont pas pu être lus : leurs carrés restent vides.</p>}
    {lignes.length === 0 ? <p className={styles.vide}>Aucun loyer suivi en {annee} pour cette sélection.</p> : <table>
      <caption className="sr-only">Loyers de {annee}, un mois par colonne ; le locataire le plus en retard en premier</caption>
      <thead><tr><th scope="col">Locataire</th>{COURTS.map((m, i) => <th key={m} scope="col"><span aria-hidden="true">{m}</span><span className="sr-only">{MOIS[i]}</span></th>)}<th scope="col">Encore dû</th></tr></thead>
      <tbody>{visibles.map(l => <tr key={l.bailId}>
        <th scope="row"><Link href={`${base}/baux/${l.bailId}#loyers`}>{l.locataire}</Link><small>{l.lieu}</small></th>
        {l.cases.map((c, i) => <td key={MOIS[i]} data-mois={MOIS[i][0]}>{c.etat === "vide" ? <span className={styles.case} data-etat="vide"><span className="sr-only">{c.texte}</span></span>
          : <Link href={`${base}/baux/${l.bailId}#loyers`} className={styles.case} data-etat={c.etat} title={`${MOIS[i]} : ${c.texte}`} tabIndex={c.etat === "recu" ? -1 : undefined}>
            {c.etat === "recu" ? <Check size={16} aria-hidden="true" /> : c.etat === "partiel" && <Minus size={16} aria-hidden="true" />}<span className="sr-only">{MOIS[i]} : {c.texte}</span></Link>}</td>)}
        <td data-ton={l.du > 0 ? "urgent" : undefined}>{l.du > 0 ? eurCourt(l.du) : "Rien"}</td>
      </tr>)}</tbody>
    </table>}
    <footer>{visibles.length < lignes.length && <button type="button" onClick={() => montrerTout(true)}>Voir les {lignes.length} locataires</button>}
      {quittances && <a href="#loyers-du-mois" onClick={ouvrirLoyersDuMois}>{quittances}</a>}</footer>
  </section>;
}
