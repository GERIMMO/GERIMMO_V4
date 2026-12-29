"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ActionExport, Sortie } from "./export";

export function ActionsExport({ obtenirAction }: { obtenirAction: (action: ActionExport) => Promise<Sortie> }) {
  const enCours = useRef(false);
  const [attente, patienter] = useState(false);
  const [message, informer] = useState("");

  async function demander(action: ActionExport) {
    if (enCours.current) return;
    enCours.current = true;
    patienter(true);
    informer("Vérification de l’annonce…");
    try {
      const sortie = await obtenirAction(action);
      if (sortie.type === "refus") {
        informer(sortie.motifs.join(" "));
      } else if (sortie.type === "copier" && action === "copier") {
        await navigator.clipboard.writeText(sortie.texte);
        informer("Texte copié. Ajoutez les étiquettes du dossier sur le site choisi.");
      } else if (sortie.type === "telecharger" && action === "telecharger") {
        const fichier = new Blob([Uint8Array.from(sortie.archive)], { type:"application/zip" });
        const lien = document.createElement("a");
        lien.href = URL.createObjectURL(fichier);
        lien.download = "annonce.zip";
        lien.click();
        setTimeout(() => URL.revokeObjectURL(lien.href), 30000);
        informer("Téléchargement lancé. Ouvrez le dossier puis l’annonce pour vérifier le rendu.");
      } else throw new Error();
    } catch {
      informer("Opération impossible. Vérifiez les autorisations du navigateur puis réessayez.");
    } finally {
      enCours.current = false;
      patienter(false);
    }
  }

  return (
    <section aria-label="Publication manuelle" className="space-y-3">
      <p>Reprenez le texte, les deux étiquettes en couleur et les photos du dossier sur le site choisi.
        Ces actions ne publient rien.</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" disabled={attente} onClick={() => demander("copier")}>Copier l’annonce</Button>
        <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal"
          disabled={attente} onClick={() => demander("telecharger")}>Télécharger le dossier de publication</Button>
      </div>
      <p role="status">{message}</p>
    </section>
  );
}
