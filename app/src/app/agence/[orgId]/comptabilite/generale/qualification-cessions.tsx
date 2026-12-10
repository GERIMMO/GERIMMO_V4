"use client";

import { useState, type FormEvent } from "react";
import { euroComptable, type etatImmobilisations } from "@/lib/immobilisations-comptables";
import { csvCessionsProfessionnelles, qualifierCessionProfessionnelle, type VentilationCession } from "@/lib/cession-fiscale-professionnelle";

type Sorties = ReturnType<typeof etatImmobilisations>["sorties"];
const classe = "min-h-11 w-full rounded-lg border border-input bg-background px-3";

export function QualificationCessions({ sorties, regime }: { sorties: Sorties; regime: "is" | "bic_reel" }) {
  const [retours, afficher] = useState<Record<string, string | VentilationCession>>({});
  const retenues = Object.values(retours).filter((v): v is VentilationCession => typeof v !== "string");
  function qualifier(event: FormEvent<HTMLFormElement>, sortie: Sorties[number]) {
    event.preventDefault();
    const r = qualifierCessionProfessionnelle(sortie, regime, new FormData(event.currentTarget));
    afficher(etat => ({ ...etat, [sortie.ecriture_id]: "erreur" in r ? r.erreur! : { sortie, fiscal: r } }));
  }
  return <section className="loc-carte space-y-3" aria-labelledby="titre-cessions-fiscales">
    <h2 className="text-lg font-semibold" id="titre-cessions-fiscales">Ventilation fiscale des cessions professionnelles</h2>
    <p className="text-sm text-muted-foreground">{regime === "is"
      ? "Ventilez les sorties qui relèvent du résultat imposable à l’IS de droit commun."
      : "Chiffrez les sorties relevant du régime des plus-values professionnelles. La vente d’un immeuble en LMNP relève du calcul des plus-values immobilières des particuliers."}</p>
    <p className="text-sm text-muted-foreground">Téléchargez la ventilation après vérification. La saisie de cette fiche reste sur cet écran.</p>
    {sorties.map(sortie => {
      const retour = retours[sortie.ecriture_id];
      return <details className="rounded border border-border p-3" key={sortie.ecriture_id}>
        <summary className="min-h-9 cursor-pointer content-center font-medium">{sortie.libelle} · {sortie.reference_actif}</summary>
        <form data-saisie-libre className="mt-3 space-y-3" onSubmit={e => qualifier(e, sortie)} onChange={() => afficher(etat => {
          if (!Object.hasOwn(etat, sortie.ecriture_id)) return etat;
          const suivant = { ...etat };
          delete suivant[sortie.ecriture_id];
          return suivant;
        })}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Valeur d’actif fiscale avant amortissements (€)
              <input name="base" className={classe} inputMode="decimal" maxLength={14} required />
            </label>
            <label className="grid gap-1 text-sm">Amortissements fiscalement déduits (€)
              <input name="amortissement" className={classe} inputMode="decimal" maxLength={14} />
            </label>
            <label className="grid gap-1 text-sm">Bien amortissable
              <select name="amortissable" className={classe} defaultValue={sortie.amortissements > 0 ? "oui" : "non"}>
                <option value="oui">Oui</option><option value="non">Non</option>
              </select>
            </label>
            {regime === "bic_reel" && <label className="grid gap-1 text-sm">Durée de détention à la sortie
              <select name="duree" className={classe} defaultValue="" required>
                <option value="" disabled>Choisir la durée</option><option value="courte">Moins de deux ans</option><option value="longue">Deux ans ou plus</option>
              </select>
            </label>}
          </div>
          <label className="grid gap-1 text-sm">Références des justificatifs fiscaux
            <input name="reference-fiscale" className={classe} minLength={6} maxLength={200} required />
          </label>
          <label className="flex items-start gap-2 text-sm"><input name="confirme" type="checkbox" className="mt-1" value="oui" required />
            <span>J’ai vérifié le régime professionnel de droit commun. L’opération comporte uniquement les amortissements déduits saisis et relève du calcul ordinaire, sans exonération, amortissement irrégulier ni étalement.</span>
          </label>
          <button type="submit" className="btn-secondaire min-h-11">Calculer la ventilation</button>
          {typeof retour === "string" ? <p className="err" role="alert">{retour}</p>
            : retour && <dl className="grid gap-2 sm:grid-cols-3 text-sm">
              <div><dt>Court terme</dt><dd className="font-semibold">{euroComptable(retour.fiscal.courtTerme)}</dd></div>
              <div><dt>Long terme</dt><dd className="font-semibold">{euroComptable(retour.fiscal.longTerme)}</dd></div>
              <div><dt>Écart fiscal moins comptable</dt><dd className="font-semibold">{euroComptable(retour.fiscal.differenceBrute)}</dd></div>
            </dl>}
        </form>
      </details>;
    })}
    {retenues.length > 0 && <a className="btn-secondaire inline-flex min-h-11 items-center" download="2033c-ventilation-cessions.csv"
      href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvCessionsProfessionnelles(retenues, sorties.length))}`}>Télécharger la ventilation 2033-C (CSV)</a>}
  </section>;
}
