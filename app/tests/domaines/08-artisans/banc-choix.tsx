import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { Comparaison } from "@/domaines/08-artisans/comparaison";
import type { Choix, Proposition } from "@/domaines/08-artisans/choix";

declare function comparer(): Promise<Proposition[]>;
declare function confirmer(choix: Choix): Promise<void>;

void comparer().then(offres => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(<Comparaison offres={offres} choisirAction={confirmer} />);
});
