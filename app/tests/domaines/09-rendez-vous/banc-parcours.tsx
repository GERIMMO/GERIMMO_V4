import { flushSync } from "react-dom";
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
  const transfert = c.action === "garantie" && "fichier" in c.depot
    ? { ...c, depot: { ...c.depot, fichier: Array.from(new Uint8Array(await c.depot.fichier.arrayBuffer())) } } : message;
  const resultat = await transmettre(transfert);
  if (c.action === "commencer") {
    // Reproduire une actualisation serveur qui arrive pendant la première saisie.
    const vue = await espace();
    document.addEventListener("input",() => {
      flushSync(() => racine.render(<Parcours vue={vue} envoyerAction={envoyer} />));
      document.body.dataset.demarrage = "actualise";
    },{ once: true });
    return resultat;
  }
  if (!["photo","apres","chercher","relire","preuve"].includes(c.action)) await actualiser();
  return resultat;
}
void actualiser();
