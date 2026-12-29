"use client";

import { useState, type FormEvent } from "react";
import { chiffreComptable } from "@/lib/comptabilite-generale";
import { calculer2072C, FONCIER_2072_C, lire2072C, REGIMES_ASSOCIE_2072_C, RE_2072_C, type BienPrerempli2072C } from "@/lib/fiscal-2072/complete";
import { nombreAffiche } from "@/lib/nombre-affiche";
import type { ControleDroits } from "@/domaines/06-sci/droits";

const classe = "min-h-11 w-full rounded-lg border border-input bg-background px-3";
const euro = { format: (n: number) => nombreAffiche(n, { style: "currency", currency: "EUR" }) };

function Montants({ lignes, prefixe, valeurs }: {
  lignes: ReadonlyArray<readonly [string, string]>; prefixe: string; valeurs?: Record<string, number>;
}) {
  return <div className="grid gap-3 sm:grid-cols-2">{lignes.map(([code, nom]) => (
    <label key={code} className="grid gap-1 text-sm">{prefixe.startsWith("rf") ? code : "RE" + code} · {nom}
      <input className={classe} name={prefixe + code} inputMode="decimal" maxLength={14}
        defaultValue={valeurs?.[code] === undefined ? "" : chiffreComptable(valeurs[code])} />
    </label>
  ))}</div>;
}

export function Formulaire2072C({ entite, action, propositions, droits, retour }: {
  entite: string; action: string; propositions: BienPrerempli2072C[];
  droits: Extract<ControleDroits, { etat: "verifie" }> | null; retour: string;
}) {
  const fiche = droits?.fiche;
  const [nbBiens, modifierBiens] = useState(Math.max(propositions.length, 1));
  const [nbAssocies, modifierAssocies] = useState(fiche?.associes.length ?? 1);
  const [erreur, afficherErreur] = useState("");
  const [resultat, afficherResultat] = useState<ReturnType<typeof calculer2072C> | null>(null);
  function verifier(e: FormEvent<HTMLFormElement>) {
    const lecture = lire2072C(new FormData(e.currentTarget));
    if ("erreur" in lecture) {
      e.preventDefault();
      afficherErreur(lecture.erreur);
      afficherResultat(null);
      return;
    }
    afficherErreur("");
    afficherResultat(calculer2072C(lecture.saisie));
    if ((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") !== "pdf") e.preventDefault();
  }
  return <>
    <form data-saisie-libre method="post" action={action} onSubmit={verifier} onChange={() => { afficherResultat(null); afficherErreur(""); }} className="space-y-5">
      <input type="hidden" name="entite" value={entite} />
      <input type="hidden" name="nombreBiens" value={nbBiens} />
      <input type="hidden" name="nombreAssocies" value={nbAssocies} />
      <section className="loc-carte space-y-3">
        <h2 className="text-lg font-semibold">Revenus fonciers par immeuble</h2>
        <p className="text-sm text-muted-foreground">{propositions.length
          ? "Vérifiez les lignes préremplies depuis le récapitulatif. Complétez les immeubles et les montants spécifiques selon vos pièces."
          : "Indiquez les immeubles et les montants justifiés. Laissez vide une ligne dont le montant est nul."}</p>
        {Array.from({ length: nbBiens }, (_, i) => <details className="rounded border border-border p-3" key={i} open={i === 0 || undefined}>
          <summary className="min-h-9 cursor-pointer content-center font-medium">Immeuble {i + 1}{propositions[i]?.nom ? ` · ${propositions[i].nom}` : ""}</summary>
          <div className="my-3 grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Nom de l’immeuble {i + 1}<input className={classe} name={`bien-${i}`} defaultValue={propositions[i]?.nom} maxLength={160} /></label>
            <label className="grid gap-1 text-sm">Adresse de l’immeuble {i + 1}<input className={classe} name={`adresse-${i}`} defaultValue={propositions[i]?.adresse} maxLength={240} /></label>
          </div>
          <Montants lignes={FONCIER_2072_C} prefixe={`rf-${i}-`} valeurs={propositions[i]?.lignes} />
        </details>)}
        <button type="button" className="btn-secondaire min-h-11" disabled={nbBiens >= 30} onClick={() => modifierBiens(n => n + 1)}>Ajouter un immeuble</button>
        {nbBiens > Math.max(1, propositions.length) && <button type="button" className="lien-discret min-h-11 sm:ml-3" onClick={() => modifierBiens(n => n - 1)}>Retirer le dernier immeuble ajouté</button>}
      </section>
      <section className="loc-carte space-y-3">
        <h2 className="text-lg font-semibold">Associés et usufruitiers</h2>
        {droits ? (
          <div className="text-sm">
            <input type="hidden" name="registre" value={droits.reference} />
            <p>Parts reprises de la répartition enregistrée. Vérifiez le régime de chaque personne.</p>
            <a className="lien-discret inline-flex min-h-11 items-center" href={retour}>Corriger les parts dans le récapitulatif</a>
          </div>
        ) : <p className="text-sm">Aucune répartition enregistrée pour cette année. Renseignez les parts pour cette fiche.</p>}
        <label className="grid gap-1 text-sm">Nombre total de parts du capital
          <input className={classe} name="capital" inputMode="numeric" maxLength={9} required
            readOnly={!!fiche} defaultValue={fiche?.capital} />
        </label>
        {Array.from({ length: nbAssocies }, (_, i) => <fieldset className="grid min-w-0 gap-3 rounded border border-border p-3 sm:grid-cols-2" key={i}>
          <legend className="px-1 text-sm font-medium">Personne {i + 1}</legend>
          <label className="grid gap-1 text-sm">Nom ou dénomination {i + 1}
            <input className={classe} name={`associe-${i}`} required maxLength={160}
              readOnly={!!fiche} defaultValue={fiche?.associes[i].nom} />
          </label>
          <label className="grid gap-1 text-sm">Régime {i + 1}<select className={classe} name={`regime-${i}`}>
            {Object.entries(REGIMES_ASSOCIE_2072_C).map(([v, libelle]) => <option value={v} key={v}>{libelle}</option>)}
          </select></label>
          <label className="grid gap-1 text-sm">SIREN {i + 1}<input className={classe} name={`siren-${i}`} inputMode="numeric" maxLength={9} /></label>
          {([["pleine","Pleine propriété"], ["nue","Nue-propriété"], ["usufruit","Usufruit"]] as const).map(([v, libelle]) =>
            <label key={v} className="grid gap-1 text-sm">Parts en {libelle.toLowerCase()} {i + 1}
              <input className={classe} name={`${v}-${i}`} inputMode="numeric" maxLength={9}
                readOnly={!!fiche} defaultValue={fiche?.associes[i][v]} />
            </label>)}
        </fieldset>)}
        {!fiche && <button type="button" className="btn-secondaire min-h-11" disabled={nbAssocies >= 40} onClick={() => modifierAssocies(n => n + 1)}>Ajouter un associé ou usufruitier</button>}
        {!fiche && nbAssocies > 1 && <button type="button" className="lien-discret min-h-11 sm:ml-3" onClick={() => modifierAssocies(n => n - 1)}>Retirer la dernière personne</button>}
      </section>
      {([["pro","BIC et IS","bicNul"], ["ba","BA réel","baNul"]] as const).map(([code, libelle, nul]) => <details className="loc-carte space-y-3" key={code}>
        <summary className="min-h-9 cursor-pointer content-center text-lg font-semibold">Résultat professionnel · {libelle}</summary>
        <p className="text-sm text-muted-foreground">Indiquez les montants qualifiés pour la société entière. Thira applique ensuite la quote-part de chaque associé concerné.</p>
        <Montants lignes={RE_2072_C} prefixe={code + "-"} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={nul} value="oui" /> Tous les postes sont nuls pour ce régime.</label>
      </details>)}
      <section className="loc-carte space-y-3">
        <h2 className="text-lg font-semibold">Produits financiers, cessions et CRL</h2>
        <div className="grid gap-3 sm:grid-cols-2">{([
          ["r6","R6 · Produits financiers"], ["r7","R7 · Plus-values réalisées par la SCI"], ["r8","R8 · Moins-values réalisées par la SCI"],
          ["recettesCrl","Recettes imposables à la CRL"], ["acompteCrl","Acompte de CRL versé"],
        ] as const).map(([nom, label]) => <label key={nom} className="grid gap-1 text-sm">{label}<input className={classe} name={nom} inputMode="decimal" maxLength={14} /></label>)}</div>
        <label className="grid gap-1 text-sm">Références des statuts, actes et justificatifs
          <input className={classe} name="references" minLength={6} maxLength={600} required />
        </label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirme" value="oui" required className="mt-1" />
          <span>J’ai vérifié le régime de la SCI, les pièces, le rattachement au bon exercice et l’application des droits en pleine propriété et en usufruit aux résultats saisis. Je complète séparément les actes, détails d’amortissement et conventions de répartition particulières si nécessaires.</span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-or min-h-11">Calculer la 2072-C</button>
          <button type="submit" value="pdf" className="btn-secondaire min-h-11">Télécharger le dossier 2072-C (PDF)</button>
        </div>
        {erreur && <p className="err" role="alert">{erreur}</p>}
      </section>
    </form>
    {resultat && <section className="loc-carte space-y-3" aria-labelledby="titre-resultat-sci">
      <h2 id="titre-resultat-sci" className="text-lg font-semibold">Résultats fiscaux et répartition</h2>
      <dl className="divide-y divide-border">{[
        ["Revenus fonciers · résultat net (ligne 26)", resultat.foncier.F],
        ["BIC / IS · résultat fiscal (RE35)", resultat.bicis["35"]],
        ["BA · résultat fiscal (RE35)", resultat.ba["35"]],
        ["Solde de CRL", resultat.soldeCrl * 100],
      ].map(([label, m]) => <div key={label} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
        <dt>{label}</dt><dd className="font-semibold">{euro.format(Number(m) / 100)}</dd>
      </div>)}</dl>
      <ul className="divide-y divide-border">{resultat.repartition.map(a => <li key={`${a.nom}|${a.siren}`} className="py-2 text-sm">
        {a.nom} · {REGIMES_ASSOCIE_2072_C[a.regime]} · {euro.format(a.revenus.F ?? a.revenus["30"] ?? 0)}
      </li>)}</ul>
    </section>}
  </>;
}
