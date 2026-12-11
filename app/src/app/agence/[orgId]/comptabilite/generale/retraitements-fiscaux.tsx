"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";

import { consignerRetraitements } from "@/app/actions/comptabilite-generale";
import { chiffreComptable } from "@/lib/comptabilite-generale";
import type { Retraitements } from "@/lib/etats-comptables";
import { useActionStateProtegee } from "@/lib/use-action-state-protegee";

const CHAMP = "min-h-11 w-full rounded-lg border border-input bg-background px-3";

export function RetraitementsFiscaux({ orgId, exercice, donnees, estIS }: {
  orgId: string; exercice: string; donnees: Retraitements | null; estIS: boolean;
}) {
  const [etat, action, attente] = useActionStateProtegee(consignerRetraitements.bind(null, orgId, exercice, donnees?.version ?? 0), {});
  const champs = [
    { nom: "reintegrations", libelle: "Réintégrations", montant: donnees?.reintegrations },
    { nom: "deductions", libelle: "Déductions", montant: donnees?.deductions },
  ];
  if (estIS) champs.push({ nom: "deficits", libelle: "Déficits antérieurs imputés", montant: donnees?.deficits_imputes });
  return (
    <details className="space-y-2">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">{donnees ? "Modifier les retraitements fiscaux" : "Consigner les retraitements fiscaux"}</summary>
      <form data-saisie-confirmee className="space-y-3" action={action}>
        <p className="text-sm">{estIS ? "Reportez les ajustements et les déficits imputables justifiés." : "Vérifiez le plafond des amortissements déductibles. Les déficits antérieurs se traitent dans la déclaration personnelle."}</p>
        {!estIS && <input type="hidden" name="deficits" value="0" />}
        <div className="grid gap-3 sm:grid-cols-3">
          {champs.map(c => <label className="grid min-w-0 gap-1 text-sm" key={c.nom}>{c.libelle} (€)
            <input className={CHAMP} inputMode="decimal" name={c.nom} defaultValue={chiffreComptable(c.montant ?? 0)} required />
          </label>)}
        </div>
        <label className="grid gap-1 text-sm">Pièces et explication des ajustements<textarea className={`${CHAMP} py-2`} name="justification"
          required minLength={6} maxLength={2000} defaultValue={donnees?.justification} /></label>
        <label className="flex items-start gap-2 text-sm"><input required type="checkbox" className="mt-1" name="confirme" value="oui" />
          <span>J’ai vérifié que l’exercice relève de la liasse simplifiée 2033 et que les montants saisis sont justifiés.</span></label>
        <BoutonEnvoi className="btn-secondaire min-h-11" enCours={attente}>Enregistrer les retraitements</BoutonEnvoi>
        {etat.erreur && <p className="err" role="alert">{etat.erreur}</p>}
        {etat.succes && <p role="status">{etat.succes}</p>}
      </form>
    </details>
  );
}
