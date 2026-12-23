import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { ExamenFacture, type FactureAffichee } from "@/domaines/08-artisans/decision-facture";
import type { DecisionFacture } from "@/domaines/08-artisans/facture";
import { DepotFacture, type EtatDepot } from "@/domaines/08-artisans/depot-facture";
import type { Brouillon, Visa } from "@/domaines/08-artisans/brouillon";

declare function depot(): Promise<(EtatDepot & { copie?: Brouillon | null }) | null>;
declare function confirmerBrouillon(visa: Visa): Promise<Brouillon>;
declare function piece(octets: number[]): Promise<string>;
declare function deposer(id: string): Promise<void>;
declare function examiner(): Promise<FactureAffichee & { pdf: string }>;
declare function traiter(d: DecisionFacture): Promise<"validee" | "refusee">;
void depot().then(async etat => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(etat
    ? <DepotFacture etat={etat} preparation={etat.copie ? { copie: etat.copie, confirmerAction: confirmerBrouillon } : undefined}
      pieceAction={async f => piece(Array.from(new Uint8Array(await f.arrayBuffer())))} deposerAction={deposer} />
    : <ExamenFacture facture={await examiner()} relireAction={examiner} traiterAction={traiter} />);
});
