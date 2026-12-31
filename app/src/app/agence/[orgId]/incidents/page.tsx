import { dossierLisible } from "@/lib/reperes-intervention";
import { chargerInterventions } from "@/socle/interventions/espace";
import { libelleEtatIncidentProprietaire } from "@/lib/consigne-incident";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { ArrowRight, CircleCheck, Clock3, Inbox, Plus, TriangleAlert, Wrench } from "lucide-react";
import { aujourdhuiParis, formaterDate } from "@/lib/ged";
import "./incidents.css";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { verifierAccesEspace } from "@/lib/espace";
import { ROLES_RESPONSABLES } from "@/lib/ged";
import { premier, type UnOuPlusieurs } from "@/lib/postgrest";
import {
  COULEURS_ETAT_INCIDENT,
  ETATS_INCIDENT,
  incidentsATraiter,
  intituleIncident,
  titreIncident,
  titreIncidentProprietaire,
} from "@/lib/incidents";
import { buttonVariants } from "@/components/ui/button";
import { IndicateurLien } from "@/components/ui/indicateur-lien";
import { EchecLecture } from "../documents/echec-lecture";
import { PaneIncident, type MembreGerant } from "./pane-incident";
import { baseEspace } from "@/lib/racine-espace";
import { etiquetteNouveauxMessages, lireEchangesNonLus, nonLusPar } from "@/lib/echanges-intervention";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { lireDevisADecider } from "@/lib/incidents-verifications";
import { MARQUE } from "@/lib/marque";
import { FiltreDetenteur } from "@/components/filtre-detenteur";
import { avecDetenteur, detenteurDemande, filtreIncidents, incidentDansPerimetre, lirePerimetreDetenteur } from "@/lib/perimetre-detenteur";
import { dateParis } from "@/lib/heure-paris-calcul";

export const metadata = { title: `Incidents — ${MARQUE.nom}` };

// Les dossiers clos sont bornés — ils ne sont là que pour la consultation.
// Le plafond est NOMMÉ, et l'écran dit combien de dossiers il tait.
const PLAFOND_CLOS = 200;
const JOURS_AVANT_SIGNAL_ANCIENNETE = 7;

type Rang = {
  id: string;
  lot_id: string;
  titre?:string|null;
  description?:string|null;
  bien_id?:string|null;
  bien?:UnOuPlusieurs<{nom:string; address_line1:string|null}>;
  numero: string;
  categorie: string;
  urgence: string;
  etat: string;
  created_at: string;
  responsable_account_id: string | null;
  lot: UnOuPlusieurs<{ nom: string; bien: UnOuPlusieurs<{ address_line1: string | null }> }>;
  declarant: UnOuPlusieurs<{ nom: string; prenom: string | null }>;
};

// La file « À traiter » (états qui attendent l'agence, et devis reçus à décider)
// se calcule par incidentsATraiter (lib/incidents.ts).
// Ordre de tri : ce qui attend l'agence d'abord, le clos en dernier
const ORDRE_ETAT: Record<string, number> = {
  declare: 0,
  rouvert: 0,
  termine: 1,
  qualifie: 2,
  affecte: 3,
  en_cours: 3,
  clos: 9,
};

const VUES: { cle: string; libelle: string }[] = [
  { cle: "en-cours", libelle: "En cours" },
  { cle: "a-traiter", libelle: "À traiter" },
  { cle: "clos", libelle: "Clos" },
  { cle: "tous", libelle: "Tous" },
];

/**
 * Le tableau du propriétaire (maquette du 30/12/2026) : chaque dossier sous l'étape où il en est. La dernière colonne
 * reçoit aussi un état inconnu, pour qu'aucun dossier ne disparaisse.
 */
const ETAPES_TABLEAU: { nom: string; etats?: string[] }[] = [
  { nom: "À traiter", etats: ["declare", "rouvert"] },
  { nom: "À organiser", etats: ["qualifie", "affecte"] },
  { nom: "Intervention", etats: ["en_cours"] },
  { nom: "Terminé" },
];

export default async function PageIncidents(props: PageProps<"/agence/[orgId]/incidents">) {
  const { orgId } = await props.params;
  const { vue: vueBrute, sel: selBrut, detenteur } = (await props.searchParams) as {
    vue?: string;
    sel?: string;
    detenteur?: string | string[];
  };

  const sel = typeof selBrut === "string" && selBrut ? selBrut : null;
  // estProprietaire : en gestion directe, le « gestionnaire » c'est lui —
  // la page lui parle à la deuxième personne (tour du 24/09).
  const { supabase, user, role, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  const vueDefaut = estProprietaire ? "tous" : "en-cours";
  const vue = VUES.some((v) => v.cle === vueBrute) ? vueBrute! : vueDefaut;
  const aujourdhui = aujourdhuiParis();

  // Revue 23/08 : un plafond global faisait sortir les plus VIEUX dossiers —
  // précisément ceux que la file « À traiter » ne doit jamais perdre. Les
  // dossiers vivants sont lus sans plafond ; seuls les clos sont bornés.
  const portefeuille = await lotsDuPortefeuille(supabase, orgId, role, user.id);
  if (portefeuille instanceof PortefeuilleIndisponible) {
    // Même enveloppe que l'écran nominal : sans <main> ni marges, l'échec
    // collait au bord et sortait du repère de navigation.
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 p-4 sm:p-7">
        <TitreEcran rubrique="incidents">Incidents</TitreEcran>
        <EchecLecture quoi={["votre portefeuille"]} />
        <p>Votre portefeuille n’a pas pu être chargé. Réessayez pour consulter vos dossiers.</p>
      </main>
    );
  }
  // Le détenteur choisi (nom propre, SCI) : les dossiers de ses lots, et ceux des parties communes de ses immeubles.
  const perimetre = estProprietaire ? await lirePerimetreDetenteur(supabase, orgId, detenteurDemande(detenteur)) : null;
  const choisi = perimetre?.choisi ?? null;
  const colonnes =
    "id, lot_id, bien_id, titre, description, numero, categorie, urgence, etat, created_at, responsable_account_id, lot:lots(nom,bien:biens!lots_bien_id_fkey(address_line1)), bien:biens!incidents_bien_meme_org_fk(nom,address_line1), declarant:persons(nom, prenom)";
  // Audit du 02/12/2026 (PA-VOLUME-06) : « sans plafond » côté écran ne l'était pas côté API — PostgREST rend au plus
  // 1 000 lignes par requête, sans le dire. Les dossiers vivants se lisent donc page par page, en entier (ordre stable,
  // compte exact vérifié) : au-delà de 1 000, l'onglet et la file « À traiter » ne perdent plus aucun dossier en silence.
  const pageVivants = (debut: number, fin: number) => {
    let q = supabase.from("incidents").select(colonnes, { count: "exact" })
      .eq("organization_id", orgId).neq("etat", "clos");
    if (portefeuille) q = q.in("lot_id", [...portefeuille]);
    if (choisi) q = q.or(filtreIncidents(choisi));
    return q.order("created_at", { ascending: false }).order("id").range(debut, fin);
  };
  let closQuery = supabase.from("incidents").select(colonnes, { count: "exact" })
    .eq("organization_id", orgId).eq("etat", "clos")
    .order("created_at", { ascending: false }).order("id").limit(PLAFOND_CLOS);
  // Le périmètre précède le comptage et le plafond : les dossiers des
  // collègues ne doivent ni gonfler les onglets, ni consommer la fenêtre.
  if (portefeuille) {
    closQuery = closQuery.in("lot_id", [...portefeuille]);
  }
  if (choisi) closQuery = closQuery.or(filtreIncidents(choisi));
  const [
    { data: vivantsBruts, error: erreurVivants },
    { data: closBruts, error: erreurClos, count: totalClosBrut },
    { data: donneesMembres, error: erreurMembres },
    { data: aEvaluerBrut, error: erreurAEvaluer },
    { data: devisADeciderBruts, error: erreurDevisADecider },
    echangesNonLus,
  ] = await Promise.all([
      lireToutEnReponse<Rang>(pageVivants, (i) => i.id),
      closQuery,
      supabase.rpc("org_membres_gerants", { org: orgId }),
      // RM-7.6.2 : « la clôture déclenche la notation ». Il n'y a pas d'alerte
      // pour cela — cloturer_incident solde toutes les alertes du dossier et
      // refermerait la sienne aussitôt. Le déclenchement est donc un ÉTAT
      // interrogeable : la file des interventions terminées que l'agence n'a
      // pas encore notées. Sans cet appel, la fonction n'aurait aucun écran.
      lireToutEnReponse<{ intervention_id: string; incident_id: string; incident_numero: string; raison_sociale: string; lot_nom: string }>(
        (debut, fin) => supabase.rpc("interventions_a_evaluer", { p_org: orgId }, { count: "exact" })
          .order("terminee_le").order("intervention_id").range(debut, fin),
        (intervention) => intervention.intervention_id,
      ),
      // D19 (PRO2-13) : un devis reçu, encore valable et pas encore retenu, met
      // l'incident dans « À traiter » — l'e-mail seul ne suffisait pas.
      lireDevisADecider(supabase, orgId, aujourdhui),
      // Audit palier 1 (P1-05) : les discussions d'intervention qui portent un message que CE compte n'a pas lu.
      // L'alerte « Nouveau message sur l'intervention » est le signal principal ; l'étiquette de la liste le double.
      // Si cette lecture échoue, l'étiquette manque — l'alerte, elle, reste.
      lireEchangesNonLus(supabase, orgId),
    ]);
  const messagesALire = nonLusPar(echangesNonLus.lignes, "incident_id");

  const lignesLues = [
    ...((vivantsBruts ?? []) as unknown as Rang[]),
    ...((closBruts ?? []) as unknown as Rang[]),
  ].filter(i => (!portefeuille || portefeuille.has(i.lot_id)) && incidentDansPerimetre(i, choisi));
  const incidentsParId = new Map(lignesLues.map(incident => [incident.id, incident]));
  const incidents = [...incidentsParId.values()];
  // Un changement de statut entre les lectures peut faire apparaître le même dossier dans les deux résultats.
  const lectureModifiee = lignesLues.length !== incidents.length;
  const membres = (donneesMembres ?? []) as MembreGerant[];
  // La fonction filtre déjà le portefeuille. Les dossiers clos hors de la liste récente restent à noter.
  const aEvaluer = (aEvaluerBrut ?? []).filter(i => !choisi || choisi.incidents.has(i.incident_id));
  const emails = new Map(membres.map((m) => [m.account_id, m.email.split("@")[0]]));

  const enCours = incidents.filter((i) => i.etat !== "clos");
  const idsAvecDevisADecider = new Set(
    ((devisADeciderBruts ?? []) as { incident_id: string }[]).map((d) => d.incident_id)
  );
  const aTraiter = incidentsATraiter(enCours, idsAvecDevisADecider);
  const filtres = {
    "en-cours": enCours,
    "a-traiter": aTraiter,
    clos: incidents.filter((i) => i.etat === "clos"),
    tous: incidents,
  } as const;
  const visibles = [...filtres[vue as keyof typeof filtres]].sort(
    (a, b) =>
      (ORDRE_ETAT[a.etat] ?? 5) - (ORDRE_ETAT[b.etat] ?? 5) ||
      b.created_at.localeCompare(a.created_at)
  );

  // Ce que les onglets ont le droit d'annoncer : le nombre RÉEL de dossiers de
  // chaque vue, pas la longueur de la fenêtre lue. Sous le plafond, les deux
  // coïncident ; au-dessus, l'onglet « Clos » disait 200 pour 1 400.
  const totalClos = erreurClos || lectureModifiee || totalClosBrut == null || totalClosBrut < filtres.clos.length
    ? null
    : totalClosBrut;
  const totalEnCours = erreurVivants || lectureModifiee ? null : enCours.length;
  const comptes: Record<string, number | null> = {
    "en-cours": totalEnCours,
    "a-traiter": totalEnCours === null || erreurDevisADecider ? null : aTraiter.length,
    clos: totalClos,
    tous: totalEnCours === null || totalClos === null ? null : totalEnCours + totalClos,
  };
  const libelleVue = VUES.find((v) => v.cle === vue)!.libelle;
  const compteVue = comptes[vue];
  const tronque = compteVue !== null && visibles.length < compteVue;

  const lecturesManquees = [
    erreurVivants && "les incidents en cours",
    erreurClos && "les incidents clos",
    !erreurClos && !lectureModifiee && totalClos === null && "le nombre d’incidents clos",
    lectureModifiee && "les compteurs après un changement de statut",
    erreurDevisADecider && "les devis reçus à décider",
    erreurAEvaluer && "les interventions à noter",
    erreurMembres &&
      (estProprietaire ? "les membres de l’espace" : "les gestionnaires de l’agence"),
  ].filter((q): q is string => Boolean(q));

  // Ouvrir un dossier conserve la vue courante. Un changement de filtre ne
  // garde la sélection que si le dossier appartient encore à la vue cible.
  const lien = (vueCible: string, selCible: string | null) => {
    const params = new URLSearchParams();
    if (vueCible !== vueDefaut) params.set("vue", vueCible);
    if (selCible) params.set("sel", selCible);
    if (choisi) params.set("detenteur", choisi.id);
    const q = params.toString();
    return `${base}/incidents${q ? `?${q}` : ""}`;
  };

  // Le dossier affiché à droite (24/09) : celui qu'on a choisi, sinon le
  // premier de la vue — le plus urgent, d'après le tri. Le volet ouvrait sur
  // « Sélectionnez un incident » et une coche « tout est fait » : un clic de
  // plus à chaque visite. `sel` seul garde le sens « dossier ouvert » (Fermer,
  // retour, liste masquée sous 1100 px) ; sans lui, la liste reste seule sur
  // téléphone.
  const ouvert = sel ?? visibles[0]?.id ?? null;

  // L'intitulé d'un rang : celui que la liste affiche, et que reprend le titre de l'écran quand le dossier est ouvert.
  const intitule = (i: Rang) => (estProprietaire ? titreIncidentProprietaire(i) : intituleIncident(i));
  // Lot A de l'audit visuel (15/12/2026) : sous 1100 px, le dossier sélectionné REMPLACE la liste, mais l'écran
  // restait titré « Incidents », le retour placé sous ce titre. Il est titré par le dossier (référence et intitulé),
  // le retour au-dessus ; sur bureau, la liste reste à gauche et le titre « Incidents » demeure.
  const dossierSelectionne = sel ? incidentsParId.get(sel) : undefined;
  const titreDossier = dossierSelectionne ? `${dossierLisible(dossierSelectionne.numero)} · ${intitule(dossierSelectionne)}` : null;
  const debutDuJour = Date.parse(`${aujourdhui}T00:00:00Z`);
  const urgents = incidents.filter((i) => i.etat !== "clos" && i.urgence === "urgente").length;
  const rangIncident = (i: Rang) => {
              const lot = premier(i.lot);
              const actif = i.id === ouvert;
              const ouverture = new Date(i.created_at);
              const joursOuvert = i.etat !== "clos" && Number.isFinite(ouverture.getTime())
                ? (debutDuJour - Date.parse(`${dateParis(ouverture)}T00:00:00Z`)) / 86_400_000
                : 0;
              // Ouvert d'office (sans `sel`) : le dossier n'est affiché que sur
              // bureau — sous 1100 px, le rang ne se marque pas comme ouvert.
              const actifBureauSeul = actif && !sel;
              return (
                <Link
                  key={i.id}
                  href={lien(vue, i.id)}
                  className={`rang${actif ? " actif" : ""}${
                    actifBureauSeul
                      ? " max-[1100px]:border-l-transparent max-[1100px]:bg-transparent"
                      : ""
                  }`}
                  aria-current={actif ? "true" : undefined}
                >
                  <span className="incident-rang-reperes">
                    <span>{dossierLisible(i.numero)}</span>
                    <time dateTime={i.created_at}>{formaterDate(i.created_at)}</time>
                  </span>
                  <b className="incident-rang-titre">{intitule(i)}</b>
                  {/* Lot A (15/12/2026) : la catégorie passe en sous-titre, devant le lot, quand l'intitulé n'est pas elle. */}
                  <span className="incident-rang-lot">{estProprietaire ? (i.lot_id?lot?.nom??titreIncident(i.categorie):"Parties communes") : [intitule(i) !== titreIncident(i.categorie) && titreIncident(i.categorie), lot?.nom ?? "Parties communes"].filter(Boolean).join(" · ")}</span>
                  <span className="incident-rang-etats">
                    {i.urgence === "urgente" && <span className="puce puce-rouge">Urgent</span>}
                    {joursOuvert >= JOURS_AVANT_SIGNAL_ANCIENNETE && (
                      <span className="puce puce-ambre">Ouvert depuis {joursOuvert} jours</span>
                    )}
                    {i.etat !== "clos" && idsAvecDevisADecider.has(i.id) && (
                      <span className={`puce ${estProprietaire ? "puce-ambre" : "puce-rouge"}`}>Devis à décider</span>
                    )}
                    {messagesALire.has(i.id) && (
                      <span className="puce puce-ambre" data-nouveaux-messages>{etiquetteNouveauxMessages(messagesALire.get(i.id) ?? 1)}</span>
                    )}
                    <span className={`incident-statut ${COULEURS_ETAT_INCIDENT[i.etat] ?? "puce puce-grise"}`}>
                      {estProprietaire ? libelleEtatIncidentProprietaire(i.etat) : ETATS_INCIDENT[i.etat] ?? "État à vérifier"}
                    </span>
                    <IndicateurLien />
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                  {!estProprietaire && <span className="incident-rang-suivi">
                    {i.responsable_account_id
                      ? `Suivi par ${emails.get(i.responsable_account_id) ?? "un gestionnaire"}`
                      : "À attribuer à un gestionnaire"}
                  </span>}
                </Link>
              );
  };

  return (
    <main className="incidents-page mx-auto w-full max-w-7xl flex-1 p-4 sm:p-7" data-parcours-intervention={estProprietaire || undefined} data-proprietaire={estProprietaire || undefined} data-selection={sel ? "active" : undefined}>
      <header className="entete-page incidents-entete">
        <div>
          {/* Visible sous 1100px seulement (.retour-liste) : la liste est masquée */}
          {sel && (
            <Link href={lien(vue, null)} className="retour-liste mb-2">
              ← Tous les incidents
            </Link>
          )}
          <TitreEcran rubrique="incidents">
            {titreDossier ? (
              <>
                <span className="max-[1100px]:hidden">Incidents</span>
                <span className="hidden max-[1100px]:inline">{titreDossier}</span>
              </>
            ) : "Incidents"}
          </TitreEcran>
          {estProprietaire && comptes["en-cours"] !== null && <p>{comptes["en-cours"] === 0 ? "Aucun incident en cours." : `${comptes["en-cours"]} en cours${urgents > 0 ? `, dont ${urgents} urgent${urgents > 1 ? "s" : ""}` : ""}.`}</p>}
          {perimetre && <div className={sel ? "max-[1100px]:hidden" : undefined}><FiltreDetenteur perimetre={perimetre} lien={id => avecDetenteur(vue === vueDefaut ? `${base}/incidents` : `${base}/incidents?vue=${vue}`, id ? { id } : null)} /></div>}
          {!estProprietaire && <p>Du signalement à la résolution, gardez le fil de chaque intervention.</p>}
        </div>
        <div className={`incidents-entete-actions${sel ? " max-[1100px]:hidden" : ""}`}>
          <Link href={`${base}/artisans`} className="btn-secondaire">
            <Wrench size={16} aria-hidden="true" /> Carnet d’artisans
          </Link>
          <Link href={`${base}/incidents/nouveau`} className="btn-or">
            <Plus size={17} aria-hidden="true" /> Déclarer un incident
          </Link>
        </div>
      </header>
      {estProprietaire && await chargerInterventions({ role: "bailleur", organisationId: orgId })}
      <nav aria-label="Filtrer les incidents" className={`incidents-filtres${sel ? " max-[1100px]:hidden" : ""}`}>
        {VUES.map((v) => {
          const Icone = v.cle === "a-traiter" ? TriangleAlert : v.cle === "clos" ? CircleCheck : v.cle === "tous" ? Inbox : Clock3;
          return (
            <Link key={v.cle} href={lien(v.cle, sel && filtres[v.cle as keyof typeof filtres].some((i) => i.id === sel) ? sel : null)} aria-current={vue === v.cle ? "page" : undefined} className="incidents-filtre" data-vue={v.cle}>
              {!estProprietaire && <span className="incidents-filtre-icone"><Icone size={19} aria-hidden="true" /></span>}
              <span className="incidents-filtre-libelle">{v.libelle}<strong>{comptes[v.cle] ?? "—"}</strong></span>
              <IndicateurLien />
            </Link>
          );
        })}
      </nav>

      <EchecLecture quoi={lecturesManquees} />

      {/* La file de notation. Discrète — le module 11 insiste : la note ne
          bloque rien, elle se propose. Un lien par dossier, pas une modale :
          on note en rouvrant l'intervention, avec le chantier sous les yeux. */}
      {aEvaluer.length > 0 && (!estProprietaire || !sel) && (
        <details className="mb-4 rounded-[var(--rayon-carte)] border border-[var(--or-filet)] bg-[var(--or-clair)] px-4 py-2 text-sm">
          <summary className="min-h-11 cursor-pointer content-center font-medium">
            {aEvaluer.length} intervention{aEvaluer.length > 1 ? "s" : ""} à noter
          </summary>
          <ul className="space-y-2 pb-2 text-muted-foreground">
            {aEvaluer.map(i => {
              const dossier = incidentsParId.get(i.incident_id);
              const adresse = premier(dossier?.bien ?? null)?.address_line1 ?? premier(premier(dossier?.lot ?? null)?.bien ?? null)?.address_line1 ?? i.lot_nom;
              return <li key={i.intervention_id}>
                <Link href={lien(vue, i.incident_id)} className="inline-flex min-h-11 items-center underline">
                  {adresse} — {i.raison_sociale} ({dossierLisible(i.incident_numero)})
                </Link>
              </li>;
            })}
          </ul>
        </details>
      )}

      {/* Vue scindée maquette : la liste à gauche, le dossier sélectionné à
          droite (?sel=…) — les alertes « Traiter » pointent déjà ici.
          Vue scindée mobile (socle 10/09) : `detail-actif` masque la liste
          sous 1100px quand un dossier est ouvert — le dossier remplace la
          liste au lieu d'être rendu dessous, avec un lien retour en tête. */}
      <div className={`split${sel ? " detail-actif" : ""}${!ouvert ? " split-sans-detail" : ""}`}>
        <div className="colonne-liste-split volet-liste">
          {!estProprietaire && <div className="incidents-liste-entete">
            <h2>Les signalements</h2>
            <span>{libelleVue}</span>
          </div>}
          {visibles.length === 0 && compteVue === null ? (
            /* Ni liste ni état vide : « aucun incident déclaré » serait faux —
               c'est la lecture qui a échoué, pas l'agence qui n'a rien. */
            <div className="p-3.5">
              <EchecLecture quoi={[`les incidents de la vue « ${libelleVue} »`]} />
            </div>
          ) : visibles.length === 0 ? (
            /* Même marge que l'échec de lecture ci-dessus : collé au cadre de
               la colonne, le pointillé doublait son trait plein (24/09). */
            <div className="p-3.5">
              <div className="vide-guide" data-ton="or">
                {incidents.length === 0 ? (
                  <>
                    <p className="titre">{choisi ? `Aucun incident pour ${choisi.nom}` : "Aucun incident déclaré"}</p>
                    {/* « À traiter », le mot du filtre et de la mention — pas
                        « à qualifier », un troisième nom pour le même état. */}
                    <p className="explication">
                      {estProprietaire ? "Déclarez un problème dans l’un de vos logements. Les signalements de vos locataires apparaissent aussi ici." : "Vos locataires déclarent depuis leur espace et le dossier arrive dans la file « À traiter ». Vous pouvez aussi saisir un incident reçu par téléphone."}
                    </p>
                    <span className="geste">
                      <Link
                        href={`${base}/incidents/nouveau`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        Déclarer un incident
                      </Link>
                    </span>
                  </>
                ) : (
                  <>
                    <p className="titre">Rien dans cette vue</p>
                    <p className="explication">
                      {/* comptes.tous, pas incidents.length : le second ne
                          compte que la fenêtre lue. */}
                      {comptes.tous === null
                        ? "Des dossiers sont disponibles dans les autres filtres."
                        : comptes.tous === 1
                        ? "Le dossier est disponible dans un autre filtre."
                        : estProprietaire
                          ? `Vos ${comptes.tous} dossiers sont dans les autres filtres.`
                          : `Les ${comptes.tous} dossiers de l’agence sont dans les autres filtres.`}
                    </p>
                    <span className="geste">
                      <Link href={lien("en-cours", sel)} className="lien-discret">
                        Revenir aux incidents en cours
                      </Link>
                    </span>
                  </>
                )}
              </div>
            </div>
          ) : (
            estProprietaire ? <div className="incidents-etapes">{ETAPES_TABLEAU.map(({ nom, etats }) => {
              const dossiers = visibles.filter((i) => etats ? etats.includes(i.etat) : !ETAPES_TABLEAU.some((e) => e.etats?.includes(i.etat)));
              return <section key={nom} data-vide={dossiers.length === 0 || undefined}>
                <h2>{nom}<span>{dossiers.length}</span></h2>
                {dossiers.map(rangIncident)}
              </section>;
            })}</div> : visibles.map(rangIncident)
          )}
          {/* La colonne dit ce qu'elle ne montre pas : l'onglet annonce le vrai
              total, la fenêtre lue s'arrête au plafond. */}
          {tronque && (
            <p className="border-t border-border px-3.5 py-2.5 text-[length:var(--pas-appui)] text-[var(--texte-secondaire)]">
              {visibles.length} dossiers affichés sur {compteVue}. Les dossiers clos plus anciens restent
              accessibles par leur lien ou depuis la fiche du lot.
            </p>
          )}
        </div>

        {/* Vue vide : rien à droite — l'invite « Sélectionnez un incident »
            n'avait rien à faire sélectionner. */}
        {ouvert && (
          <div className={`min-w-0${sel ? "" : " max-[1100px]:hidden"}`}>
            <PaneIncident
              key={ouvert}
              orgId={orgId}
              incidentId={ouvert}
              monCompte={user.id}
              estResponsable={ROLES_RESPONSABLES.includes(role)}
              membres={membres}
            />
          </div>
        )}
      </div>
    </main>
  );
}
