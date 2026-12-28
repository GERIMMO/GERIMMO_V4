import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { ExclusionReseau, type FicheExclusion, type DecisionExclusion, type ResultatExclusion } from "@/domaines/08-artisans/exclusion";

declare function ficheEntreprise(): Promise<FicheExclusion>;
declare function transmettre(choix: DecisionExclusion): Promise<ResultatExclusion>;

installerProtectionSaisie();
const racine = createRoot(document.querySelector("main")!);
void ficheEntreprise().then(fiche => racine.render(<ExclusionReseau fiche={fiche} deciderAction={transmettre} />));
