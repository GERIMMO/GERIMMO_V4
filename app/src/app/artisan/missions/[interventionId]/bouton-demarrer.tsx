"use client";

import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { useFormStatus } from "react-dom";
import {
  demarrerMonIntervention,
  type EtatArtisanAction,
} from "@/app/actions/artisan";
import { CLASSE_AIDE, CLASSE_BOUTON_PRINCIPAL, CLASSE_BOUTON_SOBRE, CLASSE_BOUTON_SOBRE_EN_LIGNE, Erreur } from "../../ui";

// « Je suis sur place » : le geste qui ouvre le compte rendu. La base accepte
// le démarrage depuis « acceptée » comme depuis « planifiée » — un dépannage
// urgent se fait parfois avant qu'un créneau ait été calé. On le propose donc
// aussi sans rendez-vous, mais en second rôle : le chemin normal reste de
// caler le rendez-vous d'abord.
function Bouton({ className }: { className: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? "Démarrage…" : "Je démarre l'intervention"}
    </button>
  );
}

export function BoutonDemarrer({
  interventionId,
  sansRendezVous = false,
  discret = false,
  sansPhrase = false,
}: {
  /** Reprise du lot 60 (R8) : l'écran écrit lui-même sa mise en garde, juste dessous — une seule suffit. */
  sansPhrase?: boolean;
  interventionId: string;
  sansRendezVous?: boolean;
  /** En second rôle, quand l'écran dit déjà qu'il n'y a rien à faire (25/09, A10) : bouton sobre à la largeur du
   *  libellé (lot C du visuel, 17/12), et non plus un texte souligné. */
  discret?: boolean;
}) {
  const [etat, action] = useActionState<EtatArtisanAction, FormData>(
    demarrerMonIntervention.bind(null, interventionId),
    {}
  );

  if (discret) {
    return (
      <form data-saisie-confirmee action={action} className="inline">
        {etat.erreur && <Erreur>{etat.erreur}</Erreur>}
        <Bouton className={CLASSE_BOUTON_SOBRE_EN_LIGNE} />
      </form>
    );
  }
  return (
    <form data-saisie-confirmee action={action} className="space-y-2">
      {etat.erreur && <Erreur>{etat.erreur}</Erreur>}
      <Bouton className={sansRendezVous ? CLASSE_BOUTON_SOBRE : CLASSE_BOUTON_PRINCIPAL} />
      {sansRendezVous && !sansPhrase && (
        <p className={CLASSE_AIDE}>
          Si vous intervenez sans attendre le rendez-vous.
        </p>
      )}
    </form>
  );
}
