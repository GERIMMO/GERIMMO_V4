import { createRoot } from "react-dom/client";
import { PrevisualisationBail } from "@/domaines/01-location/previsualisation-bail";
import type { ApercuBail } from "@/domaines/01-location/modele-nu";

declare const consulter: () => Promise<ApercuBail | null>;

void consulter().then(apercu => {
  createRoot(document.querySelector("main")!).render(<PrevisualisationBail apercu={apercu} />);
});
