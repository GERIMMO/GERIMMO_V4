import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { Agenda } from "@/domaines/09-rendez-vous/agenda";
import type { Planning, Proposition } from "@/domaines/09-rendez-vous/reservation";

declare function agenda(): Promise<{ artisan: boolean; planning: Planning }>;
declare function deposer(p: Proposition): Promise<Planning>;

void agenda().then(({ planning }) => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(<Agenda planning={planning} deposerAction={deposer} />);
});
