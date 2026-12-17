import { lireJustificatifs2044 } from "@/lib/justificatifs-2044";
import { assemblerLivreFiscal, lireLivreFiscal, lirePerimetreFiscal } from "@/lib/fiscal-2044/donnees";
import { MESSAGE_PLUSIEURS_PROPRIETAIRES, raisonFicheIndisponible } from "@/lib/fiscal-2044/fiche";
import { millesime2044 } from "@/lib/fiscal-2044/lignes";
import { raisonFicheSciIndisponible } from "@/lib/fiscal-2072/fiche";
import { millesime2072 } from "@/lib/fiscal-2072/lignes";
import { FicheSci, type RepartitionSci } from "@/components/fiche-sci";
import type { VersionDroitsSci } from "@/lib/fiscal-2072/droits";
import { ANNEE_2072_C } from "@/lib/fiscal-2072/complete";
import Link from "next/link";
import { csvRecapitulatifFiscal } from "@/lib/fiscal-export";
import { notFound } from "next/navigation";
import { verifierAccesEspace } from "@/lib/espace";
import { eur, aujourdhuiParis } from "@/lib/ged";
import { fondsTravauxAlurQualificationIgnoree, phrasePiecesAQualifier, LIBELLE_CUMUL_A_QUALIFIER, LIBELLE_DEPENSES_EXCLUES, LIBELLE_RECETTES_EXCLUES, type EcritureFiscale, type QualificationFiscale, type RubriqueFiscale } from "@/lib/fiscal";
import { QualificationPiece, ExerciceLot } from "@/components/formulaires-fiscaux";
import { messageEcranLectureTronquee, phraseLimiteAtteinte } from "@/lib/lectures-fiscales";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { baseEspace } from "@/lib/racine-espace";
import { lireCadreFiscal } from "@/lib/lecture-profils-fiscaux";
import { dernierProfilFiscal } from "@/lib/profil-fiscal";
import { ProfilsFiscaux } from "@/components/profil-fiscal-detenteur";
import { TitreEcran } from "@/components/titre-ecran";
import { chargerReperesFiscaux, phrasesMicroFoncier } from "@/lib/reperes-fiscaux";
import { MARQUE } from "@/lib/marque";
import { nombreAffiche } from "@/lib/nombre-affiche";



// Aide à la déclaration des revenus fonciers (2044) — réservée au propriétaire
// direct, seul persona qui en bénéficie (décision du 2026-07-22). Rubriques à
// recopier : ni télédéclaration, ni calcul d'impôt, ni conseil (RM-6.4.7).
export async function RecapitulatifFiscal(props: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ annee?: string; bien?: string; entite?: string }>;
  compact?: boolean;
}) {
  const { orgId } = await props.params;
  const { annee: anneeDemandee, bien, entite } = await props.searchParams;
  const { supabase, estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire) notFound();
  // Décision D27 : l'aide à la déclaration n'existe que chez le propriétaire direct (/espace/<id>).
  const base = baseEspace(orgId, estProprietaire);
  const lienCession = !traverseeLectureSeule && role === "proprietaire_direct"
    ? <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite/fiscal/cession`}>Calculer une plus-value immobilière</Link> : null;

  const { data: biensDisponibles, error: erreurListeBiens } = props.compact
    ? { data: [], error: null }
    : await supabase.from("biens").select("id, nom").eq("organization_id", orgId).order("nom");

  const anneeCourante = Number(aujourdhuiParis().slice(0, 4));
  // Une année hors de portée (« ?annee=abc », « ?annee=99999 ») partait telle
  // quelle dans les bornes de la requête : la lecture échouait, et l'écran
  // affichait l'année courante sans le dire. On retient l'année demandée quand
  // elle est plausible, l'année courante sinon — et le sélecteur ci-dessous
  // montre TOUJOURS celle qui est affichée.
  const demandee = Number(anneeDemandee);
  const annee =
    Number.isInteger(demandee) && demandee >= 1970 && demandee <= anneeCourante + 1
      ? demandee
      : anneeCourante;
  const titreExercice = `Revenus ${annee} — déclaration en ${annee + 1}`;
  // 29/11/2026 : le périmètre, les lectures et l'assemblage vivent dans lib/fiscal-2044/donnees, partagés avec la fiche 2044 PDF.
  const { perimetre, erreurBien, entiteIntrouvable } = await lirePerimetreFiscal(supabase, orgId, annee, bien, entite);
  if (entiteIntrouvable) return <p role="alert" className="err">Le propriétaire sélectionné n’a pas pu être vérifié.</p>;
  // Les onglets commencent à l'année de la première écriture du livre (audit
  // du 27/09) : un compte ouvert en septembre 2026 se voyait proposer 2024 et
  // 2025, deux récapitulatifs vides. Trois ans au plus, l'année affichée
  // toujours comprise.
  const { data: premiere } = await supabase
    .from("ecritures")
    .select("date_piece")
    .eq("organization_id", orgId)
    .order("date_piece", { ascending: true })
    .limit(1)
    .maybeSingle();
  const anneePremiere = premiere?.date_piece ? Number(String(premiere.date_piece).slice(0, 4)) : anneeCourante;
  const anneeDebut = Math.max(anneeCourante - 2, Math.min(anneePremiere, anneeCourante));
  const anneesProposees = [
    ...new Set([
      ...Array.from({ length: anneeCourante - anneeDebut + 1 }, (_, i) => anneeDebut + i),
      annee,
    ]),
  ].sort((a, b) => a - b);

  // X12 (FIN-12) : lectures de l'année et de ses seules qualifications et captures (lib/fiscal-2044/donnees). Une lecture qui atteint
  // le plafond de lignes de l'API est peut-être coupée : aucun montant n'est alors affiché (voir `lectures-fiscales`).
  const lecture=await lireLivreFiscal(supabase,orgId,annee,Boolean(bien || entite));
  const lecturesEnEchec=[...(erreurBien?["les lots du bien"]:[]),...lecture.enEchec];
  const lecturesTronquees=lecture.tronquees;

  // Le choix de l'année prend la pastille `.filtre` de l'espace, 44 px au
  // doigt : c'était une rangée de liens soulignés de 36 px (14 px de haut sur
  // bureau), où logeait aussi le retour au livre (24/09).
  const navigation = (
    <nav aria-label="Année des revenus" className="mt-3 flex flex-wrap items-center gap-2">
      {anneesProposees.map((a) => (
        <Link
          key={a}
          href={`${base}/comptabilite/fiscal?annee=${a}${bien ? `&bien=${encodeURIComponent(bien)}` : ""}${entite ? `&entite=${encodeURIComponent(entite)}` : ""}`}
          className={`${a === annee ? "filtre actif" : "filtre"} inline-flex items-center pointer-coarse:min-h-11`}
          aria-current={a === annee ? "page" : undefined}
        >
          {a}
        </Link>
      ))}
      {lienCession}
    </nav>
  );
  // Même motif que les sous-pages et les fiches de l'espace : le retour
  // au-dessus du titre, libellé du titre de la page qu'il rouvre (24/09).
  const retour = (
    <Link
      href={`${base}/loyers?annee=${annee}${bien ? `&bien=${encodeURIComponent(bien)}` : ""}${entite ? `&entite=${encodeURIComponent(entite)}` : ""}#declaration`}
      className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:underline"
    >
      ← Finances
    </Link>
  );

  if (lecturesEnEchec.length > 0 && props.compact) return <p role="alert" className="err">Récapitulatif indisponible : {lecturesEnEchec.join(", ")}.</p>;

  if (lecturesEnEchec.length > 0) {
    return (
      <main className="mx-auto w-full max-w-4xl space-y-[1.125rem] p-4 sm:p-7">
        <div>
          {retour}
          <div className="entete-page">
            <TitreEcran rubrique="finances">{titreExercice}</TitreEcran>
          </div>
          {navigation}
        </div>
        <div className="err" role="alert">
          <p className="font-medium">
            Aucun montant n’est affiché : {lecturesEnEchec.join(", ")} n’
            {lecturesEnEchec.length > 1 ? "ont" : "a"} pas pu être lu
            {lecturesEnEchec.length > 1 ? "es" : "e"}.
          </p>
          <p className="mt-1">
            Ce n’est pas une année sans recettes ni charges : c’est la lecture
            qui a échoué. Un récapitulatif calculé sur une lecture incomplète
            donnerait des montants faux — à recopier sur une déclaration. Nous
            préférons ne rien avancer : rechargez la page dans un instant.
          </p>
        </div>
      </main>
    );
  }

  // X12 : une lecture qui atteint le plafond de lignes de l'API est peut-être coupée. Recharger n'y change rien : le message le dit.
  if (lecturesTronquees.length > 0 && props.compact) return <p role="alert" className="err">Récapitulatif indisponible : {phraseLimiteAtteinte(lecturesTronquees)}. Aucun montant n’est affiché.</p>;

  if (lecturesTronquees.length > 0) {
    const message = messageEcranLectureTronquee(lecturesTronquees);
    return (
      <main className="mx-auto w-full max-w-4xl space-y-[1.125rem] p-4 sm:p-7">
        <div>
          {retour}
          <div className="entete-page">
            <TitreEcran rubrique="finances">{titreExercice}</TitreEcran>
          </div>
          {navigation}
        </div>
        <div className="err" role="alert">
          <p className="font-medium">{message.titre}</p>
          <p className="mt-1">{message.explication}</p>
        </div>
      </main>
    );
  }

  const choixPerimetre = <form data-saisie-libre action={`${base}/comptabilite/fiscal`} className="grid items-end gap-3 sm:grid-cols-[1fr_2fr_auto]">
    {entite && <input name="entite" type="hidden" value={entite} />}
    <label className="space-y-1 text-sm">Année des revenus<select name="annee" defaultValue={annee} className="min-h-11 w-full rounded-lg border border-input bg-background px-3">{anneesProposees.map(a => <option key={a} value={a}>{a}</option>)}</select></label>
    <label className="space-y-1 text-sm">Biens<select name="bien" defaultValue={bien ?? ""} className="min-h-11 w-full rounded-lg border border-input bg-background px-3"><option value="">Tous les biens</option>{(biensDisponibles ?? []).map(b => <option key={b.id} value={b.id}>{b.nom}</option>)}</select></label>
    <button type="submit" className="btn-or">Afficher</button>
  </form>;
  const cadreFiscal = await lireCadreFiscal(supabase, orgId, annee, perimetre ?? undefined);
  const profilsFiscaux = <ProfilsFiscaux orgId={orgId} annee={annee} base={base} detenteurs={cadreFiscal.detenteurs} profils={cadreFiscal.profils} erreur={cadreFiscal.erreur} lectureSeule={traverseeLectureSeule} />;
  const preparation = <section className="loc-carte space-y-2"><h2 className="text-lg">Dossier pour votre déclaration ou votre comptable</h2><p className="text-sm text-muted-foreground">Les situations fiscales et le journal du 1er janvier au 31 décembre du périmètre sélectionné, sans calcul d’impôt ni liasse fiscale. Les montants restent à affecter au bon propriétaire et au bon régime.</p><a className="btn-secondaire inline-flex" href={`${base}/comptabilite/fiscal/preparation?annee=${annee}${bien ? `&bien=${encodeURIComponent(bien)}` : ""}${entite ? `&entite=${encodeURIComponent(entite)}` : ""}`}>Exporter le dossier de préparation</a></section>;
  // 29/11/2026 : une SCI seule, confirmée à l'impôt sur le revenu, garde l'écran (qualifier ses pièces) ; sa fiche est la 2072.
  const sciIr = cadreFiscal.blocage2044 ? cadreFiscal.sciIr : null;
  const {qualifications,composantes,lots,pieces,taxeFonciereARattacher,recap,exercices}=assemblerLivreFiscal(lecture,annee,perimetre,bien,entite);
  const formulairesFiscaux = (recettesSeules = false) => (
    <fieldset disabled={traverseeLectureSeule} className="min-w-0 space-y-3">
      {traverseeLectureSeule && <p className="text-sm text-muted-foreground">Consultation uniquement : les périodes et qualifications ci-dessous ne peuvent pas être modifiées.</p>}
      <section className="space-y-3">
        <h2 className="font-medium">{recettesSeules ? "Périodes fiscales" : "Périodes fiscales et régularisation 230"}</h2>
        {lots.map(l => <ExerciceLot key={`${l.id}-${exercices.get(l.id)?.version ?? 0}`}
          orgId={orgId} lot={l} annee={annee} exercice={exercices.get(l.id)} recettesSeules={recettesSeules} />)}
      </section>
      <section id="qualification-fiscale" className="scroll-mt-24 space-y-3">
        <h2 className="font-medium">{recettesSeules ? "Qualifier les recettes" : "Qualifier les pièces"}</h2>
        <p className="text-sm text-muted-foreground">Le choix est enregistré avec son auteur, sa date et sa justification. Les versions précédentes restent conservées. Les annulations reprennent la qualification de la pièce d’origine.</p>
        {pieces.filter(e => e.id && !e.contre_ecriture_de && e.categorie !== "depot_garantie"
          && (!recettesSeules || e.sens === "recette") && (!composantes.has(e.id) || Number(composantes.get(e.id)?.non_ventile) > 0))
          .map(e => <QualificationPiece key={`${e.id}-${qualifications.get(e.id!)?.version ?? 0}`}
            orgId={orgId} ecriture={e} qualification={qualifications.get(e.id!)} lots={lots} capture={composantes.get(e.id!)} />)}
      </section>
    </fieldset>
  );
  if (cadreFiscal.blocage2044 && !sciIr) {
    const micro = !bien && !entite && !traverseeLectureSeule && cadreFiscal.detenteurs.length === 1
      && dernierProfilFiscal(cadreFiscal.profils, cadreFiscal.detenteurs[0].id, annee)?.location_nue === "micro";
    if (props.compact) return <div className="space-y-2"><p className="text-sm">{cadreFiscal.blocage2044}</p><Link href={`${base}/comptabilite/fiscal?annee=${annee}${bien ? `&bien=${encodeURIComponent(bien)}` : ""}${entite ? `&entite=${encodeURIComponent(entite)}` : ""}`} className="lien-discret inline-flex min-h-11 items-center">Préparer ma déclaration en {annee + 1} (revenus {annee}) →</Link></div>;
    return <main className="mx-auto w-full max-w-4xl space-y-5 p-4 sm:p-7"><div>{retour}<div className="entete-page"><TitreEcran rubrique="finances">{titreExercice}</TitreEcran></div>{navigation}</div>{choixPerimetre}<p role="status" className="loc-carte text-sm">{cadreFiscal.blocage2044}</p>
      {micro && <>
        <Link className="btn-secondaire inline-flex min-h-11 items-center" href={`${base}/comptabilite/fiscal/dossier-2044?annee=${annee}`}>Préparer ma déclaration micro-foncier</Link>
        {formulairesFiscaux(true)}
      </>}
      {profilsFiscaux}{!cadreFiscal.erreur && preparation}</main>;
  }

  if (taxeFonciereARattacher) {
    return <p role="alert" className="err">Un avis de taxe foncière du patrimoine reste à rattacher. Vérifiez son justificatif avant de retenir un résultat fiscal par bien.</p>;
  }
  // D02 : le nombre de pièces à qualifier, dit en clair. D03 : les pièces rangées d'office en fonds de travaux ALUR dont le choix est ignoré.
  const phrasePieces = phrasePiecesAQualifier(recap);
  const alurIgnorees = fondsTravauxAlurQualificationIgnoree(recap, qualifications)
    .map((id) => pieces.find((e) => e.id === id))
    .filter((e): e is EcritureFiscale => Boolean(e));
  const libelleQualification = (q: QualificationFiscale | undefined) => {
    if (!q) return "";
    const nature = ({ deductible: "déductible", recette: "recette imposable", non_deductible: "non déductible", hors_2044: "hors revenus fonciers", a_qualifier: "à qualifier" } as const)[q.nature];
    return q.rubrique ? `${nature} ${q.rubrique}` : nature;
  };
  const ficheSciIndisponible = sciIr ? raisonFicheSciIndisponible({ annee, anneeCouverte: Boolean(millesime2072(annee)), bien, recap }) : null;
  const anneeSciTerminee = annee < anneeCourante;
  const [repartitionSci, droitsSci] = sciIr && entite === sciIr.id && !ficheSciIndisponible && !props.compact && !traverseeLectureSeule
    ? await Promise.all([
      supabase.from("sci_associes_exercices").select("annee,version,total_parts,associes")
      .eq("organization_id", orgId).eq("person_id", sciIr.id).lte("annee", annee)
      .order("annee", { ascending: false }).order("version", { ascending: false }).limit(1).maybeSingle(),
      anneeSciTerminee ? supabase.from("sci_droits_exercices").select("annee,version,total_parts,associes,demembrements,cessions,justification")
        .eq("organization_id", orgId).eq("person_id", sciIr.id).eq("annee", annee)
        .order("version", { ascending: false }).limit(1).maybeSingle() : null,
    ]) : [null, null];
  const ficheIndisponible = raisonFicheIndisponible({ annee, anneeCouverte: Boolean(millesime2044(annee)), bien, entite, nbDetenteurs: cadreFiscal.detenteurs.length, recap });
  // Relecture du 29/11 : un couple marié ou pacsé fait une seule 2044 ; la fiche du foyer réunit ses détenteurs, sur confirmation.
  const proposerFoyer = ficheIndisponible === MESSAGE_PLUSIEURS_PROPRIETAIRES && raisonFicheIndisponible({ annee, anneeCouverte: Boolean(millesime2044(annee)), bien, entite, foyer: true, nbDetenteurs: cadreFiscal.detenteurs.length, recap }) === null;
  const lotsMeubles=lots.filter(l=>exercices.get(l.id)?.periodes.some(p=>p.regime==='meuble'));
  const recettes = recap.rubriques.filter((r) => r.sens === "recette");
  const charges = recap.rubriques.filter((r) => r.sens === "depense");
  // Une année sans écriture n'est pas un récapitulatif à zéro : c'est un
  // livre vide pour cette année, et l'écran le dit (24/09 — neuf rubriques à
  // 0,00 € et une colonne de « — » ne l'apprenaient à personne).
  const anneeVide = recap.nbEcritures === 0 && recap.meuble.nbEcritures === 0 && !recap.rubriques.some(r => r.code === "230" && r.montant !== 0);

  if (props.compact) return <div className="space-y-3">
    {anneeVide ? <p className="text-sm text-muted-foreground">Aucune écriture à récapituler pour {annee}.</p> : <>
      {recap.incomplet&&<p role="status" className="text-sm">Récapitulatif à compléter : {recap.alertes.join(" ")}{phrasePieces&&<> {phrasePieces}</>}</p>}
      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Recettes confirmées", recap.ventile ? recap.totalRecettesQuotePart : recap.totalRecettes],
          ["Charges confirmées après 230", recap.ventile ? recap.totalChargesQuotePart : recap.totalCharges],
          ["Solde des montants confirmés", recap.ventile ? recap.revenuNetQuotePart : recap.revenuNet],
        ].map(([label, montant]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-base sm:text-xl font-semibold montant">{eur(Number(montant))}</dd></div>)}
      </dl>
      {recap.ventile && <p className="text-xs text-muted-foreground">Montants selon votre quote-part de détention.</p>}
      {recap.meuble.nbEcritures > 0 && <p className="text-sm">Locations meublées, hors revenus fonciers : {eur(recap.meuble.recettes)} de recettes et {eur(recap.meuble.depenses)} de dépenses.</p>}
    </>}
    <p className="text-xs text-muted-foreground">Aide à la déclaration de revenus fonciers ; aucune déclaration n’est envoyée.</p>
    <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite/fiscal?annee=${annee}${bien ? `&bien=${encodeURIComponent(bien)}` : ""}${entite ? `&entite=${encodeURIComponent(entite)}` : ""}`}>Préparer ma déclaration en {annee + 1} (revenus {annee}) →</Link>
  </div>;

  // Audit palier 1, P2-09 : le plafond et l'abattement du micro-foncier ne sont plus écrits ici. Ils se lisent dans le
  // réglage du superviseur, avec la date de leur dernière vérification ; illisibles, la phrase ne cite aucun chiffre.
  // Lus seulement pour l'écran complet (la vue compacte n'affiche pas cette aide).
  const [reperesFiscaux, justificatifs] = await Promise.all([
    chargerReperesFiscaux(supabase),
    lireJustificatifs2044(supabase, orgId, base, recap.rubriques),
  ]);
  const nomsLots = new Map(lots.map(lot => [lot.id, lot.nom]));
  const microFoncier = phrasesMicroFoncier(reperesFiscaux);

  return (
    <main className="mx-auto w-full max-w-4xl space-y-[1.125rem] p-4 sm:p-7">
      <div>
        {retour}
        {/* La marge sous l'en-tête est celle de `.entete-page`, commune à
            l'espace : plus de mb-4 / mb-6 posés page par page (24/09). */}
        <div className="entete-page">
          <TitreEcran rubrique="finances">{titreExercice}</TitreEcran>
          {/* nbEcritures ne compte QUE les écritures rangées dans la 2044 :
              celles des lots meublés sont totalisées à part (BIC). Annoncer
              « n écritures » tout court laissait croire à l'année entière. */}
          <span className="mono-discret">
            {recap.nbEcritures} écriture{recap.nbEcritures > 1 ? "s" : ""} examinée
            {recap.nbEcritures > 1 ? "s" : ""} · selon la date du justificatif
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Vos recettes et charges de l’année, rangées selon les rubriques de la déclaration 2044.{" "}
          {MARQUE.nom} vous aide à préparer votre déclaration. Vérifiez chaque montant avec vos pièces.
          Pour un conseil fiscal, adressez-vous à votre comptable ou à l’administration fiscale.
        </p>
        {/* Les mots du fisc gardent leur place dans l'écran ; cette ligne les dit en clair (refonte du 20/11). */}
        <p className="mt-2 text-sm text-muted-foreground">
          En clair : la « 2044 » est le formulaire des revenus fonciers ; « qualifier » une pièce, c’est dire dans
          quelle rubrique elle se range ; le « détenteur » est le propriétaire du lot à la date de la pièce.
        </p>
        <div className="flex flex-wrap gap-x-4">
          {lienCession}
          {sciIr && annee === ANNEE_2072_C && !traverseeLectureSeule && role === "proprietaire_direct" &&
            <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite/fiscal/fiche-sci-complete?entite=${sciIr.id}`}>
              Préparer la déclaration SCI 2072-C
            </Link>}
        </div>
      </div>
      <section className="loc-carte space-y-3">
        <h2 className="text-lg">1. Choisir l’année et les biens</h2>
        {choixPerimetre}
        {erreurListeBiens && <p role="alert" className="text-sm text-destructive">La liste des biens n’a pas pu être chargée. Rechargez la page pour affiner le périmètre.</p>}
      </section>
      {profilsFiscaux}
      <h2 className="text-lg">2. Vérifier les montants</h2>
      <div className="loc-carte space-y-2 text-sm">
        <p><strong>Calculé :</strong> les recettes et charges confirmées dans les opérations de l’année.</p>
        <p><strong>À vérifier :</strong> les pièces non classées, votre situation fiscale et les informations absentes de {MARQUE.nom}. Elles ne sont pas ajoutées automatiquement aux totaux.</p>
        <p className="text-muted-foreground">Ce récapitulatif ne calcule ni n’estime votre impôt. Il ne remplace pas votre déclaration.</p>
      </div>
      {recap.incomplet&&<div role="status" className="loc-carte space-y-2"><p className="font-medium">À compléter — les totaux portent uniquement sur les montants confirmés.</p><ul className="list-disc pl-5 text-sm">{recap.alertes.map(a=><li key={a}>{a}</li>)}</ul>{phrasePieces&&<p className="text-sm font-medium">{phrasePieces}</p>}<p className="text-sm">Cumul des pièces ou parts à qualifier ({LIBELLE_CUMUL_A_QUALIFIER}) : {eur(recap.aQualifier)}. Ces montants ne sont pas inclus dans les totaux confirmés.</p></div>}
      {formulairesFiscaux()}


      {anneeVide && (
        <div className="vide-guide">
          <p className="titre">Aucune écriture datée de {annee} dans votre livre</p>
          <p className="explication">
            Ce récapitulatif restera à 0 € tant que vos loyers encaissés et vos
            dépenses de {annee} n’y sont pas saisis.
          </p>
          <p className="geste">
            <Link href={`${base}/comptabilite`} className="lien-discret">
              Ouvrir le livre recettes-dépenses →
            </Link>
          </p>
        </div>
      )}

      {sciIr && <p role="status" className="border-l-[3px] border-l-[var(--or)] bg-[var(--or-clair)] p-3 text-sm">
        {sciIr.nom} est une SCI à l’impôt sur le revenu : la société dépose la déclaration n° 2072 (en ligne), et chaque associé reporte sa part sur sa propre déclaration. Les rubriques ci-dessous, numérotées comme la déclaration n° 2044, alimentent les lignes de la 2072 ; la fiche SCI donne la correspondance.
      </p>}
      {/* Recettes en vert, charges en neutre : la couleur dit ce qu'on compte
          (24/09 — `.kpi.or` et `.kpi.bleu` rendaient la même tuile). */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <div className="kpi vert">
          <span className="eyebrow">Recettes confirmées</span>
          <span className="chiffre montant mt-1 block">
            {eur(recap.ventile ? recap.totalRecettesQuotePart : recap.totalRecettes)}
          </span>
          <span className="block text-xs text-muted-foreground">
            {recap.ventile ? "votre quote-part" : `pièces datées de ${annee}`}
          </span>
        </div>
        <div className="kpi">
          <span className="eyebrow">Charges confirmées après 230</span>
          <span className="chiffre montant mt-1 block">
            {eur(recap.ventile ? recap.totalChargesQuotePart : recap.totalCharges)}
          </span>
          <span className="block text-xs text-muted-foreground">
            {recap.ventile ? "votre quote-part" : `pièces datées de ${annee}`}
          </span>
        </div>
        <div className="kpi">
          <span className="eyebrow">Solde des montants confirmés</span>
          <span className="chiffre montant mt-1 block">
            {eur(recap.ventile ? recap.revenuNetQuotePart : recap.revenuNet)}
          </span>
          <span className="block text-xs text-muted-foreground">
            {recap.ventile ? "votre quote-part" : "recettes moins charges"}
          </span>
        </div>
      </div>

      {/* Indivision : les montants se déclarent à la quote-part de détention
          (les tantièmes de copropriété restent informatifs, jamais une clé) */}
      {recap.ventile && (sciIr ? (
        <p className="border-l-[3px] border-l-[var(--or)] bg-[var(--or-clair)] p-3 text-sm">
          La société ne détient pas un ou plusieurs lots en entier : la colonne « votre
          quote-part » applique sa part à chaque rubrique. La fiche SCI ne traite pas ce cas.
        </p>
      ) : (
        <p className="border-l-[3px] border-l-[var(--or)] bg-[var(--or-clair)] p-3 text-sm">
          Un ou plusieurs lots sont détenus en indivision : la colonne « votre
          quote-part » applique votre pourcentage de détention à chaque
          rubrique — c’est elle qui se recopie sur votre 2044, chaque
          indivisaire déclarant sa part.
        </p>
      ))}

      {/* Lot(s) meublé(s) : BIC, hors récapitulatif — gestion complète maintenue */}
      {recap.meuble.nbEcritures > 0 && (
        <Card data-tone="warning">
          <CardHeader>
            <CardTitle>
              Lot{lotsMeubles.length > 1 ? "s" : ""} meublé{lotsMeubles.length > 1 ? "s" : ""} — hors
              récapitulatif (BIC)
            </CardTitle>
            <CardDescription>
              {lotsMeubles.map((l) => l.nom).join(", ")} : les revenus d’une
              location meublée relèvent des BIC, pas des revenus fonciers — ils
              ne figurent donc pas ci-dessus. Cette année :{" "}
              <span className="montant">{eur(recap.meuble.recettes)}</span> de recettes et{" "}
              <span className="montant">{eur(recap.meuble.depenses)}</span> de
              dépenses ({recap.meuble.nbEcritures} écriture
              {recap.meuble.nbEcritures > 1 ? "s" : ""}), à reporter dans votre
              déclaration BIC. La gestion (bail, quittances, incidents, livre)
              reste complète.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {justificatifs.erreur && <p role="status" className="loc-carte text-sm">
        Certains justificatifs n’ont pas pu être lus. Rechargez la page pour les consulter.
      </p>}
      {justificatifs.tronquee && <p role="status" className="loc-carte text-sm">
        La liste des pièces peut être incomplète car {phraseLimiteAtteinte(["des justificatifs"])}.
        Signalez-le depuis Aide et retours.
      </p>}
      {!anneeVide && (
        <>
          <TableauRubriques
            titre="Recettes"
            description="Lignes 211 à 213 confirmées. Les loyers proviennent des composantes historiques conservées ou d’une qualification justifiée. Les provisions récupérées restent hors recettes imposables. Les recettes anciennes non démontrées restent à compléter."
            rubriques={recettes}
            ventile={recap.ventile}
            justificatifs={justificatifs}
            nomsLots={nomsLots}
          />
          {/* L'organisation parle, pas la marque de l'outil (24/09) : l'espace
              est aux couleurs de son organisation. */}
          <TableauRubriques
            titre="Charges confirmées après 230"
            description="Les seules dépenses qualifiées sont comptées. Ligne 229 : provisions éligibles effectivement versées, sans retirer les charges récupérables de cette même année. Ligne 230 : régularisation de l’année précédente, retranchée du total des charges. Les intérêts nécessitent leurs pièces ; le forfait 222 reste à compléter séparément."
            rubriques={charges}
            ventile={recap.ventile}
            justificatifs={justificatifs}
            nomsLots={nomsLots}
          />
        </>
      )}

      {/* Audit gestion du 29/09 : ce qui sort de la 2044, dit et chiffré. */}
      {(recap.chargesRecuperees !== 0 || recap.teomExclue !== 0 || recap.coproRecuperableExclue !== 0) && (
        <Card>
          <CardHeader>
            <CardTitle>Montants hors déclaration</CardTitle>
            <CardDescription>
              Les charges remboursées par vos locataires ne sont ni un revenu ni
              une charge déductible, et les pièces que vous avez qualifiées
              « Hors revenus fonciers » sont écartées de la même façon : elles
              ne figurent pas ci-dessus. Cette
              année : <span className="montant">{eur(recap.chargesRecuperees)}</span> de {LIBELLE_RECETTES_EXCLUES}
              {recap.teomExclue !== 0 && (
                <>
                  , <span className="montant">{eur(recap.teomExclue)}</span> de {LIBELLE_DEPENSES_EXCLUES}
                </>
              )}
              {recap.coproRecuperableExclue !== 0 && (
                <>
                  {" "}et <span className="montant">{eur(recap.coproRecuperableExclue)}</span> de
                  charges hors revenus fonciers
                </>
              )}
              .
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {recap.fondsTravauxAlur > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Fonds travaux ALUR — à part</CardTitle>
            <CardDescription>
              <span className="montant">{eur(recap.fondsTravauxAlur)}</span> versés cette année. Ils
              se déduisent l’année où les travaux sont réalisés, pas celle du
              versement : ils ne sont pas comptés dans les charges ci-dessus.
              {alurIgnorees.length > 0 && (
                <>
                  {" "}
                  <strong>
                    Votre choix de qualification n’est pas appliqué à {alurIgnorees.length > 1 ? `ces ${alurIgnorees.length} pièces` : "cette pièce"}
                  </strong>
                  {" "}: le classement automatique en fonds de travaux ALUR, fait d’après le libellé, l’emporte. La qualification reste conservée, sans effet sur les montants ci-dessus.
                </>
              )}
            </CardDescription>
            {alurIgnorees.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">
                {alurIgnorees.map((e) => (
                  <li key={e.id}>
                    {e.date_piece} · {e.libelle || e.categorie} · <span className="montant">{eur(Number(e.montant))}</span> — qualification enregistrée :{" "}
                    {libelleQualification(qualifications.get(e.id!))}, non appliquée
                  </li>
                ))}
              </ul>
            )}
          </CardHeader>
        </Card>
      )}

      {!anneeVide && <section className="loc-carte space-y-3">
        <h2 className="text-lg">3. Conserver le récapitulatif</h2>
        <p className="text-sm text-muted-foreground">Exportez les mêmes montants confirmés et alertes que ceux affichés. Les rubriques à compléter restent vides. Ce fichier daté ne remplace aucun export antérieur.</p>
        {/* Décision du dirigeant du 29/11/2026 (« propose les exports 2044 ») : la SCI à l'impôt sur le revenu a le même export de
            montants, avec une ligne qui dit à quoi servent ses rubriques ; sa fiche reste la fiche SCI (2072-S). */}
        <a className="btn-or inline-flex" download={`recapitulatif-fiscal-${annee}.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvRecapitulatifFiscal(recap, annee, sciIr ? { societe: [sciIr.prenom, sciIr.nom].filter(Boolean).join(" ") } : {}))}`}>Exporter les montants (CSV)</a>
        {/* 29/11/2026 : la fiche 2044 préremplie reprend ces montants, immeuble par immeuble, avec les libellés du formulaire. */}
        {sciIr ? <FicheSci action={`${base}/comptabilite/fiscal/fiche-sci`} annee={annee} societe={sciIr}
          indisponible={ficheSciIndisponible} repartition={repartitionSci?.data as RepartitionSci | null}
          anneeTerminee={anneeSciTerminee} droits={droitsSci?.data as VersionDroitsSci | null}
          lectureEchouee={Boolean(repartitionSci?.error || droitsSci?.error)}
          lienSociete={entite === sciIr.id ? null : `${base}/comptabilite/fiscal?annee=${annee}&entite=${encodeURIComponent(sciIr.id)}`} /> : <div className="space-y-1 border-t border-border pt-3">
          <h3 className="font-medium">Fiche 2044 préremplie (PDF)</h3>
          {ficheIndisponible && proposerFoyer
            ? <form data-saisie-libre method="get" action={`${base}/comptabilite/fiscal/fiche-2044`} className="space-y-2">
              <p className="text-sm text-muted-foreground">{ficheIndisponible}</p>
              <input type="hidden" name="annee" value={annee} />
              <input type="hidden" name="foyer" value="oui" />
              <label className="flex gap-2 text-sm"><input type="checkbox" required className="mt-1 size-4" />{cadreFiscal.detenteurs.map(p => [p.prenom, p.nom].filter(Boolean).join(" ")).join(" et ")} forment un seul foyer fiscal (une seule déclaration de revenus).</label>
              <button type="submit" className="btn-secondaire inline-flex min-h-11">Télécharger la fiche 2044 du foyer</button>
            </form>
            : ficheIndisponible
            ? <p className="text-sm text-muted-foreground">{ficheIndisponible}</p>
            : <><p className="text-sm text-muted-foreground">Les lignes 211 à 263 de chaque immeuble, les totaux et les cases de la déclaration n° 2042, à recopier dans votre déclaration en ligne. Document non officiel : {MARQUE.nom} ne dépose rien.</p>
              <a className="btn-secondaire inline-flex" href={`${base}/comptabilite/fiscal/fiche-2044?annee=${annee}${entite ? `&entite=${encodeURIComponent(entite)}` : ""}`}>Télécharger la fiche 2044</a></>}
          {!bien && !entite && <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite/fiscal/dossier-2044?annee=${annee}`}>Vérifier mon dossier de déclaration</Link>}
        </div>}
      </section>}
      {preparation}
      <details className="loc-carte space-y-3"><summary className="min-h-11 cursor-pointer font-medium">Références fiscales et limites de cette aide</summary>
      <p className="text-xs text-muted-foreground">Version des règles {recap.versionRegles}. Référence : <a className="underline" href="https://www.impots.gouv.fr/sites/default/files/formulaires/2044/2026/2044_5487.pdf">notice officielle 2044, millésime 2026 (revenus 2025)</a>. Les éditions futures, rubriques et régimes particuliers non couverts restent à vérifier. Les montants non déductibles confirmés ({eur(recap.nonDeductible)}) sont exclus.</p>
      <p className="text-xs text-muted-foreground" data-micro-foncier={reperesFiscaux ? (reperesFiscaux.verifieLe ? "verifie" : "non_date") : "illisible"}>
        {microFoncier.regle} {microFoncier.verification}
      </p>
      <p className="text-xs text-muted-foreground">
        Le meublé (BIC) et la SCI relèvent d’autres déclarations, que ce récapitulatif ne couvre pas.
      </p>
      </details>
    </main>
  );
}

function TableauRubriques({
  titre,
  description,
  rubriques,
  ventile,
  justificatifs,
  nomsLots,
}: {
  titre: string;
  description: string;
  rubriques: RubriqueFiscale[];
  ventile: boolean;
  justificatifs: Awaited<ReturnType<typeof lireJustificatifs2044>>;
  nomsLots: Map<string, string>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{titre}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {rubriques.map(r => (
            <li key={r.code} className="py-3 first:pt-0 last:pb-0">
              <details className="min-w-0">
                <summary className="min-h-11 cursor-pointer py-2 text-sm">
                  <span className="mono-discret mr-2">{r.code}</span>
                  <span className="font-medium">{r.libelle}</span>
                  <span className="mt-1 block pl-5 sm:inline sm:pl-3">
                    {r.aCompleter ? "à compléter" : eur(r.montant)}
                    {ventile && !r.aCompleter && <> · Votre quote-part {eur(r.montantQuotePart)}</>}
                  </span>
                </summary>
                <div className="space-y-3 py-2 pl-5 text-sm">
                  {r.reintegration && <p>La régularisation de l’année précédente est retranchée du total des charges.</p>}
                  {r.detail.length === 0 ? <p className="text-muted-foreground">
                    {r.aCompleter ? "Montant à renseigner à partir de vos pièces." : "Aucune opération confirmée dans cette rubrique."}
                  </p> : <ul className="space-y-3">
                    {r.detail.map((c, i) => {
                      const e = "ecriture" in c ? c.ecriture : null;
                      const liens = e?.id ? justificatifs.parEcriture.get(e.id) ?? [] : [];
                      const lot = "lotId" in c ? c.lotId : e?.lot_id;
                      return <li key={e?.id ?? lot ?? i} className="rounded-lg border border-border p-3 [overflow-wrap:anywhere]">
                        <p className="font-medium">{e ? `${e.date_piece} · ${e.libelle || e.categorie}` : nomsLots.get(lot ?? "") ?? "Régularisation du logement"}</p>
                        {e?.contre_ecriture_de && <p>Annulation de l’écriture d’origine</p>}
                        {"charges" in c && c.charges !== undefined && <p>
                          Pièce de {eur(Number(e?.montant))}, dont {eur(c.charges)} de charges retirées
                          {c.nonVentile ? ` et ${eur(c.nonVentile)} restant à répartir` : ""}.
                        </p>}
                        <p>Montant retenu {eur(c.montant)}
                          {ventile && <> × {nombreAffiche(c.quotePart)} % = {eur(c.montant * c.quotePart / 100)}</>}
                        </p>
                        {c.justification && <p className="text-muted-foreground">{c.justification}</p>}
                        {liens.length ? <ul>{liens.map(l => <li key={l.href}>
                          <a className="inline-flex min-h-11 items-center underline" href={l.href}>{l.titre}</a>
                        </li>)}</ul> : !justificatifs.erreur && <p className="text-muted-foreground">
                          {justificatifs.tronquee ? "Liste de justificatifs incomplète." : "Aucun justificatif consultable pour ce calcul."}
                        </p>}
                        {justificatifs.erreur && <p className="text-muted-foreground">Justificatifs non lus</p>}
                      </li>;
                    })}
                  </ul>}
                  {r.detail.length > 0 && <p>
                    Sous-total confirmé {eur(r.montant)}
                    {ventile && <> · Votre quote-part après arrondi {eur(r.montantQuotePart)}</>}
                  </p>}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
