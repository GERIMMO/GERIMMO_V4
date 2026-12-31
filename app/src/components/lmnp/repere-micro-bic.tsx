"use client";

import { useEffect, useRef, useState } from "react";
import { DATE_LECTURE_REGLE_MICRO_BIC, SOURCE_REGLE_MICRO_BIC, situationPlafondMicroBic, type RecettesReferenceMicroBic } from "@/lib/lmnp/parametres";
import { formaterEuros, lireNombre } from "@/lib/outils/nombres";
import { MARQUE } from "@/lib/marque";

export function RepereMicroBic({ annee, seuil, baseImposableCents, recettesConnues = {}, profilMicro = false, seuilTourisme = null }: {
  annee: number; seuil: number | null; baseImposableCents: number | null; recettesConnues?: RecettesReferenceMicroBic;
  profilMicro?: boolean; seuilTourisme?: number | null;
}) {
  // Audit des écrans du 05/12/2026 (constaté par la CI sur WebKit mobile, puis reproduit sur un chargement ralenti) : un
  // montant tapé avant que la page soit prête (téléphone lent) restait affiché un instant, puis React le vidait au
  // rendu suivant et le calcul l'ignorait. Les champs gardent donc eux-mêmes ce qui est tapé (sans valeur imposée), et
  // le calcul relit les DEUX champs à chaque saisie et une fois la page prête.
  const champPrecedente = useRef<HTMLInputElement>(null);
  const champAvantDerniere = useRef<HTMLInputElement>(null);
  const [saisies, setSaisies] = useState({
    precedente: String(recettesConnues.precedente ?? ""),
    avantDerniere: String(recettesConnues.avantDerniere ?? ""),
  });
  const relire = () => {
    const precedente = champPrecedente.current?.value ?? "";
    const avantDerniere = champAvantDerniere.current?.value ?? "";
    setSaisies(avant => avant.precedente === precedente && avant.avantDerniere === avantDerniere ? avant : { precedente, avantDerniere });
  };
  useEffect(() => {
    // Une seule relecture, quand la page devient vivante : le rendu serveur ne connaît pas ce qui a été tapé avant.
    relire();
  }, []);
  const { precedente, avantDerniere } = saisies;
  if (seuil === null) return <p>Le seuil du micro-BIC pour {annee} est à vérifier.</p>;

  const situation = situationPlafondMicroBic(seuil, {
    precedente: lireNombre(precedente),
    avantDerniere: lireNombre(avantDerniere),
  });
  return (
    <fieldset className="space-y-3 rounded-xl border border-border p-3">
      <legend className="px-1 font-medium">Vérifier le plafond du micro-BIC</legend>
      <div className="text-sm text-muted-foreground">
        <p>Pour {annee}, comparez vos deux années de recettes HT à {formaterEuros(seuil)}.
        Indiquez les recettes de toute votre activité, ou 0 € si vous n’aviez pas d’activité cette année-là.</p>
        <p className="mt-1">En cas d’année d’activité incomplète, vérifiez l’ajustement avec votre comptable.</p>
      </div>
      {(recettesConnues.precedente != null || recettesConnues.avantDerniere != null) && <p className="text-sm">
        Les montants proposés reprennent les loyers acquis suivis dans {MARQUE.nom}. Vérifiez-les et complétez-les selon votre méthode comptable et les recettes de vos autres locations.
      </p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Recettes {annee - 1} (€)
          <input ref={champPrecedente} type="text" inputMode="decimal" defaultValue={String(recettesConnues.precedente ?? "")} onChange={relire} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <label>Recettes {annee - 2} (€)
          <input ref={champAvantDerniere} type="text" inputMode="decimal" defaultValue={String(recettesConnues.avantDerniere ?? "")} onChange={relire} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
      </div>
      <p role="status" className="text-sm">
        {situation === "deux-depassements"
          ? "Deux dépassements consécutifs si ces recettes couvrent toute votre activité. Le régime réel s’applique dans ce cas."
          : situation === "a-verifier"
            ? "Le plafond reste à vérifier. Renseignez vos recettes des années précédentes."
            : "Le plafond est respecté sur au moins une des deux années. Le micro-BIC reste possible si les montants couvrent toute votre activité et que vous n’avez pas opté pour le réel."}
        {situation === "sous-le-seuil" && baseImposableCents !== null && ` Sur les loyers connus de ${MARQUE.nom}, la base indicative serait de ${formaterEuros(baseImposableCents / 100)}.`}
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
