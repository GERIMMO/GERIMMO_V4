import { InfoContextuelle } from "@/components/info-contextuelle";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { verifierAccesEspace } from "@/lib/espace";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { EcranPortefeuilleIndisponible } from "../portefeuille-indisponible";
import { eur } from "@/lib/ged";
import { IMPUTATIONS_INCIDENT } from "@/lib/incidents";
import { centsEnEuros } from "../artisans/referentiel";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EchecLecture } from "../documents/echec-lecture";
import { baseEspace } from "@/lib/racine-espace";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { MARQUE } from "@/lib/marque";
import { nombreAffiche } from "@/lib/nombre-affiche";

export const metadata = { title: `Statistiques — ${MARQUE.nom}` };

// Statistiques (maquette v6) : des métriques RÉELLES tirées des incidents —
// résolution, délai moyen de clôture, répartition des imputations, lots les
// plus signalés. L'agent lit son portefeuille, l'admin toute l'agence.
//
// LES COÛTS (11/09). Cet écran promettait depuis août que « les coûts par
// intervention arriveront avec les devis d'artisans ». La donnée existe
// désormais : le devis RETENU porte le montant engagé, le compte rendu de
// l'artisan porte le montant réalisé. On tient donc la promesse plutôt que de
// la répéter — et on dit lequel des deux montants on affiche, parce que
// confondre un devis et une facture est la première façon de mentir avec un
// chiffre. Ce qui manque encore : la FACTURE (seconde moitié du module 9,
// non construite), donc aucun « payé » ici, seulement de l'engagé et du
// constaté.
const TOP_LOTS = 5;

export default async function PageStatistiques(
  props: PageProps<"/agence/[orgId]/statistiques">
) {
  const { orgId } = await props.params;
  const { supabase, user, role, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  // lotsDuPortefeuille renvoie déjà null pour tout rôle autre qu'agent.
  // Audit du 02/12/2026 (PA-ERREUR-04) : le périmètre se lit AVANT les incidents. Un portefeuille illisible n'est pas un
  // portefeuille sans incident : on s'arrête avant toute lecture et tout taux, le refus reste fermé.
  const perimetre = await lotsDuPortefeuille(supabase, orgId, role, user.id);
  if (perimetre instanceof PortefeuilleIndisponible) {
    return <EcranPortefeuilleIndisponible rubrique="statistiques" titre="Statistiques" reessayer={`${base}/statistiques`} />;
  }

  const [
    { data: incidentsBruts, error: erreurIncidents },
    { data: lots, error: erreurLots },
    { data: devisBruts, error: erreurDevis },
    { data: missionsBrutes, error: erreurMissions },
    { data: comptesRendusBruts, error: erreurComptesRendus },
  ] = await Promise.all([
    // Audit du 02/12/2026 (PA-VOLUME-06) : ces cinq lectures portent sur TOUT l'historique de l'agence et dépassent vite
    // le plafond de 1 000 lignes de l'API, qui coupe sans le dire — les taux et les coûts se calculaient alors sur une
    // partie des incidents. Elles se lisent en entier, page par page (ordre stable, compte exact vérifié) ; une lecture
    // qui ne peut pas être prouvée complète compte comme une lecture en échec.
    lireToutEnReponse<{ id: string; lot_id: string; etat: string; imputation: string | null; created_at: string; clos_le: string | null }>(
      (debut, fin) => supabase.from("incidents").select("id, lot_id, etat, imputation, created_at, clos_le", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin),
      (i) => i.id
    ),
    // bien_id : chaque rang de « Lots les plus signalés » mène à sa fiche.
    lireToutEnReponse<{ id: string; nom: string; bien_id: string | null }>(
      (debut, fin) => supabase.from("lots").select("id, nom, bien_id", { count: "exact" }).eq("organization_id", orgId).order("id").range(debut, fin),
      (l) => l.id
    ),
    // Le devis RETENU, et lui seul : un devis reçu puis écarté n'a jamais
    // engagé un euro, l'additionner gonflerait le coût de l'agence.
    lireToutEnReponse<{ id: string; incident_id: string; montant_ttc_cents: number }>(
      (debut, fin) => supabase.from("incident_devis").select("id, incident_id, montant_ttc_cents", { count: "exact" })
        .eq("organization_id", orgId).eq("statut", "retenu").order("id").range(debut, fin),
      (d) => d.id
    ),
    lireToutEnReponse<{ id: string; incident_id: string }>(
      (debut, fin) => supabase.from("incident_interventions").select("id, incident_id", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin),
      (m) => m.id
    ),
    lireToutEnReponse<{ id: string; intervention_id: string; montant_final_cents: number | null }>(
      (debut, fin) => supabase.from("intervention_comptes_rendus").select("id, intervention_id, montant_final_cents", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin),
      (cr) => cr.id
    ),
  ]);
  // Un échec de lecture ne doit pas devenir « 0 incident » (audit 09/09) :
  // une agence sans incident et une base injoignable se ressemblaient trait
  // pour trait. On nomme ce qui n'a pas pu être lu.
  const lecturesEnEchec = [
    erreurIncidents && "les incidents",
    erreurLots && "les lots",
  ].filter((x): x is string => Boolean(x));
  if (lecturesEnEchec.length > 0) {
    return (
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-7">
        <div className="entete-page">
          <TitreEcran rubrique="statistiques">Statistiques</TitreEcran>
        </div>
        <div className="err" role="alert">
          <p className="font-medium">
            Aucune métrique n’est calculée : {lecturesEnEchec.join(" et ")} n’
            {lecturesEnEchec.length > 1 ? "ont" : "a"} pas pu être lu
            {lecturesEnEchec.length > 1 ? "s" : ""}.
          </p>
          <p className="mt-1">
            Ce n’est pas une agence sans incident : c’est la lecture qui a
            échoué. Rechargez la page dans un instant — un taux calculé sur une
            lecture incomplète ne vaut rien.
          </p>
        </div>
      </main>
    );
  }
  const lotParId = new Map(
    ((lots ?? []) as { id: string; nom: string; bien_id: string | null }[]).map((l) => [l.id, l])
  );
  const incidents = ((incidentsBruts ?? []) as {
    id: string;
    lot_id: string;
    etat: string;
    imputation: string | null;
    created_at: string;
    clos_le: string | null;
  }[]).filter((i) => perimetre === null || perimetre.has(i.lot_id));

  const clos = incidents.filter((i) => i.etat === "clos");
  const enCours = incidents.length - clos.length;
  // Un incident clos SANS date de clôture ne se mesure pas : il sortait du
  // calcul, mais la légende comptait quand même tous les clos — le taux et sa
  // base ne parlaient pas de la même population.
  const delais = clos
    .filter((i) => i.clos_le)
    .map((i) => (new Date(i.clos_le!).getTime() - new Date(i.created_at).getTime()) / 86_400_000);
  const delaiMoyen = delais.length
    ? Math.round((delais.reduce((s, d) => s + d, 0) / delais.length) * 10) / 10
    : null;
  const sous15j = delais.length
    ? Math.round((delais.filter((d) => d <= 15).length / delais.length) * 100)
    : null;

  const parImputation = new Map<string, number>();
  for (const i of incidents) {
    const cle = i.imputation ?? "a_qualifier";
    parImputation.set(cle, (parImputation.get(cle) ?? 0) + 1);
  }
  const imputationsTriees = [...parImputation.entries()].sort((a, b) => b[1] - a[1]);
  const parLot = new Map<string, number>();
  for (const i of incidents) parLot.set(i.lot_id, (parLot.get(i.lot_id) ?? 0) + 1);
  const lotsTries = [...parLot.entries()].sort((a, b) => b[1] - a[1]);
  const topLots = lotsTries.slice(0, TOP_LOTS);
  const maxLot = topLots[0]?.[1] ?? 1;

  // ── Le coût des interventions ────────────────────────────────────────────
  // Deux montants, deux natures, jamais mélangés :
  //   · ENGAGÉ  = le devis retenu — ce que l'agence a signé ;
  //   · CONSTATÉ = le montant final du compte rendu quand l'artisan l'a
  //     renseigné, à défaut l'engagé. C'est lui qui sert de base au coût moyen,
  //     parce que c'est le plus proche de la réalité qu'on ait sans facture.
  // La facture (module 9, seconde moitié) n'existe pas encore : aucun montant
  // n'est ici présenté comme payé.
  const incidentsDuPerimetre = new Map(incidents.map((i) => [i.id, i]));
  const incidentDeMission = new Map(
    ((missionsBrutes ?? []) as { id: string; incident_id: string }[]).map((m) => [
      m.id,
      m.incident_id,
    ])
  );
  // Audit visuel de Codex du 15/12/2026 : sur le banc, l'émulateur rend les centimes (bigint) en texte, et `+` les
  // mettait bout à bout (« 0 » + « 34000 » + « 5000 ») ; le montant géant sortait des tuiles. La production les rend en
  // nombres, mais le calcul ne doit pas dépendre de la forme reçue : chaque montant est converti avant d'être cumulé.
  const engagePar = new Map<string, number>();
  for (const d of (devisBruts ?? []) as { incident_id: string; montant_ttc_cents: number | string }[]) {
    if (!incidentsDuPerimetre.has(d.incident_id)) continue;
    engagePar.set(d.incident_id, (engagePar.get(d.incident_id) ?? 0) + Number(d.montant_ttc_cents));
  }
  const finalPar = new Map<string, number>();
  for (const cr of (comptesRendusBruts ?? []) as {
    intervention_id: string;
    montant_final_cents: number | string | null;
  }[]) {
    if (cr.montant_final_cents === null) continue;
    const incidentId = incidentDeMission.get(cr.intervention_id);
    if (!incidentId || !incidentsDuPerimetre.has(incidentId)) continue;
    finalPar.set(incidentId, (finalPar.get(incidentId) ?? 0) + Number(cr.montant_final_cents));
  }

  const idsChiffres = [...new Set([...engagePar.keys(), ...finalPar.keys()])];
  const coutConstateCents = (id: string) => finalPar.get(id) ?? engagePar.get(id) ?? 0;
  const totalConstateCents = idsChiffres.reduce((s, id) => s + coutConstateCents(id), 0);
  const coutMoyenCents = idsChiffres.length
    ? Math.round(totalConstateCents / idsChiffres.length)
    : null;

  // L'écart devis → réalisé ne se mesure que là où les DEUX montants existent :
  // comparer un devis à lui-même donnerait un écart de zéro et diluerait le vrai.
  const idsCompares = idsChiffres.filter((id) => engagePar.has(id) && finalPar.has(id));
  // Audit visuel du 15/12/2026 : la tuile disait « Coût constaté » quand aucun artisan n'avait encore donné de montant
  // final, à côté de « aucune intervention n'a encore de montant final ». Sans montant final, le total n'est fait que de
  // devis retenus : c'est un coût estimé.
  const coutConstate = idsChiffres.some((id) => finalPar.has(id));
  const ecartCents = idsCompares.reduce(
    (s, id) => s + (finalPar.get(id)! - engagePar.get(id)!),
    0
  );

  // Qui paie, en euros cette fois : la répartition en nombre d'incidents ne dit
  // pas combien chacun supporte — trois fuites de joint ne pèsent pas une
  // chaudière.
  const coutParImputation = new Map<string, number>();
  for (const id of idsChiffres) {
    const cle = incidentsDuPerimetre.get(id)?.imputation ?? "a_qualifier";
    coutParImputation.set(cle, (coutParImputation.get(cle) ?? 0) + coutConstateCents(id));
  }
  const coutsTries = [...coutParImputation.entries()].sort((a, b) => b[1] - a[1]);

  // Le coût constaté PAR LOT (24/09) : « le coût cumulé de ces dépannages est
  // ci-dessus » renvoyait au total de toute l'agence, pas à celui du lot listé.
  const coutParLot = new Map<string, number>();
  for (const id of idsChiffres) {
    const lotId = incidentsDuPerimetre.get(id)?.lot_id;
    if (lotId) coutParLot.set(lotId, (coutParLot.get(lotId) ?? 0) + coutConstateCents(id));
  }

  // Ces trois lectures ne conditionnent PAS la page : un écran de statistiques
  // sans les coûts reste utile, alors qu'un écran blanc ne l'est pas. On les
  // nomme dans la carte des coûts, là où le manque se voit.
  const coutsIllisibles = [
    erreurDevis && "les devis retenus",
    erreurMissions && "les interventions",
    erreurComptesRendus && "les comptes rendus d’artisans",
  ].filter((x): x is string => Boolean(x));

  return (
    // max-w-5xl comme les autres écrans de premier niveau (tour du 24/09).
    <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">
      {/* Le titre reprend le menu, comme les pages sœurs : la mention « Mon
          portefeuille » dit déjà le périmètre de l'agent (24/09). */}
      <div className="entete-page">
        <TitreEcran rubrique="statistiques">Statistiques</TitreEcran>
        <span className="mono-discret">
          {perimetre ? "Mon portefeuille · " : ""}
          {incidents.length} incident{incidents.length > 1 ? "s" : ""} au total
        </span>
      </div>
      {/* L'écran ne mesure que les incidents (25/09, D15) : on le dit au
          propriétaire, et on l'envoie là où se lisent ses loyers plutôt que de
          le laisser chercher un taux d'occupation qui n'est pas ici. */}
      {estProprietaire && (
        <p className="text-sm text-muted-foreground">
          Incidents et délais. Voir aussi :{" "}
          {/* Audit visuel de Codex du 15/12/2026 : chez le propriétaire, cette page s'appelle « Finances » (titre et
              menu) ; le lien porte le nom de la page où il mène. */}
          <Link href={`${base}/loyers`} className="lien-discret">
            Finances
          </Link>
          {" · "}
          <Link href={`${base}/comptabilite/fiscal`} className="lien-discret">
            Fiscalité
          </Link>
          .
        </p>
      )}
      {/* Audit 27/09 : l'accueil annonce « Statistiques du mois : répartition
          du parc, encaissements et dépenses sur 6 mois » ; cet écran ne mesure
          que les incidents. On le dit à l'agence aussi, avec le chemin. */}
      {!estProprietaire && (
        <p className="text-sm text-muted-foreground">
          Incidents et délais. Voir aussi :{" "}
          <Link href={`${base}`} className="lien-discret">
            tableau de bord
          </Link>
          {" · "}
          <Link href={`${base}/loyers`} className="lien-discret">
            Loyers et charges
          </Link>
          .
        </p>
      )}

      {/* .kpi / .eyebrow / .chiffre : la tuile de la charte, celle du tableau
          de bord et de la comptabilité. Cet écran en avait sa propre version
          (.loc-kpi + tailles en dur) pour dire exactement la même chose. Les
          liserés restent catégoriels, jamais évaluatifs : un taux de 20 %
          sous liseré vert se lirait comme une bonne nouvelle. */}
      {/* `.grille-kpi`, la grille de la charte (Comptabilité, Parc) : entre
          640 et 900 px, `sm:grid-cols-3` forçait trois tuiles de 190 px
          (24/09). Une mesure impossible dit « Pas encore mesurable » en
          toutes lettres : un gros « — » en police de titrage se lisait comme
          une petite barre. « En cours » mène aux incidents, comme la tuile
          du tableau de bord. */}
      <div className="grille-kpi">
        <div className="kpi bleu">
          <span className="eyebrow">Résolus sous 15 jours</span>
          {sous15j !== null ? (
            <span className="chiffre montant mt-1 block">{sous15j} %</span>
          ) : (
            <span className="mt-1 block text-sm text-muted-foreground">Pas encore mesurable</span>
          )}
          {/* La base du taux : les clos dont la date de clôture est connue —
              un clos sans date ne se mesure pas. */}
          <span className="block text-xs text-muted-foreground">
            sur {delais.length} incident{delais.length > 1 ? "s" : ""} clos
          </span>
        </div>
        <div className="kpi">
          <span className="eyebrow">Délai moyen de clôture</span>
          {delaiMoyen !== null ? (
            <span className="chiffre montant mt-1 block">
              {nombreAffiche(delaiMoyen)} j
            </span>
          ) : (
            <span className="mt-1 block text-sm text-muted-foreground">Pas encore mesurable</span>
          )}
          <span className="block text-xs text-muted-foreground">
            {clos.length === 0
              ? "aucun incident clos pour l’instant"
              : "du signalement à la clôture"}
          </span>
        </div>
        <Link href={`${base}/incidents`} className="kpi or">
          <span className="eyebrow">En cours</span>
          <span className="chiffre montant mt-1 block">{enCours}</span>
          <span className="block text-xs text-muted-foreground">
            incident{enCours > 1 ? "s" : ""} ouvert{enCours > 1 ? "s" : ""}
          </span>
        </Link>
      </div>

      {incidents.length === 0 ? (
        <div className="vide-guide">
          <p className="titre">Aucun incident à mesurer</p>
          <p className="explication">
            {/* Le propriétaire lit « votre parc », jamais « cette agence » (25/09, D04) */}
            {perimetre
              ? "Aucun incident n’a encore été signalé sur les lots de votre portefeuille."
              : estProprietaire
                ? "Aucun incident n’a encore été signalé sur votre parc."
                : "Aucun incident n’a encore été signalé dans cette agence."}{" "}
            Dès le premier signalement, cet écran chiffre le délai de clôture,
            la répartition des imputations et les lots qui reviennent le plus
            souvent.
          </p>
        </div>
      ) : (
        <>
          <Card>
            <CardHeader>
              {/* h2 : la page ne porte qu'un h1 — les panneaux sautaient au h3 */}
              <div className="flex flex-wrap items-center gap-x-1">
                <h2 className="font-heading text-base leading-snug font-medium">Qui paie les réparations ?</h2>
                <InfoContextuelle libelle="Que signifie « Pas encore qualifié » ?">
                  La décision sur la prise en charge de la réparation n’a pas encore été enregistrée.
                </InfoContextuelle>
              </div>
            </CardHeader>
            <CardContent>
              <p className="mb-2 text-sm text-muted-foreground">L’imputation indique qui paie la réparation.</p>
              {imputationsTriees.map(([imp, n]) => (
                <div key={imp} className="ligne-info">
                  <span className="min-w-0 truncate">
                    {imp === "a_qualifier"
                      ? "Pas encore qualifié"
                      : (IMPUTATIONS_INCIDENT[imp] ?? imp)}
                  </span>
                  {/* .barre : la même jauge que le parc, plutôt qu'un
                      pourcentage à lire de rang en rang. */}
                  <span className="barre hidden flex-1 self-center sm:block">
                    <i
                      style={{
                        width: `${Math.round((n / incidents.length) * 100)}%`,
                        background: "var(--marque)",
                      }}
                    />
                  </span>
                  <span className="montant whitespace-nowrap">
                    {n} · {Math.round((n / incidents.length) * 100)} %
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* CE QUE COÛTENT LES INTERVENTIONS — la promesse d'août, tenue.
              Deux montants distincts et nommés : l'engagé (devis retenu) et le
              constaté (montant final du compte rendu). Pas de « payé » : la
              facture n'existe pas encore dans le produit.
              Les tuiles sont posées à plat sous un titre de section, comme
              celles du haut de page : dans la carte, cela faisait trois cadres
              dans un cadre (24/09). La carte ne garde que la répartition. */}
          <section className="space-y-3 pt-2" aria-labelledby="titre-couts">
            <div className="entete-carte !mb-0">
              <h2 id="titre-couts" className="font-heading text-lg leading-snug font-medium">
                Ce que coûtent les interventions
              </h2>
              <span className="mono-discret">
                {idsChiffres.length} incident{idsChiffres.length > 1 ? "s" : ""} chiffré
                {idsChiffres.length > 1 ? "s" : ""}
              </span>
            </div>
            <EchecLecture quoi={coutsIllisibles} />
            {idsChiffres.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aucun devis n’a encore été retenu
                {perimetre ? " sur votre portefeuille" : estProprietaire ? " sur votre parc" : " dans cette agence"}. Dès
                la première mission confiée à un artisan, cet écran chiffre le
                coût moyen, l’écart entre devis et réalisé, et la part
                supportée par chacun.
              </p>
            ) : (
              <>
                <div className="grille-kpi">
                  <div className="kpi">
                    <span className="eyebrow">{coutConstate ? "Coût constaté" : "Coût estimé"}</span>
                    <span className="chiffre montant mt-1 block">
                      {eur(centsEnEuros(totalConstateCents))}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {coutConstate
                        ? "montant final de l’artisan, à défaut le devis retenu"
                        : "d’après le devis retenu, en attendant le montant final de l’artisan"}
                    </span>
                  </div>
                  <div className="kpi">
                    <span className="eyebrow">Coût moyen</span>
                    <span className="chiffre montant mt-1 block">
                      {eur(centsEnEuros(coutMoyenCents))}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      par incident confié à un artisan
                    </span>
                  </div>
                  {/* L'accent ne met en avant qu'un chiffre qui existe. */}
                  <div className={`kpi${idsCompares.length ? " or" : ""}`}>
                    <span className="eyebrow">Écart devis → réalisé</span>
                    {idsCompares.length ? (
                      <span className="chiffre montant mt-1 block">
                        {`${ecartCents > 0 ? "+" : ""}${eur(centsEnEuros(ecartCents))}`}
                      </span>
                    ) : (
                      <span className="mt-1 block text-sm text-muted-foreground">
                        Pas encore mesurable
                      </span>
                    )}
                    <span className="block text-xs text-muted-foreground">
                      {idsCompares.length
                        ? `montant final moins devis retenu, sur ${idsCompares.length} intervention${idsCompares.length > 1 ? "s" : ""} terminée${idsCompares.length > 1 ? "s" : ""} et chiffrée${idsCompares.length > 1 ? "s" : ""}`
                        : "aucune intervention n’a encore de montant final"}
                    </span>
                  </div>
                </div>
                <Card>
                  <CardContent className="space-y-3">
                    <div>
                      <p className="libelle-champ mb-1">Qui supporte ces montants</p>
                      {coutsTries.map(([imp, cents]) => (
                        <div key={imp} className="ligne-info">
                          <span className="min-w-0 truncate">
                            {imp === "a_qualifier"
                              ? "Pas encore qualifié"
                              : (IMPUTATIONS_INCIDENT[imp] ?? imp)}
                          </span>
                          <span className="barre hidden flex-1 self-center sm:block">
                            <i
                              style={{
                                width: `${totalConstateCents ? Math.round((cents / totalConstateCents) * 100) : 0}%`,
                                background: "var(--marque)",
                              }}
                            />
                          </span>
                          <span className="montant whitespace-nowrap">
                            {eur(centsEnEuros(cents))}
                          </span>
                        </div>
                      ))}
                    </div>
                    {/* Le fait, sans la feuille de route du produit (24/09). */}
                    <p className="text-xs text-muted-foreground">
                      Seul le devis retenu compte : un devis reçu puis écarté
                      n’engage rien. Ces montants ne sont pas des factures.
                    </p>
                  </CardContent>
                </Card>
              </>
            )}
          </section>

          <Card>
            <CardHeader>
              <div className="entete-carte !mb-0">
                <h2 className="font-heading text-base leading-snug font-medium">
                  Lots les plus signalés
                </h2>
                {/* La liste s'arrête à cinq : le dire, sinon un parc de
                    quarante lots passe pour un parc de cinq. */}
                <span className="mono-discret">
                  {topLots.length} sur {lotsTries.length} lot
                  {lotsTries.length > 1 ? "s" : ""} signalé{lotsTries.length > 1 ? "s" : ""}
                </span>
              </div>
            </CardHeader>
            <CardContent>
              {/* Chaque rang mène à la fiche du lot — tout le rang, nom, jauge
                  et compte (24/09) : c'est l'information la plus actionnable
                  de l'écran. Le coût constaté du lot suit son compte, quand
                  les montants ont pu être lus. */}
              {topLots.map(([lotId, n]) => {
                const lot = lotParId.get(lotId);
                const cout = coutsIllisibles.length === 0 ? (coutParLot.get(lotId) ?? 0) : 0;
                const contenu = (
                  <>
                    <span className="min-w-0 truncate">{lot?.nom ?? "Lot"}</span>
                    <span className="barre hidden flex-1 self-center sm:block">
                      <i style={{ width: `${Math.round((n / maxLot) * 100)}%`, background: "var(--encre)" }} />
                    </span>
                    <span className="montant whitespace-nowrap">
                      {n} incident{n > 1 ? "s" : ""}
                      {cout > 0 && ` · ${eur(centsEnEuros(cout))}`}
                    </span>
                  </>
                );
                return lot?.bien_id ? (
                  <Link
                    key={lotId}
                    href={`${base}/parc/${lot.bien_id}/lots/${lotId}`}
                    className="ligne-info -mx-2 min-h-11 px-2 hover:bg-[var(--survol)]"
                  >
                    {contenu}
                  </Link>
                ) : (
                  <div key={lotId} className="ligne-info">
                    {contenu}
                  </div>
                );
              })}
              <p className="mt-3 text-xs text-muted-foreground">
                Un même lot signalé plusieurs fois pour la même famille de panne :
                {estProprietaire
                  ? " le signe chiffré qu’un travail de fond s’impose."
                  : " l’argument chiffré à présenter au propriétaire pour des travaux de fond."}
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </main>
  );
}
