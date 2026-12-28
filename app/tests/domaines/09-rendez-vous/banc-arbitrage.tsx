import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { Arbitrage } from "@/domaines/09-rendez-vous/arbitrage-bailleur";
import type { Accord, AlertePlanning } from "@/domaines/09-rendez-vous/arbitrage";
import type { Creneau } from "@/domaines/09-rendez-vous/reservation";

declare function consulter(): Promise<AlertePlanning | null>;
declare function arbitrer(accord: Accord): Promise<Creneau>;

void consulter().then(alerte => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(alerte
    ? <Arbitrage alerte={alerte} arbitrerAction={arbitrer} />
    : <p>Aucun arbitrage en attente.</p>);
});
