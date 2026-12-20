import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LotsDuBien } from "@/domaines/01-location/lots-du-bien";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import type { RetourLot, SaisieLot, VueParc } from "@/domaines/01-location/parc";

declare const consulter: () => Promise<VueParc | null>;
declare const ajouter: (saisie: SaisieLot) => Promise<RetourLot>;

void consulter().then(initial => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(
    <StrictMode><LotsDuBien initial={initial} ajouterAction={ajouter} /></StrictMode>,
  );
});
