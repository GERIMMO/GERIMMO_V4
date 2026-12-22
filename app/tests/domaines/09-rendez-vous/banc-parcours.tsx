import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { Parcours } from "@/socle/interventions/parcours";
import type { Commande } from "@/socle/interventions/commandes";
import type { Vue } from "@/socle/interventions/lecture";
import type { Action } from "@/socle/interventions/envoi";

declare function espace(): Promise<Vue>;
declare function transmettre(c: object): ReturnType<Action>;

installerProtectionSaisie();
const racine = createRoot(document.querySelector("main")!);
async function actualiser() {
  const vue = await espace();
  racine.render(<Parcours vue={vue} envoyerAction={envoyer} />);
}

async function envoyer(c: Commande) {
  const message = "fichier" in c ? { ...c, fichier: Array.from(new Uint8Array(await c.fichier.arrayBuffer())) } : c;
  const resultat = await transmettre(message);
  if (!["photo","apres","chercher","relire"].includes(c.action)) await actualiser();
  return resultat;
}
void actualiser();
