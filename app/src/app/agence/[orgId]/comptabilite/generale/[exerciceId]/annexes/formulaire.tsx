"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";

import { useState } from "react";
import { enregistrerAnnexesSimplifiees, type EtatLivre } from "@/app/actions/comptabilite-generale";
import {
  AUTRES_2033_E, COLONNES_CAPITAL, COLONNES_FILIALES, EFFECTIFS_2033_E, groupes2033E, type AnnexesComptables,
} from "@/lib/annexes-comptables";
import type { MillesimeLiasse } from "@/lib/millesimes-liasse";
import { chiffreComptable } from "@/lib/comptabilite-generale";
import { useActionFormulaire } from "@/lib/use-action-formulaire";

const champ = "min-h-11 w-full rounded-lg border border-input bg-background px-3";
const libellesCvae = {
  neant: "Néant confirmé",
  calcul: "Valeur ajoutée et effectifs",
  mono: "Mono-établissement, dispense vérifiée",
  multi: "Déclaration 1330-CVAE-SD séparée",
} as const;

export function FormulaireAnnexes({ orgId, exercice, version, annexes, estIS, millesime }: {
  orgId: string; exercice: string; version: number; annexes: AnnexesComptables | null; estIS: boolean; millesime: MillesimeLiasse;
}) {
  const [mode, changerMode] = useState<keyof typeof libellesCvae>(annexes?.cvae.mode ?? "calcul");
  const [societe, changerSociete] = useState(annexes?.societe ?? estIS);
  const { etat, enCours, soumettre } = useActionFormulaire<EtatLivre>(enregistrerAnnexesSimplifiees.bind(null, orgId, exercice, version));
  const ligneCapital = annexes?.capital.map(c => COLONNES_CAPITAL.map(([k]) => c[k]).join("\t")).join("\n");
  const ligneFiliale = annexes?.filiales.map(c => COLONNES_FILIALES.map(([k]) => k === "taux" ? chiffreComptable(c[k]) : c[k]).join("\t")).join("\n");
  const champs = (colonnes: ReadonlyArray<readonly [string, string]>, personnes = false) => colonnes.map(([k, libelle]) => {
    const valeur = annexes?.cvae.cases[k];
    return <label className="grid gap-1 text-sm" key={k}>{k} · {libelle}
      <input className={champ} name={k} inputMode={personnes ? "numeric" : "decimal"} maxLength={14}
        defaultValue={valeur === undefined ? "" : personnes ? String(valeur) : chiffreComptable(valeur)} />
    </label>;
  });
  return (
    <form className="space-y-5" onSubmit={soumettre} data-saisie-confirmee>
      <section className="loc-carte space-y-3" aria-labelledby="titre-cvae">
        <h2 className="text-lg font-semibold" id="titre-cvae">2033-E · Effectifs et valeur ajoutée</h2>
        <label className="grid gap-1 text-sm">Situation de la 2033-E
          <select className={champ} name="mode" value={mode} onChange={e => changerMode(e.target.value as keyof typeof libellesCvae)}>
            {Object.entries(libellesCvae).map(([v, libelle]) => <option value={v} key={v}>{libelle}</option>)}
          </select>
        </label>
        <div hidden={mode === "neant"}>
          <fieldset className="min-w-0 space-y-3" disabled={mode === "neant"}>
            <legend className="text-sm text-muted-foreground">Reprenez les montants qualifiés selon la notice, en euros. Laissez vide une case sans montant.</legend>
            {groupes2033E(millesime).map(g => <details className="rounded border border-border p-3" key={g.total}>
              <summary className="min-h-9 cursor-pointer content-center font-medium">{g.titre}</summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">{champs(g.postes)}</div>
            </details>)}
            <details className="rounded border border-border p-3">
              <summary className="min-h-9 cursor-pointer content-center font-medium">Effectifs</summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">{champs(EFFECTIFS_2033_E, true)}</div>
            </details>
            {(mode === "mono" || mode === "multi") && <div className="space-y-2">
              <p className="text-sm text-muted-foreground">La case 117 est à renseigner pour la CVAE. En mono-établissement, renseignez aussi les cases 022 et 023 et la période de référence. Vérifiez les conditions de la dispense dans la notice.</p>
              <div className="grid gap-3 sm:grid-cols-2">{champs(AUTRES_2033_E)}</div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="grid gap-1 text-sm">Début de référence<input className={champ} type="date" name="debut" defaultValue={annexes?.cvae.debut} /></label>
                <label className="grid gap-1 text-sm">Fin de référence<input className={champ} type="date" name="fin" defaultValue={annexes?.cvae.fin} /></label>
                <label className="grid gap-1 text-sm">Date de cessation<input className={champ} type="date" name="cessation" defaultValue={annexes?.cvae.cessation} /></label>
              </div>
            </div>}
          </fieldset>
        </div>
      </section>
      <section className="loc-carte space-y-3" aria-labelledby="titre-capital">
        <h2 className="text-lg font-semibold" id="titre-capital">2033-F et G · Capital et participations</h2>
        <label className="grid gap-1 text-sm">Forme de l’entité
          <select className={champ} name="societe" value={societe ? "oui" : "non"} onChange={e => changerSociete(e.target.value === "oui")}>
            <option value="non">Entreprise individuelle</option>
            <option value="oui">Société</option>
          </select>
        </label>
        <div hidden={!societe}>
          <fieldset className="min-w-0 space-y-3" disabled={!societe}>
            <legend className="text-sm text-muted-foreground">Collez les lignes d’un tableur en respectant l’ordre des colonnes et en gardant les cellules inutilisées vides. Une ligne par associé ou société, sans en-tête.</legend>
            <label className="grid gap-1 text-sm">
              <span>Associés et actionnaires · 2033-F</span>
              <textarea rows={5} name="capital" className={champ + " py-2"} defaultValue={ligneCapital} aria-describedby="ordre-capital" maxLength={120000} />
            </label>
            <p id="ordre-capital" className="text-sm text-muted-foreground">Indiquez tous les associés pour calculer le total des parts. Colonnes dans l’ordre présenté : {COLONNES_CAPITAL.map(([, l]) => l).join(" · ")}.</p>
            <label className="grid gap-1 text-sm">
              <span>Filiales et participations · 2033-G</span>
              <textarea rows={4} name="filiales" className={champ + " py-2"} defaultValue={ligneFiliale} aria-describedby="ordre-filiales" maxLength={120000} />
            </label>
            <p id="ordre-filiales" className="text-sm text-muted-foreground">Indiquez les détentions directes d’au moins 10 %. Laissez vide si aucune. Colonnes dans l’ordre présenté : {COLONNES_FILIALES.map(([, l]) => l).join(" · ")}.</p>
          </fieldset>
        </div>
      </section>
      <section className="loc-carte space-y-3">
        <label className="grid gap-1 text-sm">Références des justificatifs
          <input name="justification" className={champ} minLength={6} maxLength={1200} required defaultValue={annexes?.justification} />
        </label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirme_annexes" value="oui" required className="mt-1" />
          J’ai vérifié les montants retenus, la situation CVAE et, pour une société, le détail du capital et des participations.
        </label>
        <BoutonEnvoi className="btn-or min-h-11" enCours={enCours}>Enregistrer les annexes</BoutonEnvoi>
        {etat.erreur && <p className="err" role="alert">{etat.erreur}</p>}
      </section>
    </form>
  );
}
