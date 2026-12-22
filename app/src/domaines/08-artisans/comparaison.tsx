"use client";

import { useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import type { Choix, Proposition } from "./choix";

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const jour = (date: string) => date.split("-").reverse().join("/");

export function Comparaison({ offres, choisirAction }: {
  offres: Proposition[];
  choisirAction: (choix: Choix) => Promise<void>;
}) {
  const [choix, selectionner] = useState("");
  const [etat, indiquer] = useState<"repos" | "envoi" | "erreur" | "fini">("repos");
  const verrou = useRef(false);
  const devis = offres.find(d => d.devisId === choix && d.disponible);
  if (etat === "fini") return <p role="status">Choix enregistré. En attente de la réponse de l’artisan.</p>;
  if (!offres.length) return <p>Aucun devis à comparer.</p>;
  return <form className="mx-auto grid max-w-2xl gap-5 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (!devis || verrou.current) return;
    const saisie = new FormData(e.currentTarget);
    if (!saisie.has("accord") || saisie.get("devis") !== devis.devisId) return;
    preparerSoumission(e.currentTarget, saisie);
    verrou.current = true;
    indiquer("envoi");
    try {
      await choisirAction({
        confirme: true, devisId: devis.devisId, artisanId: devis.artisanId, centimes: devis.centimes,
      });
      confirmerSoumission(saisie);
      indiquer("fini");
    } catch { indiquer("erreur"); }
    finally { verrou.current = false; }
  }}>
    <h1 className="text-xl font-semibold">Comparer les devis</h1>
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2" disabled={etat === "envoi"}>
      <legend className="mb-2">Choisissez une entreprise</legend>
      {offres.map(d => <label key={d.devisId} className="flex min-w-0 gap-3 rounded-xl border p-4 has-checked:border-primary">
        <input type="radio" name="devis" value={d.devisId} required disabled={!d.disponible}
          checked={choix === d.devisId} onChange={() => { selectionner(d.devisId); indiquer("repos"); }} />
        <span className="grid min-w-0 gap-1 break-words">
          <strong>{d.entreprise}</strong>
          <span>{euros.format(d.centimes / 100)} TTC</span>
          <span>Émis le {jour(d.emisLe)}</span>
          <span>{d.disponible ? "Valable jusqu’au " + jour(d.valableJusquAu) : "Devis indisponible"}</span>
        </span>
      </label>)}
    </fieldset>
    {devis && <label key={devis.devisId} className="flex min-h-11 items-center gap-3">
      <input type="checkbox" name="accord" disabled={etat === "envoi"} required />
      Je confirme mon choix de {devis.entreprise} pour {euros.format(devis.centimes / 100)} TTC.
    </label>}
    {etat === "erreur" && <p role="alert">Choix non confirmé. Actualisez les devis avant de réessayer.</p>}
    <BoutonEnvoi className="min-h-11" disabled={!devis} enCours={etat === "envoi"}>Confirmer le choix</BoutonEnvoi>
  </form>;
}
