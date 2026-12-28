import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { ChoixPublication } from "@/domaines/08-artisans/choix-publication";
import { Comparaison } from "@/domaines/08-artisans/comparaison";
import type { Choix, Proposition } from "@/domaines/08-artisans/choix";

declare function comparer(): Promise<Proposition[]>;
declare function confirmer(choix: Choix): Promise<void>;

const racine = createRoot(document.querySelector("main")!);
if (location.pathname === "/artisan/inscription") {
  racine.render(<form><ChoixPublication /></form>);
} else void comparer().then(offres => {
  installerProtectionSaisie();
  racine.render(<Comparaison offres={offres} choisirAction={confirmer} />);
});
