import { chargerSuiteAgenda } from "@/lib/agenda-a-venir";
import { RappelDuJour } from "./rappel-du-jour";
import { chargerAgendaPartage } from "@/socle/agenda-partage";
import { InfoContextuelle } from "@/components/info-contextuelle";
import { deElide } from "@/lib/elision";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { Clock3, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { verifierAccesEspace } from "@/lib/espace";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { chargerAgendaGestion, type RendezVousGestion } from "@/app/actions/agenda-gestion";
import { jourParis, TAILLE_PAGE_AGENDA } from "@/lib/agenda-gestion";
import { chargerEcheancesAgenda } from "@/lib/echeances-agenda-lecture";
import { chargerRappelsAgenda } from "@/lib/rappels-agenda";
import { compteEcheances, echeancesParJour } from "@/lib/echeances-agenda";
import { FiltreDetenteur } from "@/components/filtre-detenteur";
import { avecDetenteur, detenteurDemande, interventionsDuDetenteur, lirePerimetreDetenteur, type PerimetreChoisi } from "@/lib/perimetre-detenteur";
import { premier } from "@/lib/postgrest";
import { jourLong, creneauTexte, STATUTS_MISSION } from "@/app/artisan/libelles";
import { EchecLecture } from "../documents/echec-lecture";
import { AgendaProprietaire, EcheancesDuJour, EcheancesIllisibles, RappelsIllisibles, RepereEcheances } from "./agenda-proprietaire";
import { baseEspace } from "@/lib/racine-espace";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Agenda — ${MARQUE.nom}` };

// Le calendrier d'abord (retour du porteur, 24/09 : « un calendrier mensuel où
// je clique sur le jour pour avoir le détail »). Les deux autres vues listent
// ce qui n'a pas encore de date, ou dont la date est passée sans conclusion.
const VUES = [
  { id: "mois", nom: "Calendrier" },
  { id: "a-planifier", nom: "Dates à confirmer" },
  { id: "a-verifier", nom: "À vérifier" },
] as const;
const JOURS_SEMAINE = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

function moisLong(premier: string) {
  const texte = new Date(`${premier}T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

// Toute la carte mène au dossier (24/09, « je veux que tout le carré soit
// cliquable ») : seul le petit lien du bas y menait. La mention « Ouvrir le
// dossier » reste, soulignée au survol de la carte, pour dire où l'on va.
function CarteRendezVous({ r, base }: { r: RendezVousGestion; base: string }) {
  const incident = premier(r.incident)!;
  const lot = premier(incident.lot);
  const bien = premier(incident.bien) ?? premier(lot?.bien);
  const artisan = premier(r.artisan);
  return (
    <Link href={`${base}/incidents/${incident.id}`} className="agenda-rendezvous group">
      <div className="agenda-horaire"><Clock3 className="size-4" aria-hidden="true" /><p>{creneauTexte(r.debut_prevu, r.fin_prevue)}</p></div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3>{lot?.nom ?? (incident.bien_id ? "Parties communes" : "Logement du dossier")}</h3>
          <span className={r.statut === "terminee" ? "puce puce-verte" : "puce puce-grise"}>{STATUTS_MISSION[r.statut] ?? "À consulter"}</span>
        </div>
        <p className="mt-1 text-sm">{artisan?.raison_sociale ?? "Artisan du dossier"}</p>
        <p className="mt-1 text-xs text-muted-foreground">{[bien?.address_line1, bien?.city].filter(Boolean).join(" · ")}</p>
        <span className="mt-3 inline-flex items-center gap-1 text-sm underline-offset-4 group-hover:underline">
          Ouvrir le dossier {incident.numero}<ArrowUpRight className="size-4" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

// Les compteurs des onglets (24/09) : sans chiffre, il fallait ouvrir
// « Dates à confirmer » et « À vérifier » chaque jour pour savoir s'il y avait
// quelque chose à faire. Mêmes filtres et même périmètre portefeuille que
// `chargerAgendaGestion` (actions/agenda-gestion.ts) — une lecture en tête
// seule par onglet. `null` : le compte n'a pas pu être lu, l'onglet se tait.
async function compterVuesAgenda(orgId: string, choisi: PerimetreChoisi | null = null): Promise<Record<string, number> | null> {
  const { supabase, user, role } = await verifierAccesEspace(orgId);
  const portefeuille = await lotsDuPortefeuille(supabase, orgId, role, user.id);
  if (portefeuille instanceof PortefeuilleIndisponible) return null;
  if (portefeuille?.size === 0) return { "a-planifier": 0, "a-verifier": 0 };
  const compter = () => {
    let q = supabase.from("incident_interventions").select(
      "id, incident:incidents!incident_interventions_incident_meme_org_fk!inner(lot_id)",
      { count: "exact", head: true }
    ).eq("organization_id", orgId).eq("incident.organization_id", orgId);
    if (portefeuille) q = q.in("incident.lot_id", [...portefeuille]);
    return q;
  };
  if (choisi) {
    // Un détenteur choisi : les lignes se lisent pour être triées ; au-delà du plafond, l'onglet se tait.
    const lire = async (vue: "a-planifier" | "a-verifier") => {
      const r = await chargerAgendaGestion(orgId, { vue, detenteur: choisi.id });
      return r.erreur ? null : r.total;
    };
    const [planifier, verifier] = await Promise.all([lire("a-planifier"), lire("a-verifier")]);
    return planifier === null || verifier === null ? null : { "a-planifier": planifier, "a-verifier": verifier };
  }
  const [aPlanifier, aVerifier] = await Promise.all([
    compter().in("statut", ["proposee", "acceptee"]).is("debut_prevu", null),
    compter().in("statut", ["planifiee", "en_cours"]).lt("fin_prevue", new Date().toISOString()),
  ]);
  if (aPlanifier.error || aVerifier.error) return null;
  return { "a-planifier": aPlanifier.count ?? 0, "a-verifier": aVerifier.count ?? 0 };
}

export default async function PageAgenda({ params, searchParams }: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ vue?: string; mois?: string; jour?: string; page?: string; detenteur?: string | string[] }>;
}) {
  const { orgId } = await params;
  // cache() : même lecture que le layout et que l'action, pour la mention
  // « Mon portefeuille » de l'agent (comme Loyers, Statistiques, Messages).
  const { supabase, user, role, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  const sp = await searchParams;
  // Le détenteur choisi (nom propre, SCI) : ses rendez-vous, ses échéances et ses rappels.
  const perimetre = estProprietaire ? await lirePerimetreDetenteur(supabase, orgId, detenteurDemande(sp.detenteur)) : null;
  const choisi = perimetre?.choisi ?? null;
  const [agenda, comptesVues] = await Promise.all([
    chargerAgendaGestion(orgId, { vue: sp.vue ?? "mois", mois: sp.mois, jour: sp.jour, page: sp.page, ...(choisi ? { detenteur: choisi.id } : {}) }),
    compterVuesAgenda(orgId, choisi),
  ]);
  const lien = (vue: string, extra: Record<string, string> = {}) => `${base}/agenda?${new URLSearchParams({ vue, ...extra })}`;
  const lienMois = (mois: string, jour?: string) => lien("mois", { mois, ...(jour ? { jour } : {}) });
  const aujourdhui = jourParis(new Date());

  // Un rendez-vous compte sur le jour où il commence (heure de Paris).
  const parJour = new Map<string, RendezVousGestion[]>();
  if (agenda.vue === "mois") {
    for (const r of agenda.lignes) {
      if (!r.debut_prevu) continue;
      const j = jourParis(new Date(r.debut_prevu));
      parJour.set(j, [...(parJour.get(j) ?? []), r]);
    }
  }
  const duJour = parJour.get(agenda.jour) ?? [];

  // Audit palier 1, P2-06 : le calendrier du propriétaire porte aussi ses échéances (lecture seule, mois affiché).
  // Audit du 10/12 (ADM-04) : celui de l'agence et de l'agent aussi — seul le propriétaire direct les recevait. Celles
  // d'un agent sont bornées à son portefeuille (même périmètre que ses rendez-vous) ; portefeuille illisible : aucune
  // échéance, et l'écran dit qu'elles n'ont pas pu être lues.
  const [echeances, rappels] = agenda.vue === "mois" && !agenda.erreur
    ? await Promise.all([
        lotsDuPortefeuille(supabase, orgId, role, user.id).then((portefeuille) => choisi?.lots ?? portefeuille).then((portefeuille) =>
          chargerEcheancesAgenda(supabase, orgId, agenda.mois, base, aujourdhui, portefeuille),
        ),
        chargerRappelsAgenda(supabase, orgId, user.id, agenda.mois, base, aujourdhui, role === "proprietaire_direct" && !traverseeLectureSeule, choisi),
      ])
    : [null, null];

  if (role === "proprietaire_direct") {
    // « À venir » dépasse la fin du mois en cours ; sur un autre mois, il s'en tient au mois affiché.
    const suite = agenda.vue === "mois" && !agenda.erreur && agenda.mois.mois === aujourdhui.slice(0, 7)
      ? await chargerSuiteAgenda(supabase, orgId, user.id, agenda.mois.suivant, base, aujourdhui, choisi) : null;
    return <AgendaProprietaire datesPartagees={await chargerAgendaPartage({ role: "proprietaire_direct", orgId }, choisi ? await interventionsDuDetenteur(supabase, orgId, choisi) : undefined)} agenda={agenda} comptesVues={comptesVues} base={base} aujourdhui={aujourdhui} echeances={echeances} rappels={rappels} detenteur={choisi} suite={suite}
      ajout={!traverseeLectureSeule && agenda.vue === "mois" && agenda.jour >= aujourdhui && <RappelDuJour key={agenda.jour} orgId={orgId} compteId={user.id} jour={agenda.jour} />}
      filtre={perimetre && <FiltreDetenteur perimetre={perimetre} lien={id => avecDetenteur(`${base}/agenda?${new URLSearchParams({ vue: agenda.vue, ...(agenda.vue === "mois" ? { mois: agenda.mois.mois, jour: agenda.jour } : {}) })}`, id ? { id } : null)} />} />;
  }

  const echeancesLues = [...(echeances?.liste ?? []), ...(rappels?.liste ?? [])];
  const compteEcheancesLisible = echeancesLues.length > 0 || (echeances && !echeances.erreur && !rappels?.erreur);
  const echeancesDuMois = echeancesParJour(echeancesLues);

  return <main className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-7">
    {/* L'en-tête standard de l'espace (tour du 24/09) : le hero bleu était
        le seul de son genre hors accueil. Titre, mention, une phrase — comme
        « Loyers & charges ». */}
    <div>
      {/* L'écart sous le filet est celui de .entete-page (24/09). */}
      <div className="entete-page">
        <TitreEcran rubrique="agenda">Agenda</TitreEcran>
        <div className="flex flex-wrap items-center gap-x-1">
          <span className="mono-discret">
            {role === "agent" ? "Mon portefeuille · " : ""}
            {agenda.vue === "mois" ? moisLong(agenda.mois.premier) : `${agenda.total} intervention${agenda.total > 1 ? "s" : ""}`}
          </span>
          <InfoContextuelle libelle="Quels rendez-vous sont affichés ?">
            L’agenda rassemble les rendez-vous de vos dossiers. Ouvrez une intervention pour retrouver son adresse et les personnes concernées. Le calendrier porte aussi les échéances des baux et vos rappels datés créés dans Alertes.
          </InfoContextuelle>
        </div>
      </div>
    </div>
    <nav className="dossier-nav" aria-label="Vues de l’agenda">
      {VUES.map((v) => {
        // Le chiffre ne s'affiche que s'il y a quelque chose à faire.
        const nb = comptesVues?.[v.id] ?? 0;
        return <Link key={v.id} href={lien(v.id)} aria-current={agenda.vue === v.id ? "page" : undefined} className={agenda.vue === v.id ? "agenda-onglet-actif" : ""}>{v.nom}{nb > 0 && ` · ${nb}`}</Link>;
      })}
    </nav>

    {agenda.erreur ? <EchecLecture quoi={["les rendez-vous de votre portefeuille"]} /> : agenda.vue === "mois" ? <>
      {/* Ni sur-titre « Calendrier » sous l'onglet du même nom, ni second
          titre du mois : le mois est la mention d'en-tête, qui suit la
          navigation (24/09). Les flèches deviennent des chevrons dans une
          cible de 44 px, et la rangée se distingue des onglets de vue
          (.agenda-nav-mois). */}
      <section className="agenda-periode" aria-label={`Mois affiché : ${moisLong(agenda.mois.premier)}`}>
        <p className="text-xs text-muted-foreground" data-compte-mois>{agenda.total} rendez-vous ce mois-ci{compteEcheancesLisible ? ` · ${compteEcheances(echeancesLues.length)}` : ""} · Heure de Paris</p>
        <nav className="dossier-nav agenda-nav-mois" aria-label="Changer de mois">
          <Link href={lienMois(agenda.mois.precedent.slice(0, 7))} aria-label="Mois précédent" className="inline-flex min-w-11 items-center justify-center"><ChevronLeft className="size-4" aria-hidden="true" /></Link>
          <Link href={`${base}/agenda`} className="inline-flex items-center">Ce mois-ci</Link>
          <Link href={lienMois(agenda.mois.suivant.slice(0, 7))} aria-label="Mois suivant" className="inline-flex min-w-11 items-center justify-center"><ChevronRight className="size-4" aria-hidden="true" /></Link>
        </nav>
      </section>

      {/* Un groupe de liens, pas une grille ARIA : une grille exige des rangées
          et une navigation aux flèches. Chaque jour porte son nom complet. */}
      <div className="agenda-calendrier" role="group" aria-label={`Rendez-vous ${deElide(moisLong(agenda.mois.premier).toLowerCase())}`}>
        {JOURS_SEMAINE.map((n) => <div key={n} aria-hidden="true" className="agenda-nom-jour">{n}</div>)}
        {Array.from({ length: agenda.mois.decalage }, (_, i) => <div key={`vide-${i}`} aria-hidden="true" />)}
        {agenda.mois.jours.map((j) => {
          const nb = parJour.get(j)?.length ?? 0;
          const nbEcheances = echeancesDuMois.get(j)?.length ?? 0;
          const actif = j === agenda.jour;
          // Le nom complet du jour est un texte réservé aux lecteurs d'écran, et non une étiquette (aria-label) : les
          // repères visibles (compte des rendez-vous, « 2 éch. ») ne figurent pas tels quels dans ce nom, et une
          // étiquette qui ne reprend pas le texte affiché est refusée (WCAG 2.5.3, règle axe label-content-name-mismatch).
          // Le nom lu ne change pas ; le numéro et les repères sont masqués aux lecteurs d'écran.
          return (
            <Link
              key={j}
              href={lienMois(agenda.mois.mois, j)}
              aria-current={actif ? "date" : undefined}
              className={`agenda-jour${actif ? " actif" : ""}${j === aujourdhui ? " aujourdhui" : ""}${nb ? " occupe" : ""}`}
            >
              <span className="sr-only">{`${jourLong(`${j}T12:00:00Z`)}${nb ? `, ${nb} rendez-vous` : ""}${nbEcheances ? `, ${compteEcheances(nbEcheances)}` : ""}`}</span>
              <span className="agenda-jour-numero" aria-hidden="true">{Number(j.slice(8))}</span>
              <RepereEcheances nombre={nbEcheances} />
              {nb > 0 && <span className="agenda-jour-compte" aria-hidden="true">{nb}</span>}
            </Link>
          );
        })}
      </div>
      {echeances?.erreur && <EcheancesIllisibles />}
      {rappels?.erreur && <RappelsIllisibles />}

      <section aria-live="polite" className="space-y-3">
        <h2 className="text-lg">{jourLong(`${agenda.jour}T12:00:00Z`)}</h2>
        <EcheancesDuJour echeances={echeancesDuMois.get(agenda.jour) ?? []} base={base} />
        {duJour.length === 0 ? (
          // Lot C du visuel (17/12) : l'état vide commun des espaces (.vide-guide), au lieu d'un cadre propre à l'agenda.
          <div className="vide-guide">
            <h3 className="titre">Aucun rendez-vous ce jour-là</h3>
            {/* D'où viennent les dates, et le geste réel (25/09, D14) : on ne
                pose pas de rendez-vous ici — il naît d'un incident, quand
                l'artisan et vous convenez du créneau. Pas de bouton « Ajouter
                un rendez-vous » qui n'existerait pas derrière. */}
            <p className="explication">Un rendez-vous naît d’un dossier d’incident : une fois l’incident déclaré et l’artisan retenu, la date convenue s’inscrit ici d’elle-même. Un chiffre sur une case du calendrier signale un jour occupé.</p>
            {/* Un geste, comme les états vides des deux autres onglets (24/09) :
                vers les dates à confirmer s'il y en a, sinon vers la
                déclaration — pas d'un état vide à un autre. */}
            <div className="geste">
              {(comptesVues?.["a-planifier"] ?? 0) > 0
                ? <Link className="btn-secondaire" href={lien("a-planifier")}>Voir les dates à confirmer</Link>
                : <Link className="btn-secondaire" href={`${base}/incidents/nouveau`}>Déclarer un incident</Link>}
            </div>
          </div>
        ) : duJour.map((r) => <CarteRendezVous key={r.id} r={r} base={base} />)}
      </section>
    </> : <>
      <p className="text-sm text-muted-foreground">{agenda.vue === "a-planifier" ? "Ces missions n’ont pas encore de rendez-vous confirmé. Ouvrez le dossier pour suivre l’acceptation de l’artisan et les propositions de créneaux." : "Le créneau est passé, mais l’intervention n’est pas indiquée comme terminée. Vérifiez son avancement avec l’artisan avant de conclure à un retard."}</p>
      <p className="text-sm text-muted-foreground">{agenda.total} intervention{agenda.total > 1 ? "s" : ""} dans cette vue</p>
      {agenda.lignes.length === 0 ? <div className="vide-guide">
        <h2 className="titre">{agenda.total > 0 ? "Cette page ne contient plus de rendez-vous" : agenda.vue === "a-planifier" ? "Aucune date à confirmer" : "Aucune intervention à vérifier"}</h2>
        <p className="explication">Vous pouvez continuer le suivi depuis vos incidents.</p>
        <div className="geste"><Link className="btn-secondaire" href={agenda.total > 0 ? lien(agenda.vue) : `${base}/incidents`}>{agenda.total > 0 ? "Revenir à la première page" : "Voir mes incidents"}</Link></div>
      </div> : <div className="space-y-3">{agenda.lignes.map((r) => <CarteRendezVous key={r.id} r={r} base={base} />)}</div>}
      {(agenda.total > TAILLE_PAGE_AGENDA || agenda.page > 1) && <nav className="dossier-nav" aria-label="Pages de l’agenda">
        {agenda.page > 1 && <Link href={lien(agenda.vue, { page: String(agenda.page - 1) })}>Page précédente</Link>}
        <span className="self-center text-sm">Page {agenda.page}</span>
        {agenda.page * TAILLE_PAGE_AGENDA < agenda.total && <Link href={lien(agenda.vue, { page: String(agenda.page + 1) })}>Page suivante</Link>}
      </nav>}
    </>}
  </main>;
}
