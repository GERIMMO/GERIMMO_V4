import { createRoot } from "react-dom/client";
import { ConstatEntree } from "@/domaines/01-location/constat-entree";
import type { DemandeEntree, VueEntree } from "@/socle/entree-logement";

declare const lire: () => Promise<VueEntree>;
declare const signer: (empreinte: string) => Promise<VueEntree>;
declare const telecharger: () => Promise<string>;
declare const demander: (demande: DemandeEntree) => Promise<VueEntree>;

void lire().then(vue => {
  createRoot(document.querySelector("main")!).render(
    <ConstatEntree initiale={vue} signerAction={signer} telechargerAction={telecharger} completerAction={demander} />,
  );
});
