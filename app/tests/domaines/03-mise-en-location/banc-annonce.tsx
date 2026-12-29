import { createRoot } from "react-dom/client";
import { ApercuAnnonce } from "@/domaines/03-mise-en-location/apercu-annonce";
import type { Apercu } from "@/domaines/03-mise-en-location/annonce";

const racine = createRoot(document.querySelector("main")!);
document.addEventListener("apercu", (evenement) => {
  racine.render(<ApercuAnnonce apercu={(evenement as CustomEvent<Apercu>).detail} />);
});
