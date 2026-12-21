"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { eur } from "@/lib/ged";
import type { VueSuivi } from "./suivi-plan";

const euros = (centimes: number) => eur(centimes / 100);
const paliers = { rappel: "Rappel amiable", detail: "Relance détaillée" };
const etats = { honoree: "Réglée", en_retard: "En retard", a_regler: "À régler" };

type Props = { actualiserAction: () => Promise<VueSuivi | null>; initial: VueSuivi | null };

export function SuiviImpayes({ initial,actualiserAction }: Props) {
  const [vue,afficher] = useState(initial);
  const [attente,patienter] = useState(false);
  const [erreur,signaler] = useState(false);

  async function actualiser() {
    patienter(true);
    signaler(false);
    try {
      afficher(await actualiserAction());
    } catch {
      afficher(null);
      signaler(true);
    } finally { patienter(false); }
  }

  return (
    <section aria-label="Suivi du plan" className="mx-auto max-w-xl space-y-4 rounded-xl border p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Plan d’apurement</h2>
        <Button variant="outline" disabled={attente} onClick={actualiser}>Actualiser</Button>
      </header>
      {erreur ? <p role="alert">Suivi indisponible. Actualisez le dossier.</p>
        : !vue ? <p role="status">Aucun plan à suivre.</p> : <>
          <div className="rounded-lg bg-muted p-4">
            <p>Dette convenue · {euros(vue.detteCentimes)}</p>
            <p role="status" className="text-lg font-semibold">Reste du plan · {euros(vue.resteCentimes)}</p>
            {vue.horsPlanCentimes > 0 && <p>Échu hors plan · {euros(vue.horsPlanCentimes)}</p>}
          </div>
          <ol className="divide-y">
            {vue.lignes.map(l => <li key={l.libelle} className="flex flex-wrap justify-between gap-2 py-3">
              <div>
                <p className="font-medium">{l.libelle} · {euros(l.montantCentimes)}</p>
                <p className="text-sm">{l.echeance.split("-").reverse().join("/")}</p>
              </div>
              <p>{etats[l.statut]} · reste {euros(l.resteCentimes)}</p>
            </li>)}
          </ol>
          {vue.intention && <p>{paliers[vue.intention.palier]} à préparer · {euros(vue.intention.montantCentimes)}</p>}
          {vue.simulees.map(p => <p key={p}>{paliers[p]} · remise simulée</p>)}
        </>}
    </section>
  );
}
