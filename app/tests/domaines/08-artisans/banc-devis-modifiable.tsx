import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { DevisModifiable } from "@/domaines/08-artisans/devis-modifiable";
import type { DemandeChiffrage } from "@/domaines/08-artisans/reperes-devis";
import type { Devis } from "@/domaines/08-artisans/choix";

declare function charger(): Promise<DemandeChiffrage>;
declare function deposer(offre: Devis): Promise<void>;

installerProtectionSaisie();
const racine = createRoot(document.querySelector("main")!);
async function afficher() {
  racine.render(<DevisModifiable fiche={await charger()} deposerAction={deposer} />);
}
window.addEventListener("actualiser", () => void afficher());
void afficher();
