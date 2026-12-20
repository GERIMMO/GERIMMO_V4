import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LoyersBailleur } from "@/domaines/01-location/loyers-bailleur";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import type { VueLoyers, Saisie, ReponsePaiement } from "@/domaines/01-location/loyers";

declare const consulter: () => Promise<VueLoyers | null>;
declare const enregistrer: (saisie: Saisie) => Promise<ReponsePaiement>;

void consulter().then((initial) => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(
    <StrictMode><LoyersBailleur initial={initial} enregistrerAction={enregistrer} /></StrictMode>,
  );
});
