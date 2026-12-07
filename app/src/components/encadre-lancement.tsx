import { PHRASES_LANCEMENT } from "@/lib/lancement";

/**
 * Mission Thira, phase 5 (07/12/2026) : le texte du dirigeant sur la période de lancement gratuite, bien visible, mot
 * pour mot (lib/lancement.ts). Aucun prix, aucune date de fin. Sur la page d'inscription (`porte`, style des messages
 * des portes d'entrée) et sur l'écran « Mon abonnement » (`espace`, carte des espaces). Depuis le 07/12/2026 aussi sur
 * l'accueil et /tarifs (`public` : un simple paragraphe, qui prend le style de la section où il est posé).
 */
export function EncadreLancement({ variante = "porte" }: { variante?: "porte" | "espace" | "public" }) {
  const [premiere, ...suite] = PHRASES_LANCEMENT;
  const contenu = <><b className="font-semibold">{premiere}</b> {suite.join(" ")}</>;
  if (variante === "public") return <p data-lancement-gratuit>{contenu}</p>;
  return variante === "porte" ? (
    <p className="auth-message mb-5" data-ton="succes" data-lancement-gratuit>{contenu}</p>
  ) : (
    <div className="loc-carte border-l-4 border-l-[var(--success)]" data-lancement-gratuit>
      <p className="mesure-lecture text-sm">{contenu}</p>
    </div>
  );
}
