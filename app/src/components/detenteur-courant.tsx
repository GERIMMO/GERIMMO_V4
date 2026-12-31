"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, useState, type ComponentProps, type ReactNode } from "react";
import { avecDetenteur, cleDetenteur } from "@/lib/lien-detenteur";

/**
 * Le détenteur choisi suit le propriétaire d'une page à l'autre par le menu (31/12/2026).
 *
 * L'adresse reste la seule source : un écran qui porte les pastilles dit le choix, ou son absence, et ce fournisseur le
 * retient ; une fiche, l'Aide ou les paramètres ne le changent pas. Rien n'est enregistré sur l'appareil : une nouvelle
 * visite part de tout le patrimoine. Un lien précis (une notification, un dossier) n'ajoute pas le choix : il doit
 * toujours montrer ce qu'il annonce, même chez un autre détenteur.
 */
const Choix = createContext<{ base: string; id: string | null }>({ base: "", id: null });

export function FournisseurDetenteur({ base, children }: { base: string; children?: ReactNode }) {
  const chemin = usePathname(), recherche = useSearchParams();
  const [retenu, setRetenu] = useState<string | null>(null);
  const cle = cleDetenteur(chemin, base);
  const lu = cle ? recherche.get(cle) || null : retenu;
  if (lu !== retenu) setRetenu(lu);
  return <Choix.Provider value={{ base, id: lu }}>{children}</Choix.Provider>;
}

/** Un lien du menu, ou un retour vers une liste : il garde le détenteur choisi quand l'écran visé sait filtrer. */
export function LienDetenteur({ href, ...reste }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { base, id } = useContext(Choix);
  const cle = id ? cleDetenteur(href, base) : null;
  return <Link href={cle ? avecDetenteur(href, { id: id! }, cle) : href} {...reste} />;
}
