import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { createRoot } from "react-dom/client";
import { DeclarerIncident, QualifierIncident } from "@/domaines/07-incidents/formulaires";
import type { Signalement, Qualification, ApercuIncident } from "@/domaines/07-incidents/signalement";

declare function initialiser(): Promise<Signalement | ApercuIncident>;
declare function image(octets: number[], cle: string): Promise<string>;
declare function envoyer(s: Signalement): Promise<void>;
declare function confirmer(q: Qualification): Promise<void>;

void initialiser().then(s => {
  installerProtectionSaisie();
  const racine = createRoot(document.querySelector("main")!);
  racine.render("auteur" in s
    ? <DeclarerIncident contexte={s} logement="Logement de test"
        deposerAction={async (f, cle) => image(Array.from(new Uint8Array(await f.arrayBuffer())), cle)} declarerAction={envoyer} />
    : <QualifierIncident fiche={s} qualifierAction={confirmer} />);
});
