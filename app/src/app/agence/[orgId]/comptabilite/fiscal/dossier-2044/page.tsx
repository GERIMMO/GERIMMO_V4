import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { lireAnneeExercice } from "@/lib/annee-exercice";
import { verifierAccesEspace } from "@/lib/espace";
import { preparerFiche2044 } from "@/lib/fiscal-2044/preparer";
import { preparerMicroFoncier } from "@/lib/fiscal-2044/preparer-micro";
import { CASES_2042, millesime2044 } from "@/lib/fiscal-2044/lignes";
import { aujourdhuiParis, moisEnFrancais } from "@/lib/ged";
import { MARQUE } from "@/lib/marque";
import { baseEspace } from "@/lib/racine-espace";
import { normaliserQualiteBailleur } from "@/lib/qualite-bailleur";
import { couvertureBancaire, type EtatRapprochement } from "@/lib/rapprochement-bancaire";
import { eurosEntiers } from "@/lib/reperes-fiscaux";
import { Reports2044 } from "./reports";

export const metadata = { title: `Mon dossier annuel — ${MARQUE.nom}` };

export default async function PageDossier2044({ params, searchParams }: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ annee?: string; operations?: string; situation?: string }>;
}) {
  const { orgId } = await params;
  const { supabase, estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || role !== "proprietaire_direct" || traverseeLectureSeule) notFound();
  const base = baseEspace(orgId, estProprietaire);
  const recherche = await searchParams;
  const aujourdhui = aujourdhuiParis();
  const courante = Number(aujourdhui.slice(0, 4));
  const annee = lireAnneeExercice(recherche.annee) ?? courante - 1;
  const millesime = millesime2044(annee);
  const enCours = annee >= courante;
  const disponible = !enCours && Boolean(millesime?.verifie);
  const choix = [...new Set([courante, courante - 1, courante - 2, courante - 3, annee])].sort((a, b) => b - a);
  const confirme = recherche.operations === "oui" && recherche.situation === "oui";
  const fiscal = `${base}/comptabilite/fiscal`;
  const moisTermines = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, "0")}-01`)
    .filter(mois => mois.slice(0, 7) < aujourdhui.slice(0, 7));
  const [verification, micro] = await Promise.all([
    moisTermines.length ? supabase.rpc("etats_rapprochements_bancaires", { p_org: orgId, p_annee: annee }) : null,
    disponible ? preparerMicroFoncier(supabase, orgId, annee) : null,
  ]);
  const preparation = disponible && !micro ? await preparerFiche2044(supabase, orgId, annee) : null;
  const couverture = verification?.data ? couvertureBancaire(annee, verification.data as EtatRapprochement[]) : null;
  const moisARevoir = new Set([...(couverture?.aFaire ?? []), ...(couverture?.aRevoir ?? []), ...(couverture?.ruptures ?? [])]);
  const nbMoisControles = moisTermines.filter(mois => !moisARevoir.has(mois)).length;
  const raisonBancaire = !moisTermines.length ? "Le contrôle commence après le premier mois terminé."
    : !couverture ? "Le contrôle des relevés n’a pas pu être lu."
    : nbMoisControles < moisTermines.length
      ? "Il reste des mois à contrôler ou des soldes à vérifier." : null;
  let raisonFiscale: string | null = micro && "erreur" in micro ? micro.erreur : null;
  if (preparation) {
    if ("erreur" in preparation) raisonFiscale = preparation.erreur;
    else if (preparation.detenteurs.length !== 1 || normaliserQualiteBailleur(preparation.detenteurs[0].qualite) !== "Personne physique"
        || preparation.recap.ventile || preparation.recap.meuble.nbEcritures > 0
        || preparation.fiche.colonnes.some(c => c.bien.indivision)) {
      raisonFiscale = "Ce dossier couvre la location nue au réel d’un propriétaire en nom propre, en pleine propriété. Pour cette situation, poursuivez depuis le récapitulatif fiscal.";
    } else if (preparation.fiche.colonnesSans222.length > 0 || preparation.fiche.colonnes.length === 0) {
      raisonFiscale = "Vérifiez les locaux à déclarer et complétez le forfait de frais de gestion avant de reporter les montants.";
    }
  }
  const fiche = preparation && !("erreur" in preparation) && !raisonFiscale && !raisonBancaire && confirme
    ? preparation.fiche : null;
  const revenuMicro = micro && !("erreur" in micro) && !raisonBancaire && confirme ? micro.montant : null;
  const etatDeclaration = enCours ? "Formulaire à venir" : !disponible ? "Formulaire à vérifier"
    : fiche || revenuMicro !== null ? "Montants à reporter"
    : raisonBancaire || raisonFiscale ? "Contrôles à terminer" : "À confirmer";
  const alertes = preparation && "erreur" in preparation ? preparation.alertes ?? [] : [];
  const piecesAQualifier = preparation && "erreur" in preparation ? preparation.piecesAQualifier ?? 0 : 0;
  const etapes = [
    { ancre: "releves", titre: "Relevés bancaires", etat: couverture
      ? `${nbMoisControles} / ${moisTermines.length} mois terminés contrôlés` : raisonBancaire },
    { ancre: "pieces", titre: "Pièces et revenus", etat: piecesAQualifier > 0
      ? `${piecesAQualifier} pièce${piecesAQualifier > 1 ? "s" : ""} à qualifier`
      : fiche || revenuMicro !== null ? "Vérifiés" : raisonFiscale ? "À compléter" : "À vérifier" },
    { ancre: "declaration", titre: "Déclaration", etat: etatDeclaration },
  ];

  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 p-4 sm:p-7">
      <header>
        <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/loyers?annee=${annee}#declaration`}>← Finances</Link>
        <div className="entete-page"><TitreEcran rubrique="finances">Mon dossier annuel</TitreEcran></div>
        <p className="text-sm text-muted-foreground">Location nue en nom propre. Suivez les contrôles de l’année jusqu’aux montants à reporter sur impots.gouv.fr.</p>
      </header>
      <form className="loc-carte flex flex-wrap items-end gap-3" method="get">
        <label className="grid gap-1 text-sm">Année des revenus
          <select className="min-h-11 rounded-lg border border-input bg-background px-3" name="annee" defaultValue={annee}>
            {choix.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <button type="submit" className="btn-secondaire min-h-11">Afficher le dossier</button>
      </form>

      <nav aria-label="Étapes du dossier annuel">
        <ul className="grid gap-3 sm:grid-cols-3">
          {etapes.map(etape => <li key={etape.ancre}>
            <a href={`#${etape.ancre}`} className="loc-carte block h-full space-y-1 hover:border-primary focus-visible:outline-2 focus-visible:outline-primary">
              <span className="block font-semibold underline underline-offset-4">{etape.titre}</span>
              <span className="block text-sm text-muted-foreground">{etape.etat}</span>
            </a>
          </li>)}
        </ul>
      </nav>

      <section id="releves" className="loc-carte scroll-mt-24 space-y-2" aria-labelledby="titre-pointage-annuel">
        <h2 id="titre-pointage-annuel" className="text-lg font-semibold">Contrôler les relevés</h2>
        <p className="text-sm" role="status">{raisonBancaire ?? (enCours
          ? "Tous les mois terminés sont contrôlés et les soldes se suivent."
          : "Les douze mois ont été contrôlés et les soldes se suivent.")}</p>
        {couverture && <ul className="grid gap-x-4 sm:grid-cols-2">
          {moisTermines.map(mois => {
            const statut = couverture.ruptures.includes(mois) ? "solde de début à vérifier"
              : couverture.aRevoir.includes(mois) ? "journal modifié"
              : couverture.aFaire.includes(mois) ? "à contrôler" : "contrôlé";
            return <li key={mois}><Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite/rapprochement?mois=${mois.slice(0, 7)}`}>
              {moisEnFrancais(mois)} · {statut}
            </Link></li>;
          })}
        </ul>}
        {couverture && couverture.ecrituresHorsReleve > 0 && <p className="text-sm">Écritures expliquées hors du relevé principal : {couverture.ecrituresHorsReleve}. Conservez leurs autres relevés ou justificatifs.</p>}
        {couverture && couverture.mouvementsHorsJournal > 0 && <p className="text-sm">Mouvements bancaires expliqués hors du journal : {couverture.mouvementsHorsJournal}. Vérifiez les motifs dans les mois concernés.</p>}
      </section>
      <section id="pieces" className="loc-carte scroll-mt-24 space-y-3" aria-labelledby="titre-pieces-annuel">
        <h2 id="titre-pieces-annuel" className="text-lg font-semibold">Vérifier les pièces et la situation fiscale</h2>
        {raisonFiscale && <p className="text-sm" role="status">{raisonFiscale}</p>}
        {alertes.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm">{alertes.slice(0, 5).map(alerte => <li key={alerte}>{alerte}</li>)}</ul>}
        <div className="flex flex-wrap gap-x-5">
          <Link className="lien-discret inline-flex min-h-11 items-center" href={`${fiscal}?annee=${annee}${piecesAQualifier > 0 ? "#qualification-fiscale" : ""}`}>Ouvrir les rubriques et leurs justificatifs</Link>
          <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite`}>Ouvrir le livre recettes-dépenses</Link>
        </div>
      </section>

      <div id="declaration" className="scroll-mt-24 space-y-5">
        {(!fiche && revenuMicro === null) && <section className="loc-carte space-y-3" aria-labelledby="titre-declaration">
          <h2 id="titre-declaration" className="text-lg font-semibold">{micro ? "Dossier micro-foncier" : "Dossier de déclaration 2044"}</h2>
          {!disponible ? <p role="status" className="text-sm">{enCours
            ? "Les montants à reporter seront proposés après la fin de l’année et la vérification du formulaire."
            : "Le formulaire officiel de cette année reste à vérifier."}</p>
            : (raisonBancaire || raisonFiscale) ? <p className="text-sm">Terminez les contrôles ci-dessus pour afficher les montants à reporter.</p>
            : <form method="get" className="space-y-3">
            <input type="hidden" name="annee" value={annee} />
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" required name="operations" value="oui" />
              <span>{micro
                ? "J’ai vérifié tous les revenus fonciers bruts de l’année, y compris les encaissements hors du relevé principal et ceux de l’ensemble de mon foyer fiscal."
                : "J’ai vérifié tous les loyers encaissés et les dépenses payées de l’année, y compris les opérations hors du relevé principal. J’ai vérifié les intérêts, les pièces et les rubriques à compléter."}</span></label>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" required name="situation" value="oui" />
              <span>{micro
                ? "La notice confirme mon éligibilité au micro-foncier, y compris au regard des options au réel, des dispositifs particuliers et des revenus du foyer. Le dossier contient toutes mes recettes foncières et je n’ai ni parts de sociétés à déclarer ni déficit antérieur à reporter."
                : "Le dossier couvre tous mes revenus fonciers de l’année. Je n’ai ni parts de sociétés à déclarer ni opération relevant d’un régime spécial ou de la 2044 spéciale."}</span></label>
            <button type="submit" className="btn-or min-h-11">Afficher les montants à reporter</button>
          </form>}
        </section>}

        {fiche && <section className="loc-carte space-y-3" aria-labelledby="titre-report">
          <h2 id="titre-report" className="text-lg font-semibold">Reporter sur impots.gouv.fr</h2>
          <p className="text-sm text-muted-foreground">Saisissez d’abord les rubriques par immeuble dans l’annexe 2044, puis vérifiez le résultat reporté sur la 2042.</p>
          <a className="btn-secondaire inline-flex min-h-11 items-center" href={`${fiscal}/fiche-2044?annee=${annee}`}>Télécharger le détail par immeuble (PDF)</a>
          <dl className="divide-y divide-border">
            {Object.entries(fiche.cases2042).filter(([, montant]) => montant !== null && montant !== 0).map(([code, montant]) => (
              <div className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={code}>
                <dt>{code} — {CASES_2042[code as keyof typeof CASES_2042]}</dt>
                <dd className="font-semibold">{eurosEntiers(Number(montant))}</dd>
              </div>
            ))}
          </dl>
          {fiche.l420 === 0 && <p className="text-sm">Le résultat foncier calculé est de 0 €. Vérifiez que l’annexe est intégralement renseignée.</p>}
          {fiche.deficit && <p className="text-sm">Avant de reporter le déficit, vérifiez dans la notice les conditions de maintien en location et d’imputation.</p>}
          <a className="lien-discret inline-flex min-h-11 items-center" href="https://www.impots.gouv.fr/formulaire/2044/declaration-des-revenus-fonciers">Consulter le formulaire et la notice</a>
        </section>}
        {fiche && <Reports2044 annee={annee} resultat={fiche.l420} deficit={fiche.cases2042["4BB"] ?? 0} />}
        {revenuMicro !== null && <section className="loc-carte space-y-3" aria-labelledby="titre-report">
          <p className="text-sm font-medium">Dossier micro-foncier</p>
          <h2 id="titre-report" className="text-lg font-semibold">Reporter sur impots.gouv.fr</h2>
          <p className="text-sm text-muted-foreground">Saisissez les revenus bruts dans la déclaration 2042. L’administration applique l’abattement.</p>
          <dl className="flex flex-wrap justify-between gap-2 text-sm"><dt>4BE — Recettes brutes</dt><dd className="font-semibold">{eurosEntiers(revenuMicro)}</dd></dl>
          <a className="lien-discret inline-flex min-h-11 items-center"
            href="https://www.impots.gouv.fr/particulier/questions/je-mets-en-location-un-logement-vide-comment-declarer-les-loyers-percus">Consulter les conditions du micro-foncier</a>
        </section>}
      </div>
    </main>
  );
}
