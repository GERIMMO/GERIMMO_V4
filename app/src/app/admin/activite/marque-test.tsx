"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { marquerCompteTest } from "@/app/actions/activite";

/**
 * Mission Thira, phase 4 (07/12/2026) : le bouton qui marque un compte « test » ou retire la marque. Réservé au
 * superviseur permanent (`modifiable`) ; sinon, seul l'état est affiché. Le compte est désigné par son identifiant, jamais
 * par son adresse.
 */
export function MarqueTest({ compte, email, test, modifiable }: { compte: string; email: string; test: boolean; modifiable: boolean }) {
  const [retour, action, pending] = useActionState(marquerCompteTest, {});
  if (!modifiable) return null;
  return (
    <div className="space-y-1">
      <form action={action} data-saisie-confirmee>
        <input type="hidden" name="compte" value={compte} />
        <input type="hidden" name="test" value={test ? "non" : "oui"} />
        <BoutonEnvoi variant="outline" size="sm" enCours={pending} enCoursTexte="Enregistrement…"
          aria-label={test ? `Compter de nouveau ${email}` : `Marquer ${email} comme compte de test`}>
          {test ? "Compter de nouveau" : "Marquer comme test"}
        </BoutonEnvoi>
      </form>
      {retour.erreur && <p role="alert" className="err text-sm">{retour.erreur}</p>}
      {retour.succes && <p role="status" className="text-sm">{retour.succes}</p>}
    </div>
  );
}
