import { InfoContextuelle } from "@/components/info-contextuelle";
import { lireAnneeExercice } from "@/lib/annee-exercice";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RepereMicroBic } from "@/components/lmnp/repere-micro-bic";
import { TitreEcran } from "@/components/titre-ecran";
import { BoutonRetirer, BoutonRetirerCharge, BoutonsClassement, FormulaireChargeActivite, FormulaireConventionJours, FormulaireImmobilisation, FormulaireReports } from "@/components/lmnp/formulaires-registre";
import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis, eur } from "@/lib/ged";
import { baseEspace } from "@/lib/racine-espace";
import { dotationExercice, planAmortissement, tableauImmobilisations } from "@/lib/lmnp/amortissements";
import { calculerLmnp } from "@/lib/lmnp/calcul";
import { lireConventionJours, lireDetenteurs } from "@/lib/lmnp/lecture";
import { MICRO_BIC_TOURISME_NON_CLASSE, parametreAnnee, REPERES_DUREES } from "@/lib/lmnp/parametres";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Meublé au réel (LMNP) — ${MARQUE.nom}` };

/**
 * MEUBLÉ AU RÉEL (LMNP) — chantier du 29/11/2026, en local.
 *
 * Aide au calcul pour le loueur en meublé non professionnel au régime réel : registre des immobilisations, plan
 * d'amortissement, résultat estimé de l'année avec le plafond de l'art. 39 C et les reports. Gerimmo calcule à partir des
 * choix du loueur et ne dépose rien : la 2031 se dépose dans l'espace professionnel des impôts.
 * Règles et sources : wiki « Location meublée au réel (LMNP) ».
 */
export default async function PageLmnp({ params, searchParams }: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgId } = await params;
  const recherche = await searchParams;
  const { supabase, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire) notFound();
  const base = baseEspace(orgId, estProprietaire);
  const anneeCourante = Number(aujourdhuiParis().slice(0, 4));
  const demandee = lireAnneeExercice(recherche.annee);
  const annee = demandee !== null && demandee >= 2000 && demandee <= anneeCourante ? demandee : anneeCourante;

  const detenteurs = await lireDetenteurs(supabase, orgId);
  const personne = detenteurs?.find(d => d.id === recherche.personne) ?? detenteurs?.[0] ?? null;
  // 30/11/2026 : le décompte des jours est celui que le détenteur a enregistré (360 jours tant qu'il n'a rien enregistré),
  // plus un paramètre de l'adresse. Lecture impossible : aucun montant, plutôt qu'un calcul fait avec un autre décompte.
  const conventionLue = personne ? await lireConventionJours(supabase, orgId, personne.id) : null;
  const resultat = personne && conventionLue ? await calculerLmnp(supabase, orgId, personne, annee, conventionLue.convention, { lireRecettesDeReference: true }) : null;

  const titre = <header>
    <Link href={`${base}/loyers#pour-mon-comptable`} className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:underline">← Finances</Link>
    <div className="entete-page"><div className="flex flex-wrap items-center gap-x-1">
      <TitreEcran rubrique="finances">Meublé au réel (LMNP)</TitreEcran>
      <InfoContextuelle libelle="Que couvre cette estimation ?">
        {MARQUE.nom} calcule, d’après vos choix, l’amortissement de vos biens, meubles et travaux et le résultat estimé de l’année.
      </InfoContextuelle>
    </div></div>
    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
      Estimation à vérifier avec votre comptable. Vous déposez vous-même votre déclaration 2031 sur impots.gouv.fr.
    </p>
  </header>;

  if (!detenteurs) return <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">{titre}<p role="alert" className="err">Impossible de lire les propriétaires de cet espace. Rechargez la page.</p></main>;
  if (!personne) return <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">{titre}<p>Aucun logement n’est encore rattaché à un propriétaire dans cet espace.</p></main>;
  if (!conventionLue) return <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">{titre}<p role="alert" className="err">Impossible de lire le décompte des jours enregistré. Rechargez la page.</p></main>;
  const convention = conventionLue.convention;
  if (resultat?.etat === "societe") return <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">{titre}<p role="status" className="rounded-lg border p-3">{personne.nom} est une société, ou relève de l’impôt sur les sociétés : ses revenus de location meublée ne relèvent pas du LMNP. Ce calcul ne s’applique pas ; voyez-les avec votre comptable.</p></main>;
  if (!resultat || resultat.etat !== "ok") return <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">{titre}<p role="alert" className="err">{resultat?.etat === "erreur" ? resultat.message : "Lecture impossible."}</p></main>;
  const { lecture, debut, reports, autresReports, chargesActivite, calcul, courant, avisRegime, indivision, prelevements, seuilMicro } = resultat;
  const alertesChaine = resultat.alertes, aVerifierChaine = resultat.aVerifier, baseMicro = resultat.baseMicroCents;

  const r = courant?.resultat ?? null;
  const c = (cents: number) => eur(cents / 100);
  const lotsDuDetenteur = lecture.lots.map(l => ({ id: l.id, nom: l.nom }));
  const parametres = (a: number) => new URLSearchParams({ annee: String(a), personne: personne.id });

  return <main className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-7">
    {titre}

    <form method="get" action={`${base}/comptabilite/lmnp`} className="flex flex-wrap items-end gap-3 rounded-xl border border-border p-3">
      {detenteurs.length > 1 && <label className="min-w-0 text-sm sm:flex-1">Propriétaire
        <select name="personne" defaultValue={personne.id} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3">
          {detenteurs.map(d => <option key={d.id} value={d.id}>{d.nom}</option>)}
        </select>
      </label>}
      {detenteurs.length === 1 && <input type="hidden" name="personne" value={personne.id} />}
      <label className="text-sm">Année
        <input name="annee" type="number" min={2000} max={anneeCourante} defaultValue={annee} className="mt-1 block min-h-11 w-28 rounded-lg border border-border bg-background px-3" />
      </label>
      <button type="submit" className="btn-secondaire min-h-11">Afficher</button>
    </form>

    <section aria-labelledby="titre-resultat" className="carte-rubrique space-y-3 p-4 sm:p-5">
      <h2 id="titre-resultat" className="titre-rubrique text-lg font-semibold">Résultat estimé {annee} · {personne.nom}</h2>
      {!calcul || !r || !courant ? <p role="alert" className="err">Un élément du registre est incomplet : corrigez-le pour obtenir le calcul.</p> : <>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <Ligne libelle="Loyers acquis de l’année (appels, provisions de charges comprises)" valeur={c(courant.donnees.loyersAcquisCents)} />
          <Ligne libelle="Charges du bien relevées dans le livre" valeur={c(courant.donnees.chargesBienCents)} />
          <Ligne libelle="Plafond d’amortissement (loyers − charges du bien)" valeur={c(r.plafondAmortissementCents)} />
          <Ligne libelle="Amortissements de l’année" valeur={c(courant.dotationsCents)} />
          <Ligne libelle="Amortissement déduit" valeur={c(r.amortissementDeductibleCents)} fort />
          <Ligne libelle="Amortissement différé, reporté sans limite de durée" valeur={c(r.amortissementsDifferesFinCents)} />
          <Ligne libelle="Frais liés à l’activité (comptable, CFE…)" valeur={c(chargesActivite(annee))} />
          <Ligne libelle="Résultat de l’année" valeur={c(r.resultatExerciceCents)} />
          <Ligne libelle="Déficits antérieurs imputés" valeur={c(r.deficitsImputes.reduce((s, d) => s + d.montantCents, 0))} />
          {r.deficitExerciceCents > 0
            ? <Ligne libelle="Déficit de l’année (imputable sur vos revenus de meublé des 10 années suivantes)" valeur={c(r.deficitExerciceCents)} fort />
            : <Ligne libelle="Bénéfice imposable estimé" valeur={c(r.beneficeImposableCents)} fort />}
          {prelevements && !indivision && r.beneficeImposableCents > 0 && <Ligne libelle={`Prélèvements sociaux estimés (${String(prelevements.valeur * 100).replace(".", ",")} %)`} valeur={c(Math.round(r.beneficeImposableCents * prelevements.valeur))} />}
        </dl>
        {!traverseeLectureSeule && <p><a className="btn-secondaire inline-flex min-h-11 items-center" href={`${base}/comptabilite/lmnp/export?${parametres(annee)}`}>Exporter pour mon comptable (CSV)</a></p>}
        <p className="text-xs text-muted-foreground">
          Calcul depuis {debut} avec les données de {MARQUE.nom} pour vos années au réel
          {reports ? `, avec vos reports au 1er janvier ${debut}` : ""}.
        </p>
        <p className="text-xs text-muted-foreground">
          {MARQUE.nom} compte tous les loyers, sans retirer de part pour le terrain, qui ne s’amortit pas — point à vérifier avec votre comptable.
        </p>
        {autresReports.length > 0 && !reports && <p className="text-xs text-muted-foreground">
          Vos reports saisis pour {autresReports.join(", ")} servent uniquement si le calcul commence l’une de ces années.
        </p>}
        <details className="space-y-2 text-sm text-muted-foreground">
          <summary className="min-h-11 cursor-pointer content-center font-medium">Comment ce résultat est calculé</summary>
          <p>Le plafond d’amortissement est appliqué à l’ensemble de vos logements meublés retenus, et non logement par logement (BOFiP, BOI-BIC-AMT-20-40-10-20, § 100).</p>
          <p>Le calcul prévu par le BOFiP retient la part des loyers liée aux biens amortissables (§ 50). Le terrain est exclu de l’amortissement.</p>
          <p>Saisissez plus bas, une seule fois, vos reports antérieurs à {MARQUE.nom} (amortissements différés et déficits).</p>
          <p>Ajoutez aussi vos frais d’activité, comme la comptabilité et la CFE. Ils se saisissent à part du livre du logement.</p>
        </details>
        {(avisRegime || alertesChaine.length > 0) && <div role="status" className="rounded-lg border p-3 text-sm"><p className="font-medium">À vérifier</p><ul className="list-disc pl-5">{avisRegime && <li>{avisRegime}</li>}{[...new Set(alertesChaine)].map(a => <li key={a}>{a}</li>)}</ul></div>}
        {aVerifierChaine.length > 0 && <details className="rounded-lg border p-3 text-sm" open>
          <summary className="min-h-11 cursor-pointer content-center font-medium">Dépenses non comptées, à classer ou à répartir ({aVerifierChaine.length})</summary>
          <ul className="mt-2 divide-y divide-border">{aVerifierChaine.map(l => <li key={l.id} className="py-2">
            {l.date.split("-").reverse().join("/")} · {l.libelle ?? l.categorie} · {c(l.montantCents)}<br /><span className="text-muted-foreground">{l.motif}</span>
            {l.classable && <BoutonsClassement orgId={orgId} piece={l.piece} desactive={traverseeLectureSeule} />}
          </li>)}</ul>
        </details>}
        {courant.donnees.classeesEnImmobilisation > 0 && <p className="text-xs text-muted-foreground">{courant.donnees.classeesEnImmobilisation} dépense(s) de {annee} classée(s) comme éléments du registre : non comptées en charges.</p>}
      </>}
    </section>

    {!indivision && <RepereMicroBic key={`${personne.id}-${annee}`} annee={annee} seuil={seuilMicro?.valeur ?? null}
      baseImposableCents={baseMicro} recettesConnues={resultat.recettesConnues} profilMicro={resultat.profilMicro}
      seuilTourisme={parametreAnnee(MICRO_BIC_TOURISME_NON_CLASSE, annee)?.valeur.seuil ?? null} />}

    <section aria-labelledby="titre-registre" className="carte-rubrique space-y-3 p-4 sm:p-5">
      <h2 id="titre-registre" className="titre-rubrique text-lg font-semibold">Registre des immobilisations</h2>
      <p className="text-sm text-muted-foreground">Inscrivez ici le bâti, les composants, les meubles, les gros travaux et, si vous avez choisi de les incorporer, les frais d’acquisition. Le terrain s’inscrit mais ne s’amortit pas.</p>
      {lecture.registre.length === 0 ? <p className="text-sm">Aucun élément inscrit pour l’instant.</p> :
        // `relative` : le libellé « Actions » réservé aux lecteurs d'écran est en position absolue ; sans cela il échappait au
        // défilement du tableau et élargissait tout l'écran du téléphone (essai navigateur du 29/11 : 560 px au lieu de 390).
        <div className="relative overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-muted-foreground"><th className="py-2 pr-3">Élément</th><th className="pr-3">Logement</th><th className="pr-3 text-right">Prix de revient</th><th className="pr-3">Mise en service</th><th className="pr-3 text-right">Durée</th><th className="pr-3 text-right">Dotation {annee}</th><th className="pr-3 text-right">Valeur nette fin {annee}</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody className="divide-y divide-border">{lecture.registre.map(e => {
            const dotation = dotationExercice(e, annee, convention);
            const ligne = planAmortissement(e, convention)?.filter(l => l.annee <= annee).at(-1);
            return <tr key={e.id}>
              <td className="py-2 pr-3">{e.libelle}</td><td className="pr-3">{e.lotNom}</td><td className="pr-3 text-right">{c(e.valeurCents)}</td>
              <td className="pr-3">{e.miseEnService.split("-").reverse().join("/")}</td><td className="pr-3 text-right">{e.dureeAnnees == null ? "—" : `${String(e.dureeAnnees).replace(".", ",")} ans`}</td>
              <td className="pr-3 text-right">{dotation == null ? "à corriger" : c(dotation)}</td><td className="pr-3 text-right">{ligne ? c(ligne.valeurNetteCents) : c(e.valeurCents)}</td>
              <td><BoutonRetirer orgId={orgId} id={e.id} libelle={e.libelle} desactive={traverseeLectureSeule} /></td>
            </tr>;
          })}</tbody>
        </table></div>}
      {/* Essai navigateur du 29/11 : sur téléphone, rien n'indiquait que le tableau continue vers la droite (durée, dotation, retrait). */}
      {lecture.registre.length > 0 && <p className="text-xs text-muted-foreground sm:hidden">Faites glisser le tableau vers la gauche pour voir la durée, la dotation, la valeur nette et le bouton « Retirer ».</p>}
      {(() => {
        const tableau = tableauImmobilisations(lecture.registre, annee, convention);
        if (!tableau?.length) return null;
        return <details className="rounded-lg border p-3 text-sm">
          <summary className="min-h-11 cursor-pointer content-center font-medium">Mouvements de {annee} (aide pour le tableau des immobilisations 2033-C)</summary>
          <p className="mt-2 text-xs text-muted-foreground">Regroupement indicatif des éléments ; les cases du formulaire de l’année sont à recontrôler avec votre comptable.</p>
          <div className="relative mt-2 overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-muted-foreground"><th className="py-2 pr-3">Groupe</th><th className="pr-3 text-right">Valeur au 1er janvier</th><th className="pr-3 text-right">Entrées</th><th className="pr-3 text-right">Sorties</th><th className="pr-3 text-right">Valeur au 31 décembre</th><th className="pr-3 text-right">Amortissements au 1er janvier</th><th className="pr-3 text-right">Dotations</th><th className="pr-3 text-right">Amortissements sortis</th><th className="text-right">Amortissements au 31 décembre</th></tr></thead>
            <tbody className="divide-y divide-border">{tableau.map(l => <tr key={l.groupe}>
              <td className="py-2 pr-3">{l.groupe}</td><td className="pr-3 text-right">{c(l.valeurDebutCents)}</td><td className="pr-3 text-right">{c(l.augmentationsCents)}</td><td className="pr-3 text-right">{c(l.diminutionsCents)}</td><td className="pr-3 text-right">{c(l.valeurFinCents)}</td>
              <td className="pr-3 text-right">{c(l.amortissementsDebutCents)}</td><td className="pr-3 text-right">{c(l.dotationsCents)}</td><td className="pr-3 text-right">{c(l.amortissementsSortisCents)}</td><td className="text-right">{c(l.amortissementsFinCents)}</td>
            </tr>)}</tbody>
          </table></div>
        </details>;
      })()}
      <div className="space-y-2 rounded-lg border p-3" data-testid="lmnp-decompte-jours">
        <p className="text-sm">
          <strong>Décompte des jours de votre plan :</strong> {`${convention === "annee_360" ? "année de 360 jours (mois de 30 jours)" : "jours exacts (365 ou 366 jours)"}${conventionLue.enregistreeLe ? `, enregistré le ${new Date(conventionLue.enregistreeLe).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}.` : " — appliqué par défaut, pas encore enregistré."}`}
        </p>
        <p className="text-sm text-muted-foreground">
          Si vous reprenez un plan d’amortissement existant, gardez le sien : en changer modifie la dotation de la première et de la dernière année de chaque élément, y compris pour des années déjà déclarées.
        </p>
        <details className="space-y-2 text-sm text-muted-foreground">
          <summary className="min-h-11 cursor-pointer content-center font-medium">Comment fonctionne le décompte des jours</summary>
          <p>Le décompte calcule la part d’année à amortir au début et à la fin de chaque élément. Les montants changent à l’écran et dans l’export.</p>
          <p>Le texte fiscal compte le temps en jours sans imposer l’un ou l’autre décompte (BOFiP, BOI-BIC-AMT-20-10). En cas de doute, demandez à votre comptable.</p>
          <p>{MARQUE.nom} garde la date et l’auteur de chaque changement.</p>
        </details>
        <FormulaireConventionJours key={personne.id} version={`${convention}:${conventionLue.enregistreeLe ?? ""}`} orgId={orgId} personne={personne.id} convention={convention} enregistree={Boolean(conventionLue.enregistreeLe)} desactive={traverseeLectureSeule} />
      </div>
      <details className="rounded-lg border p-3">
        <summary className="min-h-11 cursor-pointer content-center font-medium">Ajouter un élément</summary>
        <div className="mt-3"><FormulaireImmobilisation orgId={orgId} personne={personne.id} lots={lotsDuDetenteur} desactive={traverseeLectureSeule}
          reperes={{ structure: REPERES_DUREES.structure.texte, composant: REPERES_DUREES.composant.texte, mobilier: REPERES_DUREES.mobilier.texte, travaux: REPERES_DUREES.travaux.texte }} /></div>
      </details>
    </section>

    <section aria-labelledby="titre-reports" className="carte-rubrique space-y-4 p-4 sm:p-5">
      <h2 id="titre-reports" className="titre-rubrique text-lg font-semibold">Reports et frais de l’activité</h2>
      <div className="space-y-2">
        <h3 className="font-medium">Frais liés à l’activité en {annee}</h3>
        <p className="text-sm text-muted-foreground">Ils diminuent le résultat mais pas le plafond d’amortissement. Classement de la CFE et des charges de copropriété : à confirmer avec votre comptable.</p>
        {lecture.chargesActivite.filter(x => x.annee === annee).length > 0 && <ul className="divide-y divide-border text-sm">{lecture.chargesActivite.filter(x => x.annee === annee).map(x =>
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-1"><span>{x.libelle}</span><span className="montant">{c(x.montantCents)}</span><BoutonRetirerCharge orgId={orgId} id={x.id} libelle={x.libelle} desactive={traverseeLectureSeule} /></li>)}</ul>}
        <FormulaireChargeActivite orgId={orgId} personne={personne.id} annee={annee} desactive={traverseeLectureSeule} />
      </div>
      <details className="rounded-lg border p-3" open={!reports && debut === annee}>
        <summary className="min-h-11 cursor-pointer content-center font-medium">Reports d’avant {MARQUE.nom}, au 1er janvier {debut}</summary>
        <p className="mt-2 text-sm text-muted-foreground">Reprenez-les de votre dernière déclaration 2031 ou du tableau de suivi de votre comptable. Sans eux, le calcul suppose qu’il n’y en a pas.</p>
        <div className="mt-3"><FormulaireReports orgId={orgId} personne={personne.id} annee={debut} desactive={traverseeLectureSeule}
          differesCents={reports?.amortissementsDifferesCents ?? 0} deficits={reports?.deficits ?? []} justification={reports?.justification ?? ""} /></div>
      </details>
    </section>

    <details className="rounded-xl border border-border p-4 text-sm">
      <summary className="min-h-11 cursor-pointer content-center font-medium">Règles appliquées et limites</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        <li>Amortissement linéaire depuis la mise en service, première année au prorata des jours (BOFiP BOI-BIC-AMT-20-10). Le texte compte le temps en jours sans fixer le décompte : année de 360 jours par défaut, ou le décompte que vous avez enregistré.</li>
        <li>Loyers acquis : les appels de loyer des mois meublés de l’année, régularisations de charges comprises ; le dépôt de garantie et le trop-perçu rendu ne sont pas des charges.</li>
        <li>L’amortissement déduit ne dépasse pas les loyers moins les charges du bien ; le reste est reporté sans limite de durée (art. 39 C du CGI).</li>
        <li>Un déficit s’impute sur vos seuls revenus de location meublée des dix années suivantes (art. 156 du CGI).</li>
        <li>Prélèvements sociaux de 18,6 % sur les revenus de location meublée (loi de financement de la sécurité sociale pour 2026).</li>
        <li>Indivision, passage du micro au réel, revente, meublé de tourisme : non calculés ici, à voir avec votre comptable.</li>
        <li>Le projet de loi de finances pour 2027 pourrait changer ces règles : à vérifier quand la loi sera publiée.</li>
      </ul>
      <p className="mt-2"><Link className="underline" href={`${base}/comptabilite/lmnp?${parametres(annee - 1)}`}>Voir {annee - 1}</Link></p>
    </details>
  </main>;
}

function Ligne({ libelle, valeur, fort = false }: { libelle: string; valeur: string; fort?: boolean }) {
  return <div className="flex items-baseline justify-between gap-3 border-b border-border/60 py-1">
    <dt className="min-w-0">{libelle}</dt><dd className={`montant whitespace-nowrap ${fort ? "font-semibold" : ""}`}>{valeur}</dd>
  </div>;
}
