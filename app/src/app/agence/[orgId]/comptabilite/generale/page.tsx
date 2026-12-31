import Link from "next/link";
import { notFound } from "next/navigation";
import { lireDetenteurs } from "@/lib/lmnp/lecture";
import { TitreEcran } from "@/components/titre-ecran";
import { REGIMES_COMPTABLES, type ExerciceComptable } from "@/lib/comptabilite-generale";
import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis, formaterDate } from "@/lib/ged";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { MARQUE } from "@/lib/marque";
import { baseEspace } from "@/lib/racine-espace";
import { OuvrirUnExercice } from "./ouvrir-un-exercice";

export const metadata = { title: `Comptabilité générale — ${MARQUE.nom}` };

type Personne = { id: string; nom: string; prenom: string | null; siren: string | null };

export default async function PageComptabiliteGenerale({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const { supabase, role, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (traverseeLectureSeule || (role !== "proprietaire_direct" && role !== "admin_agence")) notFound();
  const espace = baseEspace(orgId, estProprietaire);
  const base = `${espace}/comptabilite/generale`;
  const [exercices, personnes, detenteurs] = await Promise.all([
    lireToutesLesPages<ExerciceComptable>((debut, fin) => supabase.from("compta_exercices")
      .select("id,person_id,siren,denomination,regime,debut,fin,demarrage,clos_le", { count: "exact" })
      .eq("organization_id", orgId).order("debut", { ascending: false }).order("id").range(debut, fin), e => e.id),
    estProprietaire ? lireToutesLesPages<Personne>((debut, fin) => supabase.from("persons")
      .select("id,nom,prenom,siren", { count: "exact" }).eq("organization_id", orgId)
      .order("nom").order("id").range(debut, fin), p => p.id) : null,
    estProprietaire ? lireDetenteurs(supabase, orgId) : null,
  ]);
  // L'entité qui déclare détient un lot, ou porte un SIREN : ni un locataire ni un garant. Lecture en échec : toutes les fiches.
  const idsDetenteurs = detenteurs && new Set(detenteurs.map(d => d.id));
  const entites = (personnes?.lignes ?? []).filter(p => !idsDetenteurs || idsDetenteurs.has(p.id) || p.siren);
  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-7">
      <header>
        {/* Audit visuel du 15/12/2026 : « Finances » n'existe qu'au menu du propriétaire (lib/navigation-espace.ts) ; à
            l'agence, le retour reprend le titre de la page qu'il rouvre (titreComptabilite, comptabilite/page.tsx). */}
        <Link className="lien-discret inline-flex min-h-11 items-center" href={`${espace}/comptabilite`}>← {estProprietaire ? "Finances" : "Écritures et rapports de gestion"}</Link>
        <div className="entete-page"><TitreEcran rubrique="finances">Comptabilité générale</TitreEcran></div>
        <p className="text-sm text-muted-foreground">Tenez le livre de chaque entité par exercice. Chaque écriture validée est équilibrée, numérotée et rattachée à sa pièce.</p>
        {!estProprietaire && <p className="text-sm text-muted-foreground">Cet espace tient les comptes propres de l’agence. Les opérations des mandants relèvent du journal de gestion locative.</p>}
      </header>
      {exercices.echec || personnes?.echec ? <p className="err" role="alert">Les exercices ou les entités n’ont pas pu être lus. Rechargez la page.</p> : <>
        <section className="loc-carte space-y-2" aria-labelledby="titre-exercices">
          <h2 className="text-lg font-semibold" id="titre-exercices">Exercices</h2>
          {exercices.lignes.length ? <ul className="divide-y divide-border">{exercices.lignes.map(e => <li key={e.id}>
            <Link href={`${base}/${e.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 py-2">
              <span><strong>{e.denomination}</strong> · {formaterDate(e.debut)} au {formaterDate(e.fin)}</span>
              <span className="lien-discret">{e.clos_le ? "Clôturé" : "Ouvert"} · {REGIMES_COMPTABLES[e.regime]}</span>
            </Link>
          </li>)}</ul> : <p className="text-sm">Vous pouvez ouvrir le premier exercice de l’entité.</p>}
        </section>
        <OuvrirUnExercice orgId={orgId} estProprietaire={estProprietaire} personnes={entites.map(p => ({
          id: p.id, nom: [p.prenom, p.nom].filter(Boolean).join(" "), siren: p.siren,
        }))} aujourdhui={aujourdhuiParis()} lienFiscal={`${espace}/comptabilite/fiscal`} />
      </>}
    </main>
  );
}
