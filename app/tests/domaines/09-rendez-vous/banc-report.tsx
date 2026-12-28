import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { ModifierRendezVous } from "@/domaines/09-rendez-vous/modifier";
import type { DemandeReport, DecisionReport, EtatReport, VueReport } from "@/domaines/09-rendez-vous/report";

declare function etat(): Promise<{ artisan: boolean; vue: VueReport }>;
declare function demander(d: DemandeReport): Promise<EtatReport>;
declare function repondre(d: DecisionReport): Promise<EtatReport>;
declare function annuler(initial: string, motif: string): Promise<{ tardive: boolean }>;

void etat().then(({ artisan, vue }) => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(
    <ModifierRendezVous artisan={artisan} vue={vue} demanderAction={demander}
      repondreAction={repondre} annulerAction={annuler} />);
});
