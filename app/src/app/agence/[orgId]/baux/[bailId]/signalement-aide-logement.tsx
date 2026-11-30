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
    ? soldesProposes.map(s => ({ date: s.jour, montant: "" }))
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

  const repereIndicatif = verificationTransitionImpayes(jour, resultat, valide ? historique : []);

  return (
    <details className="rounded-lg border p-4 text-sm">
      <summary className="min-h-11 cursor-pointer content-center font-medium">Vérifier un impayé avec aide CAF ou MSA</summary>
      <div className="mt-3 space-y-3">
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" checked={confirme} onChange={(e) => confirmer(e.target.checked)} />
          Je reçois l’aide en tiers payant et je veux vérifier si la part du locataire est impayée.
        </label>
        {confirme && <>
          {ancienRegime && <label className="block">Loyer mensuel et charges après déduction de l’aide, en euros
            <input className="block rounded border p-2" inputMode="decimal" value={termeNet} onChange={(e) => saisirTermeNet(e.target.value)} />
          </label>}
          <p>Les dates proposées viennent des échéances et règlements enregistrés. Pour chaque date, saisissez la part du locataire encore due après déduction de l’aide correspondant à la période, même si la caisse doit encore la verser. Saisissez 0 € quand la part du locataire est entièrement réglée.</p>
          {soldes.map((solde, i) => (
            <div className="flex flex-wrap gap-2" key={i}>
              <label>Date du solde {i + 1}
                <input type="date" max={jour} className="block rounded border p-2" value={solde.date}
                  onChange={(e) => saisirSoldes(soldes.map((s, n) => n === i ? { ...s, date: e.target.value } : s))} />
              </label>
              <label>Part du locataire restant due, en euros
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
            {repereIndicatif && (
              <p>À vérifier auprès de la caisse : les règles changent le 1ᵉʳ janvier 2027. Demandez quel délai s’applique à votre dossier.</p>
            )}
            {resultat ? <p className="font-medium">
              Signalez vous-même l’impayé à votre caisse. Repère indicatif au {formaterDate(resultat.limite)}.
              {" "}Vérifiez ce délai auprès de la caisse et préparez le détail des loyers dus et des versements.
            </p> : valide ? <p>Sur les soldes renseignés, aucun délai de signalement n’est calculé à ce jour.</p> : null}
          </div>
          <details>
            <summary className="cursor-pointer">Règles de calcul et sources</summary>
            <p>Repère à deux mois de la constitution de l’impayé. Jusqu’au 31 décembre 2026, le seuil en tiers payant est de deux termes mensuels nets. À compter du 1er janvier 2027, le repère retient un impayé de plus de 450 € ou une dépense toujours impayée trois mois après un premier défaut de paiement constaté. Ce seuil ne dépend plus du destinataire de l’aide.</p>
            <p>À vérifier auprès de la caisse pour chaque dossier. Textes consultés le 30 novembre 2026.</p>
            <ul className="space-y-1">
              <li><a className="underline" href="https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038878877">Constitution de l’impayé jusqu’au 31 décembre 2026 (article R. 824-1)</a></li>
              <li><a className="underline" href="https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038878867">Signalement jusqu’au 31 décembre 2026 (article R. 824-4)</a></li>
              <li><a className="underline" href="https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053465727">Règles à compter du 1er janvier 2027 (articles R. 824-2 et R. 824-3)</a></li>
            </ul>
          </details>
        </>}
      </div>
    </details>
  );
}
