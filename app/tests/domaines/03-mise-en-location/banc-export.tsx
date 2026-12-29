import { createRoot } from "react-dom/client";
import { ActionsExport } from "@/domaines/03-mise-en-location/actions-export";
import type { ActionExport, Sortie } from "@/domaines/03-mise-en-location/export";

declare global {
  interface Window { obtenirAction: (action: ActionExport) => Promise<Sortie> }
}

createRoot(document.querySelector("main")!).render(<ActionsExport obtenirAction={window.obtenirAction} />);
