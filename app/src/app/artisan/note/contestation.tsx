import Link from "next/link";
import { CLASSE_BOUTON_SECONDAIRE } from "../ui";
import { MARQUE } from "../../../lib/marque";

export function Contestation() {
  return <div className="space-y-3">
    <p className="text-[length:var(--pas-corps)] text-[var(--texte-secondaire)]">
      Demandez le réexamen de votre évaluation à la supervision {MARQUE.nom}.
      Votre demande et les réponses restent privées entre vous et la plateforme.
    </p>
    <Link href="/assistance?type=contestation&ecran=%2Fartisan%2Fnote&retour=%2Fartisan%2Fnote" className={CLASSE_BOUTON_SECONDAIRE}>
      Déposer une contestation
    </Link>
  </div>;
}
