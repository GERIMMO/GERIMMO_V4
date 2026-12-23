"use client";

import type { ComponentProps } from "react";
import { ListeDevis } from "./liste-devis";
import { SeuilDelegation } from "./seuil-delegation";

// Le socle fournit le réglage pour les consultations ouvertes du propriétaire.
// La liste seule reste utilisable quand aucun réglage n’est proposé.
export function Comparaison({ delegation, ...liste }: ComponentProps<typeof ListeDevis> & {
  delegation?: Omit<ComponentProps<typeof SeuilDelegation>, "comparaison">;
}) {
  return delegation ? <SeuilDelegation {...delegation} comparaison={liste} /> : <ListeDevis {...liste} />;
}
