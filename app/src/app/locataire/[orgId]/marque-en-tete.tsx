"use client";

import Image from "next/image";
import { useState } from "react";
import { MarqueGerimmo } from "@/components/marque-gerimmo";
import { logoAffichable } from "@/lib/marque-organisation";

/**
 * Le logo de l'en-tête de l'espace locataire — règle validée par le dirigeant le 01/12/2026 :
 *  - propriétaire particulier ou SCI : logo Gerimmo ;
 *  - agence dont le logo personnalisé s'affiche : logo de l'agence ;
 *  - agence sans logo, ou dont le logo ne se charge pas : logo Gerimmo.
 *
 * Jamais un nom en texte ici : « Mon espace locataire » s'y affichait dans un cartouche blanc quand l'identité du
 * bailleur manquait, au-dessus de « Espace locataire », déjà écrit juste en dessous. L'identité du bailleur se lit dans
 * « Mon bailleur ». `MarqueOrganisation`, qui retombe sur le nom, garde ce comportement partout ailleurs.
 */
export function logoEnTeteLocataire(espace: { agence: boolean; logoUrl?: string | null }): string | null {
  return espace.agence ? logoAffichable(espace.logoUrl) ?? null : null;
}

export function MarqueEnTeteLocataire({ agence, logoUrl, nomAgence }: { agence: boolean; logoUrl?: string | null; nomAgence?: string | null }) {
  const logo = logoEnTeteLocataire({ agence, logoUrl });
  const [echec, setEchec] = useState<string | null>(null);
  if (logo && echec !== logo) {
    return (
      <Image
        src={logo}
        alt={nomAgence?.trim() || "Logo de l’agence"}
        width={180}
        height={44}
        unoptimized
        referrerPolicy="no-referrer"
        onError={() => setEchec(logo)}
        className="h-auto max-h-11 w-auto max-w-full object-contain"
      />
    );
  }
  // `tuile` : sur téléphone, l'en-tête est une barre blanche ; le doré du logo n'y serait pas lisible à nu (D28 A).
  return <MarqueGerimmo tuile />;
}
