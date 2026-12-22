import { createRoot } from "react-dom/client";
import { SuiviImpayes } from "@/domaines/01-location/suivi-impayes";
import type { VueSuivi } from "@/domaines/01-location/suivi-plan";

declare const lire: () => Promise<VueSuivi | null>;
void lire().then(vue => {
  createRoot(document.querySelector("main")!).render(
    <SuiviImpayes initial={vue} actualiserAction={lire} />
  );
});
