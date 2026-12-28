import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { EspaceMission } from "@/domaines/08-artisans/espace-mission";
import type { CompteRendu, Reponse } from "@/domaines/08-artisans/mission";

declare function etat(): Promise<"proposee" | "confirmee">;
declare function repondre(r: Reponse): Promise<void>;
declare function commencer(): Promise<void>;
declare function photo(octets: number[]): Promise<string>;
declare function finir(r: CompteRendu): Promise<void>;
void etat().then(valeur => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(
    <EspaceMission etat={valeur} repondreAction={repondre} demarrerAction={commencer}
      photoAction={async f => photo(Array.from(new Uint8Array(await f.arrayBuffer())))} terminerAction={finir} />);
});
