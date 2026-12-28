import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { SeuilDelegation, type Seuil } from "@/domaines/08-artisans/seuil-delegation";

import type { Choix, Proposition } from "@/domaines/08-artisans/choix";

declare function choisir(decision: Choix): Promise<void>;
declare function lire(): Promise<Seuil & { offres?: Proposition[] }>;
declare function enregistrer(centimes: number, versionLue: number): Promise<Seuil>;

void lire().then(initial => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(
    <SeuilDelegation initial={initial} enregistrerAction={enregistrer}
      comparaison={initial.offres ? { offres: initial.offres, choisirAction: choisir } : undefined} />
  );
});
