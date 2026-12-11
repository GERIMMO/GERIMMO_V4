import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { verifierAccesEspace } from "@/lib/espace";
import { baseEspace } from "@/lib/racine-espace";
import { FormulaireCession } from "./formulaire";

export const metadata = { title: "Plus-value immobilière" };

export default async function PageCession({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const { estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || role !== "proprietaire_direct" || traverseeLectureSeule) notFound();
  const adresse = `${baseEspace(orgId, estProprietaire)}/comptabilite/fiscal`;
  return <main className="mx-auto w-full max-w-4xl space-y-5 p-4 sm:p-7">
    <header>
      <Link href={adresse} className="lien-discret inline-flex min-h-11 items-center">← Récapitulatif fiscal</Link>
      <div className="entete-page"><TitreEcran rubrique="finances">Plus-value immobilière</TitreEcran></div>
      <p className="text-sm text-muted-foreground">Préparez le chiffrage d’une vente en nom propre en 2025 ou 2026 à partir de vos actes et justificatifs. Le notaire établit la déclaration.</p>
    </header>
    <FormulaireCession action={`${adresse}/cession/fiche`} />
  </main>;
}
