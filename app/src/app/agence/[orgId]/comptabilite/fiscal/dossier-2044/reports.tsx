"use client";

import { useState, type FormEvent } from "react";
import { calculerReports2044, csvReports2044 } from "@/lib/fiscal-2044/reports";
import { eurosEntiers } from "@/lib/reperes-fiscaux";

export function Reports2044({ annee, resultat, deficit }: { annee: number; resultat: number; deficit: number }) {
  const [calcul, afficher] = useState<ReturnType<typeof calculerReports2044> | undefined>();
  const annees = Array.from({ length: 10 }, (_, index) => annee - 10 + index);
  function calculer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    afficher(calculerReports2044(annee, resultat, deficit, new FormData(evenement.currentTarget)));
  }
  return <section className="loc-carte" aria-labelledby="titre-reports-2044">
    <details>
      <summary className="min-h-11 cursor-pointer content-center">
        <h2 className="inline text-lg font-semibold" id="titre-reports-2044">Calculer mes déficits fonciers à reporter</h2>
      </summary>
      <form data-saisie-libre className="space-y-3 pb-3" onSubmit={calculer} onChange={() => afficher(undefined)}>
        <p className="text-sm">Reprenez la colonne C de votre déclaration {annee - 1}, année par année. Laissez vide si aucun montant ne reste pour l’année. La saisie reste dans cette page.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {annees.map(origine => <label key={origine} className="grid gap-1 text-sm">
            Déficit de {origine} (€)
            <input name={String(origine)} inputMode="numeric" maxLength={16} className="min-h-11 w-full rounded-lg border border-input bg-background px-3" />
          </label>)}
        </div>
        <label className="flex items-start gap-2 text-sm"><input className="mt-1" name="confirme" type="checkbox" value="oui" required />
          <span>J’ai vérifié ces montants pour mon foyer. Je n’ai aucun revenu foncier exceptionnel ou différé déclaré au quotient et aucune imputation d’une année précédente à corriger.</span>
        </label>
        <button type="submit" className="btn-secondaire min-h-11">Calculer le tableau 450</button>
      </form>
      {calcul === null && <p className="err" role="alert">Vérifiez les montants. Saisissez des euros entiers sans signe.</p>}
      {calcul && <div className="space-y-3" aria-live="polite">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="pb-2 text-left font-semibold">Tableau 450 de la déclaration 2044</caption>
            <thead><tr className="border-b border-border">
              <th scope="col" className="px-1 py-2">Année</th>
              <th scope="col" className="px-1 py-2">A · Avant</th>
              <th scope="col" className="px-1 py-2">B · Imputé</th>
              <th scope="col" className="px-1 py-2">C · À reporter</th>
            </tr></thead>
            <tbody>{calcul.lignes.filter(l => l.soldeAvant || l.origine === annee).map(l =>
              <tr className="border-b border-border" key={l.origine}>
                <th scope="row" className="px-1 py-2">{l.origine}</th>
                <td className="px-1 py-2">{l.soldeAvant === null ? "—" : eurosEntiers(l.soldeAvant)}</td>
                <td className="px-1 py-2">{l.impute === null ? "—" : eurosEntiers(l.impute)}</td>
                <td className="px-1 py-2">{l.soldeApres === null ? "—" : eurosEntiers(l.soldeApres)}</td>
              </tr>)}</tbody>
          </table>
        </div>
        <p className="text-sm">Ligne 451 et case 4BD à reporter <strong>{eurosEntiers(calcul.total451)}</strong></p>
        {resultat > 0 && <p className="text-sm">La case 4BA garde le bénéfice avant imputation. Après imputation, le bénéfice est de {eurosEntiers(calcul.beneficeRestant)}.</p>}
        {calcul.montantExpire > 0 && <p className="text-sm">Le déficit de {annee - 10} expire à la fin de {annee}. Il en reste {eurosEntiers(calcul.montantExpire)} après imputation.</p>}
        <a className="btn-secondaire inline-flex min-h-11 items-center" download={`2044-deficits-${annee}.csv`}
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvReports2044(calcul))}`}>Télécharger le tableau 450 (CSV)</a>
      </div>}
    </details>
  </section>;
}
