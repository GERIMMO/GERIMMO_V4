import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { RecettePhaseUn } from "@/socle/recette-phase-un";
import type { ExemplesRecette } from "@/socle/recette-exemples";
import { Parcours } from "@/socle/interventions/parcours";
import type { Vue } from "@/socle/interventions/lecture";
import type { Action } from "@/socle/interventions/envoi";

declare function exemples(): Promise<ExemplesRecette>;
declare function espace(): Promise<Vue>;
declare const transmettre: Action;

installerProtectionSaisie();
const cible = document.createElement("div");
document.querySelector("main")!.replaceWith(cible);
const racine = createRoot(cible);

// Le guide vit dans l’onglet. La page du bailleur relit le dossier du serveur
// après chaque réponse, comme lors d’une actualisation par Next.js.
async function afficher() {
  if (typeof exemples === "function") {
    racine.render(<RecettePhaseUn exemples={await exemples()} />);
    return;
  }
  racine.render(<Parcours vue={await espace()} envoyerAction={async commande => {
    const resultat = await transmettre(commande);
    await afficher();
    return resultat;
  }} />);
}
void afficher();
