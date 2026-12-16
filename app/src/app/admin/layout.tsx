import { LienContenu } from "@/components/lien-contenu";
import {lireEditeur} from '@/lib/editeur-serveur';
import { PresenceSupervision } from "@/components/presence-supervision";
import Link from "next/link";
import { aujourdhuiParis } from "@/lib/ged";
import { BoutonMenuSupervision, ColonneSupervision, CompteursSupervisionProvider, MenuSupervisionProvider, NavAdmin } from "./nav-admin";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MenuCompte } from "@/components/menu-compte";
import { SyntheseAlertes } from "@/components/synthese-alertes";
import { MarqueGerimmo } from "@/components/marque-gerimmo";
import { chargerSyntheseAlertes } from "@/lib/alertes";
import { RechercheSupervision } from "@/components/recherche-supervision";
import { chargerDecisionsAttendues, compteurDecisions } from "@/lib/decisions-attendues";
import { faitsManquants } from "@/lib/editeur";
import { BandeauArretSupervision } from "@/components/bandeau-arret-supervision";
import { ShieldCheck } from "lucide-react";
import styles from "./supervision.module.css";
import { Suspense } from "react";
import { FournisseurEtatIA } from "@/components/etat-ia";
import { etatIA } from "@/lib/etat-ia";
import { MARQUE } from "@/lib/marque";

// Un seul suffixe d'onglet pour toute la supervision (audit du 13/10, DES-B-07) :
// les pages ne donnent que le nom de l'écran, le gabarit y ajoute « — Gerimmo »
// (il en existait quatre : Gerimmo, Supervision, Supervision Gerimmo, Console
// Gerimmo). Il ne s'applique pas à la page du même segment (app/admin/page.tsx),
// qui garde son suffixe écrit.
export const metadata = { title: { default: `Supervision — ${MARQUE.nom}`, template: `%s — ${MARQUE.nom}` } };

// La supervision reprend le repère latéral des espaces métier. Les actions de
// sécurité restent dans l'en-tête, visibles sur chaque écran.
// 24/09 : « Sécurité du compte » et « Se déconnecter » passent dans le menu du
// compte, le même que dans les espaces agence et locataire.
// 25/09 (audit C26, C6) : au téléphone, UNE barre — logo, menu, décisions,
// alertes, compte ; la recherche est dans le menu. Le badge « À décider » lit
// le même calcul que l'accueil et le point du matin.
export default async function LayoutAdmin({ children }: LayoutProps<"/admin">) {
  const supabase = await createClient();
  const { data: estSuperAdmin } = await supabase.rpc("is_super_admin");
  if (!estSuperAdmin) redirect("/espaces");

  const identite=await lireEditeur();
  // Interrupteur IA (22/11/2026) : lu une fois ici, offert aux composants de la console.
  const etatDeLIA = await etatIA(supabase);
  const [alertes, decisions, { data: utilisateur }, arrets, relais] = await Promise.all([
    chargerSyntheseAlertes(supabase, { supervision: true }),
    chargerDecisionsAttendues(supabase, process.env, faitsManquants(identite.indisponible?{}:identite.editeur).length),
    supabase.auth.getUser(),
    // Audit du 13/10 (SA-04) : un arrêt d'urgence ou un relais en cours se voit sur toute la console. Lecture en échec : pas de bandeau.
    supabase.from("supervision_arrets").select("cle,motif,modifie_le").eq("arrete", true),
    supabase.from("supervision_vacances").select("fin").eq("etat", "actif"),
  ]);
  const courriel = utilisateur.user?.email ?? "";
  // Une lecture indisponible reste visible comme « À vérifier », jamais comme zéro.
  const artisansEnAttente = decisions.artisans;
  const totalAffiche = compteurDecisions(decisions);

  return (
    <MenuSupervisionProvider>
      {/* Sous 900 px, la colonne devient une rangée : elle garde la hauteur de son
          contenu et le corps prend le reste (24/09). */}
      {/* Ordinateur : colonne + corps. Téléphone : barre haute, puis le menu
          (seulement ouvert), puis le corps — un seul menu dans la page. */}
      <div className={`admin-coquille experience-unifiee ${styles.shell} min-[901px]:grid-rows-[auto_minmax(0,1fr)] max-[900px]:grid-rows-[auto_auto_minmax(0,1fr)]`}>
        <LienContenu />
        <PresenceSupervision />
        <header className="bandeau-appli admin-bandeau min-[901px]:col-start-2 min-[901px]:row-start-1 max-[900px]:row-start-1">
          <div className="admin-bandeau-interieur">
            {/* « Supervision », le nom de la barre (24/09). Au téléphone, le
                logo prend sa place et le bouton du menu le suit. */}
            <Link href="/admin/brief" className="admin-contexte max-[900px]:hidden">
              {/* Audit du 10/12 (ECR-14) : « superadmin » était un mot technique, lu par le dirigeant. */}
              <ShieldCheck size={18} aria-hidden="true" /> Espace de supervision
            </Link>
            <div className="admin-bandeau-actions w-full max-[640px]:flex-nowrap!">
              <Link href="/admin/brief" className="hidden shrink-0 max-[900px]:flex" aria-label="Accueil de la supervision">
                {/* En-tête blanc jusqu'à 900 px : tuile bleu nuit (D28 A, DES-B-10). Au-delà, le logo est dans la colonne bleu nuit. */}
                <MarqueGerimmo tuile className="marque-gerimmo-compacte" />
              </Link>
              <BoutonMenuSupervision />
              <RechercheSupervision masquerSousMobile />
              <span className="ambiance-repere" aria-hidden="true" />
              <Link href="/admin/brief?vue=decisions" className="lien-bandeau ml-auto">
                {/* Audit visuel de Codex du 15/12/2026 : sous 640 px, la pastille ne montrait qu'un nombre, sans dire ce
                    qu'il comptait. « À traiter » reste écrit dès 390 px (mesuré : l'en-tête y tient) ; seul un téléphone
                    plus étroit le garde pour les lecteurs d'écran. */}
                <span className="max-[389px]:sr-only">À traiter</span>{" "}
                <span className={`puce ml-1.5 max-[389px]:ml-0 ${totalAffiche === null || totalAffiche > 0 ? "puce-prep" : "puce-grise"}`}>{totalAffiche ?? "À vérifier"}</span>
              </Link>
              <SyntheseAlertes alertes={alertes} modeAdmin rappel aujourdhui={aujourdhuiParis()} />
              <MenuCompte
                initiales={(courriel[0] ?? "◇").toUpperCase()}
                titre={courriel || "Mon compte"}
                liens={[{ href: "/compte", libelle: "Sécurité du compte" }]}
                compteId={utilisateur.user?.id}
              />
            </div>
          </div>
        </header>
        <ColonneSupervision>
          <Link href="/admin/brief" className="admin-marque max-[900px]:hidden!">
            <MarqueGerimmo surEncre />
            <span className={styles.signature}>Pilotage de {MARQUE.nom}</span>
            <span className="sr-only"> — accueil de la supervision</span>
          </Link>
          <nav className="admin-nav" aria-label="Navigation de la supervision">
            <Suspense fallback={null}><NavAdmin artisansEnAttente={artisansEnAttente} decisions={totalAffiche} /></Suspense>
          </nav>
        </ColonneSupervision>
        <div className="admin-corps min-[901px]:col-start-2 min-[901px]:row-start-2 max-[900px]:row-start-3">
          {/* Les onglets de la rubrique ne sont plus posés ici, au-dessus du titre : chaque page les pose sous son en-tête
              (audit visuel du 15/12/2026, lot B). La mise en page leur fournit les compteurs. */}
          {/* Le bas de page passe au-dessus du bouton flottant « Aide et
              retours » (24/09) : sans cette réserve, la dernière ligne restait
              dessous. */}
          <div id="contenu-espace" tabIndex={-1} className="portail-ecrans min-w-0 flex-1 pb-[calc(72px+env(safe-area-inset-bottom,0px))]">
            <BandeauArretSupervision arrets={arrets.error ? [] : (arrets.data ?? [])} relais={relais.error ? [] : (relais.data ?? [])} />
            <CompteursSupervisionProvider artisansEnAttente={artisansEnAttente} decisions={totalAffiche}><FournisseurEtatIA etat={etatDeLIA}>{children}</FournisseurEtatIA></CompteursSupervisionProvider>
          </div>
        </div>
      </div>
    </MenuSupervisionProvider>
  );
}
