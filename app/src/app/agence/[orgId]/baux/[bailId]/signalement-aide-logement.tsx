"use client";

import { useState } from "react";
import { formaterDate } from "@/lib/ged";
import { lireMontantFacultatif } from "@/lib/saisie-montant";
import { ENTREE_EN_VIGUEUR_IMPAYES, signalementAideLogement, verificationTransitionImpayes } from "@/lib/impaye-aide-logement";

function centimes(montant: string) {
  const lu = lireMontantFacultatif(montant);
  return "montant" in lu && lu.montant !== null ? Math.round(lu.montant * 100) : NaN;
}

export function SignalementAideLogement({ jour, soldesProposes }: {
  jour: string;
  soldesProposes: { jour: string; detteCentimes: number }[];
}) {
  const [confirme, confirmer] = useState(false);
  const [termeNet, saisirTermeNet] = useState("");
  const [soldes, saisirSoldes] = useState(() => soldesProposes.length
    ? soldesProposes.map(s => ({ date: s.jour, montant: (s.detteCentimes / 100).toFixed(2).replace(".", ",") }))
    : [{ date: "", montant: "" }]);
  const ancienRegime = jour < ENTREE_EN_VIGUEUR_IMPAYES;
  const historique = soldes.filter((s) => s.date || s.montant).map((s) => ({
    jour: s.date,
    detteCentimes: centimes(s.montant),
  })).sort((a, b) => a.jour.localeCompare(b.jour));
  const valide = historique.length > 0 && historique.every((s, i) =>
    s.jour && s.jour <= jour && s.jour !== historique[i - 1]?.jour && Number.isSafeInteger(s.detteCentimes))
    && (!ancienRegime || (Number.isSafeInteger(centimes(termeNet)) && centimes(termeNet) > 0));
  const resultat = confirme && valide ? signalementAideLogement(jour, historique, centimes(termeNet)) : null;

  const transition = resultat && verificationTransitionImpayes(jour, resultat);
  const episode = historique.slice(historique.findLastIndex(s => s.detteCentimes <= 0) + 1);
  const dossierDejaEnCours = !ancienRegime && episode.some(s => s.jour < ENTREE_EN_VIGUEUR_IMPAYES);

  return (
    <details className="rounded-lg border p-4 text-sm" open>
      <summary className="cursor-pointer font-medium">Impayé avec versement CAF enregistré : signalement à vérifier</summary>
      <div className="mt-3 space-y-3">
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" checked={confirme} onChange={(e) => confirmer(e.target.checked)} />
          La CAF ou la MSA me verse toujours l’aide et cet impayé reste à signaler.
        </label>
        {confirme && <>
          {ancienRegime && <label className="block">Loyer mensuel et charges après déduction de l’aide, en euros
            <input className="block rounded border p-2" inputMode="decimal" value={termeNet} onChange={(e) => saisirTermeNet(e.target.value)} />
          </label>}
          <p>Les soldes proposés utilisent les échéances et versements enregistrés. Vérifiez la part du locataire et corrigez les dates ou les montants manquants. Saisissez 0 € à chaque règlement intégral.</p>
          {soldes.map((solde, i) => (
            <div className="flex flex-wrap gap-2" key={i}>
              <label>Date du solde {i + 1}
                <input type="date" max={jour} className="block rounded border p-2" value={solde.date}
                  onChange={(e) => saisirSoldes(soldes.map((s, n) => n === i ? { ...s, date: e.target.value } : s))} />
              </label>
              <label>Dette restante en euros
                <input inputMode="decimal" className="block w-40 rounded border p-2" value={solde.montant}
                  onChange={(e) => saisirSoldes(soldes.map((s, n) => n === i ? { ...s, montant: e.target.value } : s))} />
              </label>
              {soldes.length > 1 && <button type="button" className="min-h-11 underline" onClick={() => saisirSoldes(soldes.filter((_, n) => n !== i))}>
                Retirer le solde {i + 1}
              </button>}
            </div>
          ))}
          <button type="button" className="min-h-11 underline" onClick={() => saisirSoldes([...soldes, { date: "", montant: "" }])}>
            Ajouter un changement de solde
          </button>
          <div aria-live="polite" className="space-y-2">
            {(transition || dossierDejaEnCours) && (
              <p>À vérifier auprès de la caisse : les règles changent le 1ᵉʳ janvier 2027. Demandez quel délai s’applique à votre dossier.</p>
            )}
            {resultat ? <p className="font-medium">
              Signalez vous-même l’impayé à votre caisse. {transition ? "Repère indicatif" : "Date limite calculée"} : {formaterDate(resultat.limite)}.
              {!transition && resultat.limite < jour && " Ce délai est dépassé. Contactez votre caisse dès maintenant."}
              {" "}Préparez le détail des loyers dus et des versements.
            </p> : valide ? <p>Sur les soldes renseignés, aucun délai de signalement n’est calculé à ce jour.</p> : null}
          </div>
        </>}
      </div>
    </details>
  );
}
