import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis } from "@/lib/ged";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { lireParIdentifiants } from "@/lib/lectures-fiscales";
import { MARQUE } from "@/lib/marque";
import { baseEspace } from "@/lib/racine-espace";
import { FormulaireEmprunt } from "./formulaire-emprunt";

export const metadata = { title: `Échéance d’emprunt — ${MARQUE.nom}` };

type Lot = { id: string; nom: string };
type LienPiece = { id: string; entite_id: string; document_id: string };
type Piece = { id: string; titre: string | null };

export default async function PageEmprunt({ params, searchParams }: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ mois?: string }>;
}) {
  const { orgId } = await params;
  const { supabase, estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || role !== "proprietaire_direct" || traverseeLectureSeule) notFound();
  const base = baseEspace(orgId, estProprietaire);
  const mois = (await searchParams).mois;
  const retour = typeof mois === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mois)
    ? `${base}/comptabilite/rapprochement?mois=${mois}` : `${base}/comptabilite?vue=journal`;
  const [lots, liens] = await Promise.all([
    lireToutesLesPages<Lot>((debut, fin) => supabase.from("lots").select("id,nom", { count: "exact" })
      .eq("organization_id", orgId).order("nom").order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<LienPiece>((debut, fin) => supabase.from("document_liens")
      .select("id,entite_id,document_id", { count: "exact" }).eq("organization_id", orgId).eq("entite", "lot")
      .order("id").range(debut, fin), l => l.id),
  ]);
  const lecture = await lireParIdentifiants<Piece>([...new Set((liens.lignes ?? []).map(l => l.document_id))],
    ids => supabase.from("documents").select("id,titre").eq("organization_id", orgId).in("id", ids).eq("type", "autre")
      .is("purged_at", null).is("partage_le", null).not("storage_path", "is", null));
  const piecesParId = new Map((lecture.data ?? []).map(p => [p.id, p]));
  const pieces = (liens.lignes ?? []).flatMap(l => {
    const piece = piecesParId.get(l.document_id);
    return piece ? [{ lot: l.entite_id, id: piece.id, titre: piece.titre ?? "Document sans titre" }] : [];
  });
  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 p-4 sm:p-7">
      <header>
        <Link className="lien-discret inline-flex min-h-11 items-center" href={retour}>← Revenir aux opérations</Link>
        <div className="entete-page"><TitreEcran rubrique="finances">Ventiler une échéance d’emprunt</TitreEcran></div>
        <p className="text-sm text-muted-foreground">Reprenez les trois parts du prélèvement sur le justificatif du prêt lié à un logement loué nu. Le capital remboursé est conservé dans le journal et exclu des charges fiscales.</p>
        <a className="lien-discret inline-flex min-h-11 items-center" href="https://www.impots.gouv.fr/particulier/questions/jai-achete-un-logement-que-je-loue-non-meuble-puis-je-deduire-les-interets-demprunt-lies">Consulter les conditions de déduction des intérêts et de l’assurance</a>
      </header>
      {lots.echec || liens.echec || lecture.error || lecture.tronquee
        ? <p className="err" role="alert">La liste des logements ou des pièces n’a pas pu être lue. Réessayez.</p>
        : !lots.lignes.length || !pieces.length
          ? <div className="loc-carte space-y-2"><p className="text-sm">Déposez le justificatif bancaire dans Documents, avec le type « Autre » et le logement concerné.</p>
            <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/documents`}>Ouvrir les documents</Link></div>
          : <FormulaireEmprunt orgId={orgId} lots={lots.lignes} pieces={pieces} aujourdhui={aujourdhuiParis()} retour={retour} />}
    </main>
  );
}
