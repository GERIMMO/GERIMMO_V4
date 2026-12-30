import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";

/** « Mon compte », au pied du menu de chaque espace (maquette validée le 30/12/2026). */
export function PastilleCompte({ initiales, href }: { initiales: string; href: string }) {
  return (
    <Link href={href} className="coquille-compte" title="Mon compte">
      <span className="coquille-compte-initiales" aria-hidden="true">{initiales || "◇"}</span>
      <span>Mon compte</span>
      <SlidersHorizontal aria-hidden="true" />
    </Link>
  );
}
