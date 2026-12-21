"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { eur } from "@/lib/ged";
import type { VueDecompte } from "./decompte";

type Props = {
  vue: VueDecompte | null;
  consulterAction: (id: string) => Promise<string>;
};

const date = (iso: string) => iso.split("-").reverse().join("/");
const euros = (centimes: number) => eur(centimes / 100);

export function DecompteAnnuel({ vue,consulterAction }: Props) {
  if (!vue) return <p role="status">Aucun décompte communiqué pour cet exercice.</p>;
  return <section aria-label="Décompte annuel de charges" className="mx-auto max-w-2xl space-y-5 p-4">
    <header>
      <h2 className="text-xl font-semibold">Charges de {vue.exercice}</h2>
      <p>Décompte communiqué le {date(vue.envoyeLe)}</p>
      <p>{vue.joursOccupes} jours d’occupation sur {vue.joursExercice}</p>
    </header>
    <ul className="space-y-3">
      {vue.lignes.map((ligne,i) => {
        const r = ligne.repartition;
        return <li key={i} className="space-y-2 rounded-xl border p-4 [overflow-wrap:anywhere]">
          <h3 className="font-semibold">{ligne.libelle}</h3>
          {r.methode === "commune"
            ? <p>{euros(ligne.montantCentimes)} × {r.part}/{r.total} × {vue.joursOccupes}/{vue.joursExercice}</p>
            : <p>Consommation mesurée du {date(r.du)} au {date(r.au)}</p>}
          <p>Votre part · {euros(ligne.partCentimes)}</p>
          {vue.piecesDisponibles && <Justificatif key={ligne.documentId} demander={() => consulterAction(ligne.documentId)} />}
        </li>;
      })}
    </ul>
    {vue.exclus.length > 0 && <div>
      <h3 className="font-semibold">Postes exclus</h3>
      <ul>{vue.exclus.map((p,i) => <li className="[overflow-wrap:anywhere]" key={i}>{p.libelle} · {p.motif}</li>)}</ul>
    </div>}
    <div className="space-y-1 rounded-xl bg-muted p-4">
      <p>Total de votre part · {euros(vue.partCentimes)}</p>
      <p>Provisions appelées · {euros(vue.provisionsAppeleesCentimes)}</p>
      <p>Provisions versées · {euros(vue.provisionsVerseesCentimes)}</p>
      {vue.impayesDejaSuivisCentimes > 0 && <p>Déjà suivi dans les loyers · {euros(vue.impayesDejaSuivisCentimes)}</p>}
      <p className="font-semibold">{vue.ecartCentimes === 0 ? "Solde nul" :
        (vue.ecartCentimes > 0 ? "Complément" : "Avoir") + " · " + euros(Math.abs(vue.ecartCentimes))}</p>
      <p>Régularisation possible à partir du {date(vue.aPartirDu)}.</p>
    </div>
    <p>{vue.piecesDisponibles
      ? "Justificatifs consultables jusqu’au " + date(vue.accessiblesJusquAu) + " inclus."
      : "La période de consultation en ligne des justificatifs est terminée."}</p>
  </section>;
}

function Justificatif({ demander }: { demander: () => Promise<string> }) {
  const [texte,setTexte] = useState("");
  const [attente,setAttente] = useState(false);
  const [erreur,setErreur] = useState(false);
  async function ouvrir() {
    if (attente) return;
    if (texte) { setTexte(""); return; }
    setAttente(true);
    setErreur(false);
    try { setTexte(await demander()); }
    catch { setErreur(true); }
    finally { setAttente(false); }
  }
  return <>
    <Button variant="outline" disabled={attente} onClick={ouvrir}>
      {attente ? "Chargement…" : texte ? "Fermer le justificatif" : "Consulter le justificatif"}
    </Button>
    {erreur && <p role="alert">Justificatif indisponible. Réessayez plus tard.</p>}
    {texte && <p className="whitespace-pre-wrap">{texte}</p>}
  </>;
}
