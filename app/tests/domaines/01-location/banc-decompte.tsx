import { createRoot } from "react-dom/client";
import { DecompteAnnuel } from "@/domaines/01-location/decompte-annuel";
import type { VueDecompte } from "@/domaines/01-location/decompte";

declare const lire: () => Promise<VueDecompte | null>;
declare const consulter: (id: string) => Promise<string>;

void lire().then(vue => {
  createRoot(document.querySelector("main")!).render(<DecompteAnnuel vue={vue} consulterAction={consulter} />);
});
