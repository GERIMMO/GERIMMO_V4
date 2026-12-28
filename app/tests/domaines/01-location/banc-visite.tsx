import { createRoot } from "react-dom/client";
import { VisiteMobile } from "@/domaines/01-location/visite-mobile";
import type { OuvertureVisite, SaisieVisite } from "@/domaines/01-location/visite";

declare const ouvrir: () => Promise<OuvertureVisite>;
declare const enregistrer: (s: SaisieVisite) => Promise<void>;

const racine = createRoot(document.querySelector("main")!);
void ouvrir().then(
  ouverture => racine.render(<VisiteMobile ouverture={ouverture} enregistrerAction={enregistrer} />),
  () => racine.render(<p role="alert">Visite indisponible.</p>),
);
