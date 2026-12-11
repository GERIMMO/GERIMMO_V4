"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";

import { fermerExercice } from "@/app/actions/comptabilite-generale";
import { useActionStateProtegee } from "@/lib/use-action-state-protegee";

export function FermerUnExercice({ orgId, exercice }: { orgId: string; exercice: string }) {
  const [etat, action, attente] = useActionStateProtegee(fermerExercice.bind(null, orgId, exercice), {});
  return (
    <details className="loc-carte">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Clôturer l’exercice</summary>
      <form data-saisie-confirmee className="space-y-3" action={action}>
        <p className="text-sm">Vérifiez la banque, les immobilisations, les créances, les dettes et les opérations d’inventaire. La clôture fige les écritures et prépare le report des soldes dans l’exercice suivant.</p>
        <label className="flex items-start gap-2 text-sm"><input required type="checkbox" className="mt-1" name="confirme" value="oui" />
          <span>J’ai vérifié l’inventaire et le journal complet. Toutes les écritures de l’exercice sont validées.</span></label>
        <BoutonEnvoi className="btn-secondaire min-h-11" enCours={attente}>Confirmer la clôture définitive</BoutonEnvoi>
        {etat.erreur && <p className="err" role="alert">{etat.erreur}</p>}
      </form>
    </details>
  );
}
