import { createRoot } from "react-dom/client";
import { FilIncident } from "@/domaines/07-incidents/fil";
import type { Suivi } from "@/domaines/07-incidents/suivi";
import { EntretienPersonnel } from "@/domaines/07-incidents/entretien-personnel";
import type { GesteEntretien, VueEntretien } from "@/domaines/07-incidents/entretien";

declare function consulter(): Promise<Suivi>;
declare function etapePersonnelle(): Promise<VueEntretien>;
declare function transmettre(geste: Exclude<GesteEntretien,{ geste: "clore" }>
  | { geste: "clore"; partager: true; taille: number }): Promise<void>;

if (typeof etapePersonnelle === "function") {
  const racine = createRoot(document.querySelector("main")!);
  async function afficher() {
    const vue = await etapePersonnelle();
    racine.render(<EntretienPersonnel vue={vue} preuveAction={async () => "data:application/pdf;base64,JVBERg=="}
      enregistrerAction={async geste => {
        await transmettre(geste.geste === "clore"
          ? { geste: "clore", partager: geste.partager, taille: geste.fichier.size } : geste);
        await afficher();
      }} />);
  }
  void afficher();
} else {
  void consulter().then(suivi => {
    createRoot(document.querySelector("main")!).render(<FilIncident suivi={suivi} />);
  });
}
