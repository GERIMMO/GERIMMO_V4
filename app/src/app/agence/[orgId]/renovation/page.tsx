import { InfoContextuelle } from "@/components/info-contextuelle";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis, eur } from "@/lib/ged";
import { baseEspace } from "@/lib/racine-espace";
import { formaterDateFr } from "@/lib/documents/gabarit";
import { VerificationDpe } from "@/components/renovation/verification-dpe";
import { lireParcRenovation, seuilDesBaux, type LogementRenovation } from "@/lib/renovation/lecture";
import { DEFICIT_FONCIER, ECO_PTZ, FRANCE_RENOV, LIBELLES_CATEGORIE, LIBELLES_ECO_PTZ, MA_PRIME_RENOV_AMPLEUR, SOURCES, type Source } from "@/lib/renovation/parametres";
import { saisieDepuisRecherche, simuler, type Simulation } from "@/lib/renovation/simulation";
import { dpeDepartDeficitFoncier, type Reponse } from "@/lib/renovation/regles";
import { limiteGerimmoBailAncien } from "@/lib/refus-revision-dpe";
import { MARQUE } from "@/lib/marque";
import { nombreAffiche } from "@/lib/nombre-affiche";

export const metadata = { title: `Rénovation et aides — ${MARQUE.nom}` };

/**
 * RÉNOVATION ÉNERGÉTIQUE ET AIDES — chantier du 29/11/2026, en local (« commence les aides rénovation »).
 *
 * À partir du DPE enregistré de chaque logement : ce qui change pour le louer (décence, gel du loyer, validité du DPE) et les
 * aides publiques à étudier, avec un simulateur de plafonds et de taux. Gerimmo informe à partir de textes officiels lus le
 * 29/11/2026 ; il ne dépose aucun dossier et ne promet aucun montant. Règles et sources : wiki « Rénovation énergétique et aides ».
 */
export default async function PageRenovation({ params, searchParams }: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgId } = await params;
  const recherche = await searchParams;
  const { supabase, estProprietaire } = await verifierAccesEspace(orgId);
  if (!estProprietaire) notFound();
  const base = baseEspace(orgId, estProprietaire);
  const jour = aujourdhuiParis();
  const parc = await lireParcRenovation(supabase, orgId, jour);
  const saisie = saisieDepuisRecherche(recherche);
  // Lien « Vérifier ce DPE auprès de l'ADEME » d'une carte : le numéro enregistré et son logement préremplissent le formulaire.
  // Lus de l'adresse, donc validés : un numéro au format de l'ADEME, un logement de la liste affichée ; sinon rien.
  const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const c = (cents: number) => eur(cents / 100);
  const date = (iso: string) => formaterDateFr(iso);

  const titre = <header>
    <Link href={`${base}/loyers`} className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:underline">← Finances</Link>
    <div className="entete-page"><div><TitreEcran rubrique="finances">Rénovation et aides</TitreEcran>
      <p>Consultez les effets du diagnostic énergétique sur la location de chaque logement.</p></div></div>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          À partir du diagnostic de performance énergétique (DPE) de chaque logement : ce qui change pour le louer, et les aides
          publiques à étudier avant des travaux. {MARQUE.nom} vous informe à partir des textes officiels lus le {date(SOURCES.decence.lu)} ;
          il ne dépose aucun dossier et ne promet aucun montant.
        </p>
      </details>
  </header>;

  if ("erreur" in parc) return <main className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:p-7">{titre}<p role="alert" className="err">{parc.erreur}</p></main>;

  // Relecture du 29/11 : la simulation porte sur le logement choisi ; ce qu'il ne remplit pas (outre-mer, logement trop récent…)
  // écarte la prime au lieu de laisser le simulateur chiffrer ce que sa carte refuse.
  const logement = parc.logements.find(l => l.lotId === saisie.logement) ?? null;
  // Relecture du 29/11 : l'adresse ne porte que le logement ; le numéro prérempli est celui qui est GARDÉ avec son DPE (jamais
  // un numéro venu de l'adresse).
  const prepare = parc.logements.find(l => l.lotId === un(recherche.lotDpe) && l.dpe?.numero) ?? null;
  const dpeInitial = { numero: prepare?.dpe?.numero ?? "", logement: prepare?.lotId ?? "" };
  const suiteDpe = prepare ? `&lotDpe=${prepare.lotId}` : "";
  const exclusions = logement ? logement.maPrimeRenov.criteres.filter(k => k.reponse === "non" && !k.libelle.startsWith("Classe E, F ou G")).map(k => k.detail ? `${k.libelle.toLowerCase()} (${k.detail.replace(/\.$/, "")})` : k.libelle.toLowerCase()) : [];
  const lecture = simuler(saisie, exclusions);

  const sansDpe = parc.logements.filter(l => !l.dpe && l.baux.length === 0 && l.autresBaux === 0);

  return <main className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-7">
    {titre}

    <section aria-labelledby="titre-logements" className="space-y-3">
      <h2 id="titre-logements" className="text-lg font-semibold">Vos logements</h2>
      {parc.logements.length === 0 && <p className="loc-carte text-sm">Aucun logement n’est encore enregistré dans cet espace.</p>}
      {/* Les logements sans DPE demandent tous le même geste : une seule carte, la consigne dite une fois (30/12/2026). */}
      {sansDpe.length > 1 && <div className="loc-carte space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-medium">{sansDpe.length} logements sans DPE enregistré</h3>
        </div>
        <p className="text-sm">Enregistrez le DPE de chaque logement pour connaître ses échéances et les aides à étudier.</p>
        <ul className="grid gap-x-6 sm:grid-cols-2">
          {sansDpe.map(l => <li key={l.lotId}><Link className="lien-discret inline-flex min-h-11 items-center text-sm" href={`${base}/parc/${l.bienId}/lots/${l.lotId}`}>{l.nom} →</Link></li>)}
        </ul>
      </div>}
      <ul className="space-y-3">
        {(sansDpe.length > 1 ? parc.logements.filter(l => !sansDpe.includes(l)) : parc.logements).map(l => <li key={l.lotId} className="loc-carte space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-medium">{l.nom}</h3>
            <span className="text-sm">{l.dpe?.classe ? <>Classe <strong>{l.dpe.classe}</strong></> : l.dpe ? "DPE sans classe enregistrée" : "DPE non enregistré"}</span>
          </div>
          <Logement l={l} date={date} jour={jour} />
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/parc/${l.bienId}/lots/${l.lotId}`}>Ouvrir le logement et son DPE →</Link>
            {l.dpe?.numero && <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/renovation?lotDpe=${l.lotId}#verifier-dpe`}>Préparer la vérification de ce DPE auprès de l’ADEME ↓</Link>}
            {l.dpe?.classe && <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/renovation?logement=${l.lotId}&avant=${l.dpe.classe}${suiteDpe}#simulateur`}>Simuler des travaux pour ce logement →</Link>}
          </p>
        </li>)}
      </ul>
    </section>

    <section id="simulateur" aria-labelledby="titre-simulateur" className="loc-carte space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-x-1">
          <h2 id="titre-simulateur" className="text-lg font-semibold">Simuler des travaux</h2>
          <InfoContextuelle libelle="Comment lire cette simulation ?">
            Le calcul applique les plafonds et taux des fiches officielles. La simulation n’enregistre aucune donnée.
          </InfoContextuelle>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">Reprenez les montants de votre devis.</p>
        {logement && <p className="mt-1 text-sm">Simulation pour <strong>{logement.nom}</strong>. <Link className="lien-discret" href={`${base}/renovation#simulateur`}>Simuler sans logement précis</Link></p>}
      </div>
      {/* `key` : essai navigateur du 29/11 — arrivé par le lien « Simuler des travaux pour ce logement » (navigation sans
          rechargement), le formulaire gardait ses anciens champs ; il est remonté quand l'adresse change. */}
      <form key={JSON.stringify(saisie)} method="get" action={`${base}/renovation#simulateur`} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="calcul" value="1" />
        {/* La vérification préparée par le lien d'une carte survit au calcul (relecture du 29/11 : le formulaire se vidait). */}
        {prepare && <input type="hidden" name="lotDpe" value={prepare.lotId} />}
        {logement && <input type="hidden" name="logement" value={logement.lotId} />}
        <label className="text-sm">Classe du DPE avant les travaux
          <select name="avant" defaultValue={saisie.avant ?? ""} required className={champ}><option value="">Choisir</option>{["A", "B", "C", "D", "E", "F", "G"].map(x => <option key={x} value={x}>{x}</option>)}</select>
        </label>
        <label className="text-sm">Classe visée après les travaux
          <select name="apres" defaultValue={saisie.apres ?? ""} required className={champ}><option value="">Choisir</option>{["A", "B", "C", "D", "E", "F", "G"].map(x => <option key={x} value={x}>{x}</option>)}</select>
        </label>
        <label className="text-sm">Montant des travaux hors taxes (€)
          <input name="ht" inputMode="decimal" defaultValue={saisie.ht ?? ""} required autoComplete="off" className={champ} />
        </label>
        <label className="text-sm">Montant toutes taxes comprises (€)
          <input name="ttc" inputMode="decimal" defaultValue={saisie.ttc ?? ""} required autoComplete="off" className={champ} />
        </label>
        <label className="text-sm">Revenus de votre foyer (catégorie MaPrimeRénov’)
          <select name="revenus" defaultValue={saisie.revenus ?? ""} required className={champ}><option value="">Choisir</option>{Object.entries(LIBELLES_CATEGORIE).map(([v, lib]) => <option key={v} value={v}>{lib}</option>)}</select>
          <span className="mt-1 block text-xs text-muted-foreground">Ce sont vos revenus de bailleur qui comptent. <a className="underline" href={SOURCES.maPrimeRenov.url} target="_blank" rel="noreferrer">Trouver ma catégorie (barème officiel)</a>.</span>
        </label>
        <label className="text-sm">Nature des travaux (éco-prêt à taux zéro)
          <select name="pret" defaultValue={saisie.pret ?? ""} required className={champ}><option value="">Choisir</option>{Object.entries(LIBELLES_ECO_PTZ).map(([v, lib]) => <option key={v} value={v}>{lib}</option>)}</select>
        </label>
        <div className="sm:col-span-2"><button type="submit" className="btn-or inline-flex min-h-11 items-center">Calculer</button></div>
      </form>
      {lecture.etat === "erreur" && <p role="alert" className="err">{lecture.message}</p>}
      {lecture.etat === "ok" && <Resultat s={lecture.simulation} c={c} date={date} societe={parc.bailleur === "societe"} />}
    </section>

    <section id="verifier-dpe" aria-labelledby="titre-verifier" className="loc-carte space-y-3">
      <div>
        <h2 id="titre-verifier" className="text-lg font-semibold">Vérifier un DPE auprès de l’ADEME</h2>
        <div>
          <p className="text-sm">Vérifiez la classe et les dates du diagnostic à partir de son numéro officiel.</p>
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
            <p className="mt-1 text-sm text-muted-foreground">Retrouvez la classe et les dates officielles d’un DPE à partir de son numéro, et comparez-les à ce que vous avez enregistré. Les DPE réalisés avant juillet 2021 n’y figurent pas : ils ne sont plus valables. L’ADEME met ses données à jour chaque semaine : un DPE tout récent peut ne pas y être encore.</p>
          </details>
        </div>
      </div>
      {/* `key` : le lien d'une carte change l'adresse ; le formulaire se remonte avec le numéro et le logement préremplis. */}
      <VerificationDpe key={`verification-${dpeInitial.logement}`} orgId={orgId} base={base} initial={dpeInitial} logements={parc.logements.map(l => ({ id: l.lotId, nom: l.nom, bienId: l.bienId }))} />
    </section>

    <section aria-labelledby="titre-autres" className="loc-carte space-y-2">
      <h2 id="titre-autres" className="text-lg font-semibold">À connaître aussi</h2>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li><strong>TVA à 5,5 %</strong>, en métropole, sur certains travaux de rénovation énergétique d’un logement achevé depuis plus de 2 ans ; les chaudières pouvant utiliser une énergie fossile en sont exclues. Taux outre-mer non vérifié. <Reference s={SOURCES.tva} /></li>
        <li><strong>Certificats d’économies d’énergie (CEE)</strong> : une prime versée par les fournisseurs d’énergie, à accepter avant de signer le devis ; son montant dépend de chaque fournisseur. Accès du bailleur à vérifier avec France Rénov’ ; pour une rénovation d’ampleur aidée, c’est l’Anah qui s’en charge. <Reference s={SOURCES.cee} /></li>
        <li><strong>Aides locales</strong> : certaines collectivités ajoutent leurs propres aides. France Rénov’ vous les indique.</li>
      </ul>
      <p className="text-sm">Le point d’entrée officiel est <a className="underline" href={FRANCE_RENOV.url} target="_blank" rel="noreferrer">France Rénov’</a>, au {FRANCE_RENOV.telephone} (service public gratuit).</p>
    </section>

    <details className="loc-carte space-y-2">
      <summary className="min-h-11 cursor-pointer font-medium">Sources et limites de cette aide</summary>
      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        {Object.values(SOURCES).map(s => <li key={s.url}><a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.texte}</a>, lu le {date(s.lu)}.</li>)}
      </ul>
      <p className="text-xs text-muted-foreground">Un projet de loi sur le logement est en discussion au Parlement ; le droit en vigueur n’a pas changé au {date(SOURCES.decence.lu)}. Ces règles peuvent évoluer : vérifiez-les avant de vous engager. {MARQUE.nom} ne donne pas de conseil fiscal ou juridique personnalisé.</p>
    </details>
  </main>;
}

const champ = "mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3";
const LIBELLE_REPONSE: Record<Reponse, string> = { oui: "oui", non: "non", a_verifier: "à vérifier" };

function Reference({ s }: { s: Source }) {
  return <a className="underline text-muted-foreground" href={s.url} target="_blank" rel="noreferrer">Source</a>;
}

function Logement({ l, date, jour }: { l: LogementRenovation; date: (iso: string) => string; jour: string }) {
  const lignes: React.ReactNode[] = [];
  const seuil = seuilDesBaux(l);
  // Tous les baux en cours sont-ils situés par rapport à l'échéance ? Sinon la phrase générale reste (relecture du 29/11 : elle
  // disparaissait dès qu'un bail existait, même étudiant, sans terme calculé ou illisible).
  const bauxSitues = l.baux.length > 0 && l.autresBaux === 0 && l.baux.every(b => b.situation.etat === "concerne" || b.situation.etat === "a_la_reconduction");
  if (!l.dpe) lignes.push(<>Enregistrez le DPE de ce logement pour connaître ses échéances et les aides à étudier.</>);
  else {
    const v = l.dpe.validite;
    if (v.valable === false && v.ancien) lignes.push(<><strong>DPE plus valable</strong> : établi le {date(l.dpe.realiseLe)}, il ne l’était que jusqu’au {date(v.valableJusquAu!)}. Les DPE réalisés avant le 1er juillet 2021 ont une durée de validité réduite, quelle que soit la date inscrite sur le rapport. Un nouveau DPE est nécessaire. <Reference s={SOURCES.dpe} /></>);
    else if (v.valable === false) lignes.push(<><strong>DPE plus valable</strong> : établi le {date(l.dpe.realiseLe)}, il ne l’était que jusqu’au {date(v.valableJusquAu!)} (dix ans au plus).</>);
    else if (v.valable) lignes.push(<>DPE établi le {date(l.dpe.realiseLe)}, valable jusqu’au {date(v.valableJusquAu!)}.</>);
    else lignes.push(<>DPE établi le {date(l.dpe.realiseLe)} ; date d’expiration non enregistrée.</>);
  }
  if (l.dpe?.numero) lignes.push(<>Numéro du DPE : {l.dpe.numero}.</>);
  if (l.dpe && !l.dpe.classe) lignes.push(<>Indiquez la classe (A à G) de ce DPE sur la fiche du logement.</>);
  if (l.dpe && l.dpe.autresClasses.length > 0) lignes.push(<><strong>Plusieurs DPE sont en vigueur</strong> pour ce logement (autre{l.dpe.autresClasses.length > 1 ? "s" : ""} classe{l.dpe.autresClasses.length > 1 ? "s" : ""} : {l.dpe.autresClasses.join(", ")}). Cette page retient le plus récent par date d’établissement ; archivez celui qui ne vaut plus sur la fiche du logement.</>);
  if (l.dpe?.classe && !l.territoire) lignes.push(<>Code postal du bien à vérifier : le calendrier applicable n’a pas pu être déterminé.</>);
  if (l.decence?.etat === "interdit") lignes.push(<><strong>Location :</strong> depuis le {date(l.decence.depuis)}, un logement classé {l.dpe!.classe} ne peut plus faire l’objet d’un bail signé, renouvelé ou reconduit tacitement.{!bauxSitues ? " Si le bail a été signé, renouvelé ou reconduit depuis cette date, le logement est déjà concerné ; pour un bail plus ancien, l’effet avant son renouvellement est à vérifier avec un professionnel du droit." : ""} <Reference s={SOURCES.decence} /></>);
  if (l.decence?.etat === "echeance") lignes.push(<><strong>Location :</strong> à partir du {date(l.decence.le)} (dans {nombreAffiche(l.decence.jours)} jours), un logement classé {l.dpe!.classe} ne pourra plus faire l’objet d’un bail signé, renouvelé ou reconduit tacitement. <Reference s={SOURCES.decence} /></>);
  // Les baux en cours, lus avec leurs propres dates (29/11) : le calendrier se lit à partir de la date du bail. La reconduction
  // est une déduction de la durée légale : l'écran le dit (relecture indépendante du 29/11). Réponse du juriste du 30/11
  // (point 1 c) : « ce bail a été reconduit » était trop affirmatif quand Gerimmo ne connaît que le début du bail et applique
  // la durée légale ; la date est donc dite « estimée » et « à confirmer » (contrat, avenants, congé).
  const futur = l.decence?.etat === "echeance";
  for (const b of l.baux) {
    const e = b.situation;
    const debut = b.debut ? <> {b.debut > jour ? "prenant effet" : "commencé"} le {date(b.debut)}</> : null;
    const tete = <><strong>Bail en cours</strong>{b.etudiant ? " (étudiant, neuf mois)" : ""}{debut}</>;
    if (e.etat === "concerne" && e.motif === "debut" && e.signature) lignes.push(<>{tete}, signé le {date(e.signature)} : daté d’après le {date(seuil!)}, ce logement {futur ? "sera" : "est déjà"} concerné par cette règle.</>);
    else if (e.etat === "concerne" && e.motif === "debut") lignes.push(<>{tete}. S’il a été signé à compter du {date(seuil!)}, ce logement {futur ? "sera" : "est déjà"} concerné par cette règle ; sa date de signature n’est pas enregistrée dans {MARQUE.nom}.</>);
    else if (e.etat === "concerne") lignes.push(<>{tete} : d’après sa date de début et la durée légale de ce type de bail, il aurait été reconduit le {date(e.depuis)}. Cette date est une estimation, à confirmer au regard du contrat, de ses avenants et d’un éventuel congé. Si elle est confirmée, ce logement est concerné par cette règle depuis cette date.</>);
    else if (e.etat === "a_la_reconduction" && futur) lignes.push(<>{tete} : d’après sa date de début et la durée légale de ce type de bail, sa première reconduction à compter du {date(seuil!)} est estimée au {date(e.reconduction)} (à confirmer au regard du contrat, de ses avenants et d’un éventuel congé). La règle s’appliquerait à ce bail à compter de cette reconduction ; avant, l’effet est à vérifier avec un professionnel du droit.</>);
    else if (e.etat === "a_la_reconduction") lignes.push(<>{tete}{b.signature && b.debut && b.debut >= seuil! ? <>, signé le {date(b.signature)}, avant le {date(seuil!)}</> : null} : d’après sa date de début et la durée légale de ce type de bail, son terme est estimé au {date(e.terme)} (à confirmer au regard du contrat, de ses avenants et d’un éventuel congé). S’il est reconduit, ce sera le {date(e.reconduction)}, et ce logement sera alors concerné. D’ici là, l’effet sur ce bail est à vérifier avec un professionnel du droit.</>);
    else if (e.etat === "sans_reconduction" && e.echu) lignes.push(<>{tete} : son terme, le {date(e.terme)}, est passé, et un bail étudiant de neuf mois ne se reconduit pas. Mettez sa fiche à jour.</>);
    else if (e.etat === "sans_reconduction") lignes.push(<>{tete} : il prend fin le {date(e.terme)}, sans reconduction.</>);
    else if (e.etat === "indisponible") lignes.push(<>{tete} : son terme n’a pas pu être lu. Rechargez la page dans un instant.</>);
    else lignes.push(<>{tete} : {MARQUE.nom} ne calcule pas son terme (durée réduite ou date de début absente). Reportez-vous au contrat.</>);
  }
  if (l.autresBaux > 0) lignes.push(<>{l.autresBaux > 1 ? `${l.autresBaux} autres baux en cours, plus anciens,` : "1 autre bail en cours, plus ancien,"} pour ce logement : ouvrez sa fiche.</>);
  if (l.decence?.etat === "sans_echeance") lignes.push(<><strong>Location :</strong> aucune échéance prévue par la loi pour la classe {l.dpe!.classe}{l.territoire === "outre_mer" ? " en outre-mer" : ""}.</>);
  if (l.gelLoyersDepuis) lignes.push(<><strong>Gel du loyer :</strong> ni révision annuelle, ni hausse à la relocation ou au renouvellement, pour un bail signé, renouvelé ou reconduit depuis le {date(l.gelLoyersDepuis)}. Par prudence, {MARQUE.nom} refuse aujourd’hui la révision et la hausse du loyer de tout logement classé F ou G. {limiteGerimmoBailAncien("de la révision").replaceAll("'", "’")} <Reference s={SOURCES.gel} /></>);
  const aides: string[] = [];
  if (l.dpe?.classe) {
    if (l.maPrimeRenov.verdict !== "non") aides.push("MaPrimeRénov’ rénovation d’ampleur (sous conditions)");
    aides.push("éco-prêt à taux zéro");
    if (DEFICIT_FONCIER.classesAvant.includes(l.dpe.classe) && !l.meuble) {
      // Décret n° 2026-1062 : le DPE de départ doit être valide à une date comprise entre le 01/01/2026 et la veille des travaux.
      const depart = dpeDepartDeficitFoncier(l.dpe.validite);
      aides.push(depart === "perime_avant"
        ? `déficit foncier relevé à 21 400 € (location nue au réel) — le DPE enregistré n’était plus valide au ${date(DEFICIT_FONCIER.dpeDepartValideAPartirDu)} : il en faut un nouveau, établi avant les travaux`
        : depart === "a_verifier"
          ? "déficit foncier relevé à 21 400 € (location nue au réel ; validité du DPE de départ à vérifier)"
          : "déficit foncier relevé à 21 400 € (location nue au réel)");
    }
  }
  return <>
    <ul className="list-disc space-y-1 pl-5 text-sm">{lignes.map((x, i) => <li key={i}>{x}</li>)}</ul>
    {aides.length > 0 && <p className="text-sm"><strong>Aides à étudier :</strong> {aides.join(" ; ")}.</p>}
    {l.dpe?.classe && <details className="text-sm">
      <summary className="min-h-11 cursor-pointer text-muted-foreground">MaPrimeRénov’ rénovation d’ampleur : conditions une à une</summary>
      <ul className="mt-1 space-y-1">{l.maPrimeRenov.criteres.map(k => <li key={k.libelle}>{k.libelle} : <strong>{LIBELLE_REPONSE[k.reponse]}</strong>{k.detail ? ` — ${k.detail}` : ""}</li>)}</ul>
    </details>}
  </>;
}

function Resultat({ s, c, date, societe }: { s: Simulation; c: (cents: number) => string; date: (iso: string) => string; societe: boolean }) {
  const p = MA_PRIME_RENOV_AMPLEUR;
  return <div className="space-y-4 border-t border-border pt-4" role="status">
    <h3 className="font-medium">Résultat pour un passage de {s.avant} à {s.apres} ({s.gain} classe{s.gain > 1 ? "s" : ""} gagnée{s.gain > 1 ? "s" : ""})</h3>

    <div className="space-y-1 text-sm">
      <h4 className="font-medium">1. MaPrimeRénov’ rénovation d’ampleur</h4>
      {s.prime ? <>
        <p>Prime : au plus {Math.round(s.prime.taux * 100)} % de {c(s.prime.baseCents)} hors taxes{s.prime.baseCents < s.htCents ? ` (travaux retenus dans la limite de ${c(s.prime.plafondCents)})` : ""}, soit <strong className="montant">{c(s.prime.retenueCents)} au maximum</strong>, non garantis : seule l’Anah l’accorde, après un rendez-vous obligatoire avec France Rénov’ ({FRANCE_RENOV.telephone}).</p>
        {s.prime.ecretementCents !== null && s.prime.ecretementCents < s.prime.primeCents && <p>Le total des aides est limité à {c(s.prime.ecretementCents)} pour votre catégorie de revenus.</p>}
        <div>
          <p className="text-sm">Le montant de l’aide dépend du gain de classes énergétiques et du barème de l’Anah.</p>
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
            <p className="text-muted-foreground">Barème du {date(p.baremeDu)}, dans la limite du budget de l’Anah. Le gain de classes est celui que constate l’audit énergétique, pas celui que vous visez. Mon Accompagnateur Rénov’ est obligatoire, et les travaux ne commencent qu’après l’accusé de réception de l’Anah. Depuis le {date(p.baremeDu)}, pas de prime si une maison individuelle garde un chauffage au gaz. Engagements : logement loué en résidence principale pendant {p.dureeLocationAnnees} ans ; au plus {p.logementsMaxSurCinqAns} logements aidés sur 5 ans ; logement d’au moins {p.ancienneteMinimaleAnnees} ans ; métropole seulement.</p>
          </details>
        </div>
        {societe && <p className="text-muted-foreground">Un propriétaire de cet espace est une société : le décret ne vise que les personnes physiques. À confirmer avec France Rénov’.</p>}
      </> : <>
        <p>{s.motifSansPrime}</p>
        <p className="text-muted-foreground">Quelques équipements restent aidés « par geste » (certaines pompes à chaleur de chauffage, raccordement à un réseau de chaleur, dépose d’une cuve à fioul) : voir la fiche officielle.</p>
      </>}
      <p><Reference s={SOURCES.maPrimeRenov} /></p>
    </div>

    <div className="space-y-1 text-sm">
      <h4 className="font-medium">2. Éco-prêt à taux zéro</h4>
      <p>{s.prime ? "Reste à payer si la prime maximale est accordée" : "Reste à payer"} : <strong className="montant">{c(s.resteAPayerCents)}</strong>.</p>
      {s.motifSansPret ? <p>{s.motifSansPret}</p> : s.ecoPtz ? <p>Prêt sans intérêt possible jusqu’à <strong className="montant">{c(s.ecoPtz.montantCents)}</strong> (plafond de {c(s.ecoPtz.plafondCents)} pour « {LIBELLES_ECO_PTZ[s.pret].toLowerCase()} »), soit environ <strong className="montant">{c(s.ecoPtz.mensualiteCents)}</strong> par mois sur {s.ecoPtz.dureeMaxAnnees} ans au plus.</p> : <p>Aucun reste à payer : pas de prêt à prévoir.</p>}
      <div>
        <p className="text-sm">Une banque partenaire peut financer certains travaux, sans condition de ressources.</p>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
          <p className="text-muted-foreground">Sans condition de ressources, accordé par une banque partenaire, pour un logement achevé depuis plus de {ECO_PTZ.ancienneteMinimaleAnnees} ans, loué en résidence principale dans les {ECO_PTZ.locationDansLesMois} mois après les travaux. Offres de prêt émises jusqu’au {date(ECO_PTZ.offresJusquAu)}. Avec MaPrimeRénov’, le prêt couvre le reste à charge de la notification, dans la limite de {c(ECO_PTZ.cumulMaPrimeRenov.plafondCents)}, sur {ECO_PTZ.cumulMaPrimeRenov.dureeMaxAnnees} ans au plus.</p>
        </details>
      </div>
      <p><Reference s={SOURCES.ecoPtz} /></p>
    </div>

    <div className="space-y-1 text-sm">
      <h4 className="font-medium">3. Déficit foncier (location nue au régime réel)</h4>
      {s.deficit.eligible
        ? <div>
          <p className="text-sm">Le taux réduit s’applique aux travaux de rénovation énergétique éligibles.</p>
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
            <p>Passage de {s.avant} à {s.apres} : si tout le devis porte sur des travaux de rénovation énergétique éligibles, la part de votre déficit foncier imputable sur votre revenu global peut atteindre <strong className="montant">{c(s.deficit.limiteCents)}</strong> au lieu de {c(DEFICIT_FONCIER.limiteCents)}, pour l’année où les travaux sont payés.</p>
          </details>
        </div>
        : <p>La limite ordinaire de {c(DEFICIT_FONCIER.limiteCents)} s’applique : elle n’est relevée que pour des travaux faisant passer le logement de E, F ou G à A, B, C ou D.</p>}
      <div>
        <p className="text-sm">Vérifiez la date du diagnostic et les conditions d’éligibilité de vos travaux.</p>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
          <p className="text-muted-foreground">DPE de départ en cours de validité à une date comprise entre le {date(DEFICIT_FONCIER.dpeDepartValideAPartirDu)} et la veille des travaux. Travaux réalisés au plus tard le {date(DEFICIT_FONCIER.travauxRealisesJusquAu)} et payés au plus tard le {date(DEFICIT_FONCIER.depensesPayeesJusquAu)}, nouvelle classe justifiée par un DPE au plus tard le {date(DEFICIT_FONCIER.nouvelleClasseJustifieeJusquAu)}, logement loué jusqu’au 31 décembre de la troisième année suivante. C’est une option, exercée en inscrivant ces dépenses ligne 224 bis de la déclaration n° 2044. Ne concerne pas la location meublée. Information, pas un conseil fiscal : voyez votre comptable.</p>
        </details>
      </div>
      <p><Reference s={SOURCES.deficit} /></p>
    </div>
  </div>;
}
