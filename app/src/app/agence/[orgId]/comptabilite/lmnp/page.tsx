import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { BoutonRetirer, FormulaireImmobilisation } from "@/components/lmnp/formulaires-registre";
import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis, eur } from "@/lib/ged";
import { baseEspace } from "@/lib/racine-espace";
import { baseMicroBicCents, dotationExercice, planAmortissement, type ConventionJours } from "@/lib/lmnp/amortissements";
import { lireDetenteurs, lireDonneesLmnp, lotsDeLAnnee } from "@/lib/lmnp/lecture";
import { ABATTEMENT_MICRO_BIC_MEUBLE, parametreAnnee, PRELEVEMENTS_SOCIAUX_LMNP, REPERES_DUREES, SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE } from "@/lib/lmnp/parametres";
import { assemblerExercice, enchainerExercices } from "@/lib/lmnp/recapitulatif";

export const metadata = { title: "Meublé au réel (LMNP) — Gerimmo" };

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
  const demandee = Number(recherche.annee);
  const annee = Number.isInteger(demandee) && demandee >= 2000 && demandee <= anneeCourante ? demandee : anneeCourante;
  const convention: ConventionJours = recherche.jours === "360" ? "annee_360" : "jours_exacts";

  const detenteurs = await lireDetenteurs(supabase, orgId);
  const personne = detenteurs?.find(d => d.id === recherche.personne) ?? detenteurs?.[0] ?? null;
  const lecture = personne ? await lireDonneesLmnp(supabase, orgId, personne.id, annee - 10, annee) : null;

  const titre = <>
    <Link href={`${base}/loyers#pour-mon-comptable`} className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:underline">← Finances</Link>
    <TitreEcran rubrique="finances">Meublé au réel (LMNP)</TitreEcran>
    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
      Une aide au calcul pour la location meublée au régime réel : vos biens, meubles et travaux, leur amortissement et le résultat
      estimé de l&apos;année. Gerimmo calcule à partir de vos choix ; il ne remplace ni votre comptable ni votre déclaration 2031,
      que vous déposez vous-même dans votre espace professionnel sur impots.gouv.fr.
    </p>
  </>;

  if (!detenteurs) return <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">{titre}<p role="alert" className="err">Impossible de lire les propriétaires de cet espace. Rechargez la page.</p></main>;
  if (!personne) return <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">{titre}<p>Aucun logement n&apos;est encore rattaché à un propriétaire dans cet espace.</p></main>;
  if (!lecture || !lecture.ok) return <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">{titre}<p role="alert" className="err">{lecture?.message ?? "Lecture impossible."}</p></main>;

  const anneesActives = [
    ...lecture.registre.map(r => Number(r.miseEnService.slice(0, 4))),
    ...lecture.appels.map(a => Number(a.periode.slice(0, 4))),
  ].filter(a => a >= annee - 10 && a <= annee);
  const debut = anneesActives.length ? Math.min(...anneesActives) : annee;
  const calcul = enchainerExercices({
    debut, fin: annee, convention, immobilisations: lecture.registre,
    donnees: a => assemblerExercice(a, lotsDeLAnnee(lecture, a), lecture.appels, lecture.ecritures, lecture.lotsParBien),
  });
  const courant = calcul?.at(-1) ?? null;
  const r = courant?.resultat ?? null;
  const prelevements = parametreAnnee(PRELEVEMENTS_SOCIAUX_LMNP, annee);
  const seuilMicro = parametreAnnee(SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE, annee);
  const baseMicro = courant ? baseMicroBicCents(courant.donnees.loyersAcquisCents, ABATTEMENT_MICRO_BIC_MEUBLE.valeur.taux, ABATTEMENT_MICRO_BIC_MEUBLE.valeur.minimum) : null;
  const c = (cents: number) => eur(cents / 100);
  const lotsDuDetenteur = lecture.lots.map(l => ({ id: l.id, nom: l.nom }));
  const parametres = (a: number) => new URLSearchParams({ annee: String(a), personne: personne.id, ...(convention === "annee_360" ? { jours: "360" } : {}) });

  return <main className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-7">
    {titre}

    <form action={`${base}/comptabilite/lmnp`} className="flex flex-wrap items-end gap-3 rounded-xl border border-border p-3">
      {detenteurs.length > 1 && <label className="min-w-0 text-sm sm:flex-1">Propriétaire
        <select name="personne" defaultValue={personne.id} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3">
          {detenteurs.map(d => <option key={d.id} value={d.id}>{d.nom}</option>)}
        </select>
      </label>}
      {detenteurs.length === 1 && <input type="hidden" name="personne" value={personne.id} />}
      <label className="text-sm">Année
        <input name="annee" type="number" min={2000} max={anneeCourante} defaultValue={annee} className="mt-1 block min-h-11 w-28 rounded-lg border border-border bg-background px-3" />
      </label>
      <label className="text-sm">Décompte des jours
        <select name="jours" defaultValue={convention === "annee_360" ? "360" : "exacts"} className="mt-1 block min-h-11 rounded-lg border border-border bg-background px-3">
          <option value="exacts">Jours exacts</option>
          <option value="360">Année de 360 jours</option>
        </select>
      </label>
      <button type="submit" className="btn-secondaire min-h-11">Afficher</button>
    </form>

    <section aria-labelledby="titre-resultat" className="carte-rubrique space-y-3 p-4 sm:p-5">
      <h2 id="titre-resultat" className="titre-rubrique text-lg font-semibold">Résultat estimé {annee} · {personne.nom}</h2>
      {!calcul || !r || !courant ? <p role="alert" className="err">Un élément du registre est incomplet : corrigez-le pour obtenir le calcul.</p> : <>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <Ligne libelle="Loyers acquis de l'année (appels, provisions de charges comprises)" valeur={c(courant.donnees.loyersAcquisCents)} />
          <Ligne libelle="Charges du bien relevées dans le livre" valeur={c(courant.donnees.chargesBienCents)} />
          <Ligne libelle="Plafond d'amortissement (loyers − charges du bien)" valeur={c(r.plafondAmortissementCents)} />
          <Ligne libelle="Amortissements de l'année" valeur={c(courant.dotationsCents)} />
          <Ligne libelle="Amortissement déduit" valeur={c(r.amortissementDeductibleCents)} fort />
          <Ligne libelle="Amortissement différé, reporté sans limite de durée" valeur={c(r.amortissementsDifferesFinCents)} />
          <Ligne libelle="Résultat de l'année" valeur={c(r.resultatExerciceCents)} />
          <Ligne libelle="Déficits antérieurs imputés" valeur={c(r.deficitsImputes.reduce((s, d) => s + d.montantCents, 0))} />
          {r.deficitExerciceCents > 0
            ? <Ligne libelle="Déficit de l'année (imputable sur vos revenus de meublé des 10 années suivantes)" valeur={c(r.deficitExerciceCents)} fort />
            : <Ligne libelle="Bénéfice imposable estimé" valeur={c(r.beneficeImposableCents)} fort />}
          {prelevements && r.beneficeImposableCents > 0 && <Ligne libelle={`Prélèvements sociaux estimés (${String(prelevements.valeur * 100).replace(".", ",")} %)`} valeur={c(Math.round(r.beneficeImposableCents * prelevements.valeur))} />}
        </dl>
        {baseMicro !== null && <p className="text-sm text-muted-foreground">
          Pour comparer : au micro-BIC, la base imposable serait de {c(baseMicro)} (abattement de 50 %, au moins 305 €)
          {seuilMicro ? `, si vos recettes ne dépassent pas ${eur(seuilMicro.valeur)} (seuil ${annee})` : " ; seuil de cette année à vérifier"}.
        </p>}
        <p className="text-xs text-muted-foreground">
          Calcul depuis {debut} avec les données de Gerimmo. Les reports d&apos;avant votre arrivée sur Gerimmo (amortissements différés,
          déficits) ne sont pas connus ici : ajoutez-les avec votre comptable. Les frais liés à l&apos;activité (comptabilité, CFE…) ne figurent
          pas dans le livre d&apos;un logement : ils diminuent encore le résultat.
        </p>
        {(courant.alertes.length > 0) && <div role="status" className="rounded-lg border p-3 text-sm"><p className="font-medium">À vérifier</p><ul className="list-disc pl-5">{courant.alertes.map(a => <li key={a}>{a}</li>)}</ul></div>}
        {(courant.donnees.aClasser.length > 0 || courant.donnees.aRepartir.length > 0) && <details className="rounded-lg border p-3 text-sm">
          <summary className="min-h-11 cursor-pointer content-center font-medium">Dépenses non comptées, à classer ({courant.donnees.aClasser.length + courant.donnees.aRepartir.length})</summary>
          <ul className="mt-2 divide-y divide-border">{[...courant.donnees.aClasser, ...courant.donnees.aRepartir].map(l => <li key={l.id} className="py-2">
            {l.date} · {l.libelle ?? l.categorie} · {c(l.montantCents)}<br /><span className="text-muted-foreground">{l.motif}</span>
          </li>)}</ul>
        </details>}
      </>}
    </section>

    <section aria-labelledby="titre-registre" className="carte-rubrique space-y-3 p-4 sm:p-5">
      <h2 id="titre-registre" className="titre-rubrique text-lg font-semibold">Registre des immobilisations</h2>
      <p className="text-sm text-muted-foreground">Inscrivez ici le bâti, les composants, les meubles, les gros travaux et, si vous avez choisi de les incorporer, les frais d&apos;acquisition. Le terrain s&apos;inscrit mais ne s&apos;amortit pas.</p>
      {lecture.registre.length === 0 ? <p className="text-sm">Aucun élément inscrit pour l&apos;instant.</p> :
        <div className="overflow-x-auto"><table className="w-full text-sm">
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
      <details className="rounded-lg border p-3">
        <summary className="min-h-11 cursor-pointer content-center font-medium">Ajouter un élément</summary>
        <div className="mt-3"><FormulaireImmobilisation orgId={orgId} personne={personne.id} lots={lotsDuDetenteur} desactive={traverseeLectureSeule}
          reperes={{ structure: REPERES_DUREES.structure.texte, composant: REPERES_DUREES.composant.texte, mobilier: REPERES_DUREES.mobilier.texte, travaux: REPERES_DUREES.travaux.texte }} /></div>
      </details>
    </section>

    <details className="rounded-xl border border-border p-4 text-sm">
      <summary className="min-h-11 cursor-pointer content-center font-medium">Règles appliquées et limites</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        <li>Amortissement linéaire depuis la mise en service, première année au prorata des jours (BOFiP BOI-BIC-AMT-20-10).</li>
        <li>L&apos;amortissement déduit ne dépasse pas les loyers moins les charges du bien ; le reste est reporté sans limite de durée (art. 39 C du CGI).</li>
        <li>Un déficit s&apos;impute sur vos seuls revenus de location meublée des dix années suivantes (art. 156 du CGI).</li>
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
