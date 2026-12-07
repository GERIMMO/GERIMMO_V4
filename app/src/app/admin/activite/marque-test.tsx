"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { marquerCompteTest } from "@/app/actions/activite";

/**
 * Mission Thira, phase 4 (07/12/2026) : le bouton qui marque un compte « test » ou retire la marque. Réservé au
 * superviseur permanent (`modifiable`) ; sinon, seul l'état est affiché. Le compte est désigné par son identifiant, jamais
 * par son adresse.
 */
/** Le texte visible du bouton, repris en tête de son nom accessible. */
export function libelleMarqueTest(test: boolean): string {
  return test ? "Compter de nouveau" : "Marquer comme test";
}

export function MarqueTest({ compte, email, test, modifiable }: { compte: string; email: string; test: boolean; modifiable: boolean }) {
  const [retour, action, pending] = useActionState(marquerCompteTest, {});
  if (!modifiable) return null;
  return (
    <div className="space-y-1">
      <form action={action} data-saisie-confirmee>
        <input type="hidden" name="compte" value={compte} />
        <input type="hidden" name="test" value={test ? "non" : "oui"} />
        {/* Le nom accessible COMMENCE par le texte visible (WCAG 2.5.3, règle axe « label-content-name-mismatch ») :
            une commande vocale « Marquer comme test » doit trouver le bouton ; l'adresse précise lequel. */}
        <BoutonEnvoi variant="outline" size="sm" enCours={pending} enCoursTexte="Enregistrement…"
          aria-label={`${libelleMarqueTest(test)} : ${email}`}>
          {libelleMarqueTest(test)}
        </BoutonEnvoi>
      </form>
      {retour.erreur && <p role="alert" className="err text-sm">{retour.erreur}</p>}
      {retour.succes && <p role="status" className="text-sm">{retour.succes}</p>}
    </div>
  );
}
