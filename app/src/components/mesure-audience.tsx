"use client";

import { Analytics } from "@vercel/analytics/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { adresseSansIdentifiant, cheminSansIdentifiant, pageVisitee } from "@/lib/activite";

/**
 * Mission Thira, phase 4 (06/12/2026) : la mesure d'audience.
 *  1. Le compteur maison : sur une page publique connue, une vue est signalée à /api/visite (le nom de la page, rien
 *     d'autre). Aucun cookie, aucun identifiant ; les pages des espaces ne sont jamais comptées.
 *  2. Vercel Web Analytics, seulement sur Vercel et une fois activé dans le projet (`vercel`, posé par
 *     `mesureVercelActive` : sans activation, le script manque et chaque page relève une erreur) : sans cookie. Le module envoie, à chaque page, le chemin
 *     (`path`), le modèle de route (`route`) et l'adresse (`url`, relue par `beforeSend`). Les trois partent nettoyés :
 *     ni paramètres ni identifiants (`cheminSansIdentifiant`, `adresseSansIdentifiant`). La version Next du module
 *     calculerait elle-même `path` depuis l'adresse brute ; la version React, utilisée ici, prend `route` et `path`
 *     fournis et passe en suivi manuel : une vue par changement de chemin.
 */
export function MesureAudience({ vercel }: { vercel: boolean }) {
  const chemin = usePathname();
  const dernier = useRef<string | null>(null);
  useEffect(() => {
    if (!chemin || dernier.current === chemin) return;
    dernier.current = chemin;
    if (!pageVisitee(chemin)) return;
    try {
      const envoye = typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/visite", new Blob([chemin], { type: "text/plain" }));
      if (!envoye) void fetch("/api/visite", { method: "POST", body: chemin, keepalive: true, credentials: "omit" }).catch(() => undefined);
    } catch {
      // Un compteur ne gêne jamais la page.
    }
  }, [chemin]);
  if (!vercel || !chemin) return null;
  const propre = cheminSansIdentifiant(chemin);
  return <Analytics framework="next" route={propre} path={propre} beforeSend={(e) => {
    const url = adresseSansIdentifiant(e.url);
    return url ? { ...e, url } : null;
  }} />;
}
