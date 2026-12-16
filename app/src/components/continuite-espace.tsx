"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CLE_ESPACE, cheminEntreeSession, espaceAMemoriser, espaceDepuisRecherche, espaceDuChemin, lireEspaceMemorise, retourParSession, temoinDeSessionPresent, type EspaceMemorise } from "@/lib/continuite-espace";

/**
 * Posé une fois, dans le layout racine. Dans un espace, il retient la page courante (par onglet). Hors d'un espace,
 * il affiche un bandeau « Revenir à … » vers cette page et signale à la feuille de style de masquer les appels
 * « Se connecter » et « Créer mon compte » de la vitrine. Aucune lecture de session côté serveur : les pages
 * publiques restent statiques. Sans JavaScript, ou sans espace retenu, rien ne change.
 *
 * Audit Codex du 02/12/2026 (SP-03) : un onglet ouvert par `target="_blank" rel="noopener"` naît sans stockage de
 * session. Avec un témoin de session présent, la page d'origine portée par `?depuis=` (retenue ensuite pour l'onglet),
 * sinon le retour générique vers /espaces, prennent le relais (lib/continuite-espace.ts).
 */
export function ContinuiteEspace() {
  const chemin = usePathname() ?? "/";
  const [espace, setEspace] = useState<EspaceMemorise | null>(null);

  useEffect(() => {
    const racine = document.documentElement;
    let retenu: EspaceMemorise | null = null;
    try {
      const aRetenir = espaceAMemoriser(chemin, window.location.search);
      if (aRetenir) {
        window.sessionStorage.setItem(CLE_ESPACE, JSON.stringify(aRetenir));
      } else if (cheminEntreeSession(chemin)) {
        window.sessionStorage.removeItem(CLE_ESPACE);
      } else {
        const porte = temoinDeSessionPresent(document.cookie) ? espaceDepuisRecherche(window.location.search) : null;
        if (porte) window.sessionStorage.setItem(CLE_ESPACE, JSON.stringify(porte));
        retenu = porte ?? lireEspaceMemorise(window.sessionStorage.getItem(CLE_ESPACE)) ?? retourParSession(chemin, document.cookie);
      }
    } catch {
      // Stockage indisponible (navigation privée stricte) : seul le retour générique reste possible.
      if (!espaceDuChemin(chemin) && !cheminEntreeSession(chemin)) retenu = retourParSession(chemin, document.cookie);
    }
    // Une page rangée hors des espaces peut tout de même s'afficher dans une coquille (la page « panne » de l'artisan
    // connecté) : le menu est là, le bandeau ferait doublon.
    // Audit visuel du 15/12/2026 (lot B) : sur le compte, l'aide, les règles ou le relais, le bandeau s'empilait au-dessus
    // du retour propre à la page (« ← Mes espaces », « ← Revenir à mon espace ») : deux ou trois retours de suite. Une
    // page qui porte déjà son retour vers l'espace le marque `data-retour-espace` ; le bandeau s'efface devant lui.
    if (retenu && document.querySelector("[data-espace-menu], .coquille-late, .loc-late, .admin-late, [data-retour-espace]")) retenu = null;
    if (retenu) racine.setAttribute("data-depuis-espace", "1");
    else racine.removeAttribute("data-depuis-espace");
    // Lecture d'un stockage du navigateur après l'hydratation : le rendu serveur ne peut pas la connaître.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEspace(retenu);
    return () => racine.removeAttribute("data-depuis-espace");
  }, [chemin]);

  if (!espace) return null;
  return (
    <nav aria-label="Retour à votre espace" className="retour-espace print:hidden">
      <a href={espace.href}>
        <ArrowLeft size={16} aria-hidden />
        Revenir à {espace.libelle}
      </a>
      {/* Pas de nom de marque ici : le locataire d'une agence en marque blanche ne doit jamais lire « Gerimmo ». */}
      <span>Page ouverte depuis votre espace</span>
    </nav>
  );
}
