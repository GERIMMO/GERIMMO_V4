"use client";

import { useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import type { Qualification } from "./signalement";
import type { Decision, EtatImputation, Version } from "./imputation";

const parties = { bailleur: "Bailleur", locataire: "Locataire", tiers: "Tiers" };

// Repères généraux. Aucun choix n’est déduit de la photo ou des mots du dossier.
export function ConseilImputation() {
  return <details className="rounded-lg border p-3">
    <summary className="flex min-h-11 cursor-pointer items-center underline">Qui pourrait prendre en charge la réparation ?</summary>
    <p>Pour un bail d’habitation, vérifiez la cause avant de décider.</p>
    <ul className="my-2 list-disc space-y-2 pl-5">
      <li><a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F31697?lang=fr" className="underline">Entretien courant et réparations locatives</a> · généralement le locataire.</li>
      <li><a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F31699" className="underline">Travaux liés à la vétusté</a> · le bailleur.</li>
    </ul>
    <p>Ces repères de Service Public ne déterminent pas la responsabilité dans ce dossier.</p>
  </details>;
}

function Motifs({ titre, decision }: { titre: string; decision: Decision }) {
  return <div className="grid gap-1">
    <h4 className="font-medium">{titre} · {parties[decision.imputation]}</h4>
    <p>{decision.justification}</p>
    {decision.contestations.map((motif,i) => <p key={i} className="rounded-lg bg-muted p-2">Contestation enregistrée · {motif}</p>)}
  </div>;
}

export function PriseEnCharge({ etat, contesterAction, reviserAction }: {
  etat: EtatImputation;
  contesterAction: (version: Version, motif: string) => Promise<void>;
  reviserAction: (decision: Qualification) => Promise<void>;
}) {
  const [enCours, patienter] = useState(false);
  const [erreur, alerter] = useState(false);
  const version = etat.contestable;
  return <section aria-label="Prise en charge" className="mx-auto grid min-w-0 max-w-lg gap-3 break-words p-4">
    <h3 className="text-lg font-semibold">Prise en charge</h3>
    <Motifs titre="Décision initiale" decision={etat.initiale} />
    {etat.causeDifferente && <p>Le diagnostic signale une cause différente.</p>}
    {etat.revision && <Motifs titre="Décision revue après diagnostic" decision={etat.revision} />}
    <p className="text-sm">Aucune somme ajoutée au bail. Une contestation n’interrompt pas les travaux.</p>
    {(version || etat.revisable) && <details>
      <summary className="min-h-11 cursor-pointer py-3 underline">
        {version ? "Contester cette décision" : "Réexaminer après diagnostic"}
      </summary>
      <form className="grid gap-3" method="post" data-saisie-confirmee onSubmit={async e => {
        e.preventDefault();
        if (enCours) return;
        const saisie = new FormData(e.currentTarget);
        preparerSoumission(e.currentTarget,saisie);
        patienter(true);
        alerter(false);
        try {
          const motif = String(saisie.get("motif") ?? "").trim();
          if (version) await contesterAction(version,motif);
          else await reviserAction({ imputation: saisie.get("partie") as Qualification["imputation"], justification: motif });
          confirmerSoumission(saisie);
        } catch { alerter(true); }
        finally { patienter(false); }
      }}>
        {etat.revisable && <label>Prise en charge après diagnostic
          <select className="block min-h-11 w-full rounded-md border p-2" name="partie" required defaultValue="" disabled={enCours}>
            <option value="" disabled>Choisir</option>
            {Object.entries(parties).map(([v,nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
        </label>}
        <label>{version ? "Motif de la contestation" : "Motif de la nouvelle décision"}
          <textarea name="motif" className="block w-full rounded-md border p-2" rows={3} maxLength={1000} required disabled={enCours} />
        </label>
        {erreur && <p role="alert">Enregistrement non confirmé. Vérifiez le motif et la décision affichée.</p>}
        <BoutonEnvoi className="min-h-11" enCours={enCours}>{version ? "Envoyer la contestation" : "Enregistrer la nouvelle décision"}</BoutonEnvoi>
      </form>
    </details>}
  </section>;
}
