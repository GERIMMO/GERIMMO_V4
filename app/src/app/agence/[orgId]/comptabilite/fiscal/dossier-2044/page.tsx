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

export const metadata = { title: `Dossier de déclaration des revenus fonciers — ${MARQUE.nom}` };

export default async function PageDossier2044({ params, searchParams }: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ annee?: string; operations?: string; situation?: string }>;
}) {
  const { orgId } = await params;
  const { supabase, estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || role !== "proprietaire_direct" || traverseeLectureSeule) notFound();
  const base = baseEspace(orgId, estProprietaire);
  const recherche = await searchParams;
  const courante = Number(aujourdhuiParis().slice(0, 4));
  const annee = lireAnneeExercice(recherche.annee) ?? courante - 1;
  const millesime = millesime2044(annee);
  const enCours = annee >= courante;
  const disponible = !enCours && Boolean(millesime?.verifie);
  const choix = [...new Set([courante, courante - 1, courante - 2, courante - 3, annee])].sort((a, b) => b - a);
  const confirme = recherche.operations === "oui" && recherche.situation === "oui";
  const fiscal = `${base}/comptabilite/fiscal`;
  const [verification, micro] = disponible ? await Promise.all([
    supabase.rpc("etats_rapprochements_bancaires", { p_org: orgId, p_annee: annee }),
    preparerMicroFoncier(supabase, orgId, annee),
  ]) : [null, null];
  const preparation = disponible && !micro ? await preparerFiche2044(supabase, orgId, annee) : null;
  const couverture = verification?.data ? couvertureBancaire(annee, verification.data as EtatRapprochement[]) : null;
  const raisonBancaire = !couverture ? "Le contrôle des relevés n’a pas pu être lu."
    : couverture.aFaire.length > 0 || couverture.aRevoir.length > 0 || couverture.ruptures.length > 0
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

  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 p-4 sm:p-7">
      <header>
        <Link className="lien-discret inline-flex min-h-11 items-center" href={`${fiscal}?annee=${annee}`}>← Récapitulatif fiscal</Link>
        <div className="entete-page"><TitreEcran rubrique="finances">{micro ? "Dossier micro-foncier" : "Dossier de déclaration 2044"}</TitreEcran></div>
        <p className="text-sm text-muted-foreground">Location nue en nom propre. Vérifiez le livre et les relevés avant de reporter les montants sur impots.gouv.fr.</p>
      </header>
      <form className="loc-carte flex flex-wrap items-end gap-3" method="get">
        <label className="grid gap-1 text-sm">Année des revenus
          <select className="min-h-11 rounded-lg border border-input bg-background px-3" name="annee" defaultValue={annee}>
            {choix.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <button type="submit" className="btn-secondaire min-h-11">Afficher le dossier</button>
      </form>

      {!disponible
        ? <p role="status" className="loc-carte text-sm">{enCours
          ? "Vous pouvez préparer vos écritures. Les montants à reporter seront proposés pour une année terminée et un formulaire vérifié."
          : "Le formulaire officiel de cette année reste à vérifier. Utilisez le récapitulatif pour avancer sur les pièces."}</p>
        : <>
          <section className="loc-carte space-y-2" aria-labelledby="titre-pointage-annuel">
            <h2 id="titre-pointage-annuel" className="text-lg font-semibold">Contrôler les relevés</h2>
            <p className="text-sm" role="status">{raisonBancaire ?? "Les douze mois ont été contrôlés et les soldes se suivent."}</p>
            {couverture && <ul className="grid gap-x-4 sm:grid-cols-2">
              {Array.from({ length: 12 }, (_, i) => {
                const mois = `${annee}-${String(i + 1).padStart(2, "0")}-01`;
                const statut = couverture.ruptures.includes(mois) ? "solde de début à vérifier"
                  : couverture.aRevoir.includes(mois) ? "journal modifié"
                  : couverture.aFaire.includes(mois) ? "à contrôler" : "contrôlé";
                return <li key={mois}><Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite/rapprochement?mois=${mois.slice(0, 7)}`}>
                  {moisEnFrancais(mois)} · {statut}
                </Link></li>;
              })}
            </ul>}
            {couverture && couverture.ecrituresHorsReleve > 0 && <p className="text-sm">Écritures expliquées hors du relevé principal : {couverture.ecrituresHorsReleve}. Conservez leurs autres relevés ou justificatifs.</p>}
          </section>
          <section className="loc-carte space-y-3" aria-labelledby="titre-pieces-annuel">
            <h2 id="titre-pieces-annuel" className="text-lg font-semibold">Vérifier les pièces et la situation fiscale</h2>
            {raisonFiscale && <p className="text-sm" role="status">{raisonFiscale}</p>}
            <Link className="lien-discret inline-flex min-h-11 items-center" href={`${fiscal}?annee=${annee}`}>Ouvrir les rubriques et leurs justificatifs</Link>
            {!raisonBancaire && !raisonFiscale && !fiche && revenuMicro === null && <form method="get" className="space-y-3">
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
          </section>
        </>}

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
        <h2 id="titre-report" className="text-lg font-semibold">Reporter sur impots.gouv.fr</h2>
        <p className="text-sm text-muted-foreground">Saisissez les revenus bruts dans la déclaration 2042. L’administration applique l’abattement.</p>
        <dl className="flex flex-wrap justify-between gap-2 text-sm"><dt>4BE — Recettes brutes</dt><dd className="font-semibold">{eurosEntiers(revenuMicro)}</dd></dl>
        <a className="lien-discret inline-flex min-h-11 items-center"
          href="https://www.impots.gouv.fr/particulier/questions/je-mets-en-location-un-logement-vide-comment-declarer-les-loyers-percus">Consulter les conditions du micro-foncier</a>
      </section>}
    </main>
  );
}
