"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { MarqueOrganisation } from "@/components/marque-organisation";
import { LienDetenteur } from "@/components/detenteur-courant";
import { PastilleCompte } from "@/components/pastille-compte";
import { Tiroir } from "@/components/ui/tiroir";
import { IconeTrait } from "@/components/icone-trait";
import { LienAssistance } from "@/components/bouton-assistance";
import {
  entreeActive,
  entreesBarreBasse,
  sensDuBadge,
  type EntreeNav,
  type NavigationEspace,
} from "@/lib/navigation-espace";
import { RACINE_AGENCE } from "@/lib/racine-espace";

/**
 * LA BARRE LATÉRALE v4 — une seule pour les trois rôles de l'espace agence.
 *
 * Avant : deux composants (`nav-agence-premium`, `nav-proprietaire`) avec
 * chacun ses icônes, ses règles et son rendu ; le locataire et l'artisan en
 * ont deux autres. Celle-ci reçoit ses ENTRÉES calculées côté serveur
 * (`navigationEspace`) et ne sait que les dessiner — à trois largeurs :
 *  · ≥ 1024 px : colonne de 232 px, icône + libellé ;
 *  · 641–1023 px : rail d'icônes, le libellé en infobulle ;
 *  · ≤ 640 px : barre basse de quatre entrées + « Menu » qui ouvre un tiroir
 *    avec tout. Un téléphone n'est pas un ordinateur rétréci.
 */

function Icone({ nom }: { nom: string }) {
  return <IconeTrait nom={nom} />;
}

function Badge({ e }: { e: EntreeNav }) {
  const nb = e.badge ?? 0;
  if (nb <= 0) return null;
  return (
    <span className={`coquille-badge${e.critique ? " critique" : ""}`}>
      {nb > 99 ? "99+" : nb}
    </span>
  );
}

function Entree({ e, active, onClick }: { e: EntreeNav; active: boolean; onClick?: () => void }) {
  const nb = e.badge ?? 0;
  return (
    <LienDetenteur
      href={e.href}
      className={active ? "actif" : undefined}
      aria-current={active ? "page" : undefined}
      title={e.libelle}
      onClick={onClick}
    >
      <Icone nom={e.icone} />
      <span className="lib">{e.libelle}</span>
      {e.pastille ?? <Badge e={e} />}
      {nb > 0 && <span className="sr-only"> — {sensDuBadge(e)}</span>}
    </LienDetenteur>
  );
}

export type OrganisationDuSelecteur = { id: string; nom: string };

export function BarreLaterale({
  orgId,
  racine,
  espace,
  navigation,
  organisations = [],
  essai,
  marque,
  compte,
}: {
  orgId: string;
  /** La racine des adresses de cet espace (décision D27) : « /espace » pour le propriétaire direct, « /agence » sinon. */
  racine: string;
  /** Le mot sous la marque : « Espace agence », « Mon espace ». */
  espace: string;
  navigation: NavigationEspace;
  /** Le propriétaire qui a plusieurs organisations (SCI, nom propre) choisit ici. */
  organisations?: OrganisationDuSelecteur[];
  /**
   * L'essai en cours, s'il y en a un : jours restants (négatif = terminé) et
   * où l'on paie. Terminé, il ne rougit que si l'écriture est fermée (25/09) ;
   * `rienARegler` porte la phrase neutre quand il n'y a rien à payer.
   * `lancement` (mission Thira, phase 5, 07/12/2026) : pendant la période de lancement gratuite, ni jours restants ni
   * date de fin — la seule mention du lancement, tant que l'écriture reste ouverte.
   */
  essai?: {
    jours: number;
    href: string;
    ecritureFermee?: boolean;
    rienARegler?: string | null;
    lancement?: string | null;
  } | null;
  marque?: { nom?: string | null; logoUrl?: string | null };
  /** La pastille « Mon compte » au pied du menu ; sans elle (consultation par la supervision), le pied ne porte que l'essai. */
  compte?: { initiales: string; href: string } | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const toutes = [...navigation.principales, ...navigation.secondaires];
  const active = entreeActive(toutes, pathname);

  return (
    <>
      <div className="coquille-marque">
        <LienDetenteur href={`${racine}/${orgId}`} className="flex min-w-0 max-w-full items-center gap-2.5 overflow-hidden">
          <MarqueOrganisation marque={{ nom_portail: marque?.nom, logo_url: marque?.logoUrl }} /><span className="sr-only"> — Tableau de bord</span>
        </LienDetenteur>
      </div>

      {organisations.length > 1 && (
        <div className="px-3 pb-2">
          <label htmlFor="selecteur-organisation" className="sr-only">
            Organisation
          </label>
          <select
            id="selecteur-organisation"
            value={orgId}
            onChange={(ev) => router.push(`${racine}/${ev.target.value}`)}
            className="w-full rounded-lg border border-[var(--trait)] bg-[var(--surface)] px-2 py-1.5 text-[length:var(--pas-mention)] text-[var(--texte)]"
          >
            {organisations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nom}
              </option>
            ))}
          </select>
        </div>
      )}

      <nav className="coquille-menu" aria-label={espace}>
        {navigation.principales.map((e) => (
          <Entree key={e.href} e={e} active={e === active} />
        ))}
        {/* « PLUS » NE SE REPLIE PLUS (nuit du 25 au 26/09) : le porteur,
            devant la version en ligne — « le menu est déroulant, je veux le
            menu fixe ». Le groupe garde son filet et son titre, mais c'est un
            titre de section, pas un accordéon : ses entrées sont toujours
            visibles sur ordinateur. Sur le rail d'icônes (641–1023 px) le
            titre disparaît (la règle `.coquille-groupe > p` de globals.css), les entrées restent ; sur téléphone
            le tiroir « Menu » liste déjà tout à plat. */}
        {navigation.secondaires.length > 0 && (
          <div className="coquille-groupe" data-groupe="plus" data-sans-filet={navigation.separateurEnTete || undefined}>
            <p className="lib">Plus</p>
            <div>
              {navigation.secondaires.map((e) => (
                <Entree key={e.href} e={e} active={e === active} />
              ))}
            </div>
          </div>
        )}
      </nav>

      {(essai || compte) && (
        <div className="coquille-pied">
          {essai && <Link
            href={essai.href}
            className={`coquille-essai${essai.jours < 0 && essai.ecritureFermee ? " termine" : ""}`}
            data-lancement={essai.lancement && !essai.ecritureFermee ? "" : undefined}
          >
            {essai.lancement && !essai.ecritureFermee ? (
              <span>{essai.lancement}</span>
            ) : essai.jours < 0 ? (
              <span>
                Essai terminé
                <br />
                {essai.ecritureFermee ? (
                  <b>saisie suspendue</b>
                ) : (
                  <small className="text-muted-foreground">{essai.rienARegler ?? "voir mon abonnement"}</small>
                )}
              </span>
            ) : (
              <span>
                Essai gratuit
                <br />
                <b>{`${essai.jours} jour${essai.jours > 1 ? "s" : ""} restant${essai.jours > 1 ? "s" : ""}`}</b>
              </span>
            )}
          </Link>}
          {compte && <PastilleCompte {...compte} />}
        </div>
      )}
    </>
  );
}

/** La barre basse du téléphone, et son tiroir « Menu ». */
export function BarreBasse({
  espace,
  navigation,
  orgId,
  racine = RACINE_AGENCE,
  organisations = [],
}: {
  espace: string;
  navigation: NavigationEspace;
  orgId?: string;
  /** La racine des adresses de cet espace (décision D27) ; sans objet quand il n'y a pas d'organisation à choisir. */
  racine?: string;
  /** Sur téléphone, la bascule SCI / nom propre vit dans le tiroir « Menu » (24/09). */
  organisations?: OrganisationDuSelecteur[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const toutes = [...navigation.principales, ...navigation.secondaires];
  const active = entreeActive(toutes, pathname);
  const rapides = entreesBarreBasse(navigation);
  // La page vit sous « Menu » (Agenda, Statistiques…) : c'est « Menu » qui
  // s'allume, sinon aucun onglet ne dit où l'on est (24/09). Audit visuel du
  // 15/12 (lot B) : une page sans entrée à son nom (l'abonnement, ouvert par le
  // menu du compte) laissait la barre sans aucun onglet allumé ; hors des
  // quatre onglets, c'est toujours « Menu ».
  const dansMenu = active == null || !rapides.includes(active);
  const resteACompter = toutes
    .filter((e) => !rapides.includes(e))
    .reduce((s, e) => s + (e.badge ?? 0), 0);

  return (
    <>
      <nav className="coquille-basse" aria-label={`${espace} (téléphone)`}>
        {rapides.map((e) => (
          <LienDetenteur
            key={e.href}
            href={e.href}
            className={e === active ? "actif" : undefined}
            aria-current={e === active ? "page" : undefined}
          >
            <Icone nom={e.icone} />
            <span>{e.court ?? e.libelle}</span>
            <Badge e={e} />
            <span className="sr-only">{e.court && e.court !== e.libelle ? ` — ${e.libelle}` : ""}{(e.badge ?? 0) > 0 ? ` — ${sensDuBadge(e)}` : ""}</span>
          </LienDetenteur>
        ))}
        {/* `data-assistance` : sur téléphone, « Menu » est le chemin vers l'aide ;
            l'ouvrir ne remplace pas la dernière action rapportée avec la demande. */}
        <button
          type="button"
          onClick={() => setOuvert(true)}
          aria-haspopup="dialog"
          aria-expanded={ouvert}
          data-assistance
          className={dansMenu ? "actif" : undefined}
        >
          <Icone nom="menu" />
          <span>Menu</span>
          {resteACompter > 0 && (
            <span className="coquille-badge">
              {resteACompter > 99 ? "99+" : resteACompter}
            </span>
          )}
          {dansMenu && active && <span className="sr-only"> — page actuelle : {active.libelle}</span>}
          {resteACompter > 0 && <span className="sr-only"> — {resteACompter} éléments à traiter</span>}
        </button>
      </nav>
      {ouvert && (
        <Tiroir titre="Menu" fermer={() => setOuvert(false)}>
          {orgId && organisations.length > 1 && (
            <div className="px-3 pb-2">
              {/* Un id distinct de celui de la barre latérale : les deux barres
                  sont dans le DOM en même temps. */}
              <label htmlFor="selecteur-organisation-menu" className="sr-only">
                Organisation
              </label>
              <select
                id="selecteur-organisation-menu"
                value={orgId}
                onChange={(ev) => {
                  setOuvert(false);
                  router.push(`${racine}/${ev.target.value}`);
                }}
                className="w-full rounded-lg border border-[var(--trait)] bg-[var(--surface)] px-2 py-1.5 text-[length:var(--pas-mention)] text-[var(--texte)]"
              >
                {organisations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nom}
                  </option>
                ))}
              </select>
            </div>
          )}
          <nav className="coquille-menu" aria-label={`${espace} (tout)`}>
            {toutes.map((e) => (
              <Entree key={e.href} e={e} active={e === active} onClick={() => setOuvert(false)} />
            ))}
            {/* L'aide intégrée au menu du propriétaire ne se répète pas ici. */}
            {!toutes.some(e => e.href === `${racine}/${orgId}/faq`) && <div className="mt-1 border-t border-[var(--trait-doux)] pt-1">
              <LienAssistance onClick={() => setOuvert(false)}>
                <Icone nom="quest" />
                <span className="lib">Aide et retours</span>
              </LienAssistance>
            </div>}
          </nav>
        </Tiroir>
      )}
    </>
  );
}
