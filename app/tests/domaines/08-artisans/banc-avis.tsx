import { createRoot } from "react-dom/client";
import { installerProtectionSaisie } from "@/lib/protection-saisie";
import { AvisArtisan, NoteArtisan } from "@/domaines/08-artisans/avis";
import type { AvisMission, InvitationAvis, Notes } from "@/socle/interventions/avis";

declare function initialiser(): Promise<
  { role: "artisan"; note: { nombre: number; moyenne: number | null } } |
  { role: "bailleur" | "locataire"; avis: AvisMission | null }>;
declare function noter(invitation: InvitationAvis, notes: Notes): Promise<void>;

void initialiser().then(vue => {
  installerProtectionSaisie();
  createRoot(document.querySelector("main")!).render(
    vue.role === "artisan" ? <NoteArtisan note={vue.note} />
    : vue.avis ? <AvisArtisan role={vue.role} avis={vue.avis} noterAction={noter} />
    : <p>Aucune demande d’avis</p>);
});
