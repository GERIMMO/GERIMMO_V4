import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { calculerAnnexesComptables } from "@/lib/annexes-comptables";
import { verifierAccesEspace } from "@/lib/espace";
import { exigerUuids } from "@/lib/identifiants";
import { lireAnnexesSimplifiees, lireRetraitements } from "@/lib/lecture-comptabilite-generale";
import { noticeLiasse } from "@/lib/millesimes-liasse";
import { baseEspace } from "@/lib/racine-espace";
import { FormulaireAnnexes } from "./formulaire";
import { nombreAffiche } from "@/lib/nombre-affiche";

export const metadata = { title: "Annexes fiscales 2033-E, F et G" };
const euros = { format: (n: number) => nombreAffiche(n, { style: "currency", currency: "EUR" }) };

export default async function PageAnnexes({ params }: { params: Promise<{ orgId: string; exerciceId: string }> }) {
  const { orgId, exerciceId } = await params;
  exigerUuids(orgId, exerciceId);
  const { supabase, role, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (traverseeLectureSeule || (role !== "admin_agence" && role !== "proprietaire_direct")) notFound();
  const base = `${baseEspace(orgId, estProprietaire)}/comptabilite/generale`;
  const { data: exercice, error } = await supabase.from("compta_exercices")
    .select("id,denomination,person_id,siren,regime,debut,fin,demarrage,clos_le")
    .eq("organization_id", orgId).eq("id", exerciceId).maybeSingle();
  if (!error && !exercice) notFound();
  const dossier = exercice ? await lireRetraitements(supabase, orgId, exercice) : null;
  const millesime = dossier?.millesime;
  const lecture = dossier?.valeur && millesime ? await lireAnnexesSimplifiees(supabase, orgId, exerciceId, millesime) : null;
  const annexes = lecture?.annexes;
  const calcule = annexes && millesime ? calculerAnnexesComptables(annexes, millesime) : null;
  const associes = calcule ? calcule.physiques.length + calcule.morales.length : 0;
  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 p-4 sm:p-7">
      <header>
        <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/${exerciceId}#etats`}>← Exercice et dossier fiscal</Link>
        <div className="entete-page"><TitreEcran rubrique="finances">Annexes de la liasse simplifiée</TitreEcran></div>
        {exercice && <p className="text-sm text-muted-foreground">{exercice.denomination} · Exercice clos en {exercice.fin.slice(0, 4)}{millesime ? ` · Millésime fiscal ${millesime}` : ""}</p>}
        {millesime && <a className="lien-discret inline-flex min-h-11 items-center" href={noticeLiasse(millesime)}>Consulter la notice DGFiP</a>}
      </header>
      {error || dossier?.erreur || lecture?.inaccessible ? <p className="err" role="alert">Impossible de lire le dossier fiscal. Rechargez la page.</p>
        : !lecture || !millesime ? <p className="loc-carte text-sm">Enregistrez d’abord le dossier fiscal simplifié d’un exercice clos entre 2023 et 2025.</p>
        : <>
          {lecture.erreur && <p className="err" role="alert">La dernière version est illisible. Reprenez les données des justificatifs et enregistrez une nouvelle version.</p>}
          {annexes && calcule && <section className="loc-carte space-y-3">
            <h2 className="text-lg font-semibold">Montants et éléments à reporter</h2>
            <p role="status" className="text-sm">Annexes enregistrées · version {lecture.version}</p>
            {annexes.cvae.mode === "neant" ? <p className="text-sm">2033-E · Néant confirmé.</p> : <dl className="space-y-2">
              {[...calcule.totaux, { code: "137", titre: "Valeur ajoutée produite", montant: calcule.valeurAjoutee }].map(l => (
                <div className="flex flex-wrap justify-between gap-2 text-sm" key={l.code}><dt>{l.code} · {l.titre}</dt><dd className="font-semibold">{euros.format(l.montant / 100)}</dd></div>
              ))}
            </dl>}
            {annexes.societe && <dl className="space-y-2 text-sm">
              <div><dt className="font-semibold">2033-F · Capital</dt><dd>Nombre de parts : {calcule.total}. Détentions d’au moins 10 % : {associes}.</dd></div>
              <div><dt className="font-semibold">2033-G · Participations</dt><dd>Nombre de participations à déclarer : {annexes.filiales.length}.</dd></div>
            </dl>}
            <a className="lien-discret inline-flex min-h-11 items-center" href={`${base}/export?exercice=${exerciceId}&format=dossier`}>Télécharger le dossier avec les annexes (CSV)</a>
          </section>}
          <FormulaireAnnexes key={lecture.version} orgId={orgId} exercice={exerciceId} version={lecture.version} annexes={lecture.annexes} estIS={exercice?.regime === "is"} millesime={millesime} />
        </>}
    </main>
  );
}
