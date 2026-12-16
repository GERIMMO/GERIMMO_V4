"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarreBasse } from "@/components/barre-laterale";
import { LienAssistance } from "@/components/bouton-assistance";
import { sensDuBadge, type NavigationEspace } from "@/lib/navigation-espace";
import { cn } from "@/lib/utils";
import { TRAITS } from "@/components/icone-trait";

// Barre latérale de l'espace locataire (maquette v10 du 05/09) : le locataire
// est chez lui — menu vertical, entrée active en bleu, badges sur ce qui
// l'attend. Sur tablette, la barre devient un rail d'icônes ; sur téléphone,
// une barre basse de quatre entrées + « Menu », la même que celle de l'agence
// (24/09 : la barre horizontale qui défilait coupait les entrées et empilait
// deux bandeaux au-dessus du contenu).

// La famille d'icônes de la coquille (icone-trait.tsx), plus la bulle d'aide propre au locataire. Audit visuel du
// 15/12/2026 (lot B) : une copie locale de la table laissait vide toute icône ajoutée à la famille commune.
const IC: Record<string, string> = {
  ...TRAITS,
  aide: '<path d="M21 11.5a8 8 0 0 1-8 8H5l-2 2v-10a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/><path d="M12 8v4M12 15h.01"/>',
};

function Icone({ nom }: { nom: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      dangerouslySetInnerHTML={{ __html: IC[nom] ?? "" }}
    />
  );
}

export function SidebarLocataire({
  orgId,
  // Lot 47 : « Mon gestionnaire » ou « Mon bailleur » selon l'espace (identite.titre) ; sans réglage, le titre neutre
  // de l'identité inconnue, jamais « gestionnaire » par défaut.
  libelleContact = "Mon bailleur",
  badgeDocuments = 0,
  badgeDemandes = 0,
  badgeMessages = 0,
}: {
  orgId: string;
  libelleContact?: string;
  // Une pièce à déposer ou à renouveler (assurance…) attend dans Documents
  badgeDocuments?: number;
  // Signalements en cours
  badgeDemandes?: number;
  // Réponses du gestionnaire pas encore lues
  badgeMessages?: number;
}) {
  const pathname = usePathname();
  const base = `/locataire/${orgId}`;
  // La section présente d'abord le suivi, avec un accès explicite au nouveau
  // signalement. Le badge décrit les dossiers en cours, pas le formulaire.
  const entrees = [
    { href: base, libelle: "Accueil", icone: "maison", exact: true },
    // Les relevés de compteurs s'ouvrent depuis « Mon logement » : ils l'allument (audit visuel du 15/12, lot B).
    { href: `${base}/logement`, libelle: "Mon logement", icone: "cle", aussi: `${base}/releves` },
    // Audit visuel du 15/12/2026 (L3) : ce « 1 » ne compte pas les documents disponibles (la carte de l'accueil et la
    // page les comptent), mais l'assurance et les pièces à transmettre : son nom accessible le dit.
    { href: `${base}/documents`, libelle: "Mes documents", icone: "doc", badge: badgeDocuments, badgeSens: ["pièce à transmettre", "pièces à transmettre"] as const },
    { href: `${base}/loyers`, libelle: "Mes paiements", icone: "carte" },
    {
      href: `${base}/demandes`,
      libelle: "Mes demandes",
      icone: "outil",
      aussi: `${base}/incident`,
      badge: badgeDemandes,
    },
    { href: `${base}/contact`, libelle: libelleContact, icone: "bulle", badge: badgeMessages },
    // Dans l'espace (20/11) : le menu ouvrait /veille, hors de la coquille.
    // La balance des règles, et non la feuille de « Mes documents » (audit visuel du 15/12, lot B).
    { href: `${base}/regles`, libelle: "Les règles à connaître", icone: "balance" },
    { href: `${base}/faq`, libelle: "Questions fréquentes", icone: "quest" },
  ];

  // Le téléphone : les quatre gestes les plus fréquents d'un locataire, le
  // reste dans le tiroir « Menu » — dans l'ORDRE du menu latéral (24/09 :
  // Paiements passait devant Documents, à l'inverse du bureau).
  const courts = ["Accueil", "Logement", "Documents", "Paiements", "Demandes", "Contact", "Règles", "Aide"];
  const principales = entrees.map((e, i) => ({
    href: e.href,
    libelle: e.libelle,
    icone: e.icone,
    exact: e.exact,
    court: courts[i],
    // Audit visuel du 15/12 (lot B) : `aussi` n'était pas transmis à la barre ; le formulaire de signalement
    // (/incident) n'allumait pas « Mes demandes ».
    alias: e.aussi ? [e.aussi] : undefined,
    badge: e.badge,
    badgeSens: e.badgeSens,
  }));
  const navigation: NavigationEspace = {
    principales,
    secondaires: [],
    barreBasse: [principales[0], principales[2], principales[3], principales[4]],
  };

  return (
    <>
    <BarreBasse espace="Mon espace" navigation={navigation} />
    <nav className="loc-menu" aria-label="Mon espace">
      {entrees.map((e) => {
        const active = e.exact
          ? pathname === e.href
          : (pathname === e.href.split("?")[0] || pathname.startsWith(`${e.href.split("?")[0]}/`)) || (e.aussi ? pathname.startsWith(e.aussi) : false);
        const nb = e.badge ?? 0;
        return (
          <Link
            key={e.href}
            href={e.href}
            className={cn(active && "actif")}
              aria-current={active ? "page" : undefined}
            title={e.libelle}
          >
            <Icone nom={e.icone} />
            <span className="lib">{e.libelle}</span>
            {/* Accessibilité (audit 09/09, repris le 20/11) : le lien s'annonce
                en entier — « Mes documents : 1 pièce à transmettre » — sans
                `aria-label`. Un nom imposé qui ne reprenait pas le texte
                affiché (libellé puis pastille) empêchait la commande vocale
                de viser l'entrée (WCAG 2.5.3). Le nom se lit désormais du
                contenu : le libellé visible, puis ce complément masqué ; la
                pastille reste décorative. */}
            {nb > 0 && (
              <>
                <span className="sr-only">
                  : {sensDuBadge(e)}
                </span>
                <span className="loc-badge" aria-hidden="true">
                  {nb > 99 ? "99+" : nb}
                </span>
              </>
            )}
          </Link>
        );
      })}
      {/* L'aide, en dernier et à part (25/09, D40) : le rond flottant
          recouvrait le contenu sur bureau ; comme dans l'espace agence, elle
          vit dans la barre. Sur téléphone, le tiroir « Menu » la porte déjà. */}
      <div className="mt-auto border-t border-[var(--filet)] pt-1">
        <LienAssistance title="Aide et retours">
          <Icone nom="aide" />
          <span className="lib">Aide et retours</span>
        </LienAssistance>
      </div>
    </nav>
    </>
  );
}
