import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MesLoyers } from "@/domaines/01-location/loyers-locataire";
import type { ChoixReception, Reception, VueLocataire } from "@/domaines/01-location/mes-loyers";

declare const consulter: () => Promise<VueLocataire | null>;
declare const telecharger: (id: string) => Promise<string>;
declare const modifier: (choix: ChoixReception) => Promise<Reception>;

void consulter().then((dossier) => {
  createRoot(document.querySelector("main")!).render(
    <StrictMode><MesLoyers dossier={dossier} telechargerAction={telecharger} modifierAction={modifier} /></StrictMode>,
  );
});
