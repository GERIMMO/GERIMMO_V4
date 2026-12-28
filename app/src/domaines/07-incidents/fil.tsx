"use client";

import { useState } from "react";
import type { GesteDossier, Repere } from "./recidive";
import type { Suivi } from "./suivi";

type Props = {
  suivi: Suivi;
  repere?: Repere;
  changerAction?: (choix: GesteDossier) => Promise<void>;
};

const boutons = { sans_suite: "Classer sans suite", resolu: "Clore comme résolu", rouvrir: "Rouvrir le dossier" };

export function FilIncident({ suivi, repere, changerAction }: Props) {
  const [enCours, patienter] = useState(false);
  const [erreur, alerter] = useState(false);
  const { localisation, precedent, action } = repere ?? {};
  return <section aria-label="Suivi de l’incident" className="mx-auto max-w-lg space-y-4 p-4">
    <h1 className="text-xl font-semibold">Suivi de l’incident</h1>
    {localisation && <p className="break-words">Pièce · {localisation.piece} — Élément · {localisation.element}</p>}
    {precedent && <div className="grid gap-1 rounded-lg border p-3">
      <strong>{precedent.recidive ? "Récidive possible après clôture" : "Autre signalement ouvert au même endroit lors du dépôt"}</strong>
      <a className="flex min-h-11 items-center underline" href={"#incident-"+precedent.dossier}>
        Voir le dossier précédent · {precedent.dossier.slice(0,8)}
      </a>
    </div>}
    <p role="status" className="rounded-lg bg-muted p-3 font-medium">{repere?.clos ? "Dossier clos" : suivi.situation}</p>
    <ol className="grid gap-3 border-l pl-5">
      {suivi.etapes.map((texte, i) => <li key={i} className="list-decimal pl-1">{texte}</li>)}
    </ol>
    {changerAction && action && <button type="button" className="min-h-11 rounded-lg border px-3" disabled={enCours}
      onClick={async () => {
        patienter(true);
        alerter(false);
        try { await changerAction(action); }
        catch { alerter(true); }
        finally { patienter(false); }
      }}>{boutons[action.geste]}</button>}
    {erreur && <p role="alert">Décision non confirmée. Actualisez le dossier.</p>}
  </section>;
}
