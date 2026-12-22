import { createRoot } from "react-dom/client";
import { ConstatSortie } from "@/domaines/01-location/constat-sortie";
import type { VueSortie } from "@/socle/sortie-logement";

declare const lire: () => Promise<VueSortie>;
declare const signer: (empreinte: string) => Promise<VueSortie>;
declare const telecharger: () => Promise<string>;

void lire().then(vue => {
  createRoot(document.querySelector("main")!).render(
    <ConstatSortie initiale={vue} signerAction={signer} telechargerAction={telecharger} />,
  );
});
