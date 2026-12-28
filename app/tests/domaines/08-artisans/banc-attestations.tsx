import { createRoot } from "react-dom/client";
import { AlertesAttestations, type AlertePiece } from "@/domaines/08-artisans/alertes-attestations";
import { PIECES_ARTISAN } from "@/app/artisan/libelles";

declare function lireAlertes(): Promise<AlertePiece[]>;

void lireAlertes().then(alertes => {
  createRoot(document.querySelector("main")!).render(
    <AlertesAttestations alertes={alertes} page={1} libelles={PIECES_ARTISAN} />
  );
});
