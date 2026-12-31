"use client";

import { ChevronDown } from "lucide-react";
import { useCallback, useSyncExternalStore } from "react";

function trouverDetails(cible: string) {
  const element = document.getElementById(cible);
  return element instanceof HTMLDetailsElement ? element : null;
}

export function BoutonPlusTaches({ cible }: { cible: string }) {
  const suivreOuverture = useCallback((actualiser: () => void) => {
    const details = trouverDetails(cible);
    details?.addEventListener("toggle", actualiser);
    return () => details?.removeEventListener("toggle", actualiser);
  }, [cible]);
  const ouvert = useSyncExternalStore(suivreOuverture, () => trouverDetails(cible)?.open ?? false, () => false);

  return <button type="button" aria-controls={cible} aria-expanded={ouvert} onClick={() => {
    const details = trouverDetails(cible);
    if (details) details.open = !details.open;
  }}>
    {ouvert ? "Moins" : "Plus"}<ChevronDown size={15} aria-hidden="true" />
  </button>;
}
