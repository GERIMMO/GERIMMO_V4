import { createRoot } from "react-dom/client";
import { VisiteCandidat } from "@/domaines/03-mise-en-location/visite-candidat";
import type { DemandeVisite, RetourVisite, VueVisites } from "@/domaines/03-mise-en-location/visite";

declare global {
  interface Window {
    demanderVisite: (demande: DemandeVisite) => Promise<RetourVisite>;
    placesLibres: () => Promise<VueVisites>;
  }
}

window.placesLibres().then(initiale => {
  createRoot(document.querySelector("main")!).render(
    <VisiteCandidat initiale={initiale} reserverAction={window.demanderVisite} />
  );
});
