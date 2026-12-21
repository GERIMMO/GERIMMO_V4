import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { Agenda } from "@/domaines/09-rendez-vous/agenda";
import type { Creneau, Planning, Proposition } from "@/domaines/09-rendez-vous/reservation";

declare function agenda(): Promise<{ artisan: boolean; planning: Planning }>;
declare function proposer(p: Proposition): Promise<void>;
declare function confirmer(id: string): Promise<Creneau>;

void agenda().then(({ artisan, planning }) => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(artisan
    ? <Agenda planning={planning} proposerAction={proposer} />
    : <Agenda planning={planning} confirmerAction={confirmer} />);
});
