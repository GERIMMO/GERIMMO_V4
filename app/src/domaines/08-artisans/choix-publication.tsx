"use client";

import { useState } from "react";

// L'inscription d'essai propose le réseau. Revenir du privé au public
// exige un nouvel accord, même si la case avait été cochée auparavant.
export function ChoixPublication() {
  const [publicPropose, proposer] = useState(true);
  return (
    <fieldset className="grid min-w-0 gap-2 rounded-xl border p-4">
      <legend className="px-1 font-medium">Visibilité de mon entreprise</legend>
      <p className="text-sm text-muted-foreground">
        Dans cet essai, seuls les propriétaires de votre zone qui recherchent vos métiers
        peuvent trouver votre profil public. Ils voient le nom de l’entreprise, ses métiers
        et sa note publiée. Votre téléphone et votre adresse électronique restent hors des résultats.
      </p>
      <label className="flex min-h-11 items-center gap-3">
        <input type="radio" name="diffusion_profil" value="publique" checked={publicPropose}
          onChange={() => proposer(true)} className="size-5 shrink-0" />
        Profil public après vérification du SIRET et validation de mon inscription
      </label>
      <label className="flex min-h-11 items-center gap-3">
        <input type="radio" name="diffusion_profil" value="privee" checked={!publicPropose}
          onChange={() => proposer(false)} className="size-5 shrink-0" />
        Garder mon profil privé
      </label>
      {publicPropose && (
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="accord_publication" value="oui" required className="size-5 shrink-0" />
          J’accepte que mon entreprise apparaisse dans le réseau d’essai.
        </label>
      )}
      <p className="text-sm text-muted-foreground">
        Vous pourrez changer ce choix dans « Mon entreprise ». Une invitation ne rend pas votre profil public.
      </p>
    </fieldset>
  );
}
