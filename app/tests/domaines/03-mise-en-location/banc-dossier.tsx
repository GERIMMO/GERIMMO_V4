import { createRoot } from "react-dom/client";
import { DepotDossier } from "@/domaines/03-mise-en-location/depot-dossier";
import type { DemandeDepot, VueDepot } from "@/domaines/03-mise-en-location/dossier";

declare global {
  interface Window {
    ouvrirDepot: (demande: DemandeDepot) => Promise<boolean>;
    vueDepot: () => Promise<VueDepot>;
  }
}

window.vueDepot().then(vue => {
  createRoot(document.querySelector("main")!).render(<DepotDossier vue={vue} ouvrirAction={window.ouvrirDepot} />);
});
