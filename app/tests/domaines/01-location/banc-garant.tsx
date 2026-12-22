import { createRoot } from "react-dom/client";
import { EspaceGarant } from "@/domaines/01-location/espace-garant";
import type { VueGarant } from "@/domaines/01-location/caution";

declare const lire: () => Promise<VueGarant | null>;
declare const copier: (version: string, piece: "bail" | "acte") => Promise<number[]>;
declare const verifier: (version: string, mention: string) => Promise<boolean>;

void lire().then(dossier => {
  createRoot(document.querySelector("main")!).render(
    <EspaceGarant dossier={dossier} verifierAction={verifier}
      copierAction={async (version, piece) => new Uint8Array(await copier(version, piece))} />
  );
});
