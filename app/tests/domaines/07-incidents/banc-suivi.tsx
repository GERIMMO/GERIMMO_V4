import { createRoot } from "react-dom/client";
import { FilIncident } from "@/domaines/07-incidents/fil";
import type { Suivi } from "@/domaines/07-incidents/suivi";

declare function consulter(): Promise<Suivi>;

void consulter().then(suivi => {
  createRoot(document.querySelector("main")!).render(<FilIncident suivi={suivi} />);
});
