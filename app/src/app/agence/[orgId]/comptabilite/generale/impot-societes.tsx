"use client";

import { useState, type FormEvent } from "react";
import { calculerImpotSocietes, csvImpotSocietes, lignesImpotSocietes } from "@/lib/impot-societes";
import { milliersVisibles } from "@/lib/nombre-affiche";

const champ = "min-h-11 w-full rounded-lg border border-input bg-background px-3";
const euros = (montant: bigint) => `${milliersVisibles(montant.toLocaleString("fr-FR"))} €`;

export function ImpotSocietes({ resultat, duree, annee }: { resultat: string; duree: number; annee: string }) {
  const [calcul, afficher] = useState<ReturnType<typeof calculerImpotSocietes> | undefined>();
  function calculer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    afficher(calculerImpotSocietes(BigInt(resultat), duree, new FormData(evenement.currentTarget)));
  }
  return <details className="space-y-3 rounded-lg border border-border p-3">
    <summary className="min-h-9 cursor-pointer content-center font-medium">Calculer l’impôt sur les sociétés</summary>
    <form data-saisie-libre className="space-y-3" onSubmit={calculer} onChange={() => afficher(undefined)}>
      <p className="text-sm">Le calcul part du bénéfice fiscal enregistré après imputation des déficits. Téléchargez le résultat pour conserver cette saisie.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Chiffre d’affaires HT de l’exercice (€)
          <input className={champ} name="ca" inputMode="decimal" maxLength={13} required />
        </label>
        <label className="grid gap-1 text-sm">Acomptes d’IS versés (en euros entiers)
          <input className={champ} name="acomptes" inputMode="numeric" maxLength={10} placeholder="0" />
        </label>
      </div>
      <label className="grid gap-1 text-sm">Le capital est entièrement libéré et respecte la condition de détention continue à 75 % au moins
        <select className={champ} name="capital" defaultValue="" required>
          <option value="" disabled>Vérifier la condition</option>
          <option value="oui">Oui</option><option value="non">Non</option>
        </select>
      </label>
      <p className="text-sm"><a className="lien-discret inline-flex min-h-11 items-center"
        href="https://bofip.impots.gouv.fr/bofip/2063-PGP.html/identifiant=BOI-IS-LIQ-20-20230621">Lire les conditions de détention et de chiffre d’affaires</a></p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" name="confirme" value="oui" required />
        <span>J’ai vérifié que la société est indépendante, déclare une seule période d’imposition et relève du droit commun, sans régime de groupe, taux spécial, exonération, crédit d’impôt ni contribution à ajouter au solde.</span>
      </label>
      <button className="btn-secondaire min-h-11" type="submit">Calculer le montant de l’IS</button>
    </form>
    {calcul === null && <p className="err" role="alert">Vérifiez le chiffre d’affaires et les acomptes. Saisissez les acomptes en euros entiers.</p>}
    {calcul && <div className="space-y-3" aria-live="polite">
      <dl className="divide-y divide-border">{lignesImpotSocietes(calcul).map(([libelle, montant]) =>
        <div className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={libelle}>
          <dt>{libelle}</dt><dd className="font-semibold">{euros(montant)}</dd>
        </div>)}</dl>
      {calcul.eligible && <p className="text-sm">Plafond au taux de 15 % pour cet exercice : {euros(calcul.plafond)}.</p>}
      <a className="btn-secondaire inline-flex min-h-11 items-center" download={`2065-calcul-is-${annee}.csv`}
        href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvImpotSocietes(calcul))}`}>Télécharger le calcul de l’IS (CSV)</a>
    </div>}
  </details>;
}
