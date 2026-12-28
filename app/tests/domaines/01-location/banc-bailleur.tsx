import { createRoot } from "react-dom/client";
import { PartiesBailleur } from "@/domaines/01-location/parties-bailleur";
import type { VueBailleur } from "@/domaines/01-location/bailleur";

declare const consulter: () => Promise<VueBailleur | null>;

void consulter().then(vue => {
  createRoot(document.querySelector("main")!).render(<PartiesBailleur vue={vue} />);
});
