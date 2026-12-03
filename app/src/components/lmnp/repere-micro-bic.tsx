"use client";

import { useState } from "react";
import { DATE_LECTURE_REGLE_MICRO_BIC, SOURCE_REGLE_MICRO_BIC, situationPlafondMicroBic, type RecettesReferenceMicroBic } from "@/lib/lmnp/parametres";
import { formaterEuros, lireNombre } from "@/lib/outils/nombres";

export function RepereMicroBic({ annee, seuil, baseImposableCents, recettesConnues = {}, profilMicro = false, seuilTourisme = null }: {
  annee: number; seuil: number | null; baseImposableCents: number | null; recettesConnues?: RecettesReferenceMicroBic;
  profilMicro?: boolean; seuilTourisme?: number | null;
}) {
  const [precedente, setPrecedente] = useState(String(recettesConnues.precedente ?? ""));
  const [avantDerniere, setAvantDerniere] = useState(String(recettesConnues.avantDerniere ?? ""));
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
        Indiquez les recettes de toute votre activité, ou 0 € si vous n’aviez pas d’activité cette année-là.
        En cas d’année d’activité incomplète, vérifiez l’ajustement avec votre comptable.
      </p>
      {(recettesConnues.precedente != null || recettesConnues.avantDerniere != null) && <p className="text-sm">
        Les montants proposés reprennent les loyers acquis suivis dans Gerimmo. Vérifiez-les et complétez-les selon votre méthode comptable et les recettes de vos autres locations.
      </p>}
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
          ? "Deux dépassements consécutifs si ces recettes couvrent toute votre activité. Le régime réel s’applique dans ce cas."
          : situation === "a-verifier"
            ? "Le plafond reste à vérifier. Renseignez vos recettes des années précédentes."
            : "Le plafond est respecté sur au moins une des deux années. Le micro-BIC reste possible si les montants couvrent toute votre activité et que vous n’avez pas opté pour le réel."}
        {situation === "sous-le-seuil" && baseImposableCents !== null && ` Sur les loyers connus de Gerimmo, la base indicative serait de ${formaterEuros(baseImposableCents / 100)}.`}
      </p>
      {profilMicro && situation === "deux-depassements" && <p role="status" className="rounded-lg border p-3 text-sm">
        Votre profil fiscal indique le micro-BIC alors que les deux montants dépassent le seuil. Vérifiez ce régime avec votre comptable.
      </p>}
      {seuilTourisme !== null && <p className="text-sm text-muted-foreground">
        Le seuil de {formaterEuros(seuilTourisme)} concerne les meublés de tourisme non classés. Confirmez votre situation si vous exercez plusieurs activités.
      </p>}
      <p className="text-sm text-muted-foreground">
        Cette vérification ne modifie pas votre profil fiscal.{" "}
        <a className="underline" href={SOURCE_REGLE_MICRO_BIC.url}>Règle du seuil (BOFiP, lu le {DATE_LECTURE_REGLE_MICRO_BIC})</a>.
      </p>
    </fieldset>
  );
}
