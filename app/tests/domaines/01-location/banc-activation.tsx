import { createRoot } from "react-dom/client";
import type { ComponentProps } from "react";
import { SignatureBail } from "@/domaines/01-location/signature-bail";

type Actions = ComponentProps<typeof SignatureBail>;
declare const lire: (invitation: NonNullable<Actions["dossier"]>["invitation"]) => Promise<number[]>;
declare const charger: () => Promise<Actions["dossier"]>;
declare const repondre: Actions["repondreAction"];
declare const copie: () => Promise<number[]>;

void charger().then(dossier => {
  createRoot(document.querySelector("main")!).render(
    <SignatureBail dossier={dossier} repondreAction={repondre}
      lireAction={async cible => new Uint8Array(await lire(cible))}
      exemplaireAction={async () => new Uint8Array(await copie())} />
  );
});
