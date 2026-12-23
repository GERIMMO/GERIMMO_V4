import { createRoot } from "react-dom/client";
import { RevisionLoyer } from "@/domaines/01-location/revision-loyer";
import type { ChoixRevision, VueRevision } from "@/domaines/01-location/validation-irl";

declare const lire: () => Promise<VueRevision | null>;
declare const decider: (empreinte: string, choix: ChoixRevision) => Promise<VueRevision>;
void lire().then(vue => {
  createRoot(document.querySelector("main")!).render(<RevisionLoyer vue={vue} deciderAction={decider} />);
});
