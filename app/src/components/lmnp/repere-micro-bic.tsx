"use client";

import { useState } from "react";
import { SOURCE_REGLE_MICRO_BIC, situationPlafondMicroBic } from "@/lib/lmnp/parametres";
import { formaterEuros, lireNombre } from "@/lib/outils/nombres";

export function RepereMicroBic({ annee, seuil, baseImposableCents }: { annee: number; seuil: number | null; baseImposableCents: number | null }) {
  const [precedente, setPrecedente] = useState("");
  const [avantDerniere, setAvantDerniere] = useState("");
  if (seuil === null) return <p>Le seuil du micro-BIC pour {annee} est à vérifier.</p>;

  const situation = situationPlafondMicroBic(seuil, {
    precedente: lireNombre(precedente),
    avantDerniere: lireNombre(avantDerniere),
  });
  return (
    <fieldset className="space-y-3 rounded-xl border border-border p-3">
      <legend className="px-1 font-medium">Vérifier le plafond du micro-BIC</legend>
      <p className="text-sm text-muted-foreground">
        Pour {annee}, comparez vos deux années de recettes HT à {formaterEuros(seuil)}.
        Indiquez les recettes de toute votre activité. En cas d’année d’activité incomplète, vérifiez l’ajustement avec votre comptable.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Recettes {annee - 1} (€)
          <input type="text" inputMode="decimal" value={precedente} onChange={event => setPrecedente(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <label>Recettes {annee - 2} (€)
          <input type="text" inputMode="decimal" value={avantDerniere} onChange={event => setAvantDerniere(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
      </div>
      <p role="status" className="text-sm">
        {situation === "deux-depassements"
          ? "Deux dépassements consécutifs. Le régime réel s’applique."
          : situation === "a-verifier"
            ? "Le plafond reste à vérifier. Renseignez vos recettes des années précédentes."
            : "Le plafond est respecté sur au moins une des deux années. Le micro-BIC reste possible, sauf option pour le réel ou situation particulière."}
        {situation === "sous-le-seuil" && baseImposableCents !== null && ` Sur les loyers connus de Gerimmo, la base indicative serait de ${formaterEuros(baseImposableCents / 100)}.`}
      </p>
      <p className="text-sm text-muted-foreground">
        Cette vérification ne modifie pas votre profil fiscal.{" "}
        <a className="underline" href={SOURCE_REGLE_MICRO_BIC.url}>Règle du seuil (BOFiP, lu le 3 décembre 2026)</a>.
      </p>
    </fieldset>
  );
}
