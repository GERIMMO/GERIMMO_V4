import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import type { ExemplesRecette } from "@/socle/recette-exemples";
import { RecettePhaseUn } from "@/socle/recette-phase-un";

declare function exemples(): Promise<ExemplesRecette>;
void exemples().then(donnees => {
  installerProtectionSaisie();
  const cible = document.querySelector("main")!;
  const conteneur = document.createElement("div");
  cible.replaceWith(conteneur);
  createRoot(conteneur).render(<RecettePhaseUn exemples={donnees} />);
});
