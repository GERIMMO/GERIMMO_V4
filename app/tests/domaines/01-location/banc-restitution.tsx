import { createRoot } from "react-dom/client";
import { DecompteRestitution } from "@/domaines/01-location/decompte-restitution";
import type { VueRestitution } from "@/socle/restitution-depot";

declare const lire: () => Promise<VueRestitution>;
declare const constater: () => Promise<VueRestitution>;
declare const telecharger: (id?: string) => Promise<string>;

void lire().then(vue => {
  createRoot(document.querySelector("main")!).render(
    <DecompteRestitution initiale={vue} constaterAction={constater} telechargerAction={telecharger} />,
  );
});
