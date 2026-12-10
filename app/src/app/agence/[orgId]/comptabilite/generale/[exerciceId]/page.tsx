import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { calculerBalance, calculerResultatComptable, chiffreComptable, JOURNAUX_COMPTABLES, REGIMES_COMPTABLES } from "@/lib/comptabilite-generale";
import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis, formaterDate } from "@/lib/ged";
import { estUuid } from "@/lib/identifiants";
import { lireExerciceComptable, lireRetraitements, lireSortiesComptables } from "@/lib/lecture-comptabilite-generale";
import { etatImmobilisations } from "@/lib/immobilisations-comptables";
import { preparerBilanSimplifie } from "@/lib/bilan-simplifie";
import { preparerCompteResultatSimplifie } from "@/lib/compte-resultat-simplifie";
import { preparerProvisionsSimplifiees } from "@/lib/provisions-comptables";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { preparerEtats } from "@/lib/etats-comptables";
import { preparerDotationComptable, type DotationComptable } from "@/lib/lmnp/dotation-comptable";
import { lireConventionJours, lireDonneesLmnp } from "@/lib/lmnp/lecture";
import { baseEspace } from "@/lib/racine-espace";
import { FermerUnExercice } from "../fermer-un-exercice";
import { ContreEcriture, SaisieComptable, SaisieSortie } from "../saisie-comptable";
import { EtatsExercice } from "../etats-exercice";
import { EtatImmobilisations, EtatProvisions } from "../etat-immobilisations";
import { QualificationCessions } from "../qualification-cessions";

type Document = { id: string; titre: string | null };
const argent = (v: bigint | number) => `${chiffreComptable(v)} €`;
const TAILLE_PAGE = 20;

export default async function PageExercice({ params, searchParams }: {
  params: Promise<{ orgId: string; exerciceId: string }>;
  searchParams: Promise<{ compte?: string; page?: string; dotation?: string }>;
}) {
  const { orgId, exerciceId } = await params;
  const { supabase, role, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estUuid(exerciceId) || traverseeLectureSeule || (role !== "proprietaire_direct" && role !== "admin_agence")) notFound();
  const espace = baseEspace(orgId, estProprietaire);
  const base = `${espace}/comptabilite/generale`;
  const href = `${base}/${exerciceId}`;
  const lecture = await lireExerciceComptable(supabase, orgId, exerciceId);
  if (!lecture) notFound();
  if ("erreur" in lecture) return (
    <main className="mx-auto w-full max-w-5xl space-y-3 p-4 sm:p-7">
      <Link className="lien-discret inline-flex min-h-11 items-center" href={base}>← Comptabilité générale</Link>
      <p className="err" role="alert">{lecture.erreur} Rechargez la page.</p>
    </main>
  );
  const { exercice, ecritures } = lecture;
  const document = !exercice.clos_le ? await lireToutesLesPages<Document>((debut, fin) => supabase.from("documents")
    .select("id,titre", { count: "exact" }).eq("organization_id", orgId)
    .is("purged_at", null).not("storage_path", "is", null).order("titre").order("id").range(debut, fin), d => d.id) : null;
  const total = calculerBalance(ecritures);
  const resultat = calculerResultatComptable(total);
  const [dossier, sorties] = await Promise.all([
    lireRetraitements(supabase, orgId, exercice),
    ecritures.some(e => e.lignes.some(l => l.compte.startsWith("2"))) ? lireSortiesComptables(supabase, orgId, exerciceId) : null,
  ]);
  const inventaire = sorties?.lignes ? etatImmobilisations(ecritures, sorties.lignes) : null;
  const comptes = total.map(({ compte, intitule }) => ({ compte, intitule }));
  const demandes = await searchParams;
  const filtre = total.some(b => b.compte === demandes.compte) ? demandes.compte : null;
  const journal = [...ecritures].reverse().filter(e => !filtre || e.lignes.some(l => l.compte === filtre));
  const nombrePages = Math.max(1, Math.ceil(journal.length / TAILLE_PAGE));
  const page = typeof demandes.page === "string" && /^\d{1,7}$/.test(demandes.page) ? Math.min(nombrePages, Math.max(1, Number(demandes.page))) : 1;
  const pageHref = (p: number) => `${href}?page=${p}${filtre ? `&compte=${encodeURIComponent(filtre)}` : ""}#journal`;
  const aujourdhui = aujourdhuiParis();
  const plusTard = exercice.fin < aujourdhui ? exercice.fin : aujourdhui;
  const contreEcritures = new Set(ecritures.flatMap(e => e.contre_ecriture_de ? [e.contre_ecriture_de] : []));
  const annee = Number(exercice.fin.slice(0, 4));
  const ouverture = exercice.demarrage === "reprise" && ecritures.length === 0;
  const dejaDote = ecritures.some(e => e.reference_piece === `AMORT-LMNP-${annee}` && !e.contre_ecriture_de && !contreEcritures.has(e.id));
  const peutDoter = exercice.regime === "bic_reel" && !exercice.clos_le && exercice.fin < aujourdhui
    && exercice.debut === `${annee}-01-01` && exercice.fin === `${annee}-12-31` && !ouverture && !dejaDote;
  let proposition: DotationComptable | { erreur: string } | null = null;
  if (peutDoter && demandes.dotation === "oui" && exercice.person_id) {
    const [registre, convention] = await Promise.all([
      lireDonneesLmnp(supabase, orgId, exercice.person_id, annee, annee),
      lireConventionJours(supabase, orgId, exercice.person_id),
    ]);
    proposition = registre.ok && convention?.enregistreeLe
      ? preparerDotationComptable(registre.registre, annee, convention.convention)
      : { erreur: !registre.ok ? registre.message : "Confirmez d’abord la convention de décompte des jours dans le registre LMNP." };
  }
  const dotation = proposition && !("erreur" in proposition) ? proposition : undefined;
  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-7">
      <header>
        <Link className="lien-discret inline-flex min-h-11 items-center" href={base}>← Comptabilité générale</Link>
        <div className="entete-page"><TitreEcran rubrique="finances">{exercice.denomination}</TitreEcran></div>
        <p className="text-sm text-muted-foreground">{formaterDate(exercice.debut)} au {formaterDate(exercice.fin)} · {REGIMES_COMPTABLES[exercice.regime]} · {exercice.clos_le ? "Clôturé" : "Ouvert"}</p>
      </header>
      <section className="loc-carte space-y-2" aria-labelledby="titre-resultat">
        <h2 className="text-lg font-semibold" id="titre-resultat">Résultat comptable</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          <div><dt className="text-sm">Produits</dt><dd className="text-lg font-semibold">{argent(resultat.produits)}</dd></div>
          <div><dt className="text-sm">Charges</dt><dd className="text-lg font-semibold">{argent(resultat.charges)}</dd></div>
          <div><dt className="text-sm">Résultat de l’exercice</dt><dd className="text-lg font-semibold">{argent(resultat.resultat)}</dd></div>
        </dl>
        <p className="text-sm text-muted-foreground">Montants des comptes 6 et 7. Les ajustements fiscaux se préparent à partir du résultat comptable.</p>
        <div className="flex flex-wrap gap-3">
          <a className="btn-secondaire inline-flex min-h-11 items-center" href={`${base}/export?exercice=${exerciceId}&format=balance`}>Télécharger la balance</a>
          {exercice.clos_le && <>
            <a className="btn-secondaire inline-flex min-h-11 items-center" href={`${base}/export?exercice=${exerciceId}&format=fec`}>Télécharger le fichier des écritures (FEC)</a>
            <a className="lien-discret inline-flex min-h-11 items-center" href={`${base}/export?exercice=${exerciceId}&format=fec-description`}>Télécharger la description du FEC</a>
          </>}
        </div>
      </section>
      {!exercice.clos_le && <>
        {peutDoter && <section className="loc-carte space-y-2" aria-label="Dotation annuelle du registre LMNP">
          <h2 className="text-lg font-semibold">Dotation annuelle du registre LMNP</h2>
          <div className="flex flex-wrap gap-3">
            {!proposition && <Link className="btn-secondaire inline-flex min-h-11 items-center" href={`${href}?dotation=oui`}>Préparer l’écriture d’amortissement</Link>}
            <Link className="lien-discret inline-flex min-h-11 items-center" href={`${espace}/comptabilite/lmnp?annee=${annee}&personne=${exercice.person_id}`}>Consulter le registre LMNP</Link>
          </div>
          {proposition && "erreur" in proposition && <p className="err" role="status">{proposition.erreur}</p>}
          {dotation && <>
            <p className="text-sm">Dotation calculée : {argent(dotation.total)}. Vérifiez les sous-comptes du brouillon avant de le valider. Les amortissements différés se règlent dans le dossier fiscal.</p>
            {!!dotation.aAffecter.length && <ul className="text-sm">{dotation.aAffecter.map(l => <li key={l.id}>{l.libelle} · {argent(l.montant)} · compte d’amortissement à préciser</li>)}</ul>}
            {!!dotation.sorties.length && <p className="text-sm">Comptabilisez séparément la dernière dotation de {dotation.sorties.join(", ")} à la date de sortie.</p>}
          </>}
        </section>}
        {document?.echec && <p className="err" role="alert">La liste des justificatifs est indisponible. Vous pouvez conserver la référence de la pièce et recharger pour joindre le fichier.</p>}
        <SaisieComptable key={dotation ? "dotation" : ouverture ? "initial" : "ecritures"} orgId={orgId}
          exercice={exercice} aujourdHui={aujourdhui} ouverture={ouverture} comptes={comptes}
          documents={document?.lignes ?? []} dotation={dotation} />
        {!ouverture && exercice.debut >= "2025-01-01" && comptes.some(c => /^2[01]/.test(c.compte)) && <SaisieSortie
          orgId={orgId} exercice={exercice} aujourdHui={aujourdhui} comptes={comptes} documents={document?.lignes ?? []} />}
      </>}
      <section className="loc-carte space-y-3" aria-labelledby="titre-balance">
        <h2 className="text-lg font-semibold" id="titre-balance">Balance générale</h2>
        {total.length ? <div className="overflow-x-auto">
          <table className="w-full text-sm"><thead><tr className="border-b border-border text-left">
            <th className="p-2" scope="col">Compte</th><th className="p-2 text-right" scope="col">Débit</th>
            <th className="p-2 text-right" scope="col">Crédit</th><th className="p-2 text-right" scope="col">Solde débiteur (+) ou créditeur (−)</th>
          </tr></thead><tbody>
            {total.map(b => <tr key={b.compte} className="border-b border-border">
              <th scope="row" className="p-2 text-left"><Link href={`${href}?compte=${encodeURIComponent(b.compte)}#journal`} className="lien-discret">{b.compte} · {b.intitule}</Link></th>
              <td className="p-2 text-right whitespace-nowrap">{argent(b.debit)}</td>
              <td className="p-2 text-right whitespace-nowrap">{argent(b.credit)}</td>
              <td className="p-2 text-right whitespace-nowrap">{argent(b.debit - b.credit)}</td>
            </tr>)}
          </tbody></table>
        </div> : <p className="text-sm">La balance sera calculée à partir des écritures validées.</p>}
      </section>
      <section id="journal" className="loc-carte scroll-mt-24 space-y-3" aria-labelledby="titre-journal">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold" id="titre-journal">{filtre ? `Grand livre · compte ${filtre}` : "Livre-journal"}</h2>
          {filtre && <Link className="lien-discret inline-flex min-h-11 items-center" href={`${href}#journal`}>Voir tous les comptes</Link>}
        </div>
        {journal.length ? <ul className="divide-y divide-border">{journal.slice((page - 1) * TAILLE_PAGE, page * TAILLE_PAGE).map(e => (
          <li key={e.id} className="py-2">
            <details>
              <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
                {e.numero} · {formaterDate(e.jour)} · {JOURNAUX_COMPTABLES[e.journal]} · {e.libelle}
                {contreEcritures.has(e.id) ? " · corrigée" : ""}
              </summary>
              <p className="text-sm text-muted-foreground">Pièce {e.reference_piece} du {formaterDate(e.jour_piece)}.</p>
              {e.document_id && <Link className="lien-discret inline-flex min-h-11 items-center" href={`${espace}/documents/${e.document_id}/fichier`}>Consulter le justificatif</Link>}
              <ul className="space-y-1 py-2 text-sm">
                {e.lignes.filter(l => !filtre || l.compte === filtre).map((l, i) => <li className="flex flex-wrap justify-between gap-x-3" key={i}>
                  <span>{l.compte} · {l.intitule}</span><span>{l.debit ? `Débit ${argent(l.debit)}` : `Crédit ${argent(l.credit)}`}</span>
                </li>)}
              </ul>
              {!exercice.clos_le && e.journal !== "AN" && !e.contre_ecriture_de && !contreEcritures.has(e.id) &&
                <ContreEcriture orgId={orgId} exercice={exerciceId} ecriture={e.id} dateMin={e.jour} dateMax={plusTard} />}
            </details>
          </li>
        ))}</ul> : <p className="text-sm">Aucune écriture validée pour le moment.</p>}
        {nombrePages > 1 && <nav aria-label="Pages du journal" className="flex flex-wrap items-center gap-3 text-sm">
          {page > 1 && <Link href={pageHref(page - 1)} className="lien-discret inline-flex min-h-11 items-center">Précédente</Link>}
          <span>Page {page} sur {nombrePages}</span>
          {page < nombrePages && <Link href={pageHref(page + 1)} className="lien-discret inline-flex min-h-11 items-center">Suivante</Link>}
        </nav>}
      </section>
      {ecritures.length > 0 && <EtatsExercice orgId={orgId} exercice={exerciceId} regime={exercice.regime} etats={preparerEtats(total)} dossier={dossier}
        debut={exercice.debut} fin={exercice.fin}
        liasse={dossier.valeur ? { bilan: preparerBilanSimplifie(total), resultat: preparerCompteResultatSimplifie(total) } : null}
        lien={`${base}/export?exercice=${exerciceId}&format=dossier`} lienAnnexes={`${href}/annexes`} />}
      {sorties?.echec && <p className="err" role="alert">La lecture de l’inventaire comptable a échoué. Rechargez la page.</p>}
      {inventaire && <EtatImmobilisations etat={inventaire} afficherCases={!!dossier.valeur} />}
      {dossier.valeur && inventaire && inventaire.sorties.length > 0 && (exercice.regime === "is" || exercice.regime === "bic_reel")
        && <QualificationCessions sorties={inventaire.sorties} regime={exercice.regime} />}
      {dossier.valeur && <EtatProvisions etat={preparerProvisionsSimplifiees(ecritures, dossier.valeur, resultat.resultat, exercice.regime === "is")} />}
      {!exercice.clos_le && exercice.fin < aujourdhui && ecritures.length > 0 && <FermerUnExercice orgId={orgId} exercice={exerciceId} />}
    </main>
  );
}
