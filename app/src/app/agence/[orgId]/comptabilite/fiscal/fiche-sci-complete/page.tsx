import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { verifierAccesEspace } from "@/lib/espace";
import { estUuid } from "@/lib/identifiants";
import { ANNEE_2072_C } from "@/lib/fiscal-2072/complete";
import { lireSociete2072C, proposerFoncier2072C } from "@/lib/fiscal-2072/lecture-complete";
import { baseEspace } from "@/lib/racine-espace";
import { lireDroitsFiche } from "@/socle/droits-fiche-sci";
import { Formulaire2072C } from "./formulaire";

export const metadata = { title: "Préparer une SCI en 2072-C" };

export default async function Page2072C({ params, searchParams }: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ entite?: string }>;
}) {
  const { orgId } = await params;
  const { entite } = await searchParams;
  const { supabase, role, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estUuid(entite) || role !== "proprietaire_direct" || !estProprietaire || traverseeLectureSeule) notFound();
  const societe = await lireSociete2072C(supabase, orgId, entite);
  if (!societe) notFound();
  const [propositions, droits] = await Promise.all([
    proposerFoncier2072C(supabase, orgId, entite, societe.lots),
    lireDroitsFiche(supabase, orgId, entite).catch(() => null),
  ]);
  const racine = `${baseEspace(orgId, estProprietaire)}/comptabilite/fiscal`;
  return <main className="mx-auto w-full max-w-4xl space-y-5 p-4 sm:p-7">
    <header>
      <Link href={`${racine}?annee=${ANNEE_2072_C}&entite=${entite}`} className="lien-discret inline-flex min-h-11 items-center">← Récapitulatif fiscal</Link>
      <div className="entete-page"><TitreEcran rubrique="finances">Déclaration SCI 2072-C</TitreEcran></div>
      <p className="text-sm text-muted-foreground">{societe.nom} · Revenus {ANNEE_2072_C} · Millésime 2026</p>
      <a className="lien-discret inline-flex min-h-11 items-center" href="https://www.impots.gouv.fr/sites/default/files/formulaires/2072-c-sd/2026/2072-c-sd_5358.pdf">Consulter la notice DGFiP</a>
    </header>
    {!droits ? (
      <div role="alert">
        <p>Les parts des associés sont indisponibles pour le moment.</p>
        <a className="lien-discret inline-flex min-h-11 items-center" href={`${racine}/fiche-sci-complete?entite=${entite}`}>Réessayer</a>
      </div>
    ) : droits.etat === "incoherent" ? (
      <div role="alert">
        <p>La répartition enregistrée pour {ANNEE_2072_C} est à vérifier avant de préparer la fiche.</p>
        <Link className="lien-discret inline-flex min-h-11 items-center"
          href={`${racine}?annee=${ANNEE_2072_C}&entite=${entite}#fiche-sci`}>Vérifier les parts des associés</Link>
      </div>
    ) : (
      <Formulaire2072C key={droits.etat === "verifie" ? droits.reference : entite}
        entite={entite} action={`${racine}/fiche-sci-complete/pdf`} propositions={propositions ?? []}
        droits={droits.etat === "verifie" ? droits : null}
        retour={`${racine}?annee=${ANNEE_2072_C}&entite=${entite}#fiche-sci`} />
    )}
  </main>;
}
