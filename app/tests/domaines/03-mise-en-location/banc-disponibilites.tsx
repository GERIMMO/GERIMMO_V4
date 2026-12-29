import { createRoot } from "react-dom/client";
import { VisitesProprietaire } from "@/domaines/03-mise-en-location/visites-proprietaire";
import type { DemandePlage, RetourPlage, VuePlages } from "@/domaines/03-mise-en-location/disponibilites";

declare global {
  interface Window {
    modifierPlage: (demande: DemandePlage) => Promise<RetourPlage>;
    mesPlages: () => Promise<VuePlages>;
  }
}

window.mesPlages().then(initiale => {
  createRoot(document.querySelector("main")!).render(
    <VisitesProprietaire initiale={initiale} modifierAction={window.modifierPlage} />
  );
});
