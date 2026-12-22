"use client";

import { useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import type { ChoixTravaux, EtatTravaux } from "./reponse-travaux";

const libelles = {
  attente: "Réponse des occupants attendue",
  accord: "Travaux confirmés par les occupants",
  reserves: "Réserves signalées. La validation automatique est suspendue.",
  tacite: "Validation tacite d’essai après sept jours",
  suspendu: "Occupants à vérifier. La validation automatique est suspendue.",
};

export function AvisTravaux({ avis, repondreAction }: {
  avis: EtatTravaux;
  repondreAction: (choix: ChoixTravaux) => Promise<void>;
}) {
  const [enCours, patienter] = useState(false);
  const [erreur, alerter] = useState(false);
  const [reserves, signaler] = useState(false);
  const date = new Intl.DateTimeFormat("fr-FR",{ timeZone: "Europe/Paris",dateStyle: "long",timeStyle: "short" })
    .format(new Date(avis.echeance));
  return <section aria-label="Retour sur les travaux" className="mx-auto grid min-w-0 max-w-lg gap-3 p-4">
    <h3 className="font-semibold">L’artisan a terminé les travaux</h3>
    <p role="status">{libelles[avis.etat]}</p>
    {avis.etat === "attente" && <p>Sans réponse ni réserve avant le <time dateTime={avis.echeance}>{date}</time> (heure de Paris),
      la validation d’essai sera automatique. Le délai de sept jours commence à la mise à disposition dans cet espace.</p>}
    <p className="text-sm">Simulation sans effet sur la réception juridique, les garanties et le paiement.</p>
    {avis.motifs.map((m,i) => <p key={i} className="break-words rounded-lg bg-muted p-2">Réserve · {m}</p>)}
    {avis.peutRepondre && <form method="post" className="grid gap-3" data-saisie-confirmee onSubmit={async e => {
      e.preventDefault();
      if (enCours) return;
      const donnees = new FormData(e.currentTarget);
      const choix = donnees.get("avis");
      if (choix !== "accord" && choix !== "reserves") return;
      preparerSoumission(e.currentTarget,donnees);
      patienter(true);
      alerter(false);
      try {
        await repondreAction(choix === "accord" ? { reponse: choix }
          : { reponse: choix, motif: String(donnees.get("motif") ?? "") });
        confirmerSoumission(donnees);
      } catch { alerter(true); }
      finally { patienter(false); }
    }}>
      <fieldset disabled={enCours}>
        <legend>Quel est votre constat ?</legend>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="avis" required value="accord"
          onChange={() => signaler(false)} />Les travaux sont terminés</label>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="avis" required value="reserves"
          onChange={() => signaler(true)} />J’ai des réserves</label>
        {reserves && <label>Ce qui reste à corriger
          <textarea required maxLength={1000} rows={3} name="motif" className="block w-full rounded-md border p-2" />
        </label>}
      </fieldset>
      {erreur && <p role="alert">Réponse non confirmée. Vérifiez le motif et actualisez le dossier.</p>}
      <BoutonEnvoi enCours={enCours} className="min-h-11">Envoyer mon constat</BoutonEnvoi>
    </form>}
  </section>;
}
