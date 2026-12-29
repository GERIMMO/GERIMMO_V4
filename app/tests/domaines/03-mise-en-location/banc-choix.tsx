import { createRoot } from "react-dom/client";
import { ChoixLocataire } from "@/domaines/03-mise-en-location/choix-locataire";
import type { Confirmation, ReferenceChoix, VueChoix } from "@/domaines/03-mise-en-location/choix";

declare global {
  interface Window {
    listeChoix: () => Promise<VueChoix>;
    ouvrirJustificatifs: (reference: ReferenceChoix) => Promise<boolean>;
    confirmerLocataire: (demande: Confirmation) => Promise<boolean>;
  }
}

window.listeChoix().then(vue => {
  // Les polices de l’application ne sont pas téléchargées sur le banc.
  document.documentElement.style.setProperty("--font-interface", "system-ui");
  document.documentElement.style.setProperty("--font-titres", "Georgia, serif");
  createRoot(document.querySelector("main")!).render(
    <ChoixLocataire vue={vue} consulterAction={window.ouvrirJustificatifs} confirmerAction={window.confirmerLocataire} />,
  );
});
