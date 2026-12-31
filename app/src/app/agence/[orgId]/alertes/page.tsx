import { titreAlerteLisible } from "@/lib/reperes-intervention";
import { TitreEcran } from "@/components/titre-ecran";
import { aujourdhuiParis } from "@/lib/ged";
import { verifierAccesEspace } from "@/lib/espace";
import { FiltreDetenteur } from "@/components/filtre-detenteur";
import { alerteDansPerimetre, avecDetenteur, detenteurDemande, lirePerimetreDetenteur } from "@/lib/perimetre-detenteur";
import { CRITICITES, formaterDateHeure, ROLES_RESPONSABLES } from "@/lib/ged";
import { estConfieeAMoi } from "@/lib/alertes";
import { chargerActionsDuJour, type ActionDuJour } from "@/lib/actions-du-jour";
import { chargerVerificationsProprietaire } from "@/lib/lecture-verifications-proprietaire";
import { RappelsLoyers } from "@/components/rappels-loyers";
import { sansAlertesDoublonnees } from "@/lib/actions-attendues";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { EcranPortefeuilleIndisponible } from "../portefeuille-indisponible";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormulaireAlerte } from "./formulaire-alerte";
import { GroupeActions, LienGeste, type RangDuJour } from "./groupe-actions";
import { ListeAlertes, type AlerteRang } from "./liste-alertes";
import { baseEspace, racineEspace } from "@/lib/racine-espace";
import { CarteTachesProprietaire } from "@/components/carte-taches-proprietaire";
import { autresTachesProprietaire, compterTachesProprietaire, detaillerCompteTaches, lireSourcesTachesProprietaire } from "@/lib/compte-taches-proprietaire";
import { trierParUrgence, urgenceTache, type Urgence } from "@/lib/taches-accueil-proprietaire";
import styles from "./alertes-proprietaire.module.css";
import { MARQUE } from "@/lib/marque";
import { chargerCiblesRappels, lierRattachementRappel, valeurRattachement } from "@/lib/rattachements-rappels";

export async function generateMetadata({ params }: PageProps<"/agence/[orgId]/alertes">) {
  const { orgId } = await params;
  const { estProprietaire } = await verifierAccesEspace(orgId);
  return { title: estProprietaire ? `À faire — ${MARQUE.nom}` : `Alertes — ${MARQUE.nom}` };
}

// L'historique n'est pas paginé : on en montre les plus récentes, et la carte
// le dit plutôt que de laisser croire qu'il n'y a que celles-là.
const FERMEES_AFFICHEES = 30;

// L'étiquette de niveau des alertes fermées reprend les aplats de la liste
// ouverte (`.rang-alerte.critique .etiquette-alerte`…) : la même « Normale »
// était une étiquette pleine en haut de page et un texte ambre nu dans
// « Fermées récemment » (24/09). L'informative garde le fond neutre.
const APLAT_CRITICITE: Record<string, string> = {
  critique: "bg-destructive text-[var(--ivoire)]",
  normale: "bg-[var(--warning-soft-foreground)] text-[var(--ivoire)]",
};

export default async function PageAlertes(
  props: PageProps<"/agence/[orgId]/alertes">
) {
  const { orgId } = await props.params;
  // « Traiter » depuis le tableau de bord ou la cloche (recette 22/08) : la
  // pop-up de traitement de cette alerte s'ouvre à l'arrivée sur la page.
  const { traiter, source_introuvable, detenteur } = await props.searchParams;
  const traiterId = typeof traiter === "string" ? traiter : undefined;
  const { supabase, user, role, organisation, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  const estResponsable = !traverseeLectureSeule && ROLES_RESPONSABLES.includes(role);
  // « Mon portefeuille » (RM-18.1.3) : le plan du jour se lit à travers lui,
  // comme sur l'accueil — null : je vois tout.
  const portefeuille = await lotsDuPortefeuille(supabase, orgId, role, user.id);
  // Audit du 02/12/2026 (PA-ERREUR-04, suite du 03/12) : un portefeuille illisible n'est pas un portefeuille vide.
  // On s'arrête avant toute lecture et tout compte ; le refus reste fermé.
  if (portefeuille instanceof PortefeuilleIndisponible) {
    return <EcranPortefeuilleIndisponible rubrique="alertes" titre="Alertes" reessayer={`${racineEspace(estProprietaire)}/${orgId}/alertes`} />;
  }

  // Lectures indépendantes : en parallèle plutôt qu'en cascade
  const base = baseEspace(orgId, estProprietaire);
  const avecAutresTaches = estProprietaire && !traverseeLectureSeule;
  // Le détenteur choisi (nom propre, SCI) : la liste, ses comptes et ses rappels ne gardent que ce qui le concerne.
  const perimetre = estProprietaire && !traverseeLectureSeule ? await lirePerimetreDetenteur(supabase, orgId, detenteurDemande(detenteur)) : null;
  const choisi = perimetre?.choisi ?? null;
  const [
    { data: ouvertes, error: erreurOuvertes },
    { data: fermees, error: erreurFermees },
    { data: donneesMembres, error: erreurMembres },
    // LE MÊME CALCUL QUE LA TUILE « À FAIRE » ET LA PASTILLE « ALERTES »
    // (relevé du 24/09 : « on lit “2 à faire”, on clique, on n'en trouve
    // qu'un »). Le compte de cette page additionnait la table des alertes,
    // toutes affectations confondues ; la tuile, elle, comptait les baux
    // bloqués, mes alertes et les rapports à valider. Un seul chiffre, et ce
    // qu'il compte se trouve sur cette page. Mémorisé par requête : le layout
    // l'a déjà demandé pour la pastille.
    { plan, attendues, erreurs, verifications, lectureLoyers },
    // P-20 (audit des écrans du 05/12) : ce que l'accueil du propriétaire compte en plus (location à préparer,
    // diagnostics, consommations, coordonnées), lu avec les mêmes fonctions que l'accueil.
    sourcesAutres,
    ciblesRappel,
  ] = await Promise.all([
      supabase
        .from("alerts")
        .select(
          "id, type, criticite, titre, echeance, created_at, assignee_account_id, assigned_all, escalades, details"
        )
        .eq("organization_id", orgId)
        .eq("statut", "ouverte")
        .order("criticite", { ascending: false })
        .order("echeance", { ascending: true, nullsFirst: false }),
      supabase
        .from("alerts")
        .select("id, type, criticite, titre, closed_at, closed_action, closed_by, origine_type")
        .eq("organization_id", orgId)
        .eq("statut", "fermee")
        .order("closed_at", { ascending: false })
        .limit(FERMEES_AFFICHEES),
      supabase.rpc("org_membres_gerants", { org: orgId }),
      estProprietaire && !traverseeLectureSeule
        ? chargerVerificationsProprietaire(supabase, orgId, { userId: user.id, portefeuille, avecPaliers: true, perimetre: choisi })
        : chargerActionsDuJour(supabase, orgId, { userId: user.id, portefeuille, racine: racineEspace(estProprietaire) })
          .then(lecture => ({ ...lecture, verifications: null, lectureLoyers: null })),
      avecAutresTaches ? lireSourcesTachesProprietaire(supabase, orgId, base, aujourdhuiParis(), choisi) : null,
      role === "proprietaire_direct" && !traverseeLectureSeule ? chargerCiblesRappels(supabase, orgId, base) : undefined,
    ]);
  const membres = (donneesMembres ?? []) as {
    account_id: string;
    email: string;
    role: string;
  }[];

  // Une alerte qui répète un item calculé (l'EDL d'entrée posée à l'activation
  // du bail) ne s'affiche pas deux fois : le rang « Sur un bail » fait foi,
  // comme sur l'accueil — sinon la page montrait un rang de plus que le compte.
  const bauxAvecLoyer = new Set(verifications?.rappels.dus.map(loyer => loyer.bail_id) ?? []);
  const ciblesParChoix = new Map(ciblesRappel?.map((cible) => [valeurRattachement(cible), cible]));
  const rangs = sansAlertesDoublonnees(
    ((ouvertes ?? []) as (AlerteRang & { type: string })[]).filter(a => alerteDansPerimetre(a.details, choisi)),
    attendues
  ).filter(alerte => alerte.type !== "loyer_impaye" || typeof alerte.details?.bail_id !== "string" || !verifications || verifications.alerteImpayeVisible(alerte.details.bail_id))
    .map(alerte => alerte.type === "manuelle" && ciblesParChoix.size > 0
      ? { ...alerte, rattachementRappel: lierRattachementRappel(alerte.details, ciblesParChoix) }
      : alerte);
  // Les alertes confiées à d'autres restent lisibles en bas de la table,
  // grisées — mais elles n'attendent rien de moi : hors du compte.
  const nbAutres = traverseeLectureSeule ? 0 : rangs.filter((a) => !estConfieeAMoi(a, user.id)).length;
  const listeIncomplete = erreurs.alertes || erreurs.rapports || erreurs.baux || Boolean(lectureLoyers?.error);
  const compteIllisible = Boolean(erreurOuvertes) || listeIncomplete;
  const lectureAutres = sourcesAutres && verifications ? autresTachesProprietaire(sourcesAutres, base, verifications.actions) : null;
  const autres = lectureAutres?.autres ?? [];
  // Le chiffre de l'accueil du propriétaire, et ce qu'il compte se trouve sur cette page.
  const compte = verifications && lectureAutres ? compterTachesProprietaire(verifications, autres) : null;
  const totalDemandes = compte?.total ?? verifications?.total ?? plan.total;
  const totalCritiques = verifications?.critiques ?? plan.critiques;

  // Les rangs que seul l'accueil montrait, rendus par le même composant : les
  // baux à débloquer, et les rapports de gestion à valider (dus sous quinze
  // jours ou en retard). Le geste est un lien — l'écran qui résout.
  const actionsBaux = verifications
    ? verifications.actions.filter((a): a is Extract<ActionDuJour, { source: "bail" }> => a.source === "bail")
    : plan.surLesBaux;
  const surLesBaux: RangDuJour[] = actionsBaux.map((a) => ({
    ...a,
    action: (
      <LienGeste href={a.href}>
        {traverseeLectureSeule ? "Consulter" : "Résoudre"}
      </LienGeste>
    ),
  }));
  const rapports: RangDuJour[] = (verifications?.actions ?? [...plan.enRetard, ...plan.aVenir])
    .filter((a): a is Extract<ActionDuJour, { source: "rapport" }> => a.source === "rapport")
    .map((a) => ({ ...a, action: <LienGeste href={a.href}>{traverseeLectureSeule ? "Consulter" : "Valider"}</LienGeste> }));
  const actionsAuDessus = surLesBaux.length + rapports.length;
  // Chez le propriétaire (maquette du 30/12/2026) : les locations, les rapports et les autres tâches se lisent ensemble,
  // une ligne par obligation, rangés par urgence. Une action que cette liste ne porterait pas garde son rang d'avant.
  const jour = aujourdhuiParis();
  const clesAlertes = new Set((verifications?.actions ?? []).filter(a => a.source === "alerte").map(a => a.cle));
  const taches = trierParUrgence((lectureAutres?.toutes ?? []).filter(t => !clesAlertes.has(t.cle)), jour);
  const clesTaches = new Set(taches.map(t => t.cle));
  const horsListe = (liste: RangDuJour[]) => estProprietaire && lectureAutres ? liste.filter(a => !clesTaches.has(a.cle)) : liste;
  const bauxRestants = horsListe(surLesBaux), rapportsRestants = horsListe(rapports);
  const parUrgence = (u: Urgence) => taches.filter(t => urgenceTache(t, jour) === u);
  const URGENCES: { cle: Urgence; titre: string }[] = [
    { cle: "urgent", titre: "Aujourd’hui et demain" }, { cle: "retard", titre: "En retard" }, { cle: "suite", titre: "À préparer" },
  ];
  const cartesTaches = lectureAutres && URGENCES.flatMap(({ cle, titre }) => {
    const liste = parUrgence(cle);
    return liste.length === 0 ? [] : [<CarteTachesProprietaire key={cle} id={`taches-${cle}`} titre={titre} taches={liste} base={base} indisponible={false} surAccueil seuil={1}
      clesAlertes={cle === "suite" ? undefined : new Set(liste.map(t => t.cle))} prioritesPresentes limite={liste.length} lienToutes={false} compteur={false} regrouperReleves />];
  });
  // Audit visuel du 15/12 : chez l'agence, ces rangs passent sous les filtres
  // de la liste, qui les comptent avec les alertes — le chiffre de l'en-tête,
  // de la pastille du menu et des filtres est le même. Sans liste lisible, ils
  // restent ici.
  const groupesDansLaListe = !estProprietaire && !erreurOuvertes;
  // Audit 27/09 : « 1 critique — à faire en premier » au-dessus d'une
  // pastille « Critiques 0 » — le critique était un blocage de bail, que les
  // pastilles ne comptent pas. La phrase dit où il se trouve.
  const critiquesAuDessus = [...surLesBaux, ...rapports].filter(
    (a) => a.criticite === "critique"
  ).length;
  const critiquesDansLaTable = Math.max(0, totalCritiques - critiquesAuDessus);
  const ouSontLesCritiques =
    critiquesAuDessus > 0 && critiquesDansLaTable > 0
      ? ` : ${critiquesAuDessus} sur les baux, ${critiquesDansLaTable} dans les alertes`
      : critiquesAuDessus > 0
        ? " : sur les baux, en haut de la liste"
        : "";
  const alertesATraiter = Math.max(0, totalDemandes - actionsAuDessus - bauxAvecLoyer.size);
  // Le détail du compte du propriétaire, quand il partage le chiffre de l'en-tête (vide sinon).
  const detailCompte = compte && !compteIllisible && compte.total > 0 ? detaillerCompteTaches(compte) : "";

  // PAR QUOI COMMENCER — la phrase du bandeau (gabarit du 12/09). L'écran
  // ouvrait sur le mot « Alertes » et un compteur en mono de 11 px : il disait
  // COMBIEN, jamais par quoi s'y prendre.
  const parQuoi = compteIllisible
    ? "La liste n’a pas pu être lue — ce n’est pas une journée sans alerte."
    : totalCritiques > 0
        ? `${totalCritiques} critique${totalCritiques > 1 ? "s" : ""} — à faire en premier${ouSontLesCritiques}.`
        : "Rien de critique : il ne reste que du courant.";

  const creation = !traverseeLectureSeule && <Card id="creer-alerte" data-ton="or" className="carte-rubrique h-fit min-w-0 scroll-mt-20">
    {!estProprietaire && <CardHeader>
      <CardTitle className="text-base">Créer une alerte</CardTitle>
      <CardDescription>Ajoutez un rappel personnel. {MARQUE.nom} crée déjà les alertes liées à vos dossiers.</CardDescription>
    </CardHeader>}
    <CardContent>
      {erreurMembres && <p className="err" role="alert">Impossible de lire les membres de votre espace. La création est momentanément indisponible.</p>}
      <FormulaireAlerte orgId={orgId} membres={membres} estResponsable={estResponsable} estProprietaire={estProprietaire} ciblesRappel={ciblesRappel} />
    </CardContent>
  </Card>;

  // Un ou deux loyers se traitent d'un regard ; au-delà, une ligne qui se déplie.
  const loyersAConfirmer = verifications?.rappels.dus.length ?? 0;
  const blocLoyers = estProprietaire && !traverseeLectureSeule && verifications && <RappelsLoyers
    supabase={supabase} orgId={orgId} lectureSeule={traverseeLectureSeule} dansFenetre={false}
    rappelsLus={lectureLoyers?.error ? undefined : verifications.rappels}
  />;
  // Une lecture en échec ne se déguise pas en « aucune alerte » : l'écran vide et l'écran illisible ne disent pas la même chose.
  const listeAlertes = erreurOuvertes ? (
            <p className="err" role="alert">
              Impossible de lire les alertes ouvertes. Rechargez la page.
            </p>
          ) : (
            <ListeAlertes
              orgId={orgId}
              aujourdhui={aujourdhuiParis()}
              alertes={rangs}
              membres={membres}
              estProprietaire={organisation.type === "proprietaire_direct"}
              monCompte={user.id}
              estResponsable={estResponsable}
              lectureSeule={traverseeLectureSeule}
              ouvrirAlerteId={traiterId}
              actionsAuDessus={actionsAuDessus + bauxAvecLoyer.size + autres.length}
              listeIncomplete={listeIncomplete}
              groupes={groupesDansLaListe ? [
                { titre: "À débloquer sur les baux", actions: surLesBaux },
                { titre: "Rapports de gestion à valider", actions: rapports },
              ] : undefined}
            />
          );
  const enBref = [
    ...(rangs.length > 0 ? [{ href: "#alertes", nom: rangs.length > 1 ? "Alertes" : "Alerte", nombre: rangs.length }] : []),
    ...(compte && compte.loyers > 0 ? [{ href: "#loyers-a-confirmer", nom: "Loyers à confirmer", nombre: compte.loyers }] : []),
    ...URGENCES.map(({ cle, titre }) => ({ href: `#taches-${cle}`, nom: titre, nombre: parUrgence(cle).length })).filter(l => l.nombre > 0),
  ];
  return (
    <main className={`mx-auto w-full max-w-5xl flex-1 p-4 sm:p-7 ${estProprietaire ? styles.page : ""}`}>
      {source_introuvable === "diagnostic" && (
        <p role="status" className="mb-4 rounded-xl border border-[var(--warning)] bg-[var(--warning-soft)] px-4 py-3 text-sm text-[var(--warning-soft-foreground)]">
          Le diagnostic lié à cette alerte n’est plus disponible dans ce portefeuille.
          Vérifiez l’alerte avant de la clôturer ou de déposer un nouveau diagnostic.
        </p>
      )}
      {/* L'en-tête standard de l'espace (tour du 24/09) : le bandeau bleu
          « Plan du jour » était un second hero hors accueil, et le fil
          d'Ariane redisait le menu. Ce qu'il disait reste : le compte devient
          la mention, la phrase « par quoi commencer » passe sous le filet. */}
      <div className="mb-6">
        {/* L'écart sous le filet est celui de .entete-page (24/09). */}
        <div className="entete-page">
          <div>
            <TitreEcran rubrique="alertes">{traverseeLectureSeule ? "Alertes du client" : estProprietaire ? "À faire" : "Alertes"}</TitreEcran>
            {estProprietaire && !compteIllisible && totalDemandes > 0 && <p>{detailCompte ? `${detailCompte}.` : "La plus urgente en premier."}</p>}
            {perimetre && <FiltreDetenteur perimetre={perimetre} lien={id => avecDetenteur(`${base}/alertes`, id ? { id } : null)} />}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {/* Le chiffre de la tuile « À faire » et de la pastille : ce que
                cette page liste, et rien d'autre. */}
            <span className="mono-discret">
              {compteIllisible
                ? "liste indisponible"
                : lectureAutres?.indisponible
                  ? totalDemandes === 0 ? "liste incomplète" : `${totalDemandes} à traiter · liste incomplète`
                : totalDemandes === 0
                  ? "rien à traiter"
                  : !estProprietaire && actionsAuDessus > 0 && alertesATraiter > 0
                    ? `${totalDemandes} à traiter · ${actionsAuDessus} sur les baux et rapports, ${alertesATraiter} alerte${alertesATraiter > 1 ? "s" : ""}`
                    : `${totalDemandes} à traiter`}
            </span>
            {/* Sous md, la carte de création est empilée après toute la
                liste : ce raccourci y mène directement. Même seuil que
                « Personnes » (24/09) : entre 768 et 1 023 px, la carte était
                à côté de la liste sur l'une et dessous sur l'autre. */}
            {!traverseeLectureSeule && !estProprietaire && <span className="md:hidden">
              <a href="#creer-alerte" className="btn-or">
                + Créer une alerte
              </a>
            </span>}
          </div>
        </div>
        {/* Sans rien à traiter, la phrase se tait (24/09) : « rien à
            traiter » est déjà la mention, et la carte vide dit le reste. */}
        {!estProprietaire && detailCompte && <p className="text-sm text-muted-foreground">{detailCompte}.</p>}
        {(compteIllisible || (!estProprietaire && totalDemandes > 0) || nbAutres > 0) && (
          <p className="text-sm text-muted-foreground">
            {estProprietaire && !compteIllisible ? "" : parQuoi}
            {/* Les alertes des collègues ne se disent que s'il y en a :
                « 0 confiée à d'autres » n'apprend rien. */}
            {!compteIllisible && nbAutres > 0 &&
              ` ${nbAutres} confiée${nbAutres > 1 ? "s" : ""} à d’autres, en bas de la liste.`}
          </p>
        )}
      </div>


      {/* `min-w-0` SUR LES DEUX COLONNES, et ce n'est pas décoratif (mesure au
          navigateur, 12/09). Un élément de grille vaut `min-width: auto` par
          défaut : il refuse de devenir plus étroit que son contenu. Le `select`
          « Confier à » prend la largeur de sa plus longue option — une adresse
          e-mail — et poussait la page à 469 px de large sur un téléphone de
          390. Le navigateur ne débordait pas : il DÉZOOMAIT, et tout l'écran
          se lisait 17 % plus petit que partout ailleurs. Le parc et le tableau
          de bord, eux, tenaient dans leurs 390 px. */}
      <div className={`grid gap-4 ${estProprietaire ? styles.colonnes : traverseeLectureSeule ? "" : "md:grid-cols-[1fr_20rem]"}`}>
        <div className="min-w-0 space-y-4">
          {estProprietaire && <div id="alertes" className="scroll-mt-20">{listeAlertes}</div>}
          {blocLoyers && <div id="loyers-a-confirmer" className="scroll-mt-20">{(lectureLoyers?.error || loyersAConfirmer < 3 ? blocLoyers : <details className={styles.loyers}>
            <summary><span><b>Confirmer les loyers reçus</b><small>{verifications?.rappels.totalEcheancesDues} échéances à vérifier avant toute relance</small></span><span className={styles.voir}>Voir les {loyersAConfirmer}</span></summary>
            <div>{blocLoyers}</div>
          </details>)}</div>}
          {cartesTaches}
          {/* CE QUE LA PASTILLE COMPTE SE TROUVE ICI (24/09). « Alertes · 2 »
              dans la barre, un seul rang sur cette page : le compte
              additionnait les baux bloqués et les rapports à valider, que
              seul l'accueil montrait. Les mêmes rangs, le même composant,
              au-dessus de la table — ouverts : on vient ici pour tout voir. */}
          {bauxRestants.length + rapportsRestants.length > 0 && !groupesDansLaListe && (
            <div className="colonne-liste">
              <GroupeActions
                titre={estProprietaire ? "Locations" : "À débloquer sur les baux"}
                actions={bauxRestants}
                total={bauxRestants.length}
                ouvert
              />
              <GroupeActions
                titre="Rapports de gestion à valider"
                actions={rapportsRestants}
                total={rapportsRestants.length}
                ouvert
              />
            </div>
          )}
          {/* Une lecture en échec ne se déguise pas en « rien à valider ». */}
          {erreurs.baux && (
            <p className="err" role="alert">
              Certaines actions sur les locations n’ont pas pu être vérifiées. La liste peut être incomplète.
            </p>
          )}
          {erreurs.rapports && (
            <p className="err" role="alert">
              Impossible de lire les rapports à valider. Rechargez la page.
            </p>
          )}

          {lectureAutres?.indisponible && <p className="err" role="alert">Certaines tâches n’ont pas pu être vérifiées. La liste peut être incomplète.</p>}

          {!estProprietaire && listeAlertes}

          <details className="historique-carte">
            <summary>Historique des alertes{erreurFermees ? " · Indisponible" : ""}</summary>
            <div className="historique-contenu">
              {/* « Les 30 dernières » au-dessus de deux alertes se lisait comme
                  faux : le plafond ne se dit que s'il est atteint (24/09). */}
              <p className="text-xs text-muted-foreground">
                {(fermees ?? []).length >= FERMEES_AFFICHEES
                  ? `Les ${FERMEES_AFFICHEES} dernières. `
                  : ""}
                Gardées un an après leur fermeture, puis supprimées.
              </p>
              {erreurFermees ? (
                <p className="err mb-0" role="alert">
                  Impossible de lire l’historique des alertes fermées —
                  rechargez dans un instant.
                </p>
              ) : (fermees ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Aucune alerte fermée pour l’instant.
                </p>
              ) : (
                <ul className="divide-y">
                  {(fermees ?? []).map((a) => (
                    <li key={a.id} className="space-y-0.5 py-2 text-sm">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className={`etiquette-alerte ${APLAT_CRITICITE[a.criticite] ?? ""}`}>
                          {CRITICITES[a.criticite] ?? a.criticite}
                        </span>
                        <span className="font-medium">{titreAlerteLisible(a.titre)}</span>
                        {/* Le type et l'objet d'origine s'affichaient en codes
                            de base (« edl_a_realiser · bail ») : le titre dit
                            déjà de quoi il s'agit, les codes sont retirés. */}
                      </div>
                      <p className="text-muted-foreground">
                        {/* Sans auteur : fermée par l'événement d'origine (29/08) */}
                        {a.closed_by ? "Fermée" : "Fermée automatiquement"} le{" "}
                        {formaterDateHeure(a.closed_at)} — « {a.closed_action} »
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </details>
        </div>

        {!estProprietaire && creation}
        {estProprietaire && <aside className={styles.cote}>
          {enBref.length > 1 && <nav className={styles.bref} aria-label="Aller à">
            <h2>En bref</h2>
            {enBref.map(l => <a key={l.href} href={l.href}><span>{l.nom}</span><b>{l.nombre}</b></a>)}
          </nav>}
          {creation && <details className={styles.creation}>
            <summary>Créer un rappel</summary>
            {creation}
          </details>}
        </aside>}
      </div>
    </main>
  );
}
