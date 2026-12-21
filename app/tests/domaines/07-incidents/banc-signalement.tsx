import { createRoot } from "react-dom/client";
import { DeclarerIncident, QualifierIncident } from "@/domaines/07-incidents/formulaires";
import type { Signalement, Qualification } from "@/domaines/07-incidents/signalement";

declare function initialiser(): Promise<Signalement | null>;
declare function image(taille: number, cle: string): Promise<string>;
declare function envoyer(s: Signalement): Promise<void>;
declare function confirmer(q: Qualification): Promise<void>;

void initialiser().then(s => {
  const racine = createRoot(document.querySelector("main")!);
  racine.render(s
    ? <DeclarerIncident contexte={s} logement="Logement de test"
        deposerAction={(f, cle) => image(f.size, cle)} declarerAction={envoyer} />
    : <QualifierIncident qualifierAction={confirmer} />);
});
