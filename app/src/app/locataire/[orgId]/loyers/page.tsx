import { SuiviEcheanciersCharges } from "@/components/suivi-echeanciers-charges";
import { MENTION_CAF_HISTORIQUE, resumeVersementsCaf, type partsVersements } from "@/lib/documents/modeles/quittance";
import { disponibilitesQuittances, manquantsEmetteurQuittance } from "@/lib/quittance-conforme";
import { TitreEcran } from "@/components/titre-ecran";
import { InfoContextuelle } from "@/components/info-contextuelle";
import Link from "next/link";
import { aujourdhuiParis, eur, formaterDate } from "@/lib/ged";
import { deElide } from "@/lib/elision";
import { premierDuMoisSuivant } from "@/lib/echeances";
import { CONSERVATION_DOCUMENTS_LOCATAIRE, FIN_ENGAGEMENT_EPOUX_PACS } from "@/lib/locataire-textes";
import { COULEURS_STATUT_APPEL_LOYER, soldeDesTermesLocataire, STATUTS_APPEL_LOYER, termeLocataireARegler, termeLocataireEnRetard, termeSolidariteAVerifier } from "@/lib/baux";
import { verifierAccesEspaceLocataire } from "@/lib/espace";
import { buttonVariants } from "@/components/ui/button";
import { aEchoue, LectureImpossible, PanneLecture } from "../panne-lecture";
import { ANCRE_DEPOT_GARANTIE } from "../carte-depot-garantie";
import { BORD_ETAT, LIBELLE_PAIEMENT_PARTIEL, tagLocataire } from "../pastille-locataire";
import type { BailLocataire } from "../types";
import { BoutonCopierIban } from "./bouton-copier-iban";
import { PlanApurementLocataire, type MonPlanApurement } from "@/components/plan-apurement-locataire";
import { LienDecompteDepartLocataire } from "@/components/lien-decompte-depart";
import { marquerDecomptesDepart } from "@/lib/decomptes-depart";
import { lireIdentiteContact } from "../identite-contact";
import { colocationDesBaux, montantCommun, MONTANT_COMMUN_COLOCATION, VotreColocation, type MembreColocation } from "../votre-colocation";
import { interlocuteurDeLIdentite } from "@/lib/identite-contact-locataire";
import { nombreAffiche } from "@/lib/nombre-affiche";

export const metadata = { title: "Mes paiements" };

// « Mes paiements » : la situation du loyer, les documents et l’historique.
export default async function PagePaiementsLocataire(
  props: PageProps<"/locataire/[orgId]/loyers">
) {
  const { orgId } = await props.params;
  const { supabase, organisation, adhesionActive } = await verifierAccesEspaceLocataire(orgId);
  // Lot 47 : « votre gestionnaire » seulement dans un espace d'agence ; chez un propriétaire, « votre bailleur ».
  const qui = interlocuteurDeLIdentite(await lireIdentiteContact(orgId));

  const [
    { data: echeancier, error: eEcheancier },
    { data: bauxRows, error: eBaux },
    { data: restitutions, error: eRestitution },
    { data: retenuesRows, error: eRetenues },
    { data: relancesRows, error: eRelances },
    { data: beneficiaire },
    { data: plansRows },
    { data: demandePlan },
    { data: emetteurBrut, error: eEmetteur },
    { data: depart, error: eDepart },
    { data: colocationLignes, error: eColocation },
  ] = await Promise.all([
    supabase.rpc("mon_echeancier_locataire", { p_org: orgId }),
    supabase.rpc("mon_bail_locataire", { p_org: orgId }),
    supabase.rpc("ma_restitution_locataire", { p_org: orgId }),
    supabase.rpc("mes_retenues_restitution", { p_org: orgId }),
    supabase.rpc("mes_relances_locataire", { p_org: orgId }),
    // « À régler par virement » sans coordonnées obligeait à écrire à
    // l'agence pour réclamer son RIB (24/09). L'IBAN est celui que l'agence a
    // saisi dans son profil et que le bail imprime déjà (modalités de
    // paiement) ; même lecture que la marque du layout. Lecture ratée : on
    // retombe sur le lien vers le gestionnaire, rien de plus.
    supabase.from("organisations_portail").select("name, nom_portail, iban").eq("id", orgId).maybeSingle(),
    // Plan d'apurement (02/11) : le plan vivant ou le dernier, et la demande en attente.
    supabase.rpc("mon_plan_apurement", { p_org: orgId }),
    supabase.rpc("ma_demande_plan_apurement", { p_org: orgId }),
    // Lot 61 (reprise, M2) : l'émetteur de ses documents, pour ne pas promettre une quittance que son profil incomplet
    // retiendra. Lecture déjà ouverte au locataire (celle de l'attestation et du titre « Mon gestionnaire ») : aucun
    // droit nouveau.
    supabase.rpc("attestation_emetteur_locataire", { p_org: orgId }),
    supabase.rpc("mon_depart_individuel_locataire", { p_org: orgId }),
    // Audit des écrans du 05/12 (L-01) : en bail unique de colocation, le montant est celui de tout le logement.
    supabase.rpc("ma_colocation_locataire", { p_org: orgId }),
  ]);
  const ibanBrut = String(beneficiaire?.iban ?? "").replace(/\s+/g, "").toUpperCase();
  const ibanLisible = ibanBrut.replace(/(.{4})/g, "$1 ").trim();
  const nomBeneficiaire =
    beneficiaire?.nom_portail?.trim() || beneficiaire?.name || organisation.name;
  const restitution = ((restitutions ?? []) as {
    statut: string;
    date_remise_cles: string;
    delai_mois: number;
    depot: number;
    impayes: number | null;
    solde: number | null;
    date_emission: string | null;
    sans_edl_entree: boolean | null;
    trop_percu?: number | null;
  }[])[0];
  const retenues = (retenuesRows ?? []) as {
    libelle: string;
    cout: number;
    duree_vie_ans: number | null;
    age_ans: number | null;
    montant_retenu: number;
    justificatif_document: string | null;
  }[];
  const relances = (relancesRows ?? []) as {
    niveau: string;
    date_envoi: string;
    date_premiere_presentation: string | null;
  }[];
  const NIVEAUX_RELANCE: Record<string, string> = {
    relance_1: "Relance simple",
    relance_2: "Seconde relance",
    mise_en_demeure: "Mise en demeure (lettre recommandée)",
  };
  const lignesLoyer = (echeancier ?? []) as {
    bail_id: string;
    date_echeance: string;
    periode: string;
    montant_du: number;
    montant_couvert: number;
    statut: string;
    quittance_id: string | null;
    // Le terme APPELÉ (27/09) : loyer et charges figés à l'échéance, et s'il
    // est au prorata — le détail du bail ne correspond plus au montant dû
    // dès qu'un mois est proratisé.
    loyer_hc?: number | null;
    charges?: number | null;
    prorata?: boolean | null;
  }[];
  const versements = new Map<string, ReturnType<typeof partsVersements>>();
  const disponibilites = await disponibilitesQuittances(supabase, lignesLoyer.map(l => l.quittance_id),
    (id, parts) => versements.set(id, parts));
  const lignesDocumentees = await marquerDecomptesDepart(supabase, orgId, lignesLoyer, true);
  const partsDuTerme = (id: string | null) => id ? versements.get(id) : undefined;
  // Lot 61 : un document de l'historique est retenu faute d'informations obligatoires de l'émetteur (« Document en
  // préparation ») : la quittance du mois soldé le sera aussi, tant qu'elles manquent.
  const documentEnPreparation = Object.values(disponibilites).includes("en_preparation");
  // Lot 61 (reprise, M2) : la phrase ne basculait que s'il existait DÉJÀ un document retenu dans l'historique. Un nouveau
  // locataire (aucun reçu) chez un émetteur au profil incomplet lisait encore « rien à demander ». Trois cas :
  //  - un document est retenu, ou l'émetteur a des informations obligatoires manquantes : « en préparation » ;
  //  - l'émetteur est lu et complet : la phrase d'origine ;
  //  - l'émetteur ne se lit pas (lecture en échec, ou aucune ligne) : on ne promet pas sans savoir — « en principe »,
  //    comme la FAQ.
  const emetteurLu = !eEmetteur && emetteurBrut && typeof emetteurBrut === "object" && !Array.isArray(emetteurBrut)
    ? (emetteurBrut as Parameters<typeof manquantsEmetteurQuittance>[0]) : null;
  const promesseQuittance: "en-preparation" | "disponible" | "en-principe" =
    documentEnPreparation || (emetteurLu && manquantsEmetteurQuittance(emetteurLu).length > 0) ? "en-preparation"
      : emetteurLu ? "disponible" : "en-principe";
  const echeancesNonSoldees = lignesLoyer.filter(termeLocataireARegler);
  const soldeHistorique = soldeDesTermesLocataire(lignesLoyer);
  const soldeAVerifier = soldeDesTermesLocataire(lignesLoyer, termeSolidariteAVerifier);
  const solidariteIncertaine = lignesLoyer.some(termeSolidariteAVerifier);
  const bail = ((bauxRows ?? []) as BailLocataire[])[0];
  // Le bail lu reste affichable même si le départ ne peut pas être vérifié. Les actions exigent cette vérification.
  const bailEnCours = !eBaux && depart !== true && adhesionActive && (bail?.etat === "actif" || bail?.etat === "preavis");
  const bailActif = bailEnCours && !eDepart && depart === false;
  const pannePaiements = aEchoue(eEcheancier, eBaux, eRestitution, eRetenues, eRelances);
  const jour = aujourdhuiParis();
  const colocation = colocationDesBaux(colocationLignes as MembreColocation[] | null, ((bauxRows ?? []) as BailLocataire[]).map(b => b.bail_id), jour);
  const dettePlan = bailActif && !eEcheancier
    ? soldeDesTermesLocataire(lignesLoyer, l => l.bail_id === bail.bail_id && termeLocataireEnRetard(l, jour))
    : 0;
  // Les plans que la base rend : ceux de tous les baux de la personne dans l'espace, sauf un bail qu'elle a quitté comme
  // colocataire (20261130150000). Le plan du bail occupé partage sa carte avec la demande ; chaque autre plan (bail
  // terminé, second bail en cours) a la sienne : aucun n'est caché. Le composant n'affiche qu'un plan vivant.
  const plans = (plansRows ?? []) as MonPlanApurement[];
  const planApurement = bailActif ? plans.find(p => p.bail_id === bail.bail_id) ?? null : null;
  const autresPlans = plans.filter(p => p !== planApurement);

  const moisLong = (d: string) =>
    new Date(d).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
  // « octobre et novembre 2026 » ; « décembre 2025 et janvier 2026 » ; au-delà de deux mois, la période.
  const debutPeriode = (debut: string, fin: string) => debut.slice(0, 4) === fin.slice(0, 4)
    ? new Date(debut).toLocaleDateString("fr-FR", { month: "long", timeZone: "UTC" }) : moisLong(debut);
  const moisRestantDus = (premier: string, dernier: string, nombre: number) => {
    if (nombre <= 1) return `${moisLong(dernier)} sera soldé`;
    if (nombre === 2) return `${debutPeriode(premier, dernier)} et ${moisLong(dernier)} seront soldés`;
    const debut = debutPeriode(premier, dernier);
    return `les ${nombre} mois restant dus, ${deElide(debut)} à ${moisLong(dernier)}, seront soldés`;
  };
  const echeancesArrivees = echeancesNonSoldees.filter(l => l.date_echeance && l.date_echeance <= jour);
  const prochaine = echeancesArrivees[0] ?? lignesLoyer.find(l => l.statut === "attendu" || termeLocataireARegler(l));
  const termeAffiche = bailEnCours && !eEcheancier ? prochaine : undefined;
  const termeAVenir = termeAffiche && (termeAffiche.date_echeance ? termeAffiche.date_echeance > jour : termeAffiche.statut === "attendu");
  // Audit du 10/12 (ECR-06) : plusieurs échéances échues → le total dû à ce jour passe en titre, avec le détail par
  // échéance. Le reste du plus ancien mois s'affichait en gros, et le total (plus élevé) dans un encadré plus petit : le
  // locataire pouvait ne régler que ce premier montant et rester en retard.
  const plusieursEcheances = Boolean(termeAffiche) && !termeAVenir && echeancesArrivees.length > 1;
  const titreSituation = plusieursEcheances ? `Total à régler à ce jour (${echeancesArrivees.length} échéances)`
    : termeAffiche ? (termeAVenir ? "Prochain loyer" : "Reste à payer")
    : !bailEnCours && soldeHistorique > 0 ? "Loyer restant à régler"
      : bailEnCours && !solidariteIncertaine ? "Prochain loyer" : "Situation de vos loyers";
  const recu = termeAffiche?.statut === "partiel" ? termeAffiche.quittance_id : null;
  const etatRecu = recu ? disponibilites[recu] : undefined;
  const recuAccessible = etatRecu === "disponible";
  const contact = `/locataire/${orgId}/contact`;
  const dateLongue = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "UTC" })
    .replace(/^1(?:er)? /, "1ᵉʳ ");
  const forfait = bail?.charges_mode === "forfait";
  const bailDuTerme = termeAffiche?.bail_id === bail?.bail_id ? bail : undefined;
  const loyerTerme = termeAffiche?.loyer_hc ?? (termeAffiche?.prorata ? null : bailDuTerme?.loyer_hc);
  const chargesTerme = termeAffiche?.charges ?? (termeAffiche?.prorata ? null : bailDuTerme?.charges);
  const libelleCharges = bailDuTerme ? (forfait ? "forfait de charges" : "provision de charges") : "charges";
  // Lot 61 : le premier mois affiché est postérieur au mois de début du bail (comparaison de « AAAA-MM »).
  const historiqueCommenceApresLeBail =
    !aEchoue(eEcheancier) && lignesLoyer.length > 0 && Boolean(bail?.date_debut) &&
    lignesLoyer[0].periode.slice(0, 7) > bail!.date_debut!.slice(0, 7);
  // Seuls les mois SOLDÉS ont une quittance ; un paiement partiel n'a qu'un
  // reçu, et la mention le comptait comme une quittance (24/09).
  const nbQuittances = lignesLoyer.filter((l) => l.statut === "paye" && l.quittance_id && disponibilites[l.quittance_id] === "disponible").length;
  // Bail actif et tout soldé (audit 09/09) : la prochaine échéance réelle —
  // le jour d'échéance du bail, au mois suivant
  // Le mois se compte au jour de Paris, comme la base : le serveur tourne en UTC, et entre 22 h et 24 h
  // le dernier jour du mois, `new Date()` dirait encore le mois qui finit alors que Paris est déjà au suivant.
  const moisSuivant = premierDuMoisSuivant(aujourdhuiParis());

  return (
    <div className="texte-lisible space-y-4">
      <div className="entete-page">
        <TitreEcran rubrique="finances">Mes paiements</TitreEcran>
      </div>

      {(pannePaiements || eDepart) && (
        <PanneLecture quoi={pannePaiements ? "vos paiements" : "le statut de votre départ"} interlocuteur={qui} />
      )}

      <div className="loc-grille min-[861px]:!grid-cols-2">
        <div className="space-y-4">
          <section className="loc-carte" aria-labelledby="situation-loyers">
            <h2 id="situation-loyers" className="titre-carte text-lg font-semibold">{titreSituation}</h2>
            {aEchoue(eEcheancier, eBaux) ? (
              <LectureImpossible quoi="votre échéancier" />
            ) : termeAffiche ? (
              <>
                {plusieursEcheances ? <>
                <p className="montant mt-2 font-heading text-3xl font-semibold text-[var(--encre)]">
                  {eur(soldeDesTermesLocataire(echeancesArrivees))}
                </p>
                {montantCommun(colocation, echeancesArrivees) && <p className="mt-1 text-sm text-muted-foreground">{MONTANT_COMMUN_COLOCATION}</p>}
                <ul className="mt-3 space-y-1.5 text-sm" aria-label="Détail par échéance">
                  {echeancesArrivees.map(l => (
                    <li key={`${l.bail_id}-${l.periode}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3">
                      <span>
                        <span className="capitalize">{moisLong(l.periode)}</span>
                        {l.date_echeance && <span className="text-muted-foreground"> · Échu le {dateLongue(l.date_echeance)}</span>}
                      </span>
                      <span className="montant shrink-0 font-semibold">{eur(soldeDesTermesLocataire([l], () => true))}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm font-medium">Détail {deElide(moisLong(termeAffiche.periode))}, le mois le plus ancien</p>
                </> : <>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
                  <span className="capitalize">{moisLong(termeAffiche.periode)}</span>
                  {termeAffiche.date_echeance && (
                    <span>
                      <span aria-hidden>· </span>
                      {termeAVenir ? "À régler le " : termeAffiche.date_echeance === jour ? "À régler aujourd’hui, le " : "Échu le "}
                      <time dateTime={termeAffiche.date_echeance}>{dateLongue(termeAffiche.date_echeance)}</time>
                    </span>
                  )}
                </p>
                <p className="montant mt-2 font-heading text-3xl font-semibold text-[var(--encre)]">
                  {eur(soldeDesTermesLocataire([termeAffiche], () => true))}
                </p>
                {montantCommun(colocation, [termeAffiche]) && <p className="mt-1 text-sm text-muted-foreground">{MONTANT_COMMUN_COLOCATION}</p>}
                </>}
                <dl className="loc-detail-paiement mt-3 space-y-2 border-t border-border pt-3 text-sm">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1">
                    <dt>Loyer et charges</dt>
                    <dd className="montant shrink-0 font-semibold">{eur(termeAffiche.montant_du)}</dd>
                    {loyerTerme != null && chargesTerme != null && (
                      <dd className="col-span-2 text-muted-foreground">
                        dont {eur(loyerTerme)} de loyer et {eur(chargesTerme)} de {libelleCharges}
                        {termeAffiche.prorata ? " (au prorata des jours occupés)" : ""}.
                      </dd>
                    )}
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Paiements enregistrés</dt>
                    <dd className="montant shrink-0 font-semibold">{eur(termeAffiche.montant_couvert)}</dd>
                  </div>
                </dl>
                {ibanBrut && (
                  <div className="mt-4 rounded-[var(--rayon-champ)] border border-border px-3 py-2.5">
                    <p className="text-sm font-medium">Virement à {nomBeneficiaire}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
                      <span className="font-mono text-sm text-[var(--encre)] [overflow-wrap:anywhere]">IBAN {ibanLisible}</span>
                      <BoutonCopierIban iban={ibanBrut} />
                    </div>
                  </div>
                )}
                <div
                  className="mt-4 space-y-2 border-t border-border pt-3"
                  data-phrase-quittance={promesseQuittance}
                >
                  {recu && <p className="text-base leading-5 font-semibold text-[var(--encre)]">Reçu de {eur(termeAffiche.montant_couvert)}</p>}
                  {recuAccessible ? (
                    <Link href={`/quittance/${recu}`} className={`${buttonVariants()} min-h-11`}>Ouvrir mon reçu</Link>
                  ) : etatRecu === "lecture_impossible" ? (
                    <p className="text-sm text-muted-foreground">Votre reçu est à vérifier.</p>
                  ) : etatRecu === "en_preparation" ? (
                    <p className="text-sm text-muted-foreground">Votre {qui} doit compléter les informations nécessaires avant que vous puissiez ouvrir le reçu.</p>
                  ) : null}
                  {!etatRecu && (
                    <p className="text-sm text-muted-foreground">
                      {promesseQuittance === "en-preparation" ? (
                        <>Votre {qui} doit compléter les informations du document pour que la quittance soit disponible après paiement intégral.</>
                      ) : promesseQuittance === "disponible" ? (
                        "Votre quittance apparaît dans l’historique après paiement intégral."
                      ) : (
                        "Après paiement intégral, vérifiez si votre quittance apparaît dans l’historique."
                      )}
                    </p>
                  )}
                  {!ibanBrut && <p className="text-sm text-muted-foreground">Pour les coordonnées de virement, contactez votre {qui}.</p>}
                  {(!ibanBrut || (!recuAccessible && (promesseQuittance === "en-preparation" || etatRecu === "lecture_impossible"))) && (
                    <Link href={contact} className={`${buttonVariants({ variant: recuAccessible ? "outline" : "default" })} min-h-11`}>
                      Écrire à mon {qui}
                    </Link>
                  )}
                </div>
              </>
            ) : !bailEnCours && soldeHistorique > 0 ? (
              <>
                <p className="montant mt-2 font-heading text-3xl font-semibold text-[var(--encre)]">{eur(soldeHistorique)}</p>
                <p className="mt-1 text-sm text-muted-foreground">Loyers et charges restant dus selon l’historique (montant indicatif).</p>
              </>
            ) : solidariteIncertaine ? null : bailEnCours ? (
              <>
                <p className="mt-2 text-sm text-success-soft-foreground">Tous vos loyers sont à jour.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Prochaine échéance{" "}
                  {bail.jour_echeance != null
                    ? `le ${bail.jour_echeance === 1 ? "1ᵉʳ" : bail.jour_echeance} ${moisLong(moisSuivant)}`
                    : `en ${moisLong(moisSuivant)}`}.
                </p>
              </>
            ) : restitution?.statut === "finalise" ? (
              <p className="mt-2 text-sm">Le solde de votre ancien bail figure dans le décompte de départ ci-dessous.</p>
            ) : eDepart ? (
              <LectureImpossible quoi="la situation de votre bail" />
            ) : depart === true || !adhesionActive ? (
              <p className="mt-2 text-sm text-muted-foreground">Votre historique reste consultable ci-dessous.</p>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Votre échéancier apparaîtra à l’activation du bail.</p>
            )}
            {!aEchoue(eEcheancier) && soldeAVerifier > 0 && (
              <p className="mt-3 text-sm">{eur(soldeAVerifier)} à vérifier pour les périodes à cheval sur la fin de solidarité.</p>
            )}
            {depart === true && <p className="mt-2 text-sm text-muted-foreground">{FIN_ENGAGEMENT_EPOUX_PACS}</p>}
            {!aEchoue(eEcheancier) && lignesLoyer.length > 0 && (
              <Link href="#historique-loyers" className="lien-texte mt-2 inline-flex min-h-11 items-center">
                Voir l’historique des paiements
              </Link>
            )}
          </section>
          <SuiviEcheanciersCharges org={orgId} proprietaire={false} base={`/locataire/${orgId}`} niveauTitre={2} />
          <VotreColocation colocation={colocation} erreur={Boolean(eColocation) && ((bauxRows ?? []) as BailLocataire[]).some(b => b.type === "colocation")} aujourdHui={jour} qui={qui} />
      {bail && (
        <section className="loc-carte" aria-labelledby="charges-paiements">
          <div className="flex flex-wrap items-center justify-between gap-x-1">
            <div>
              <h2 id="charges-paiements" className="titre-carte text-base font-medium">Vos charges</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {forfait
                  ? `Forfait de ${eur(bail.charges ?? 0)} par mois, sans régularisation annuelle.`
                  : `Provision de ${eur(bail.charges ?? 0)} par mois.`}
              </p>
            </div>
            {!forfait && (
              <InfoContextuelle libelle="Comprendre la provision de charges">
                Votre {qui} la compare aux charges réelles une fois par an. Vous retrouverez le décompte dans Mes documents.
              </InfoContextuelle>
            )}
          </div>
        </section>
      )}
        </div>

        <div className="loc-carte scroll-mt-24" id="historique-loyers" tabIndex={-1}>
          <div className="entete-carte">
            <h2 className="titre-carte text-base font-medium">Historique des loyers</h2>
            {/* La liste montre TOUS les mois de l'échéancier : dire seulement
                « N émises » laissait croire à un compte tronqué. Et la mention
                nomme ce qu'elle compte (24/09). */}
            {!aEchoue(eEcheancier) && lignesLoyer.length > 0 && (
              <span className="mono-discret">
                {nbQuittances} quittance{nbQuittances > 1 ? "s" : ""} sur {lignesLoyer.length} mois
              </span>
            )}
          </div>
          <p className="mb-3 text-sm text-muted-foreground">
            {CONSERVATION_DOCUMENTS_LOCATAIRE} Utiles pour la CAF ou un futur dossier de location.
          </p>
          {aEchoue(eEcheancier) ? (
            <LectureImpossible quoi="vos quittances" />
          ) : lignesLoyer.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Vos quittances apparaîtront ici après votre premier loyer réglé.
            </p>
          ) : (
            // Le rang du mois EST le lien vers son document (24/09) : le seul
            // accès était un « reçu de paiement partiel » fantôme, en
            // minuscules, retombé seul sur une deuxième ligne — on le prenait
            // pour une légende. Un mois sans document garde le même gabarit,
            // sans survol ni chevron. -mx-4 : texte aligné sur le titre.
            <ul className="historique-mois divide-y divide-border">
              {[...lignesDocumentees].reverse().map((l, rang) => {
                const parts = partsDuTerme(l.quittance_id);
                const contenu = (
                  <>
                    <span className="min-w-0 grow basis-52">
                      <b className="block font-medium capitalize">{moisLong(l.periode)}</b>
                      {/* Mois payé en partie : ce qui a été REÇU, pour que le
                          locataire y retrouve son virement (24/09). */}
                      <span className="montant block whitespace-normal! text-[length:var(--pas-mention)] text-muted-foreground">
                        {l.statut === "partiel"
                          ? `${eur(Number(l.montant_couvert))} reçus sur ${eur(Number(l.montant_du))}`
                          : eur(Number(l.montant_du))}
                      </span>
                      {parts && parts.caf > 0 && (
                        <span className="block text-[length:var(--pas-mention)] text-muted-foreground">
                          <span className="block">{resumeVersementsCaf(parts)}</span>
                          {parts.historique && <span className="block">{MENTION_CAF_HISTORIQUE}</span>}
                        </span>
                      )}
                    </span>
                    <span className={`max-w-full whitespace-normal text-right !text-sm ${tagLocataire(COULEURS_STATUT_APPEL_LOYER[l.statut])}`}>
                      {l.statut === "partiel" ? (l.date_echeance > jour ? `${LIBELLE_PAIEMENT_PARTIEL} · à venir` : LIBELLE_PAIEMENT_PARTIEL)
                        : l.statut === "attendu" ? (l.date_echeance === jour ? "À régler aujourd’hui" : "À venir")
                          : STATUTS_APPEL_LOYER[l.statut] ?? "État du paiement à vérifier"}
                    </span>
                  </>
                );
                return (
                  <li key={`${l.periode}-${rang}`}>
                    {l.quittance_id && disponibilites[l.quittance_id] === "disponible" ? (
                      <Link href={`/quittance/${l.quittance_id}`} className="rang -mx-4 flex-wrap gap-2 text-sm">
                        {contenu}
                        {/* Sur téléphone, un mot reste (25/09, D45) : le chevron
                            seul, 12 px, ne disait pas que la ligne s'ouvre. Le
                            verbe est lu par les lecteurs d'écran partout. */}
                        <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-[var(--marque-sombre)]">
                          <span className="max-sm:sr-only">
                            Ouvrir {l.statut === "paye" ? "la" : "le"}{" "}
                          </span>
                          <span className="capitalize sm:normal-case">
                            {l.statut === "paye" ? "quittance" : l.statut === "partiel" ? "reçu" : "justificatif"}
                          </span>{" "}
                          <span aria-hidden>›</span>
                        </span>
                      </Link>
                    ) : (
                      <div className="-mx-4 flex flex-wrap items-center gap-2 border-l-[3px] border-transparent px-4 py-[13px] text-sm">
                        {contenu}
                        {/* Sur téléphone, cette seconde pastille passe à la ligne : à
                            375 px, les deux pastilles recouvraient le mois et le montant. */}
                        {l.quittance_id && <span className="max-sm:basis-full"><span className="loc-tag ambre">{disponibilites[l.quittance_id] === "lecture_impossible" ? "Document à vérifier" : "Document en préparation"}</span></span>}
                      </div>
                    )}
                    <LienDecompteDepartLocataire orgId={orgId} documentId={l.decompte_document_id} />
                  </li>
                );
              })}
            </ul>
          )}
          {/* Phase 3, lot 61 (E016, E134) : le bail commence avant le premier mois de l'historique (loyers suivis ici
              à partir d'un mois plus tardif) et rien ne le disait — le locataire pouvait croire un mois perdu. */}
          {historiqueCommenceApresLeBail && (
            <p className="mt-3 text-xs text-muted-foreground" data-historique-depuis>
              Cet historique commence en {moisLong(lignesLoyer[0].periode)} : les mois antérieurs de votre bail
              (depuis le {formaterDate(bail.date_debut)}) n’y figurent pas. Pour un mois plus ancien, écrivez à
              votre {qui}.
            </p>
          )}
          {/* Mêmes motifs bloquants que sur la page d'attestation. */}
          {(() => {
            const dernier = echeancesNonSoldees.at(-1);
            const autresMois = echeancesNonSoldees.length - 1;
            const moisCourantRegle = lignesLoyer.some(l => l.bail_id === bail?.bail_id && l.statut === "paye");
            if (bailActif && !eEcheancier && !solidariteIncertaine && !dernier && moisCourantRegle) {
              return (
                <Link
                  href={`/attestation-loyer/${orgId}`}
                  className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-3 pointer-coarse:min-h-11`}
                >
                  Attestation de bon paiement
                </Link>
              );
            }
            return (
              <p className="mt-3 text-xs text-muted-foreground">
                <span
                  aria-disabled="true"
                  className={`${buttonVariants({ variant: "outline", size: "sm" })} pointer-events-none opacity-60`}
                >
                  Attestation de bon paiement
                </span>
                <span className="mt-1.5 block">
                  {/* Audit du 10/12 (ECR-06) : la phrase nommait le dernier mois et « 1 autre mois » sans dire lequel. */}
                  {solidariteIncertaine ? "Une période de solidarité doit d’abord être vérifiée." : dernier ? (
                    <>Disponible dès que {moisRestantDus(echeancesNonSoldees[0].periode, dernier.periode, autresMois + 1)}.</>
                  ) : "Disponible après le premier loyer réglé du bail en cours."}
                </span>
              </p>
            );
          })()}
        </div>
      </div>

      {/* Relances reçues (module 3.12) — sans les notes internes de l'agence */}
      {relances.length > 0 && (
        <div className={`loc-carte ${BORD_ETAT.attention}`}>
          <h2 className="titre-carte text-base font-medium">Relances reçues</h2>
          <ul className="mt-2 divide-y divide-border">
            {relances.map((r, ix) => (
              <li key={ix} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  {NIVEAUX_RELANCE[r.niveau] ?? "Relance"}
                  <small className="block text-muted-foreground">
                    envoyée le {formaterDate(r.date_envoi)}
                    {r.date_premiere_presentation
                      ? ` · présentée le ${formaterDate(r.date_premiere_presentation)}`
                      : ""}
                  </small>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 text-xs text-muted-foreground">
            Une difficulté de paiement ? Écrivez à votre {qui} : une
            solution se trouve toujours plus tôt que tard.
          </p>
        </div>
      )}

      {/* Plan d'apurement (02/11) : le plan en cours, ou la demande quand des loyers sont en retard */}
      <PlanApurementLocataire
        orgId={orgId}
        interlocuteur={qui}
        plan={planApurement}
        demandeEnCours={bailActif && demandePlan === true}
        detteEchue={dettePlan}
      />
      {autresPlans.map(p => (
        <PlanApurementLocataire key={p.plan_id} ancre={`plan-apurement-${p.plan_id}`} orgId={orgId} interlocuteur={qui}
          plan={p} demandeEnCours={false} detteEchue={0} />
      ))}

      {/* Restitution du dépôt de garantie (module 2.7) : le suivi dès la
          remise des clés, le décompte détaillé seulement une fois établi */}
      {restitution && (
        <div className="loc-carte scroll-mt-20" id={ANCRE_DEPOT_GARANTIE}>
          <div className="entete-carte !mb-1">
            <h2 className="titre-carte text-base font-medium">Votre dépôt de garantie</h2>
            <span className={`loc-tag ${restitution.statut === "finalise" ? "vert" : "bleu"}`}>
              {restitution.statut === "finalise" ? "Décompte établi" : "Restitution en cours"}
            </span>
          </div>
          {restitution.statut !== "finalise" ? (
            <p className="text-sm text-muted-foreground">
              Clés remises le {formaterDate(restitution.date_remise_cles)} :
              votre dépôt de {eur(Number(restitution.depot))} doit vous être
              restitué sous {restitution.delai_mois} mois
              {restitution.delai_mois === 2
                ? restitution.sans_edl_entree
                  ? " (sans état des lieux d’entrée, toute retenue devra être justifiée, pièces à l’appui)"
                  : " (des écarts ont été relevés à l’état des lieux — les retenues seront justifiées, pièces à l’appui)"
                : " (état des lieux conforme)"}
              . Le décompte détaillé apparaîtra ici dès qu’il sera établi.
            </p>
          ) : (
            <>
              <div className="mt-1">
                <div className="ligne-info">
                  <span>Dépôt versé</span>
                  <span className="montant">{eur(Number(restitution.depot))}</span>
                </div>
                {Number(restitution.impayes ?? 0) > 0 && (
                  <div className="ligne-info">
                    <span>Loyers et charges restés dus, imputés d’abord</span>
                    <span className="montant">− {eur(Number(restitution.impayes))}</span>
                  </div>
                )}
                {/* Avance de loyers ou trop-perçu de régularisation : il vous
                    revient avec le dépôt (audit du 27/09). */}
                {Number(restitution.trop_percu ?? 0) > 0 && (
                  <div className="ligne-info">
                    <span>Trop-perçu qui vous est restitué</span>
                    <span className="montant">+ {eur(Number(restitution.trop_percu))}</span>
                  </div>
                )}
                {/* Sans les retenues, le solde ne se déduit plus des lignes
                    affichées : mieux vaut le dire que laisser un décompte qui
                    ne tombe pas juste. */}
                {aEchoue(eRetenues) && (
                  <div className="ligne-info">
                    <span className="text-destructive-soft-foreground">
                      Le détail des retenues n’a pas pu être lu — le solde
                      ci-dessous ne se déduit donc pas des lignes affichées.
                    </span>
                  </div>
                )}
                {retenues.map((r, ix) => (
                  <div key={ix} className="ligne-info">
                    <span>
                      {r.libelle}
                      <small className="block text-muted-foreground">
                        coût {eur(Number(r.cout))}
                        {r.age_ans != null && r.duree_vie_ans != null
                          ? ` · vétusté déduite (${nombreAffiche(Number(r.age_ans))} an${Number(r.age_ans) > 1 ? "s" : ""} sur ${nombreAffiche(Number(r.duree_vie_ans))})`
                          : ""}
                        {r.justificatif_document && (
                          <>
                            {" · "}
                            <a
                              href={`/locataire/${orgId}/documents/${r.justificatif_document}/fichier`}
                              target="_blank"
                              rel="noopener"
                              className="lien-discret"
                            >
                              justificatif
                            </a>
                          </>
                        )}
                      </small>
                    </span>
                    <span className="montant">− {eur(Number(r.montant_retenu))}</span>
                  </div>
                ))}
                <div className="ligne-info font-medium">
                  <span className="!text-foreground">
                    {Number(restitution.solde ?? 0) >= 0 ? "À vous restituer" : "Restant dû"}
                  </span>
                  <span className="montant">{eur(Math.abs(Number(restitution.solde ?? 0)))}</span>
                </div>
              </div>
              <p className="mt-2.5 text-xs text-muted-foreground">
                Décompte établi le{" "}
                {restitution.date_emission ? formaterDate(restitution.date_emission) : "—"}. L’usure
                normale du logement est déduite des retenues (décote de
                vétusté) : elle ne peut pas vous être facturée. Un désaccord ?{" "}
                <Link href={`/locataire/${orgId}/contact`} className="lien-discret">
                  Écrivez à votre {qui}
                </Link>
                .
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
